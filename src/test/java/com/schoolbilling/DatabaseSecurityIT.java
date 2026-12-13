package com.schoolbilling;

import com.schoolbilling.tenant.Permission;
import com.schoolbilling.tenant.SchoolAccess;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.test.context.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import static com.schoolbilling.LocalFoundation.*;
import static com.schoolbilling.tenant.SchoolAccess.Decision.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties="spring.datasource.hikari.maximum-pool-size=2")
@ActiveProfiles("test")
class DatabaseSecurityIT {
    private static final LocalFoundation LOCAL = start();
    private static final String AUDIT = """
            INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id)
            VALUES (?,?,'SETTINGS_UPDATED',gen_random_uuid(),?)
            """;
    private static final String SCOPE = """
            SELECT set_config('app.subject',?,true), set_config('app.request_school',?,true),
                   set_config('app.school_id',?,true)
            """;
    private static final String VISIBLE = "SELECT school_id FROM finance.school_settings";
    @Autowired SchoolAccess access;
    @Autowired DataSource pool;
    @Autowired JdbcClient jdbc;
    @Autowired PlatformTransactionManager manager;

    private static LocalFoundation start() {
        try { return new LocalFoundation(); }
        catch (Exception ex) { throw new ExceptionInInitializerError(ex); }
    }

