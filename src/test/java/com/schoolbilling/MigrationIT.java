package com.schoolbilling;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import static org.junit.jupiter.api.Assertions.*;

class MigrationIT {
    private static final String HISTORY = "finance_history.flyway_schema_history";
    private static LocalFoundation local;
    private static String contract;
    @TempDir Path temp;

    @BeforeAll static void start() throws Exception {
        contract = Files.readString(Path.of("src/main/resources/db/verify_runtime.sql"));
        local = new LocalFoundation();
        assertTrue(attested(local));
    }

    @AfterAll static void close() {
        if (local != null) local.close();
    }

    private static String scalar(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var rows = statement.executeQuery(sql)) {
            assertTrue(rows.next());
            String value = rows.getString(1);
            assertFalse(rows.next());
            return value;
        }
    }

    private static boolean attested(LocalFoundation fixture) throws SQLException {
        try (var connection = DriverManager.getConnection(fixture.db.getJdbcUrl(),
                "finance_runtime", fixture.runtimePassword)) {
            return "t".equals(scalar(connection, contract));
        }
    }

    // PostgreSQL catalog DDL is transactional. Roll each controlled mutation back even on assertion failure.
    private static void rejects(String... mutations) throws SQLException {
        try (var admin = local.bootstrap(); var command = admin.createStatement()) {
            admin.setAutoCommit(false);
            for (String mutation : mutations) {
                try {
                    command.execute(mutation);
                    command.execute("SET LOCAL SESSION AUTHORIZATION finance_runtime");
                    assertEquals("f", scalar(admin, contract), mutation);
                } finally {
                    admin.rollback();
                }
            }
        }
        assertTrue(attested(local));
    }

    @Test void rejectsMissingUnexpectedAndMisidentifiedHistory() throws Exception {
        rejects("DELETE FROM " + HISTORY + " WHERE version='2'",
                "UPDATE " + HISTORY + " SET script='wrong.sql' WHERE version='1'",
                "UPDATE " + HISTORY + " SET checksum=NULL WHERE version='2'",
                "UPDATE " + HISTORY + " SET success=false WHERE version='3'",
                "UPDATE " + HISTORY + " SET installed_rank=9 WHERE version='1'",
                "UPDATE " + HISTORY + " SET version='7' WHERE version='6'",
                "INSERT INTO " + HISTORY + " SELECT 7,NULL,'unregistered','SQL','R__unknown.sql',1,"
                        + "current_user,now(),0,true");
    }

    @Test void rejectsTableColumnAndIndexDrift() throws Exception {
        rejects("DROP TABLE finance.sections", "CREATE TABLE finance.unknown(id uuid)",
                "ALTER TABLE finance.classes DROP COLUMN display_order",
                "ALTER TABLE finance.classes ALTER COLUMN display_order DROP NOT NULL",
                "ALTER TABLE finance.classes ALTER COLUMN display_order SET DEFAULT 7",
                "ALTER TABLE finance.classes ALTER COLUMN name TYPE varchar(150)",
                "DROP INDEX finance.audit_time_idx",
                "CREATE INDEX unauthorized_idx ON finance.schools(name)",
                "CREATE SEQUENCE finance.unapproved",
                "CREATE VIEW finance.extra AS SELECT 1 AS value");
    }

    @Test void rejectsMissingUnvalidatedOrSingleColumnTenantKeys() throws Exception {
        String drop = "ALTER TABLE finance.sections DROP CONSTRAINT sections_school_id_class_id_fkey";
        String add = "; ALTER TABLE finance.sections ADD CONSTRAINT sections_school_id_class_id_fkey ";
        rejects(drop, drop + add + "FOREIGN KEY (class_id) REFERENCES finance.classes(id)",
                drop + add + "FOREIGN KEY (school_id,class_id) REFERENCES finance.classes(school_id,id) NOT VALID",
                "ALTER TABLE finance.sections DROP CONSTRAINT sections_school_id_fkey",
                "ALTER TABLE finance.classes DISABLE TRIGGER ALL",
                "ALTER TABLE finance.academic_years DROP CONSTRAINT academic_years_check");
    }

    @Test void rejectsPolicyDefinitionAndForceDrift() throws Exception {
        rejects("DROP POLICY current_school ON finance.classes",
                "ALTER POLICY current_school ON finance.classes USING (true)",
                "ALTER POLICY current_school ON finance.classes WITH CHECK (true)",
                "ALTER POLICY current_school ON finance.classes TO PUBLIC",
                "CREATE POLICY additional ON finance.classes USING (false)",
                "ALTER TABLE finance.classes DISABLE ROW LEVEL SECURITY",
                "ALTER TABLE finance.classes NO FORCE ROW LEVEL SECURITY");
    }

    @Test void rejectsPrivilegesOwnershipAndRoutineDrift() throws Exception {
        rejects("GRANT UPDATE(name) ON finance.classes TO finance_runtime",
                "GRANT SELECT ON finance.financial_years TO PUBLIC",
                "REVOKE INSERT(action) ON finance.audit_logs FROM finance_runtime",
                "GRANT USAGE ON SCHEMA finance_history TO finance_runtime",
                "ALTER TABLE finance.classes OWNER TO bootstrap_local",
                "ALTER SCHEMA finance OWNER TO bootstrap_local",
                "ALTER VIEW finance.applied_migrations OWNER TO bootstrap_local",
                "CREATE OR REPLACE VIEW finance.applied_migrations AS SELECT version,checksum,success,"
                        + "installed_rank,script,type,description FROM " + HISTORY + " WHERE success",
                "CREATE FUNCTION finance_history.unapproved() RETURNS int LANGUAGE SQL SECURITY DEFINER AS 'SELECT 1'",
                "ALTER DEFAULT PRIVILEGES FOR ROLE finance_owner GRANT EXECUTE ON FUNCTIONS TO PUBLIC");
    }

    private static String snapshot(Connection c) throws SQLException {
        StringBuilder state = new StringBuilder();
        for (String table : List.of("schools", "app_users", "school_memberships", "school_settings",
                "academic_years", "financial_years", "classes", "sections", "audit_logs")) {
            String rows = scalar(c, "SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM finance." + table + " t");
            assertNotNull(rows, table);
            state.append(rows);
        }
        return state.toString();
    }

    private static void assertSqlState(String expected, FlywayException error) {
        Throwable cause = error;
        while (cause.getCause() != null) cause = cause.getCause();
        assertEquals(expected, assertInstanceOf(SQLException.class, cause).getSQLState());
    }

    private static String withHistoricalAudit(Connection admin) throws SQLException {
        try (var command = admin.createStatement()) {
            assertEquals(2, command.executeUpdate("INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id) "
                    + "SELECT school_id,id,'UPGRADE_FIXTURE',school_id,gen_random_uuid() FROM finance.school_memberships"));
        }
        return snapshot(admin);
    }

    @Test void upgradesPopulatedV1ThroughBothViews() throws Exception {
        try (var prior = new LocalFoundation("1"); var admin = prior.bootstrap()) {
            assertEquals(1, prior.initialMigrations);
            String original = withHistoricalAudit(admin);
            var runner = prior.migrations().load();
            assertEquals(5, runner.migrate().migrationsExecuted);
            runner.validate();
            assertTrue(attested(prior));
            assertEquals(original, snapshot(admin));
        }
    }

    @Test void rejectsIdentityPolicyPrivilegeAndTriggerDrift() throws Exception {
        rejects("DROP POLICY membership_events_deny_runtime ON finance.membership_events",
                "ALTER TABLE finance.platform_operators NO FORCE ROW LEVEL SECURITY",
                "GRANT SELECT(identity_hmac) ON finance.actor_identities TO finance_runtime",
                "GRANT UPDATE ON finance.management_contacts TO finance_runtime",
                "ALTER FUNCTION finance.guard_identity_history() SECURITY DEFINER",
                "GRANT EXECUTE ON FUNCTION finance.guard_identity_history() TO PUBLIC",
                "ALTER TABLE finance.actor_identities DISABLE TRIGGER actor_identities_history",
                "DROP INDEX finance.management_contacts_current_correspondent_uk",
                "ALTER TABLE finance.membership_events DROP CONSTRAINT membership_events_school_membership_fk",
                "UPDATE " + HISTORY + " SET checksum=0 WHERE version='4'");
    }

    @Test void populatedV3RollsBackFailedIdentityUpgradeAndRetainsAttribution() throws Exception {
        try (var prior = new LocalFoundation("3"); var admin = prior.bootstrap();
             var command = admin.createStatement()) {
            assertEquals(3, prior.initialMigrations);
            String original = withHistoricalAudit(admin);
            assertFalse(attested(prior));
            assertStartupRejected(prior);
            // Force failure after the four CREATE TABLE statements, using the real unedited V4.
            command.execute("CREATE FUNCTION finance.guard_identity_history() RETURNS trigger "
                    + "LANGUAGE plpgsql AS 'BEGIN RETURN NEW; END'");
            var runner = prior.migrations().load();
            assertSqlState("42723", assertThrows(FlywayException.class, runner::migrate));
            for (String table : List.of("actor_identities","platform_operators","membership_events","management_contacts")) {
                assertNull(scalar(admin,"SELECT to_regclass('finance." + table + "')"));
            }
            assertEquals("3",scalar(admin,"SELECT count(*) FROM " + HISTORY));
            assertEquals(original,snapshot(admin));
            command.execute("DROP FUNCTION finance.guard_identity_history()");
            assertEquals(3, runner.migrate().migrationsExecuted);
            runner.validate();
            assertEquals(0, runner.migrate().migrationsExecuted);
            assertEquals("0",scalar(admin,"SELECT count(*) FROM finance.actor_identities"));
            assertEquals("0",scalar(admin,"SELECT count(*) FROM finance.management_contacts"));
            assertEquals(original,snapshot(admin));
            assertTrue(attested(prior));
            command.execute("DROP POLICY actor_identities_deny_runtime ON finance.actor_identities");
            assertStartupRejected(prior);
        }
    }

    private static String identitySnapshot(Connection admin) throws SQLException {
        StringBuilder state=new StringBuilder(snapshot(admin));
        for (var table : List.of("platform_operators","actor_identities","membership_events","management_contacts")) {
            String rows=scalar(admin,"SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM finance."+table+" t");
            assertNotNull(rows,table);
            state.append(rows);
        }
        return state.toString();
    }

    @Test void upgradesPopulatedV4WithoutImplicitPermissionsAfterRollback() throws Exception {
        try (var prior=new LocalFoundation("4"); var admin=prior.bootstrap(); var sql=admin.createStatement()) {
            assertEquals(4,prior.initialMigrations);
            prior.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",
                    LocalFoundation.id(501),LocalFoundation.id(502));
            prior.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,'ONBOARD','ACTIVE')",
                    LocalFoundation.id(601),LocalFoundation.id(501));
            prior.admin("INSERT INTO finance.actor_identities(user_id,identity_hmac,assurance,verified_at,reviewed_by) "
                    + "VALUES (?,?,'TRUSTED_REGISTRATION',now(),?)",LocalFoundation.id(201),new byte[32],LocalFoundation.id(601));
            prior.admin("INSERT INTO finance.management_contacts(school_id,person_key,kind,version_no,identity_hmac,status) "
                    + "VALUES (?,gen_random_uuid(),'PRINCIPAL',1,?,'PENDING')",LocalFoundation.SCHOOL_A,new byte[32]);
            prior.admin("INSERT INTO finance.membership_events(school_id,membership_id,by_operator_id,change_code,after_digest) "
                    + "SELECT school_id,id,?,'ASSIGNED',? FROM finance.school_memberships",LocalFoundation.id(601),new byte[32]);
            withHistoricalAudit(admin);
            String before=identitySnapshot(admin);
            assertFalse(attested(prior));
            assertStartupRejected(prior);
            var runner=prior.migrations().load();
            // A collision late in the real migration must undo the new table, event check and guards.
            sql.execute("CREATE FUNCTION finance.guard_permission_reactivation() RETURNS trigger "
                    + "LANGUAGE plpgsql AS 'BEGIN RETURN NEW; END'");
            assertSqlState("42723",assertThrows(FlywayException.class,runner::migrate));
            assertNull(scalar(admin,"SELECT to_regclass('finance.membership_permissions')"));
            assertNull(scalar(admin,"SELECT to_regprocedure('finance.guard_permission_change()')"));
            assertFalse(scalar(admin,"SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                    + "WHERE conname='membership_events_change_ck'").contains("PERMISSION_GRANTED"));
            assertEquals("4",scalar(admin,"SELECT count(*) FROM "+HISTORY));
            assertEquals(before,identitySnapshot(admin));
            sql.execute("DROP FUNCTION finance.guard_permission_reactivation()");
            assertEquals(2,runner.migrate().migrationsExecuted);
            runner.validate();
            assertEquals(0,runner.migrate().migrationsExecuted);
            assertEquals(before,identitySnapshot(admin));
            assertEquals("0",scalar(admin,"SELECT count(*) FROM finance.membership_permissions"));
            assertTrue(attested(prior));
            sql.execute("DROP POLICY current_membership_permission ON finance.membership_permissions");
            assertStartupRejected(prior);
        }
    }

    @Test void rejectsPermissionPolicyLifecycleAndGrantDrift() throws Exception {
        rejects("ALTER TABLE finance.membership_permissions NO FORCE ROW LEVEL SECURITY",
                "ALTER POLICY current_membership_permission ON finance.membership_permissions USING (true)",
                "GRANT UPDATE ON finance.membership_permissions TO finance_runtime",
                "GRANT SELECT(granted_by) ON finance.membership_permissions TO finance_runtime",
                "DROP INDEX finance.membership_permissions_live_uk",
                "ALTER TABLE finance.membership_permissions DROP CONSTRAINT membership_permissions_school_membership_fk",
                "ALTER TABLE finance.school_memberships DISABLE TRIGGER school_memberships_reactivation",
                "ALTER FUNCTION finance.guard_permission_change() SECURITY DEFINER",
                "ALTER FUNCTION finance.record_permission_event() SET search_path=public",
                "UPDATE " + HISTORY + " SET checksum=NULL WHERE version='5'");
    }

    @Test void rejectsRoleGraphAmbientDefaultsAndRestrictivePolicyDrift() throws Exception {
        rejects("CREATE ROLE extra_login; GRANT finance_runtime TO extra_login",
                "CREATE ROLE extra_login; GRANT finance_migrator TO extra_login",
                "CREATE ROLE extra_login; GRANT finance_owner TO extra_login",
                "CREATE ROLE inherited_role; GRANT inherited_role TO finance_runtime WITH INHERIT TRUE",
                "GRANT finance_owner TO finance_migrator WITH ADMIN TRUE",
                "GRANT TEMPORARY ON DATABASE schoolbilling_local TO finance_migrator",
                "GRANT CREATE ON SCHEMA public TO finance_owner",
                "ALTER ROLE finance_runtime SET app.subject='unexpected'",
                "ALTER DATABASE schoolbilling_local SET app.school_id='unexpected'",
                "DROP POLICY active_accountant ON finance.school_settings",
                "ALTER POLICY active_accountant ON finance.audit_logs WITH CHECK (true)",
                "CREATE POLICY extra ON finance.school_settings FOR SELECT TO finance_runtime USING (true)",
                "DROP POLICY active_accountant ON finance.classes; "
                        + "CREATE POLICY active_accountant ON finance.classes TO finance_runtime USING (true)",
                "GRANT SELECT ON finance.audit_logs TO finance_runtime",
                "GRANT SELECT(action) ON finance.audit_logs TO PUBLIC",
                "UPDATE " + HISTORY + " SET checksum=NULL WHERE version='6'");
    }

    @Test void populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade() throws Exception {
        try (var prior=new LocalFoundation("5"); var admin=prior.bootstrap(); var sql=admin.createStatement()) {
            assertEquals(5,prior.initialMigrations);
            withHistoricalAudit(admin);
            for (int i=0; i<2; i++) {
                prior.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",
                        LocalFoundation.id(501+i),LocalFoundation.id(511+i));
                prior.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,'ONBOARD','ACTIVE')",
                        LocalFoundation.id(601+i),LocalFoundation.id(501+i));
            }
            for (int i : List.of(201,501)) {
                prior.admin("INSERT INTO finance.actor_identities(user_id,identity_hmac,assurance,verified_at,reviewed_by) "
                        + "VALUES (?,sha256(?),'TRUSTED_REGISTRATION',now(),?)",
                        LocalFoundation.id(i),new byte[]{(byte)i},LocalFoundation.id(602));
            }
            prior.admin("INSERT INTO finance.management_contacts(school_id,person_key,kind,version_no,identity_hmac,status) "
                    + "VALUES (?,gen_random_uuid(),'PRINCIPAL',1,?,'PENDING')",LocalFoundation.SCHOOL_A,new byte[32]);
            admin.setAutoCommit(false);
            sql.execute("SET LOCAL app.school_id='"+LocalFoundation.SCHOOL_A+"'");
            sql.execute("SET LOCAL app.operator_id='"+LocalFoundation.id(601)+"'");
            assertEquals(1,sql.executeUpdate("INSERT INTO finance.membership_permissions(school_id,membership_id,permission,granted_by) "
                    + "SELECT school_id,id,'SETTINGS_READ','"+LocalFoundation.id(601)+"' FROM finance.school_memberships "
                    + "WHERE school_id='"+LocalFoundation.SCHOOL_A+"'"));
            admin.commit();
            admin.setAutoCommit(true);
            String before=authorizationSnapshot(admin);
            assertFalse(attested(prior));
            assertStartupRejected(prior);

            // Last V6 statement collides after five policies and the audit ACL change.
            sql.execute("CREATE POLICY active_accountant ON finance.audit_logs USING (false)");
            var runner=prior.migrations().load();
            assertSqlState("42710",assertThrows(FlywayException.class,runner::migrate));
            assertEquals("1",scalar(admin,"SELECT count(*) FROM pg_policy WHERE polname='active_accountant'"));
            assertEquals("t",scalar(admin,"SELECT has_table_privilege('finance_runtime','finance.audit_logs','SELECT')"));
            assertEquals("5",scalar(admin,"SELECT count(*) FROM "+HISTORY));
            assertEquals(before,authorizationSnapshot(admin));
            sql.execute("DROP POLICY active_accountant ON finance.audit_logs");
            assertEquals(1,runner.migrate().migrationsExecuted);
            runner.validate();
            assertEquals(0,runner.migrate().migrationsExecuted);
            assertEquals(before,authorizationSnapshot(admin));
            assertTrue(attested(prior));
            sql.execute("DROP POLICY active_accountant ON finance.audit_logs");
            assertStartupRejected(prior);
        }
    }

    private static String authorizationSnapshot(Connection admin) throws SQLException {
        String grant=scalar(admin,"SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM finance.membership_permissions t");
        assertNotNull(grant);
        return identitySnapshot(admin)+grant;
    }

    private static void assertStartupRejected(LocalFoundation prior) {
        var startup = assertThrows(IllegalStateException.class, () -> {
            try (var application = new SpringApplicationBuilder(SchoolBillingApplication.class)
                    .profiles("test").run("--server.port=0", "--DB_URL=" + prior.db.getJdbcUrl(),
                            "--DB_PASSWORD=" + prior.runtimePassword, "--AUTH_ISSUER=" + prior.issuer,
                            "--AUTH_JWKS_URI=" + prior.issuer + "/keys", "--AUTH_AUDIENCE=authenticated",
                            "--CORS_ORIGIN=http://localhost:5173")) {
                fail("Mismatched schema must not start with the V6 contract");
            }
        });
        assertEquals("Database foundation verification failed", startup.getMessage());
    }

    @Test void upgradesPopulatedV2AfterInterruptionAndSerializesMigrators() throws Exception {
        try (var prior = new LocalFoundation("2"); var admin = prior.bootstrap();
             var command = admin.createStatement()) {
            assertEquals(2, prior.initialMigrations);
            String original = withHistoricalAudit(admin);
            assertStartupRejected(prior);

            admin.setAutoCommit(false);
            try {
                command.execute("LOCK TABLE finance.applied_migrations IN ACCESS SHARE MODE");
                var interrupted = prior.migrations().initSql("SET statement_timeout='800ms'").load();
                assertSqlState("57014", assertThrows(FlywayException.class, interrupted::migrate));
            } finally {
                admin.rollback();
                admin.setAutoCommit(true);
            }
            assertEquals("2", scalar(admin, "SELECT count(*) FROM " + HISTORY));
            assertEquals("3", scalar(admin, "SELECT count(*) FROM information_schema.columns "
                    + "WHERE table_schema='finance' AND table_name='applied_migrations'"));
            assertEquals(original, snapshot(admin));

            CyclicBarrier start = new CyclicBarrier(2);
            try (var workers = Executors.newFixedThreadPool(2)) {
                java.util.concurrent.Callable<Integer> migrate = () -> {
                    var runner = prior.migrations().lockRetryCount(10).load();
                    start.await(10, TimeUnit.SECONDS);
                    return runner.migrate().migrationsExecuted;
                };
                var left = workers.submit(migrate);
                var right = workers.submit(migrate);
                assertEquals(4, left.get(40, TimeUnit.SECONDS) + right.get(40, TimeUnit.SECONDS));
            }
            prior.migrations().load().validate();
            assertTrue(attested(prior));
            assertEquals(original, snapshot(admin));
            assertEquals("6", scalar(admin, "SELECT count(*) FROM " + HISTORY));
        }
    }

    @Test void rollsBackFailedTransactionalDdl() throws Exception {
        Files.writeString(temp.resolve("V7__synthetic_failure.sql"),
                "CREATE TABLE finance.rollback_probe(id uuid); SELECT 1/0;");
        var invalid = local.migrations().locations("classpath:db/migration", "filesystem:" + temp).load();
        assertSqlState("22012", assertThrows(FlywayException.class, invalid::migrate));
        try (var admin = local.bootstrap()) {
            assertNull(scalar(admin, "SELECT to_regclass('finance.rollback_probe')"));
            assertEquals("6", scalar(admin, "SELECT count(*) FROM " + HISTORY));
        }
        local.flyway.validate();
        assertTrue(attested(local));
    }

    @Test void unavailableDatabasePreventsMigration() throws Exception {
        String maintenance = local.db.getJdbcUrl().replace("/schoolbilling_local", "/postgres");
        try (var admin = DriverManager.getConnection(maintenance, local.db.getUsername(), local.db.getPassword());
             var sql = admin.createStatement()) {
            sql.execute("ALTER DATABASE schoolbilling_local ALLOW_CONNECTIONS false");
            try {
                assertSqlState("55000", assertThrows(FlywayException.class,
                        () -> local.migrations().connectRetries(0).load().migrate()));
            } finally {
                sql.execute("ALTER DATABASE schoolbilling_local ALLOW_CONNECTIONS true");
            }
        }
        assertTrue(attested(local));
    }
}
