package com.schoolbilling;

import com.schoolbilling.settings.SchoolSettings;
import com.schoolbilling.tenant.Permission;
import com.schoolbilling.tenant.SchoolAccess;
import com.schoolbilling.tenant.SchoolOperations;
import java.net.URI;
import java.net.http.*;
import java.sql.SQLException;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.*;
import tools.jackson.databind.ObjectMapper;

import static com.schoolbilling.LocalFoundation.*;
import static com.schoolbilling.tenant.Permission.*;
import static org.junit.jupiter.api.Assertions.*;

/** Signed HTTP calls and direct service calls against the same disposable, single-connection runtime. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class OperationAccessIT {
    private static final LocalFoundation LOCAL;
    private static final OperationGrants grants;
    static {
        try {
            LOCAL = new LocalFoundation();
            grants = new OperationGrants(LOCAL);
        } catch (Exception e) { throw new ExceptionInInitializerError(e); }
    }

    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("DB_URL", LOCAL.db::getJdbcUrl);
        r.add("DB_PASSWORD", () -> LOCAL.runtimePassword);
        r.add("AUTH_ISSUER", () -> LOCAL.issuer);
        r.add("AUTH_JWKS_URI", () -> LOCAL.issuer+"/keys");
        r.add("AUTH_AUDIENCE", () -> "authenticated");
        r.add("CORS_ORIGIN", () -> "http://localhost:5173");
    }

    @AfterAll static void stop() { LOCAL.close(); }

    @AfterEach void retire() throws SQLException {
        grants.retire(SCHOOL_A);
        grants.retire(SCHOOL_B);
    }

    @TestConfiguration(proxyBeanMethods=false)
    static class Calls {
        @Bean InternalCaller internalCaller(SchoolSettings service) { return new InternalCaller(service); }
    }

    record InternalCaller(SchoolSettings service) {
        SchoolSettings.View invoke(UUID subject) { return update(subject); }
        private SchoolSettings.View update(UUID subject) {
            return service.update(subject, SCHOOL_A, "Denied canary", 0, UUID.randomUUID());
        }
    }

    @LocalServerPort int port;
    @Autowired SchoolSettings settings;
    @Autowired InternalCaller internal;
    @Autowired SchoolOperations guard;
    @Autowired SchoolAccess access;
    @Autowired ObjectMapper json;
    @Autowired JwtDecoder decoder;
    @Autowired JdbcClient jdbc;
    private final HttpClient http = HttpClient.newHttpClient();
    private static final String SETTINGS = "/settings";
    private static final List<String> CATALOG = List.of("/academic-years", "/classes", "/classes/"+id(401)+"/sections");

    private HttpResponse<String> call(String bearer, UUID school, String suffix, Long version, int expected) throws Exception {
        String path = suffix.equals("/me") ? "/api/v1/me" : "/api/v1/schools/"+school+suffix;
        // Only /me accepts header selection. Conflicting client hints never override the path or audit actor.
        var hint = suffix.equals("/me") ? school : SCHOOL_A.equals(school) ? SCHOOL_B : SCHOOL_A;
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+path))
                .timeout(Duration.ofSeconds(15)).header("X-School-Id", hint.toString())
                .header("X-Membership-Id", id(999).toString()).header("X-Correlation-ID", id(998).toString());
        if (bearer != null) request.header("Authorization", "Bearer "+bearer);
        if (version != null) request.header("Content-Type", "application/json")
                .header("X-Permission", "SETTINGS_UPDATE").header("X-Role", "ACCOUNTANT")
                .PUT(HttpRequest.BodyPublishers.ofString("{\"displayName\":\"Edited school\",\"version\":"+version+"}"));
        var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, response.statusCode(), suffix);
        var correlation = UUID.fromString(response.headers().firstValue("X-Correlation-ID").orElseThrow());
        assertNotEquals(id(998), correlation);
        if (expected >= 400) {
            assertTrue(response.headers().firstValue("Content-Type").orElseThrow().startsWith("application/problem+json"));
            var problem = json.readTree(response.body());
            assertEquals(expected, problem.get("status").asInt());
            assertEquals(correlation.toString(), problem.get("correlationId").asString());
            assertEquals("urn:uuid:"+correlation, problem.get("instance").asString());
            String code = org.springframework.http.HttpStatus.valueOf(expected).name();
            assertEquals(code, problem.get("code").asString());
            assertEquals("urn:schoolbilling:problem:"+code, problem.get("type").asString());
            assertEquals(Set.of("title","status","detail","type","instance","correlationId","code"), problem.propertyNames());
            if (expected == 401) assertEquals("Bearer", response.headers().firstValue("WWW-Authenticate").orElseThrow());
            if (expected == 403) assertEquals("Access to this resource was denied.", problem.get("detail").asString());
            for (String text : List.of("displayName","version","currency","timezone","Example School","Edited school",
                    "SETTINGS_", "CATALOG_", "finance.", "jdbc:", "Exception", school.toString())) {
                assertFalse(response.body().contains(text));
            }
        }
        return response;
    }

    // Observe committed state independently of the runtime's deliberately restricted audit projection.
    record Snapshot(String row, long version, int events) {}

    private Snapshot snapshot() throws SQLException {
        try (var c = LOCAL.bootstrap();
             var statement = c.prepareStatement("""
                     SELECT to_jsonb(s)::text,version,(SELECT count(*) FROM finance.audit_logs)
                     FROM finance.school_settings s WHERE school_id=?
                     """)) {
            statement.setObject(1, SCHOOL_A);
            try (var rows = statement.executeQuery()) {
                assertTrue(rows.next());
                return new Snapshot(rows.getString(1),rows.getLong(2),rows.getInt(3));
            }
        }
    }

    private void assertClean(int pid) {
        assertTrue(jdbc.sql("""
                SELECT current_user='finance_runtime' AND pg_backend_pid()=?
                  AND nullif(current_setting('app.subject',true),'') IS NULL
                  AND nullif(current_setting('app.request_school',true),'') IS NULL
                  AND nullif(current_setting('app.school_id',true),'') IS NULL
                  AND nullif(current_setting('app.operator_id',true),'') IS NULL
                  AND NOT EXISTS (SELECT permission FROM finance.membership_permissions)
                """).param(pid).query(Boolean.class).single());
    }

    @Test void zeroGrantsAllowOnlyIdentityEvenWithClaimedPrivileges() throws Exception {
        var subject = grants.member(SCHOOL_A);
        var token = LOCAL.token(subject, c -> c.claim("permissions", List.of("SETTINGS_READ","SETTINGS_UPDATE",
                "ACADEMIC_CATALOG_READ")).claim("role","admin"));
        var me = json.readTree(call(token, SCHOOL_A, "/me", null, 200).body());
        assertEquals(Set.of("schoolId","membershipId","role"), me.propertyNames());
        assertEquals(SCHOOL_A.toString(), me.get("schoolId").asString());
        var before = snapshot();
        call(token, SCHOOL_A, SETTINGS, null, 403);
        call(token, SCHOOL_A, SETTINGS, before.version(), 403);
        for (var path : CATALOG) call(token, SCHOOL_A, path, null, 403);
        call(token, SCHOOL_A, "/classes/"+UUID.randomUUID()+"/sections", null, 403);
        call(null, SCHOOL_A, SETTINGS, null, 401);
        call("invalid", SCHOOL_A, SETTINGS, before.version(), 401);
        call(LOCAL.token(subject, c -> c.claim("aal","aal1")), SCHOOL_A, SETTINGS, before.version(), 403);
        assertEquals(before, snapshot());
    }

    @Test void invalidCredentialsAndMissingMembershipNeverReachTheWrite() throws Exception {
        var user = grants.member(SCHOOL_A);
        grants.grant(user, SCHOOL_A, SETTINGS_UPDATE);
        var before = snapshot();
        var expired = LOCAL.token(user, c -> c.expirationTime(Date.from(java.time.Instant.now().minusSeconds(1))));
        for (var bearer : List.of(expired, LOCAL.token(user, c -> c.issuer("https://untrusted.invalid")),
                LOCAL.token(user, c -> c.audience("other")))) {
            call(bearer, SCHOOL_A, SETTINGS, before.version(), 401);
            call(bearer, SCHOOL_A, "/me", null, 401);
        }
        var unassigned = grants.member();
        call(LOCAL.token(unassigned, c -> c.claim("school_id", SCHOOL_A.toString())),
                SCHOOL_A, SETTINGS, before.version(), 403);
        call(LOCAL.token(user, c -> {}), SCHOOL_B, SETTINGS, before.version(), 403);
        assertEquals(before, snapshot());
    }

    @Test void settingsRequireOnlyTheMappedGrantBeforeMutationOrConflict() throws Exception {
        var subject = grants.member(SCHOOL_A);
        var token = LOCAL.token(subject, c -> {});
        var before = snapshot();
        grants.grant(subject, SCHOOL_A, SETTINGS_READ);
        call(token, SCHOOL_A, SETTINGS, null, 200);
        call(token, SCHOOL_A, SETTINGS, before.version(), 403);
        call(token, SCHOOL_A, SETTINGS, before.version()+1, 403);
        assertEquals(before, snapshot());
        grants.revoke(subject, SCHOOL_A, SETTINGS_READ);
        grants.grant(subject, SCHOOL_A, SETTINGS_UPDATE);
        call(token, SCHOOL_A, SETTINGS, null, 403);
        var response = call(token, SCHOOL_A, SETTINGS, before.version(), 200);
        var view = json.readTree(response.body());
        assertEquals(Set.of("displayName","version","currency","timezone"), view.propertyNames());
        assertEquals("Edited school", view.get("displayName").asString());
        assertEquals("INR", view.get("currency").asString());
        assertEquals("Asia/Kolkata", view.get("timezone").asString());
        assertEquals(before.version()+1, view.get("version").asLong());
        var after = snapshot();
        assertEquals(before.version()+1, after.version());
        assertEquals(before.events()+1, after.events());
        try (var c = LOCAL.bootstrap(); var stmt = c.prepareStatement("""
                SELECT count(*) FROM finance.audit_logs a
                JOIN finance.school_memberships m ON (m.school_id,m.id)=(a.school_id,a.membership_id)
                JOIN finance.app_users u ON u.id=m.user_id
                JOIN finance.school_settings s ON s.school_id=a.school_id AND s.id=a.entity_id
                WHERE a.school_id=? AND u.auth_subject=? AND a.action='SETTINGS_UPDATED' AND a.correlation_id=?
                """)) {
            stmt.setObject(1,SCHOOL_A);
            stmt.setObject(2,subject);
            stmt.setObject(3,UUID.fromString(response.headers().firstValue("X-Correlation-ID").orElseThrow()));
            try (var rows = stmt.executeQuery()) {
                assertTrue(rows.next());
                assertEquals(1, rows.getInt(1));
            }
        }
        call(token, SCHOOL_A, SETTINGS, before.version(), 409);
        call(token, SCHOOL_A, SETTINGS, null, 403);
        grants.grant(subject, SCHOOL_A, SETTINGS_READ);
        call(token, SCHOOL_A, SETTINGS, null, 200);
        grants.revoke(subject, SCHOOL_A, SETTINGS_UPDATE);
        call(token, SCHOOL_A, SETTINGS, after.version(), 403);
        grants.revoke(subject, SCHOOL_A, SETTINGS_READ);
        call(token, SCHOOL_A, SETTINGS, null, 403);
        assertEquals(after, snapshot());
    }

    @Test void concurrentReadRevocationTakesEffectOnlyAfterCommit() throws Exception {
        var user = grants.member(SCHOOL_A);
        grants.grant(user, SCHOOL_A, SETTINGS_READ);
        var token = LOCAL.token(user, c -> {});
        int pid = jdbc.sql("SELECT pg_backend_pid()").query(Integer.class).single();
        // Keep the administration transaction open across a request on a different connection.
        // This checks statement visibility. S4.3 owns serialization of in-flight writes.
        try (var admin = LOCAL.bootstrap()) {
            admin.setAutoCommit(false);
            grants.revokeInTransaction(admin, user, SCHOOL_A, SETTINGS_READ);
            call(token, SCHOOL_A, SETTINGS, null, 200);
            admin.rollback();
            call(token, SCHOOL_A, SETTINGS, null, 200);
            grants.revokeInTransaction(admin, user, SCHOOL_A, SETTINGS_READ);
            call(token, SCHOOL_A, SETTINGS, null, 200);
            admin.commit();
            call(token, SCHOOL_A, SETTINGS, null, 403);
            call(token, SCHOOL_A, "/me", null, 200);
        }
        assertClean(pid);
    }

    @Test void catalogChecksAllListsOnEveryRequestIncludingRevocation() throws Exception {
        var subject = grants.member(SCHOOL_A);
        var token = LOCAL.token(subject, c -> {});
        grants.grant(subject, SCHOOL_A, ACADEMIC_CATALOG_READ);
        for (var path : CATALOG) {
            assertEquals(1, json.readTree(call(token,SCHOOL_A,path,null,200).body()).size());
        }
        call(token, SCHOOL_A, SETTINGS, null, 403);
        assertEquals("[]",call(token,SCHOOL_A,"/classes/"+id(402)+"/sections",null,200).body());
        call(token, SCHOOL_B, "/classes/"+id(402)+"/sections", null, 403);
        grants.revoke(subject, SCHOOL_A, ACADEMIC_CATALOG_READ);
        for (var path : CATALOG) call(token, SCHOOL_A, path+"?page=1", null, 403);
        grants.grant(subject, SCHOOL_A, SETTINGS_READ);
        for (var path : CATALOG) call(token, SCHOOL_A, path, null, 403);
    }

    @Test void sameJwtAndPooledBackendNeverCarryGrantsAcrossMembersOrSchools() throws Exception {
        int pid = jdbc.sql("SELECT pg_backend_pid()").query(Integer.class).single();
        var user = grants.member(SCHOOL_A,SCHOOL_B);
        var token = LOCAL.token(user, c -> {});
        grants.grant(user, SCHOOL_A, SETTINGS_READ);
        grants.grant(user, SCHOOL_B, ACADEMIC_CATALOG_READ);
        var peer = grants.member(SCHOOL_A);
        grants.grant(peer, SCHOOL_A, SETTINGS_UPDATE);
        var before = snapshot();
        for (var school : List.of(SCHOOL_A,SCHOOL_B,SCHOOL_A)) {
            call(token, school, SETTINGS, null, school.equals(SCHOOL_A) ? 200 : 403);
            call(token, school, "/classes", null, school.equals(SCHOOL_B) ? 200 : 403);
            assertClean(pid);
        }
        call(token,SCHOOL_A,SETTINGS,before.version(),403);
        call(LOCAL.token(peer, c -> {}),SCHOOL_A,SETTINGS,null,403);
        assertEquals(before,snapshot());
        assertClean(pid);
    }

    @Test void suspensionIsLiveAndRetiredGrantsStayRetired() throws Exception {
        var user = grants.member(SCHOOL_A,SCHOOL_B);
        var token = LOCAL.token(user, c -> {});
        grants.grant(user,SCHOOL_A,SETTINGS_READ);
        grants.grant(user,SCHOOL_B,SETTINGS_READ);
        LOCAL.admin("""
                UPDATE finance.school_memberships SET status='INACTIVE'
                WHERE user_id=(SELECT id FROM finance.app_users WHERE auth_subject=?) AND school_id=?
                """,user,SCHOOL_A);
        call(token,SCHOOL_A,SETTINGS,null,403);
        call(token,SCHOOL_B,SETTINGS,null,200);
        grants.revoke(user,SCHOOL_A,SETTINGS_READ);
        LOCAL.admin("""
                UPDATE finance.school_memberships SET status='ACTIVE'
                WHERE user_id=(SELECT id FROM finance.app_users WHERE auth_subject=?) AND school_id=?
                """,user,SCHOOL_A);
        call(token,SCHOOL_A,"/me",null,200);
        call(token,SCHOOL_A,SETTINGS,null,403);
        grants.grant(user,SCHOOL_A,SETTINGS_READ,SETTINGS_UPDATE);
        var before = snapshot();
        LOCAL.admin("UPDATE finance.schools SET status='INACTIVE' WHERE id=?",SCHOOL_A);
        try {
            call(token,SCHOOL_A,SETTINGS,before.version(),403);
            call(token,SCHOOL_B,SETTINGS,null,200);
        } finally {
            grants.retire(SCHOOL_A);
            LOCAL.admin("UPDATE finance.schools SET status='ACTIVE' WHERE id=?",SCHOOL_A);
        }
        grants.grant(user,SCHOOL_A,SETTINGS_READ,SETTINGS_UPDATE);
        LOCAL.admin("UPDATE finance.app_users SET status='INACTIVE' WHERE auth_subject=?",user);
        call(token,SCHOOL_A,SETTINGS,before.version(),403);
        call(token,SCHOOL_B,SETTINGS,null,403);
        assertEquals(before,snapshot());
    }

    @Test void unauthorizedSettingsLookupDoesNotRevealAnAbsentRow() throws Exception {
        var school = UUID.randomUUID();
        LOCAL.admin("INSERT INTO finance.schools(id,code,name,status) VALUES (?,?,?,'ACTIVE')",
                school,school.toString(),"Empty fixture");
        var user = grants.member(school);
        var token = LOCAL.token(user,c -> {});
        call(token,school,SETTINGS,null,403);
        grants.grant(user,school,SETTINGS_READ);
        call(token,school,SETTINGS,null,404);
        grants.retire(school);
    }

    @Test void directAndInternalCallsRequireBoundPrincipalAndLiveGrants() throws Exception {
        var subject = grants.member(SCHOOL_A);
        var before = snapshot();
        grants.grant(subject,SCHOOL_A,SETTINGS_UPDATE,SETTINGS_READ);
        assertThrows(AccessDeniedException.class, () -> internal.invoke(subject));
        assertThrows(AccessDeniedException.class, () -> settings.get(subject,SCHOOL_A));
        try (var ignored = new VerifiedPrincipal(decoder.decode(LOCAL.token(SUBJECT_A,c -> {})))) {
            assertThrows(AccessDeniedException.class, () -> internal.invoke(subject));
        }
        try (var ignored = new VerifiedPrincipal(decoder.decode(LOCAL.token(subject,c -> {})))) {
            assertEquals(before.version(),settings.get(subject,SCHOOL_A).version());
            grants.revoke(subject,SCHOOL_A,SETTINGS_UPDATE);
            grants.revoke(subject,SCHOOL_A,SETTINGS_READ);
            assertThrows(AccessDeniedException.class, () -> internal.invoke(subject));
            assertThrows(AccessDeniedException.class, () -> settings.get(subject,SCHOOL_A));
            assertThrows(AccessDeniedException.class, () -> settings.years(subject,SCHOOL_A,0,25));
            assertThrows(AccessDeniedException.class, () -> settings.classes(subject,SCHOOL_A,0,25));
            assertThrows(AccessDeniedException.class, () -> settings.sections(subject,SCHOOL_A,id(401),0,25));
        }
        assertEquals(before,snapshot());
    }

    @Test void allUnavailableOperationsDenyInTheRealCallback() throws Exception {
        access.readAsAccountant(SUBJECT_A, SCHOOL_A, actor -> {
            for (var permission : Permission.values()) {
                if (permission.boundary() != Permission.Boundary.LIVE_LOOKUP)
                    assertEquals(SchoolAccess.Decision.UNAVAILABLE, actor.decide(permission));
            }
            return null;
        });
        int unavailable = 0;
        try (var ignored = new VerifiedPrincipal(decoder.decode(LOCAL.token(SUBJECT_A,c -> {})))) {
            for (var permission : Permission.values()) {
                if (permission.boundary() == Permission.Boundary.LIVE_LOOKUP) continue;
                unavailable++;
                assertThrows(AccessDeniedException.class, () ->
                        guard.read(SUBJECT_A,SCHOOL_A,permission,m -> fail()));
                assertThrows(AccessDeniedException.class, () ->
                        guard.write(SUBJECT_A,SCHOOL_A,permission,m -> fail()));
            }
        }
        assertEquals(77, unavailable);
    }

    @Test void lookupFailureAndFailedAuditRollBackAndClearTheConnection() throws Exception {
        int pid = jdbc.sql("SELECT pg_backend_pid()").query(Integer.class).single();
        var subject = grants.member(SCHOOL_A);
        grants.grant(subject,SCHOOL_A,SETTINGS_UPDATE,SETTINGS_READ);
        var token = LOCAL.token(subject,c -> {});
        var before = snapshot();
        for (var privilege : List.of("SELECT (permission) ON finance.membership_permissions",
                                     "INSERT (action) ON finance.audit_logs")) {
            LOCAL.admin("REVOKE "+privilege+" FROM finance_runtime");
            try {
                call(token,SCHOOL_A,SETTINGS,before.version(),500);
            } finally {
                LOCAL.admin("GRANT "+privilege+" TO finance_runtime");
            }
            assertEquals(before,snapshot());
            assertClean(pid);
        }
        grants.revoke(subject,SCHOOL_A,SETTINGS_UPDATE);
        call(token,SCHOOL_A,SETTINGS,before.version(),403);
        assertEquals(before,snapshot());
        assertClean(pid);
    }
}