    @AfterAll static void stop() { LOCAL.close(); }

    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("DB_URL",LOCAL.db::getJdbcUrl);
        r.add("DB_PASSWORD",() -> LOCAL.runtimePassword);
        r.add("AUTH_ISSUER",() -> LOCAL.issuer);
        r.add("AUTH_JWKS_URI",() -> LOCAL.issuer+"/keys");
        r.add("AUTH_AUDIENCE",() -> "authenticated");
        r.add("CORS_ORIGIN",() -> "http://localhost:5173");
    }

    private static void scope(Connection c,String subject,String selection,String school) throws SQLException {
        try (var stmt=c.prepareStatement(SCOPE)) {
            stmt.setString(1,subject);
            stmt.setString(2,selection);
            stmt.setString(3,school);
            stmt.execute();
        }
    }

    @Test void missingMalformedOrInconsistentScopeCannotReadBusinessRows() throws Exception {
        String a=SCHOOL_A.toString(), b=SCHOOL_B.toString(), subject=SUBJECT_A.toString();
        try (var c=pool.getConnection(); var sql=c.createStatement()) {
            c.setAutoCommit(false);
            for (var keys : List.of(List.of("","",a), List.of(subject,"",a), List.of("",a,a),
                    List.of(subject,a,""),List.of(subject,b,b),List.of(subject,a,b))) {
                scope(c,keys.get(0),keys.get(1),keys.get(2));
                try (var rows=sql.executeQuery(VISIBLE)) { assertFalse(rows.next()); }
                assertEquals(0,sql.executeUpdate("UPDATE finance.school_settings SET version=version+1"));
                c.rollback();
            }
            for (int index=0;index<3;index++) {
                String[] keys={subject,a,a};
                keys[index]="invalid";
                scope(c,keys[0],keys[1],keys[2]);
                assertEquals("22P02",assertThrows(SQLException.class,() -> sql.executeQuery(VISIBLE)).getSQLState());
                c.rollback();
            }
        }
    }

    @Test void runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects() throws Exception {
        try (var c=pool.getConnection(); var sql=c.createStatement()) {
            c.setAutoCommit(false);
            for (String statement : List.of("UPDATE finance.school_settings SET school_id=gen_random_uuid()",
                    "CREATE ROLE forbidden", "CREATE SCHEMA forbidden", "CREATE TEMP TABLE forbidden (id int)",
                    "CREATE TABLE public.forbidden (id int)", "DROP TABLE finance.sections",
                    "ALTER TABLE finance.school_memberships DISABLE TRIGGER school_memberships_history",
                    "CREATE TRIGGER forbidden BEFORE UPDATE ON finance.classes FOR EACH ROW "
                            + "EXECUTE FUNCTION finance.guard_identity_history()",
                    "ALTER FUNCTION finance.guard_permission_change() RESET ALL",
                    "GRANT finance_owner TO finance_runtime", "SET ROLE finance_migrator",
                    "SELECT action FROM finance.audit_logs", "SELECT id FROM finance.financial_years",
                    "SELECT finance.guard_identity_history()", "SELECT finance.record_permission_event()",
                    "SELECT finance.guard_permission_reactivation()", "SELECT finance.guard_permission_change()")) {
                scope(c,SUBJECT_A.toString(),SCHOOL_A.toString(),SCHOOL_A.toString());
                try {
                    var error=assertThrows(SQLException.class,() -> sql.execute(statement),statement);
                    assertEquals("42501",error.getSQLState(),statement);
                } finally { c.rollback(); }
            }
        }
    }

    @Test void migratorAssumesOnlyNonLoginOwnerAndForcedPoliciesStillApply() throws Exception {
        try (var c=DriverManager.getConnection(LOCAL.db.getJdbcUrl(),"finance_migrator",LOCAL.migrationPassword);
             var sql=c.createStatement()) {
            try (var rows=sql.executeQuery("""
                    SELECT session_user='finance_migrator' AND current_user='finance_owner'
                       AND has_schema_privilege('finance','CREATE') AND has_schema_privilege('finance_history','CREATE')
                       AND NOT EXISTS (SELECT FROM finance.school_settings)
                       AND NOT EXISTS (SELECT FROM finance.app_users)
                    """)) {
                assertTrue(rows.next());
                assertTrue(rows.getBoolean(1));
            }
            // RESET ROLE restores the configured login default (finance_owner).
            sql.execute("SET ROLE NONE");
            assertEquals("42501",assertThrows(SQLException.class,
                    () -> sql.execute("SET ROLE finance_runtime")).getSQLState());
            try (var rows=sql.executeQuery("""
                    SELECT current_user='finance_migrator' AND NOT has_schema_privilege('finance','CREATE')
                       AND NOT has_schema_privilege('finance_history','CREATE')
                       AND NOT has_database_privilege(current_database(),'CREATE,TEMPORARY')
                    """)) {
                assertTrue(rows.next());
                assertTrue(rows.getBoolean(1));
            }
        }
    }

    @Test void duplicateCatalogNamesStayWithinEachVerifiedSchool() {
        for (UUID school : List.of(SCHOOL_A,SCHOOL_B)) {
            UUID subject=school.equals(SCHOOL_A) ? SUBJECT_A : SUBJECT_B;
            access.read(subject,school,member -> {
                assertEquals("finance_runtime",jdbc.sql("SELECT current_user").query(String.class).single());
                assertEquals(school,jdbc.sql("SELECT id FROM finance.schools").query(UUID.class).single());
                assertEquals(subject,jdbc.sql("SELECT auth_subject FROM finance.app_users").query(UUID.class).single());
                assertEquals(member.membershipId(),jdbc.sql("SELECT id FROM finance.school_memberships").query(UUID.class).single());
                for (String query : List.of(VISIBLE, "SELECT school_id FROM finance.classes WHERE name='Class 1'",
                        "SELECT school_id FROM finance.sections WHERE name='Section A'",
                        "SELECT school_id FROM finance.academic_years WHERE name='2026-27'")) {
                    assertEquals(List.of(school),jdbc.sql(query).query(UUID.class).list());
                }
                return null;
            });
        }
    }

    @Test void auditCorrelationIsPrivateToItsActiveMembershipAndRollsBack() throws Exception {
        UUID other=UUID.randomUUID(), user=UUID.randomUUID(), subject=UUID.randomUUID(), correlation=UUID.randomUUID();
        LOCAL.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",user,subject);
        LOCAL.admin("INSERT INTO finance.school_memberships(id,school_id,user_id,role,status) VALUES (?,?,?,'ACCOUNTANT','ACTIVE')",
                other,SCHOOL_A,user);
        var own=access.write(SUBJECT_A,SCHOOL_A,m -> {
            assertEquals(1,jdbc.sql(AUDIT).params(SCHOOL_A,m.membershipId(),correlation).update());
            return m.membershipId();
        });
        assertEquals(List.of(own),auditMembers(SUBJECT_A,correlation));
        assertTrue(auditMembers(subject,correlation).isEmpty());
        var denial=assertThrows(DataAccessException.class,() -> access.write(SUBJECT_A,SCHOOL_A,m ->
                jdbc.sql(AUDIT).params(SCHOOL_A,other,correlation).update()));
        assertEquals("42501",assertInstanceOf(SQLException.class,denial.getMostSpecificCause()).getSQLState());
        UUID rolledBack=UUID.randomUUID();
        assertThrows(IllegalArgumentException.class,() -> access.write(SUBJECT_A,SCHOOL_A,m -> {
            assertEquals(1,jdbc.sql(AUDIT).params(SCHOOL_A,own,rolledBack).update());
            throw new IllegalArgumentException("roll back fixture");
        }));
        assertTrue(auditMembers(SUBJECT_A,rolledBack).isEmpty());
    }

    private List<UUID> auditMembers(UUID subject,UUID correlation) {
        return access.read(subject,SCHOOL_A,m -> jdbc.sql("SELECT membership_id FROM finance.audit_logs WHERE correlation_id=?")
                .param(correlation).query(UUID.class).list());
    }

    @Test void nextStatementRechecksAccountSchoolAndMembershipAfterSuspension() {
        for (String table : List.of("app_users","schools","school_memberships")) {
            access.write(SUBJECT_A,SCHOOL_A,m -> {
                assertEquals(SCHOOL_A,jdbc.sql(VISIBLE).query(UUID.class).single());
                UUID key=table.equals("app_users") ? id(201) : table.equals("schools") ? SCHOOL_A : m.membershipId();
                String change="UPDATE finance."+table+" SET status=? WHERE id=?";
                try {
                    LOCAL.admin(change,"INACTIVE",key);
                    try {
                        assertTrue(jdbc.sql(VISIBLE).query(UUID.class).list().isEmpty());
                        assertEquals(0,jdbc.sql("UPDATE finance.school_settings SET version=version+1").update());
                    } finally { LOCAL.admin(change,"ACTIVE",key); }
                } catch (SQLException ex) { throw new IllegalStateException(ex); }
                assertEquals(SCHOOL_A,jdbc.sql(VISIBLE).query(UUID.class).single());
                return null;
            });
        }
    }

    private int backend() { return jdbc.sql("SELECT pg_backend_pid()").query(Integer.class).single(); }

    private int concurrentSchool(UUID subject,UUID school,CyclicBarrier barrier) {
        return access.read(subject,school,m -> {
            int pid=backend();
            try { barrier.await(10,TimeUnit.SECONDS); }
            catch (Exception e) { throw new IllegalStateException(e); }
            assertEquals(school,jdbc.sql(VISIBLE).query(UUID.class).single());
            assertEquals(pid,backend());
            return pid;
        });
    }

    @Test void simultaneousSchoolsUseSeparatePhysicalConnections() throws Exception {
        var barrier=new CyclicBarrier(2);
        try (var workers=Executors.newFixedThreadPool(2)) {
            var a=workers.submit(() -> concurrentSchool(SUBJECT_A,SCHOOL_A,barrier));
            var b=workers.submit(() -> concurrentSchool(SUBJECT_B,SCHOOL_B,barrier));
            assertNotEquals(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));
        }
        assertTrue(jdbc.sql(VISIBLE).query(UUID.class).list().isEmpty());
    }

    @Test void suspendedOrAsyncCallbacksLackAuthorityAndSavepointsKeepOuterSchool() {
        var nested=new TransactionTemplate(manager);
        nested.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        var expired=access.writeAsAccountant(SUBJECT_A,SCHOOL_A,actor -> {
            int outer=backend();
            // An unavailable operation distinguishes a live actor from a rejected callback.
            assertEquals(UNAVAILABLE,actor.decide(Permission.FEE_COLLECT));
            nested.executeWithoutResult(status -> {
                assertNotEquals(outer,backend());
                assertTrue(jdbc.sql(VISIBLE).query(UUID.class).list().isEmpty());
                assertEquals(DENIED,actor.decide(Permission.FEE_COLLECT));
                assertThrows(IllegalStateException.class,() -> access.read(SUBJECT_B,SCHOOL_B,m -> m));
            });
            try (var worker=Executors.newSingleThreadExecutor()) {
                var outcome=worker.submit(() -> nested.execute(status -> {
                    assertTrue(jdbc.sql(VISIBLE).query(UUID.class).list().isEmpty());
                    return actor.decide(Permission.FEE_COLLECT);
                }));
                assertEquals(DENIED,outcome.get(10,TimeUnit.SECONDS));
            } catch (Exception ex) { throw new IllegalStateException(ex); }
            long version=jdbc.sql("SELECT version FROM finance.school_settings").query(Long.class).single();
            Connection c=DataSourceUtils.getConnection(pool);
            try {
                var savepoint=c.setSavepoint();
                assertEquals(1,jdbc.sql("UPDATE finance.school_settings SET version=version+1").update());
                c.rollback(savepoint);
                c.releaseSavepoint(savepoint);
            } catch (SQLException ex) { throw new IllegalStateException(ex); }
            finally { DataSourceUtils.releaseConnection(c,pool); }
            assertEquals(version,jdbc.sql("SELECT version FROM finance.school_settings").query(Long.class).single());
            assertEquals(outer,backend());
            assertEquals(SCHOOL_A,jdbc.sql(VISIBLE).query(UUID.class).single());
            assertEquals(UNAVAILABLE,actor.decide(Permission.FEE_COLLECT));
            return actor;
        });
        assertEquals(DENIED,expired.decide(Permission.FEE_COLLECT));
    }
}
