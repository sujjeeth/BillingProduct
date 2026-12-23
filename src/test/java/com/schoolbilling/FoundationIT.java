package com.schoolbilling;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.*;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.*;
import com.schoolbilling.tenant.SchoolAccess;
import com.networknt.schema.*;
import java.net.URI;
import java.net.http.*;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import java.util.Date;
import java.util.function.Consumer;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.*;
import tools.jackson.databind.*;
import static com.schoolbilling.LocalFoundation.*;
import static com.schoolbilling.tenant.Permission.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class FoundationIT {
    private static final LocalFoundation LOCAL = start();
    private static LocalFoundation start() {
        try { return new LocalFoundation(); }
        catch (Exception ex) { throw new ExceptionInInitializerError(ex); }
    }
    private static OperationGrants grants;

    @BeforeAll static void prepareOperator() throws SQLException {
        grants = new OperationGrants(LOCAL);
    }

    @AfterEach void retireFixtureGrants() throws SQLException {
        grants.retire(SCHOOL_A);
        grants.retire(SCHOOL_B);
    }

    @AfterAll static void stop() { LOCAL.close(); }
    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry r) {
        r.add("DB_URL",LOCAL.db::getJdbcUrl);
        r.add("DB_PASSWORD",() -> LOCAL.runtimePassword);
        r.add("AUTH_ISSUER",() -> LOCAL.issuer);
        r.add("AUTH_JWKS_URI",() -> LOCAL.issuer+"/keys");
        r.add("AUTH_AUDIENCE",() -> "authenticated");
        r.add("CORS_ORIGIN",() -> "http://localhost:5173");
    }
    @LocalServerPort int port;
    @Autowired DataSource pool;
    @Autowired SchoolAccess access;
    @Autowired JdbcClient jdbc;
    @Autowired ObjectMapper json;
    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("requestMappingHandlerMapping")
    org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping routes;
    final HttpClient http = HttpClient.newHttpClient();

    @Test void contractCoversApiOperations() throws Exception {
        var contract = json.readTree(java.nio.file.Path.of("docs/openapi.json").toFile()).get("paths");
        String school = "/api/v1/schools/{school}";
        var catalog = List.of("ACADEMIC_CATALOG_READ");
        var grantsByRoute = Map.of("get /api/v1/me", List.of(),
                "get " + school + "/settings", List.of("SETTINGS_READ"),
                "put " + school + "/settings", List.of("SETTINGS_UPDATE"),
                "get " + school + "/academic-years", catalog,
                "get " + school + "/classes", catalog,
                "get " + school + "/classes/{classId}/sections", catalog);
        Set<String> documented = new TreeSet<>();
        for (String path : contract.propertyNames()) {
            if (!path.startsWith("/api/v1/")) continue;
            for (String method : contract.get(path).propertyNames()) {
                String route = method + " " + path;
                documented.add(route);
                assertEquals(json.writeValueAsString(grantsByRoute.get(route)),
                        contract.get(path).get(method).path("x-required-permissions").toString(), route);
            }
        }
        assertEquals(grantsByRoute.keySet(), documented);
        Set<String> implemented = new TreeSet<>();
        for (var route : routes.getHandlerMethods().keySet()) {
            for (String path : route.getPatternValues()) {
                if (path.startsWith("/api/v1/")) route.getMethodsCondition().getMethods().forEach(
                        method -> implemented.add(method.name().toLowerCase(Locale.ROOT)+" "+path));
            }
        }
        assertEquals(documented,implemented);
    }

    private HttpResponse<String> request(String token, String path, UUID school, String body) throws Exception {
        var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+path))
                .timeout(java.time.Duration.ofSeconds(20)).header("Accept","application/json, application/problem+json");
        if (token != null) req.header("Authorization","Bearer "+token);
        if (school != null) req.header("X-School-Id",school.toString());
        if (body != null) req.header("Content-Type","application/json").PUT(HttpRequest.BodyPublishers.ofString(body));
        return http.send(req.build(),HttpResponse.BodyHandlers.ofString());
    }
    private String token() throws Exception { return LOCAL.token(SUBJECT_A,c -> {}); }

    @Test void requiresBearerEvenWhenTokenIsInCookie() throws Exception {
        var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1/me"))
                .header("Cookie","access_token="+token())
                .header("X-School-Id",SCHOOL_A.toString()).build();
        verifyResponse("/api/v1/me","get",401,http.send(req,HttpResponse.BodyHandlers.ofString()));
    }

    @Test void rejectsMissingSelectionAndReplacesCallerCorrelation() throws Exception {
        UUID supplied = UUID.randomUUID();
        var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1/me"))
                .header("Authorization","Bearer "+token())
                .header("X-Correlation-ID",supplied.toString()).build();
        var seen = new HashSet<String>();
        for (int i=0; i<2; i++) {
            var response = http.send(req,HttpResponse.BodyHandlers.ofString());
            verifyResponse("/api/v1/me","get",400,response);
            String id = response.headers().firstValue("X-Correlation-ID").orElseThrow();
            assertNotEquals(supplied.toString(),id);
            assertTrue(seen.add(id));
        }
    }

    @Test void foreignPathCannotBeOverriddenBySchoolHeader() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE);
        grants.grant(SUBJECT_B, SCHOOL_B, SETTINGS_READ);
        String foreign = path(SCHOOL_B)+"/settings";
        String owner = LOCAL.token(SUBJECT_B,c -> {});
        var before = request(owner,foreign,null,null);
        assertEquals(200,before.statusCode());
        var settings = json.readTree(before.body());
        String body = "{\"displayName\":\"Private canary\",\"version\":"+settings.get("version")+"}";
        for (String change : Arrays.asList(null,body)) {
            var denied = request(token(),foreign,SCHOOL_A,change);
            verifyResponse("/api/v1/schools/{school}/settings",change==null ? "get" : "put",403,denied);
            assertFalse(denied.body().contains(settings.get("displayName").asString()));
            assertFalse(denied.body().contains("Private canary"));
            assertFalse(denied.body().contains(SCHOOL_B.toString()));
        }
        assertEquals(before.body(),request(owner,foreign,null,null).body());
    }

    @Test void scopesCatalogAndSectionParentsInBothDirections() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, ACADEMIC_CATALOG_READ);
        grants.grant(SUBJECT_B, SCHOOL_B, ACADEMIC_CATALOG_READ);
        String a = token(), b = LOCAL.token(SUBJECT_B,c -> {});
        for (boolean first : List.of(true,false)) {
            String bearer = first ? a : b;
            String own = path(first ? SCHOOL_A : SCHOOL_B)+"/classes/";
            String other = path(first ? SCHOOL_B : SCHOOL_A)+"/classes/";
            UUID ownClass = id(first ? 401 : 402), foreignClass = id(first ? 402 : 401);
            var list = request(bearer,own+ownClass+"/sections",null,null);
            assertEquals(200,list.statusCode());
            assertEquals(ownClass.toString(),json.readTree(list.body()).get(0).get("classId").asString());
            var hidden = request(bearer,own+foreignClass+"/sections",null,null);
            assertEquals(200,hidden.statusCode());
            assertEquals("[]",hidden.body());
            var forbidden = request(bearer,other+foreignClass+"/sections",null,null);
            assertEquals(403,forbidden.statusCode());
            assertFalse(forbidden.body().contains(foreignClass.toString()));
        }
    }

    @Test void enforcesPaginationBoundsOnEveryCatalog() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, ACADEMIC_CATALOG_READ);
        String bearer = token();
        for (String suffix : List.of("/academic-years","/classes","/classes/"+id(401)+"/sections")) {
            String url = path(SCHOOL_A)+suffix+"?";
            var edge = request(bearer,url+"page=10000&size=100",null,null);
            assertEquals(200,edge.statusCode());
            assertEquals("[]",edge.body());
            for (String bad : List.of("page=-1","page=10001","size=0","size=101","page=oops")) {
                var result = request(bearer,url+bad,null,null);
                assertEquals(400,result.statusCode(),suffix+" "+bad);
                assertEquals("BAD_REQUEST",json.readTree(result.body()).get("code").asString());
            }
        }
    }

    @Test void validatesSettingsBoundariesBeforeChangingState() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE);
        String url = path(SCHOOL_A)+"/settings", bearer = token();
        var before = request(bearer,url,null,null);
        long version = json.readTree(before.body()).get("version").asLong();
        String limit = "x".repeat(120);
        for (String invalid : List.of("{\"version\":"+version+"}", "{\"displayName\":\"x\"}",
                "{\"displayName\":\""+limit+"x\",\"version\":"+version+"}", "{\"version\":")) {
            var response = request(bearer,url,null,invalid);
            verifyResponse("/api/v1/schools/{school}/settings","put",400,response);
            assertFalse(response.body().contains(limit));
        }
        assertEquals(before.body(),request(bearer,url,null,null).body());
        var accepted = request(bearer,url,null,"{\"displayName\":\""+limit+"\",\"version\":"+version+"}");
        assertEquals(200,accepted.statusCode());
        assertEquals(limit,json.readTree(accepted.body()).get("displayName").asString());
    }

    @Test void competingSettingsWritesHaveOneWinnerAndOneAudit() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE);
        String url = path(SCHOOL_A)+"/settings", bearer = token();
        long version = json.readTree(request(bearer,url,null,null).body()).get("version").asLong();
        var requests = new ArrayList<java.util.concurrent.CompletableFuture<HttpResponse<String>>>();
        for (String name : List.of("Candidate One","Candidate Two")) {
            String body = "{\"displayName\":\""+name+"\",\"version\":"+version+"}";
            var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+url))
                    .timeout(java.time.Duration.ofSeconds(15))
                    .header("Authorization","Bearer "+bearer).header("Content-Type","application/json")
                    .PUT(HttpRequest.BodyPublishers.ofString(body)).build();
            requests.add(http.sendAsync(req,HttpResponse.BodyHandlers.ofString()));
        }
        var results = requests.stream().map(java.util.concurrent.CompletableFuture::join).toList();
        assertEquals(List.of(200,409),results.stream().map(HttpResponse::statusCode).sorted().toList());
        for (var result : results) {
            UUID correlation = UUID.fromString(result.headers().firstValue("X-Correlation-ID").orElseThrow());
            int count = access.read(SUBJECT_A,SCHOOL_A,m -> jdbc.sql(
                    "SELECT count(*) FROM finance.audit_logs WHERE correlation_id=?")
                    .param(correlation).query(Integer.class).single());
            assertEquals(result.statusCode()==200 ? 1 : 0,count);
            if (result.statusCode()==200) {
                assertEquals(version+1,json.readTree(result.body()).get("version").asLong());
                assertEquals(result.body(),request(bearer,url,null,null).body());
            }
        }
    }

    @Test void clearsAllScopeKeysAfterServiceCommitRollbackAndDenial() throws Exception {
        String pid;
        try (var c = pool.getConnection()) { pid = scalar(c,"SELECT pg_backend_pid()"); }
        access.read(SUBJECT_A,SCHOOL_A,m -> m.schoolId());
        assertScopeCleared(pid);
        assertThrows(IllegalArgumentException.class,() -> access.write(SUBJECT_B,SCHOOL_B,m -> {
            assertEquals(SCHOOL_B,jdbc.sql("SELECT school_id FROM finance.school_settings").query(UUID.class).single());
            throw new IllegalArgumentException("synthetic rollback");
        }));
        assertScopeCleared(pid);
        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> access.read(SUBJECT_A,SCHOOL_B,m -> m));
        assertScopeCleared(pid);
    }

    private void assertScopeCleared(String pid) throws SQLException {
        try (var c = pool.getConnection()) {
            assertEquals(pid,scalar(c,"SELECT pg_backend_pid()"));
            for (String key : List.of("app.subject","app.request_school","app.school_id")) {
                assertNull(scalar(c,"SELECT nullif(current_setting(?,true),'')",key));
            }
            assertEquals("0",scalar(c,"SELECT count(id) FROM finance.school_memberships"));
            assertEquals("0",scalar(c,"SELECT count(*) FROM finance.school_settings"));
        }
    }
    private JsonNode contract() throws Exception {
        return json.readTree(java.nio.file.Path.of("docs/openapi.json").toFile());
    }

    private void matches(JsonNode schema, String payload) throws Exception {
        var root = json.createObjectNode();
        root.set("$defs",contract().at("/components/schemas"));
        root.putArray("allOf").add(schema);
        var validator = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
                .getSchema(root.toString().replace("#/components/schemas/","#/$defs/"));
        var errors = validator.validate(payload,InputFormat.JSON,
                ctx -> ctx.getExecutionConfig().setFormatAssertionsEnabled(true));
        assertTrue(errors.isEmpty(),errors::toString);
    }

    private void verifyResponse(String route, String method, int status, HttpResponse<String> response) throws Exception {
        assertEquals(status,response.statusCode());
        var doc = contract();
        var definition = doc.get("paths").get(route).get(method).get("responses").get(Integer.toString(status));
        if (definition.has("$ref")) definition = doc.at(definition.get("$ref").asString().substring(1));
        var media = response.headers().firstValue("Content-Type").orElseThrow().split(";")[0];
        matches(definition.get("content").get(media).get("schema"),response.body());
        String id = response.headers().firstValue("X-Correlation-ID").orElseThrow();
        UUID.fromString(id);
        if (status >= 400 && route.startsWith("/api/")) {
            var problem = json.readTree(response.body());
            assertEquals(status,problem.get("status").asInt());
            assertEquals(id,problem.get("correlationId").asString());
            assertEquals("urn:uuid:"+id,problem.get("instance").asString());
            if (status==401) assertEquals("Bearer",response.headers().firstValue("WWW-Authenticate").orElseThrow());
        }
    }

    @Test void verifiesLiveOpenApiSchemas() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE, ACADEMIC_CATALOG_READ);
        String me = "/api/v1/me";
        verifyResponse(me,"get",200,request(token(),me,SCHOOL_A,null));
        verifyResponse(me,"get",401,request(null,me,SCHOOL_A,null));
        verifyResponse(me,"get",401,request("invalid",me,SCHOOL_A,null));
        verifyResponse(me,"get",403,request(token(),me,SCHOOL_B,null));
        verifyResponse(me,"get",403,request(LOCAL.token(SUBJECT_A,c -> c.claim("aal","aal1")),me,SCHOOL_A,null));
        String base = "/api/v1/schools/{school}";
        for (String suffix : List.of("/academic-years","/classes","/classes/{classId}/sections","/settings")) {
            var result = request(token(),path(SCHOOL_A)+suffix.replace("{classId}",id(401).toString()),null,null);
            verifyResponse(base+suffix,"get",200,result);
        }
        String route = base+"/settings";
        String url = path(SCHOOL_A)+"/settings";
        long version = json.readTree(request(token(),url,null,null).body()).get("version").asLong();
        String input = "{\"displayName\":\"Contract School\",\"version\":"+version+"}";
        matches(contract().get("paths").get(route).get("put").at("/requestBody/content/application~1json/schema"),input);
        verifyResponse(route,"put",200,request(token(),url,null,input));
        verifyResponse(route,"put",409,request(token(),url,null,input));
        var invalid = request(token(),url,null,"{\"displayName\":\" \",\"version\":-1}");
        verifyResponse(route,"put",400,invalid);
        assertEquals("[\"displayName\",\"version\"]",json.readTree(invalid.body()).get("fields").toString());
        verifyResponse(route,"put",400,request(token(),url,null,input.replace("}",",\"extra\":true}")));
    }

    private void probe(String suffix, int status, String state) throws Exception {
        String path = "/actuator/health"+suffix;
        var response = request(null,path,null,null);
        verifyResponse(path,"get",status,response);
        assertEquals("{\"status\":\""+state+"\"}",response.body());
    }

    @Test void exposesOnlyMinimalHealth() throws Exception {
        for (String path : List.of("/liveness","/readiness")) probe(path,200,"UP");
        for (String path : List.of("/actuator/health","/actuator/env","/actuator/health/foundation","/v3/api-docs","/swagger-ui/index.html")) {
            assertEquals(401,request(null,path,null,null).statusCode());
            assertEquals(403,request(token(),path,null,null).statusCode());
        }
    }

    @Test void recoversFromDatabaseOutage() throws Exception {
        String maintenance = LOCAL.db.getJdbcUrl().replace("/schoolbilling_local","/postgres");
        try (var admin=DriverManager.getConnection(maintenance, LOCAL.db.getUsername(), LOCAL.db.getPassword());
             var sql=admin.createStatement()) {
            sql.execute("ALTER DATABASE schoolbilling_local ALLOW_CONNECTIONS false");
            try {
                sql.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename='finance_runtime'");
                probe("/readiness",503,"DOWN");
                probe("/liveness",200,"UP");
            } finally { sql.execute("ALTER DATABASE schoolbilling_local ALLOW_CONNECTIONS true"); }
        }
        probe("/readiness",200,"UP");
        assertEquals(200,me(token(),SCHOOL_A));
    }

    @Test void refusesUnsafeDatabaseChanges() throws Exception {
        for (var change : List.of(
                List.of("GRANT SELECT ON finance.financial_years TO finance_runtime","REVOKE SELECT ON finance.financial_years FROM finance_runtime"),
                List.of("ALTER ROLE finance_runtime BYPASSRLS","ALTER ROLE finance_runtime NOBYPASSRLS"),
                List.of("ALTER TABLE finance.sections NO FORCE ROW LEVEL SECURITY","ALTER TABLE finance.sections FORCE ROW LEVEL SECURITY"),
                List.of("CREATE FUNCTION finance.leak() RETURNS int LANGUAGE sql AS 'SELECT 1'","DROP FUNCTION finance.leak()"))) {
            LOCAL.admin(change.getFirst());
            try { probe("/readiness",503,"DOWN"); }
            finally { LOCAL.admin(change.getLast()); }
            probe("/readiness",200,"UP");
        }
    }

    @Test void permissionDriftTakesReadinessDownUntilRestored() throws Exception {
        for (var change : List.of(
                List.of("GRANT INSERT ON finance.membership_permissions TO finance_runtime",
                        "REVOKE INSERT ON finance.membership_permissions FROM finance_runtime"),
                List.of("ALTER TABLE finance.membership_permissions NO FORCE ROW LEVEL SECURITY",
                        "ALTER TABLE finance.membership_permissions FORCE ROW LEVEL SECURITY"))) {
            LOCAL.admin(change.getFirst());
            try { probe("/readiness",503,"DOWN"); }
            finally { LOCAL.admin(change.getLast()); }
            probe("/readiness",200,"UP");
        }
    }

    @Test void detectsMigrationDrift() throws Exception {
        LOCAL.admin("UPDATE finance_history.flyway_schema_history SET checksum=checksum+1 WHERE version='1'");
        try {
            assertFalse(LOCAL.flyway.validateWithResult().validationSuccessful);
            probe("/readiness",503,"DOWN");
        } finally { LOCAL.admin("UPDATE finance_history.flyway_schema_history SET checksum=checksum-1 WHERE version='1'"); }
        LOCAL.flyway.validate();
        probe("/readiness",200,"UP");
    }

    @Test void allowsOnlyConfiguredCorsOrigin() throws Exception {
        for (String origin : List.of("http://localhost:5173","https://untrusted.example")) {
            var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1/me"))
                    .header("Origin",origin).header("Access-Control-Request-Method","GET")
                    .header("Access-Control-Request-Headers","authorization,x-school-id")
                    .method("OPTIONS",HttpRequest.BodyPublishers.noBody()).build();
            var res = http.send(req,HttpResponse.BodyHandlers.ofString());
            boolean allowed = origin.equals("http://localhost:5173");
            assertEquals(allowed ? 200 : 403,res.statusCode());
            assertEquals(allowed ? Optional.of(origin) : Optional.empty(),res.headers().firstValue("Access-Control-Allow-Origin"));
            assertTrue(res.headers().firstValue("Access-Control-Allow-Credentials").isEmpty());
        }
    }
    private int me(String token, UUID school) throws Exception { return request(token,"/api/v1/me",school,null).statusCode(); }
    private String path(UUID school) { return "/api/v1/schools/"+school; }
    private void rejected(Consumer<JWTClaimsSet.Builder> change) throws Exception {
        assertEquals(401, me(LOCAL.token(SUBJECT_A,change),SCHOOL_A));
    }

    @Test void acceptsSignedTokenAndDatabaseRole() throws Exception {
        var response = request(LOCAL.token(SUBJECT_A,c -> c.claim("role","operator")),"/api/v1/me",SCHOOL_A,null);
        assertEquals(200,response.statusCode(),response.body());
        assertEquals("ACCOUNTANT",json.readTree(response.body()).get("role").asString());
    }
    @Test void rejectsMalformedAndMissingTokens() throws Exception {
        assertEquals(401,me("malformed",SCHOOL_A));
        assertEquals(401,me(null,SCHOOL_A));
    }
    @Test void rejectsExpiredAndMissingExpiry() throws Exception {
        rejected(c -> c.expirationTime(Date.from(Instant.now().minusSeconds(300))));
        rejected(c -> c.expirationTime(null));
    }
    @Test void rejectsPrematureToken() throws Exception { rejected(c -> c.notBeforeTime(Date.from(Instant.now().plusSeconds(300)))); }
    @Test void rejectsWrongIssuer() throws Exception { rejected(c -> c.issuer("https://invalid.example")); }
    @Test void rejectsWrongAudience() throws Exception { rejected(c -> c.audience("other")); }
    @Test void rejectsInvalidSubject() throws Exception { rejected(c -> c.subject("1-1-1-1-1")); }
    @Test void rejectsUntrustedSignatureAndAlgorithm() throws Exception {
        var claims = SignedJWT.parse(token()).getJWTClaimsSet();
        var wrongKey = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(LOCAL.key.getKeyID()).build(),claims);
        wrongKey.sign(new RSASSASigner(new RSAKeyGenerator(2048).generate()));
        assertEquals(401,me(wrongKey.serialize(),SCHOOL_A));
        var wrongAlgorithm = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256),claims);
        byte[] secret = new byte[32];
        new java.security.SecureRandom().nextBytes(secret);
        wrongAlgorithm.sign(new MACSigner(secret));
        assertEquals(401,me(wrongAlgorithm.serialize(),SCHOOL_A));
    }
    @Test void requiresAccountantMfa() throws Exception {
        assertEquals(403,me(LOCAL.token(SUBJECT_A,c -> c.claim("aal","aal1")),SCHOOL_A));
        assertEquals(403,me(LOCAL.token(SUBJECT_A,c -> c.claim("aal",null)),SCHOOL_A));
    }
    @Test void deniesUnknownSchoolAndOtherSchoolApi() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE, ACADEMIC_CATALOG_READ);
        assertEquals(403,me(token(),UUID.randomUUID()));
        assertEquals(403,me(LOCAL.token(SUBJECT_A,c -> c.claim("school_id",SCHOOL_B.toString())),SCHOOL_B));
        assertEquals(403,request(token(),path(SCHOOL_B)+"/settings",null,null).statusCode());
        assertEquals(403,request(token(),path(SCHOOL_B)+"/settings",null,"{\"displayName\":\"Denied\",\"version\":0}").statusCode());
    }
    @Test void identifiesOnlyByVerifiedSubjectAndKeepsAttributionInternal() throws Exception {
        Consumer<JWTClaimsSet.Builder> shared = c -> c.claim("name","Same Name")
                .claim("email","shared@example.invalid").claim("phone","0000000000");
        String first = LOCAL.token(SUBJECT_A,shared);
        String other = LOCAL.token(SUBJECT_B,shared);
        assertEquals(403,me(LOCAL.token(UUID.randomUUID(),shared),SCHOOL_A));
        assertEquals(403,me(other,SCHOOL_A));
        assertEquals(200,me(other,SCHOOL_B));
        var response = request(first,"/api/v1/me",SCHOOL_A,null);
        assertEquals(200,response.statusCode());
        var member = json.readTree(response.body());
        assertEquals(3,member.size());
        for (String field : List.of("email","phone","name")) {
            String changed = LOCAL.token(SUBJECT_A,c -> { shared.accept(c); c.claim(field,"changed"); });
            var fresh = request(changed,"/api/v1/me",SCHOOL_A,null);
            assertEquals(200,fresh.statusCode());
            assertEquals(member,json.readTree(fresh.body()));
        }
        access.readAsAccountant(SUBJECT_A,SCHOOL_A,actor -> {
            assertEquals(id(201),actor.userId());
            assertEquals(SchoolAccess.AccountStatus.ACTIVE,actor.status());
            assertEquals(SCHOOL_A,actor.membership().schoolId());
            assertEquals(actor.membership().membershipId().toString(),member.get("membershipId").asText());
            assertFalse(response.body().contains(actor.userId().toString()));
            assertFalse(response.body().contains(SUBJECT_A.toString()));
            return null;
        });
    }

    @Test void multipleSchoolsRequireIndependentActiveAssignments() throws Exception {
        UUID subject=UUID.randomUUID(), user=UUID.randomUUID();
        LOCAL.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",user,subject);
        String bearer=LOCAL.token(subject,c -> {});
        for (UUID school : List.of(SCHOOL_A,SCHOOL_B)) {
            assertEquals(403,me(bearer,school));
            LOCAL.admin("INSERT INTO finance.school_memberships(school_id,user_id,role,status) "
                    + "VALUES (?,?,'ACCOUNTANT','ACTIVE')",school,user);
            assertEquals(200,me(bearer,school));
            assertEquals(user,access.writeAsAccountant(subject,school,SchoolAccess.Accountant::userId));
        }
        var first=access.read(subject,SCHOOL_A,SchoolAccess.Membership::membershipId);
        var second=access.read(subject,SCHOOL_B,SchoolAccess.Membership::membershipId);
        assertNotEquals(first,second);
        LOCAL.admin("UPDATE finance.school_memberships SET status='INACTIVE' WHERE id=?",first);
        assertEquals(403,me(bearer,SCHOOL_A));
        assertEquals(200,me(bearer,SCHOOL_B));
        LOCAL.admin("UPDATE finance.app_users SET status='INACTIVE' WHERE id=?",user);
        assertEquals(403,me(bearer,SCHOOL_B));
    }

    @Test void readinessRejectsIdentityControlDrift() throws Exception {
        for (var change : List.of(
                List.of("ALTER POLICY actor_identities_deny_runtime ON finance.actor_identities USING (true)",
                        "ALTER POLICY actor_identities_deny_runtime ON finance.actor_identities USING (false)"),
                List.of("ALTER TABLE finance.management_contacts DISABLE TRIGGER management_contacts_history",
                        "ALTER TABLE finance.management_contacts ENABLE TRIGGER management_contacts_history"),
                List.of("GRANT SELECT ON finance.membership_events TO finance_runtime",
                        "REVOKE SELECT ON finance.membership_events FROM finance_runtime"))) {
            LOCAL.admin(change.getFirst());
            try { probe("/readiness",503,"DOWN"); }
            finally { LOCAL.admin(change.getLast()); }
            probe("/readiness",200,"UP");
        }
    }
    @Test void rechecksMembershipSchoolAndUserStatus() throws Exception {
        String token = token();
        for (String sql : List.of("UPDATE finance.school_memberships SET status=? WHERE school_id=?",
                "UPDATE finance.schools SET status=? WHERE id=?","UPDATE finance.app_users SET status=? WHERE auth_subject=?")) {
            UUID key = sql.contains("auth_subject") ? SUBJECT_A : SCHOOL_A;
            try {
                LOCAL.admin(sql,"INACTIVE",key);
                assertEquals(403,me(token,SCHOOL_A));
            } finally { LOCAL.admin(sql,"ACTIVE",key); }
            assertEquals(200,me(token,SCHOOL_A));
        }
    }
    @Test void readsBoundedCatalogAndHidesForeignClass() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, ACADEMIC_CATALOG_READ);
        for (String suffix : List.of("/academic-years","/classes","/classes/"+id(401)+"/sections")) {
            var response = request(token(),path(SCHOOL_A)+suffix+"?page=0&size=1",null,null);
            assertEquals(200,response.statusCode(),response.body());
            assertEquals(1,json.readTree(response.body()).size());
            assertEquals("[]",request(token(),path(SCHOOL_A)+suffix+"?page=1&size=1",null,null).body());
        }
        assertEquals("[]",request(token(),path(SCHOOL_A)+"/classes/"+id(402)+"/sections",null,null).body());
        assertEquals(400,request(token(),path(SCHOOL_A)+"/classes?size=101",null,null).statusCode());
    }
    @Test void validatesAndRedactsProblems() throws Exception {
        assertEquals(400,request(token(),"/api/v1/schools/invalid/settings",null,null).statusCode());
        String input = "PRIVATE-VALUE-".repeat(12);
        var response = request(token(),path(SCHOOL_A)+"/settings",null,"{\"displayName\":\""+input+"\",\"version\":0}");
        assertEquals(400,response.statusCode());
        assertTrue(response.headers().firstValue("Content-Type").orElseThrow().startsWith("application/problem+json"));
        var error = json.readTree(response.body());
        assertEquals(response.headers().firstValue("X-Correlation-ID").orElseThrow(),error.get("correlationId").asString());
        assertTrue(error.has("code") && error.has("instance") && error.has("detail") && error.has("fields"));
        assertFalse(response.body().contains(input));
        assertFalse(response.body().contains("Exception"));
    }
    @Test void typedRequestInputsRejectSqlPunctuationWithoutEchoingValues() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, ACADEMIC_CATALOG_READ);
        String bearer=token(), invalid="invalid%27marker", root=path(SCHOOL_A);
        for (String url : List.of("/api/v1/schools/"+invalid+"/settings",root+"/classes/"+invalid+"/sections",
                root+"/classes?page="+invalid, root+"/academic-years?size="+invalid)) {
            var result=request(bearer,url,null,null);
            assertEquals(400,result.statusCode());
            assertTrue(result.body().contains("BAD_REQUEST"));
            for (String text : List.of("marker",bearer,"jdbc:","Exception","SELECT ","finance.")) {
                assertFalse(result.body().contains(text));
            }
        }
        assertEquals(200,request(bearer,root+"/classes",null,null).statusCode());
    }

    @Test void rejectsAmbientPoolContextUntilRestored() throws Exception {
        String pid;
        try (var c=pool.getConnection()) {
            pid=scalar(c,"SELECT pg_backend_pid()");
            scalar(c,"SELECT set_config('app.request_school',?,false)",SCHOOL_B.toString());
        }
        try {
            assertThrows(IllegalStateException.class,() -> access.read(SUBJECT_A,SCHOOL_A,m -> m));
            probe("/readiness",503,"DOWN");
        } finally {
            try (var c=pool.getConnection(); var stmt=c.createStatement()) {
                stmt.execute("RESET app.request_school");
            }
        }
        assertScopeCleared(pid);
        probe("/readiness",200,"UP");
        assertEquals(200,me(token(),SCHOOL_A));
    }

    @Test void updatesOnceAndAppendsCorrelatedAudit() throws Exception {
        grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE);
        String url = path(SCHOOL_A)+"/settings";
        var read = request(token(),url,null,null);
        assertEquals(200,read.statusCode(),read.body());
        long version = json.readTree(read.body()).get("version").asLong();
        String change = "{\"displayName\":\"Synthetic Rename\",\"version\":"+version+"}";
        var updated = request(token(),url,null,change);
        assertEquals(200,updated.statusCode(),updated.body());
        assertEquals(version+1,json.readTree(updated.body()).get("version").asLong());
        assertEquals(409,request(token(),url,null,change).statusCode());
        UUID correlation = UUID.fromString(updated.headers().firstValue("X-Correlation-ID").orElseThrow());
        assertEquals(1,access.read(SUBJECT_A,SCHOOL_A,m -> jdbc.sql(
                "SELECT count(*) FROM finance.audit_logs WHERE correlation_id=? AND membership_id=?")
                .param(correlation).param(m.membershipId()).query(Integer.class).single()).intValue());
    }

    private String scalar(Connection c,String sql,Object... params) throws SQLException {
        try (var stmt = c.prepareStatement(sql)) {
            for (int i=0; i<params.length; i++) stmt.setObject(i+1,params[i]);
            try (var rows = stmt.executeQuery()) { assertTrue(rows.next()); return rows.getString(1); }
        }
    }
    private void bind(Connection c,UUID school) throws SQLException {
        scalar(c,"SELECT set_config('app.subject',?,true),set_config('app.request_school',?,true),"
                + "set_config('app.school_id',?,true)",(school.equals(SCHOOL_A) ? SUBJECT_A : SUBJECT_B).toString(),
                school.toString(),school.toString());
    }
    private void denied(String sql,String state) throws SQLException {
        try (var c = pool.getConnection()) {
            c.setAutoCommit(false);
            try {
                bind(c,SCHOOL_A);
                try (var stmt = c.createStatement()) {
                    var error = assertThrows(SQLException.class,() -> stmt.execute(sql));
                    assertEquals(state,error.getSQLState());
                }
            } finally { c.rollback(); }
        }
    }
    @Test void runtimeCannotSelectInsertUpdateDeleteOtherTenant() throws Exception {
        try (var c = pool.getConnection()) {
            c.setAutoCommit(false);
            try {
                bind(c,SCHOOL_A);
                assertEquals("0",scalar(c,"SELECT count(*) FROM finance.school_settings WHERE school_id=?",SCHOOL_B));
                try (var update = c.prepareStatement("UPDATE finance.school_settings SET version=version+1 WHERE school_id=?")) {
                    update.setObject(1,SCHOOL_B);
                    assertEquals(0,update.executeUpdate());
                }
            } finally { c.rollback(); }
        }
        denied("INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id) VALUES ('"
                +SCHOOL_B+"',gen_random_uuid(),'TEST',gen_random_uuid(),gen_random_uuid())","42501");
        denied("DELETE FROM finance.school_settings WHERE school_id='"+SCHOOL_B+"'","42501");
    }
    @Test void rejectsCrossSchoolCompositeForeignKey() throws Exception {
        UUID foreign = access.read(SUBJECT_B,SCHOOL_B,SchoolAccess.Membership::membershipId);
        denied("INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id) VALUES ('"
                +SCHOOL_A+"','"+foreign+"','TEST',gen_random_uuid(),gen_random_uuid())","42501");
        // V6 rejects the runtime row before FK evaluation. Check the independent FK as well.
        assertEquals("23503",assertThrows(SQLException.class,() -> LOCAL.admin("""
                INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id)
                VALUES (?,?,'TEST',gen_random_uuid(),gen_random_uuid())
                """,SCHOOL_A,foreign)).getSQLState());
    }
    @Test void missingContextDeniesReadsWritesAndIdentityEnumeration() throws Exception {
        try (var c = pool.getConnection()) {
            for (String sql : List.of("SELECT count(*) FROM finance.school_settings","SELECT count(id) FROM finance.schools",
                    "SELECT count(id) FROM finance.app_users","SELECT count(id) FROM finance.school_memberships")) {
                assertEquals("0",scalar(c,sql));
            }
            var failure = assertThrows(SQLException.class,() -> {
                try (var stmt=c.createStatement()) {
                    stmt.executeUpdate("INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id)"
                            +" VALUES ('"+SCHOOL_A+"',gen_random_uuid(),'TEST',gen_random_uuid(),gen_random_uuid())");
                }
            });
            assertEquals("42501",failure.getSQLState());
        }
    }
    @Test void reusedConnectionResetsOnCommitAndRollback() throws Exception {
        String pid;
        try (var c=pool.getConnection()) {
            pid=scalar(c,"SELECT pg_backend_pid()");
            c.setAutoCommit(false);
            bind(c,SCHOOL_A);
            assertEquals(SCHOOL_A.toString(),scalar(c,"SELECT school_id FROM finance.school_settings"));
            c.commit();
        }
        try (var c=pool.getConnection()) {
            assertEquals(pid,scalar(c,"SELECT pg_backend_pid()"));
            c.setAutoCommit(false);
            bind(c,SCHOOL_B);
            assertEquals(SCHOOL_B.toString(),scalar(c,"SELECT school_id FROM finance.school_settings"));
            c.rollback();
        }
        try (var c=pool.getConnection()) {
            assertEquals(pid,scalar(c,"SELECT pg_backend_pid()"));
            assertEquals("0",scalar(c,"SELECT count(*) FROM finance.school_settings"));
        }
    }
    @Test void enforcesReadOnlyAndRejectsNestedSchoolSwitch() {
        access.read(SUBJECT_A,SCHOOL_A,m -> {
            assertEquals("on",jdbc.sql("SHOW transaction_read_only").query(String.class).single());
            assertEquals(SCHOOL_A,jdbc.sql("SELECT school_id FROM finance.school_settings").query(UUID.class).single());
            assertThrows(IllegalStateException.class,() -> access.read(SUBJECT_B,SCHOOL_B,b -> b));
            return null;
        });
    }
    @Test void runtimeIsRestrictedAndAuditAppendOnly() throws Exception {
        try (var c=pool.getConnection()) {
            assertEquals("t",scalar(c,java.nio.file.Files.readString(java.nio.file.Path.of("src/main/resources/db/verify_runtime.sql"))));
        }
        for (String sql : List.of("SET ROLE finance_owner","SET ROLE finance_migrator","SET ROLE bootstrap_local",
                "CREATE TABLE finance.forbidden (id integer)","ALTER TABLE finance.school_settings DISABLE ROW LEVEL SECURITY",
                "TRUNCATE finance.audit_logs","UPDATE finance.audit_logs SET action='TEST'","DELETE FROM finance.audit_logs")) {
            denied(sql,"42501");
        }
    }
    @Test void migratesEmptyDatabaseAndValidatesSecondStartup() {
        assertEquals(6,LOCAL.initialMigrations);
        LOCAL.flyway.validate();
        assertEquals(0,LOCAL.flyway.migrate().migrationsExecuted);
        try (var second = new SpringApplicationBuilder(SchoolBillingApplication.class).profiles("test").run("--server.port=0",
                "--DB_URL="+LOCAL.db.getJdbcUrl(),"--DB_PASSWORD="+LOCAL.runtimePassword,"--AUTH_ISSUER="+LOCAL.issuer,
                "--AUTH_JWKS_URI="+LOCAL.issuer+"/keys","--AUTH_AUDIENCE=authenticated","--CORS_ORIGIN=http://localhost:5173")) {
            assertTrue(second.isActive());
        }
        LOCAL.flyway.validate();
    }
}
