package com.schoolbilling;

import com.schoolbilling.settings.SchoolSettings;
import com.schoolbilling.tenant.Permission;
import com.schoolbilling.tenant.SchoolAccess;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.*;

import static com.schoolbilling.LocalFoundation.*;
import static com.schoolbilling.tenant.Permission.*;
import static com.schoolbilling.tenant.SchoolAccess.Decision.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class AuthorizationIT {
    private static final LocalFoundation LOCAL = start();
    private static final UUID ISSUER = id(650), REVIEWER = id(651);
    private static final String ASSIGN = """
            INSERT INTO finance.school_memberships(id,school_id,user_id,role,status)
            VALUES (?,?,?,?,'ACTIVE')
            """;
    private static final String GRANT = """
            INSERT INTO finance.membership_permissions(school_id,membership_id,permission,granted_by)
            VALUES (?,?,?,?)
            """;
    private static final String REVOKE = """
            UPDATE finance.membership_permissions SET revoked_at=statement_timestamp()
            WHERE id=? AND revoked_at IS NULL
            """;
    private final UUID subject=UUID.randomUUID(), user=UUID.randomUUID(), member=UUID.randomUUID();

    @Autowired SchoolAccess access;
    @Autowired SchoolSettings settings;
    @Autowired DataSource pool;
    @Autowired JdbcClient jdbc;
    @Autowired JwtDecoder decoder;

    private static LocalFoundation start() {
        try { return new LocalFoundation(); }
        catch (Exception ex) { throw new ExceptionInInitializerError(ex); }
    }

    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("DB_URL",LOCAL.db::getJdbcUrl);
        r.add("DB_PASSWORD",() -> LOCAL.runtimePassword);
        r.add("AUTH_ISSUER",() -> LOCAL.issuer);
        r.add("AUTH_JWKS_URI",() -> LOCAL.issuer+"/keys");
        r.add("AUTH_AUDIENCE",() -> "authenticated");
        r.add("CORS_ORIGIN",() -> "http://localhost:5173");
    }

    @AfterAll static void stop() { LOCAL.close(); }

    private static void account(UUID user,UUID subject) throws SQLException {
        LOCAL.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",user,subject);
    }

    private static void link(UUID user,byte proof) throws SQLException {
        byte[] digest=new byte[32];
        digest[0]=proof;
        LOCAL.admin("""
                INSERT INTO finance.actor_identities(user_id,identity_hmac,assurance,verified_at,reviewed_by)
                VALUES (?,?,'TRUSTED_REGISTRATION',now(),?)
                """,user,digest,REVIEWER);
    }

    @BeforeAll static void operators() throws Exception {
        for (int i=0;i<2;i++) {
            account(id(550+i),id(560+i));
            LOCAL.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,'ONBOARD','ACTIVE')",
                    id(650+i),id(550+i));
        }
        link(id(550),(byte)1);
    }

    @BeforeEach void assignment() throws Exception {
        account(user,subject);
        link(user,(byte)2);
        LOCAL.admin(ASSIGN,member,SCHOOL_A,user,"ACCOUNTANT");
    }

    @AfterEach void retireTestGrants() throws Exception {
        administer(SCHOOL_A,ISSUER,"UPDATE finance.membership_permissions SET revoked_at=now() "
                + "WHERE membership_id=? AND revoked_at IS NULL",member);
    }

    private static int update(Connection connection,String sql,Object... values) throws SQLException {
        try (var statement=connection.prepareStatement(sql)) {
            for (int i=0;i<values.length;i++) statement.setObject(i+1,values[i]);
            return statement.executeUpdate();
        }
    }

    private static void bind(Connection c,UUID school,UUID operator) throws SQLException {
        try (var stmt=c.prepareStatement("SELECT set_config('app.school_id',?,true),set_config('app.operator_id',?,true)")) {
            stmt.setString(1,school.toString());
            stmt.setString(2,operator.toString());
            stmt.execute();
        }
    }

    private static int administer(UUID school,UUID operator,String sql,Object... params) throws SQLException {
        try (var c=LOCAL.bootstrap()) {
            c.setAutoCommit(false);
            bind(c,school,operator);
            int count=update(c,sql,params);
            c.commit();
            return count;
        }
    }

    private String one(String sql,Object... params) throws SQLException {
        try (var c=LOCAL.bootstrap();var stmt=c.prepareStatement(sql)) {
            for (int i=0;i<params.length;i++) stmt.setObject(i+1,params[i]);
            try (var result=stmt.executeQuery()) {
                assertTrue(result.next());
                String value=result.getString(1);
                assertFalse(result.next());
                return value;
            }
        }
    }

    private UUID grant(Permission permission) throws SQLException {
        assertEquals(1,administer(SCHOOL_A,ISSUER,GRANT,SCHOOL_A,member,permission.name(),ISSUER));
        return UUID.fromString(one("SELECT id FROM finance.membership_permissions WHERE membership_id=? "
                + "AND permission=? AND revoked_at IS NULL",member,permission.name()));
    }

    private static void rejects(String state,org.junit.jupiter.api.function.Executable operation) {
        assertEquals(state,assertThrows(SQLException.class,operation).getSQLState());
    }

    private SchoolAccess.Decision decision(Permission permission) {
        return access.readAsAccountant(subject,SCHOOL_A,actor -> actor.decide(permission));
    }

    @Test void exactCatalogAndFixedRoleDenyUnknownAndUnreleasedOperations() throws Exception {
        assertArrayEquals(new SchoolAccess.Role[]{SchoolAccess.Role.ACCOUNTANT},SchoolAccess.Role.values());
        var live=Set.of(ACADEMIC_CATALOG_READ,SETTINGS_READ,SETTINGS_UPDATE);
        assertEquals(live,Set.copyOf(Arrays.stream(Permission.values()).filter(p -> p.boundary()==Boundary.LIVE_LOOKUP).toList()));
        for (String invalid : List.of("","settings_read"," SETTINGS_READ","SUPER_ADMIN","*","APPROVE")) {
            assertTrue(Permission.find(invalid).isEmpty());
            rejects("23514",() -> administer(SCHOOL_A,ISSUER,GRANT,SCHOOL_A,member,invalid,ISSUER));
        }
        assertTrue(Permission.find(null).isEmpty());
        assertEquals(DENIED,decision(null));
        try (var c=LOCAL.bootstrap()) {
            c.setAutoCommit(false);
            bind(c,SCHOOL_A,ISSUER);
            for (var code : Permission.values()) {
                assertSame(code,Permission.find(code.name()).orElseThrow());
                if (live.contains(code)) continue;
                var save=c.setSavepoint();
                rejects("23514",() -> update(c,GRANT,SCHOOL_A,member,code.name(),ISSUER));
                c.rollback(save);
            }
            c.rollback();
        }
        access.readAsAccountant(subject,SCHOOL_A,actor -> {
            assertEquals(SchoolAccess.Role.ACCOUNTANT,actor.role());
            for (var code : Permission.values()) assertEquals(live.contains(code) ? DENIED : UNAVAILABLE,actor.decide(code));
            return null;
        });
    }

    @Test void compatibilityAndGrantNeverConferApprovalOrPosting() throws Exception {
        assertEquals(member,access.read(subject,SCHOOL_A,SchoolAccess.Membership::membershipId));
        assertEquals(DENIED,decision(SETTINGS_READ));
        grant(SETTINGS_READ);
        assertEquals(GRANTED,decision(SETTINGS_READ));
        assertEquals(DENIED,decision(SETTINGS_UPDATE));
        grant(SETTINGS_UPDATE);
        grant(ACADEMIC_CATALOG_READ);
        access.writeAsAccountant(subject,SCHOOL_A,actor -> {
            assertEquals(GRANTED,actor.decide(SETTINGS_UPDATE));
            assertEquals(GRANTED,actor.decide(ACADEMIC_CATALOG_READ));
            for (var operation : List.of(PERMISSION_ADMIN,APPROVAL_APPROVE,APPROVAL_REJECT,
                    FEE_REFUND_REQUEST,FEE_COLLECT,BANK_OBSERVATION_SUBMIT,SALARY_PAY,VENDOR_SETTLE))
                assertEquals(UNAVAILABLE,actor.decide(operation));
            return null;
        });
    }

    @Test void oneVerifiedSubjectKeepsGrantsAndAuditSeparateAcrossSchoolSwitches() throws Exception {
        UUID second=UUID.randomUUID(), correlation=UUID.randomUUID();
        LOCAL.admin(ASSIGN,second,SCHOOL_B,user,"ACCOUNTANT");
        grant(SETTINGS_READ);
        grant(SETTINGS_UPDATE);
        var token=decoder.decode(LOCAL.token(subject,c -> {}));
        assertEquals("aal2",token.getClaimAsString("aal"));
        UUID verified=UUID.fromString(token.getSubject());
        int backend=jdbc.sql("SELECT pg_backend_pid()").query(Integer.class).single();

        try (var principal = new VerifiedPrincipal(token)) {
            var before=settings.get(verified,SCHOOL_A);
            var after=settings.update(verified,SCHOOL_A,"Integration school",before.version(),correlation);
            assertEquals(before.version()+1,after.version());
            assertThrows(AccessDeniedException.class, () -> settings.get(verified,SCHOOL_B));
        }
        for (UUID school : List.of(SCHOOL_A,SCHOOL_B,SCHOOL_A)) {
            boolean first=SCHOOL_A.equals(school);
            access.readAsAccountant(verified,school,actor -> {
                assertEquals(user,actor.userId());
                assertEquals(first ? member : second,actor.membership().membershipId());
                assertEquals(backend,jdbc.sql("SELECT pg_backend_pid()").query(Integer.class).single());
                assertEquals(first ? GRANTED : DENIED,actor.decide(SETTINGS_READ));
                assertEquals(first ? GRANTED : DENIED,actor.decide(SETTINGS_UPDATE));
                assertEquals(school,jdbc.sql("SELECT school_id FROM finance.school_settings").query(UUID.class).single());
                // Deliberately omit the school filter to check the database boundary.
                assertEquals(first ? List.of(member) : List.of(),jdbc.sql(
                        "SELECT membership_id FROM finance.audit_logs WHERE correlation_id=?")
                        .param(correlation).query(UUID.class).list());
                return null;
            });
            assertTrue(jdbc.sql("""
                    SELECT pg_backend_pid()=? AND nullif(current_setting('app.school_id',true),'') IS NULL
                        AND nullif(current_setting('app.request_school',true),'') IS NULL
                        AND nullif(current_setting('app.subject',true),'') IS NULL
                        AND NOT EXISTS (SELECT permission FROM finance.membership_permissions)
                        AND NOT EXISTS (SELECT membership_id FROM finance.audit_logs)
                    """).param(backend).query(Boolean.class).single());
        }
    }

    @Test void accountAliasesAndUnverifiedOperatorsCannotSelfAssign() throws Exception {
        UUID self=UUID.randomUUID();
        LOCAL.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,'ONBOARD','ACTIVE')",
                self,user);
        for (UUID actor : List.of(self,REVIEWER)) {
            rejects("42501",() -> administer(SCHOOL_A,actor,GRANT,SCHOOL_A,member,"SETTINGS_READ",actor));
        }
        UUID alias=UUID.randomUUID(), operator=UUID.randomUUID();
        account(alias,UUID.randomUUID());
        link(alias,(byte)2);
        LOCAL.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,'ONBOARD','ACTIVE')",
                operator,alias);
        rejects("42501",() -> administer(SCHOOL_A,operator,GRANT,SCHOOL_A,member,"SETTINGS_READ",operator));
        rejects("23514",() -> administer(SCHOOL_A,ISSUER,GRANT,SCHOOL_A,member,"SETTINGS_READ",self));
        rejects("42501",() -> LOCAL.admin(GRANT,SCHOOL_A,member,"SETTINGS_READ",ISSUER));
        assertEquals(DENIED,decision(SETTINGS_READ));
    }

    @Test void roleAndPermissionCannotCrossSchoolsOrMembers() throws Exception {
        rejects("23505",() -> LOCAL.admin(ASSIGN,UUID.randomUUID(),SCHOOL_A,user,"ACCOUNTANT"));
        rejects("23514",() -> LOCAL.admin(ASSIGN,UUID.randomUUID(),SCHOOL_B,user,"SUPER_ADMIN"));
        rejects("23514",() -> LOCAL.admin("UPDATE finance.school_memberships SET role='CORRESPONDENT' WHERE id=?",member));
        rejects("42501",() -> administer(SCHOOL_A,ISSUER,GRANT,SCHOOL_B,member,"SETTINGS_READ",ISSUER));
        rejects("42501",() -> administer(SCHOOL_B,ISSUER,GRANT,SCHOOL_B,member,"SETTINGS_READ",ISSUER));
        assertThrows(AccessDeniedException.class,() -> access.readAsAccountant(subject,SCHOOL_B,a -> a.decide(SETTINGS_READ)));
        LOCAL.admin(ASSIGN,UUID.randomUUID(),SCHOOL_B,user,"ACCOUNTANT");
        grant(SETTINGS_READ);
        assertEquals(DENIED,access.readAsAccountant(subject,SCHOOL_B,a -> a.decide(SETTINGS_READ)));
        for (var selection : List.of(SCHOOL_A,SCHOOL_B)) {
            access.readAsAccountant(subject,selection,a -> {
                assertEquals(selection.equals(SCHOOL_A) ? 1 : 0,
                        jdbc.sql("SELECT count(permission) FROM finance.membership_permissions").query(Integer.class).single());
                return null;
            });
        }
        access.readAsAccountant(SUBJECT_A,SCHOOL_A,a -> {
            assertEquals(0,jdbc.sql("SELECT count(permission) FROM finance.membership_permissions").query(Integer.class).single());
            return null;
        });
    }

    @Test void revocationRechecksLiveDataAndRetainsEvidence() throws Exception {
        UUID grant=grant(SETTINGS_READ);
        String jwt=LOCAL.token(subject,c -> c.claim("role","SUPER_ADMIN").claim("permissions",List.of("SETTINGS_READ","APPROVAL_APPROVE")));
        UUID verified=UUID.fromString(decoder.decode(jwt).getSubject());
        var stale=access.readAsAccountant(verified,SCHOOL_A,a -> {
            assertEquals(GRANTED,a.decide(SETTINGS_READ));
            try { assertEquals(1,administer(SCHOOL_A,ISSUER,REVOKE,grant)); }
            catch (SQLException error) { throw new IllegalStateException(error); }
            assertEquals(DENIED,a.decide(SETTINGS_READ));
            return a;
        });
        assertEquals(0,administer(SCHOOL_A,ISSUER,REVOKE,grant));
        assertEquals(DENIED,access.readAsAccountant(UUID.fromString(decoder.decode(jwt).getSubject()),SCHOOL_A,
                a -> a.decide(SETTINGS_READ)));
        assertEquals("1",one("""
                SELECT count(*) FROM finance.membership_events g JOIN finance.membership_events r
                    ON g.school_id=r.school_id AND g.membership_id=r.membership_id AND g.after_digest=r.before_digest
                WHERE g.membership_id=? AND g.change_code='PERMISSION_GRANTED' AND r.change_code='PERMISSION_REVOKED'
                  AND g.by_operator_id=? AND r.by_operator_id=?
                """,member,ISSUER,ISSUER));
        rejects("23514",() -> administer(SCHOOL_A,ISSUER,"DELETE FROM finance.membership_permissions WHERE id=?",grant));
        rejects("23514",() -> administer(SCHOOL_A,ISSUER,"UPDATE finance.membership_permissions SET revoked_at=NULL WHERE id=?",grant));
        rejects("23514",() -> LOCAL.admin("DELETE FROM finance.school_memberships WHERE id=?",member));
        assertNotEquals(grant,grant(SETTINGS_READ));
        assertEquals(DENIED,access.readAsAccountant(subject,SCHOOL_A,a -> stale.decide(SETTINGS_READ)));
        assertEquals(GRANTED,decision(SETTINGS_READ));
    }

    @Test void suspensionsBlockReuseUntilOldGrantsAreRetired() throws Exception {
        for (String table : List.of("school_memberships","app_users","schools")) {
            UUID target=table.equals("school_memberships") ? member : table.equals("schools") ? SCHOOL_A : user;
            UUID grant=grant(SETTINGS_READ);
            String sql="UPDATE finance."+table+" SET status=? WHERE id=?";
            LOCAL.admin(sql,"INACTIVE",target);
            assertThrows(AccessDeniedException.class,() -> decision(SETTINGS_READ));
            rejects("42501",() -> grant(SETTINGS_UPDATE));
            rejects("23514",() -> LOCAL.admin(sql,"ACTIVE",target));
            assertEquals(1,administer(SCHOOL_A,ISSUER,REVOKE,grant));
            LOCAL.admin(sql,"ACTIVE",target);
            assertEquals(DENIED,decision(SETTINGS_READ));
        }
    }

    @Test void restrictedSqlAndPooledSessionsDenyUnscopedAccess() throws Exception {
        grant(SETTINGS_READ);
        assertEquals(GRANTED,decision(SETTINGS_READ));
        try (var c=pool.getConnection(); var sql=c.createStatement()) {
            try (var rows=sql.executeQuery("SELECT count(permission) FROM finance.membership_permissions")) {
                assertTrue(rows.next());
                assertEquals(0,rows.getInt(1));
            }
            for (String invalid : List.of("SELECT granted_by FROM finance.membership_permissions",
                    "INSERT INTO finance.membership_permissions DEFAULT VALUES",
                    "UPDATE finance.membership_permissions SET revoked_at=now()",
                    "DELETE FROM finance.membership_permissions", "TRUNCATE finance.membership_permissions",
                    "ALTER TABLE finance.membership_permissions DISABLE ROW LEVEL SECURITY",
                    "UPDATE finance.school_memberships SET role='ACCOUNTANT'",
                    "INSERT INTO finance.platform_operators DEFAULT VALUES", "SET ROLE finance_owner")) {
                rejects("42501",() -> sql.execute(invalid));
            }
        }
    }

    private static List<Integer> race(Callable<Integer> operation) throws Exception {
        var start=new CyclicBarrier(2);
        try (var workers=Executors.newFixedThreadPool(2)) {
            Callable<Integer> task=() -> {
                start.await(10,TimeUnit.SECONDS);
                try { return operation.call(); }
                catch (SQLException conflict) {
                    assertEquals("23505",conflict.getSQLState());
                    return -1;
                }
            };
            var a=workers.submit(task);
            var b=workers.submit(task);
            return List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS)).stream().sorted().toList();
        }
    }

    @Test void rolledBackPermissionAndLifecycleEventDisappearTogether() throws Exception {
        try (var c=LOCAL.bootstrap()) {
            c.setAutoCommit(false);
            bind(c,SCHOOL_A,ISSUER);
            assertEquals(1,update(c,GRANT,SCHOOL_A,member,"SETTINGS_READ",ISSUER));
            try (var query=c.prepareStatement("SELECT count(*) FROM finance.membership_events WHERE membership_id=?")) {
                query.setObject(1,member);
                try (var rows=query.executeQuery()) {
                    assertTrue(rows.next());
                    assertEquals(1,rows.getInt(1));
                }
            }
            c.rollback();
        }
        assertEquals("0",one("SELECT count(*) FROM finance.membership_events WHERE membership_id=?",member));
        assertEquals("0",one("SELECT count(*) FROM finance.membership_permissions WHERE membership_id=?",member));
        assertEquals(DENIED,decision(SETTINGS_READ));
    }

    @Test void concurrentAssignmentsAndPermissionChangesHaveSingleWinners() throws Exception {
        assertEquals(List.of(-1,1),race(() -> {
            LOCAL.admin(ASSIGN,UUID.randomUUID(),SCHOOL_B,user,"ACCOUNTANT");
            return 1;
        }));
        assertEquals(List.of(-1,1),race(() -> administer(SCHOOL_A,ISSUER,GRANT,SCHOOL_A,member,
                SETTINGS_READ.name(),ISSUER)));
        UUID grant=UUID.fromString(one("SELECT id FROM finance.membership_permissions WHERE membership_id=?",member));
        assertEquals(List.of(0,1),race(() -> administer(SCHOOL_A,ISSUER,REVOKE,grant)));
        assertEquals("2",one("SELECT count(*) FROM finance.membership_events WHERE membership_id=?",member));
        assertEquals(DENIED,decision(SETTINGS_READ));
    }
}
