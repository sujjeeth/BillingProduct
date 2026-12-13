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
                "UPDATE " + HISTORY + " SET version='4' WHERE version='3'",
                "INSERT INTO " + HISTORY + " SELECT 4,NULL,'unregistered','SQL','R__unknown.sql',1,"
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
            assertEquals(2, runner.migrate().migrationsExecuted);
            runner.validate();
            assertTrue(attested(prior));
            assertEquals(original, snapshot(admin));
        }
    }

    @Test void upgradesPopulatedV2AfterInterruptionAndSerializesMigrators() throws Exception {
        try (var prior = new LocalFoundation("2"); var admin = prior.bootstrap();
             var command = admin.createStatement()) {
            assertEquals(2, prior.initialMigrations);
            String original = withHistoricalAudit(admin);
            var startup = assertThrows(IllegalStateException.class, () -> {
                try (var application = new SpringApplicationBuilder(SchoolBillingApplication.class)
                        .profiles("test").run("--server.port=0", "--DB_URL=" + prior.db.getJdbcUrl(),
                                "--DB_PASSWORD=" + prior.runtimePassword, "--AUTH_ISSUER=" + prior.issuer,
                                "--AUTH_JWKS_URI=" + prior.issuer + "/keys", "--AUTH_AUDIENCE=authenticated",
                                "--CORS_ORIGIN=http://localhost:5173")) {
                    fail("V2 must not start with the V3 contract");
                }
            });
            assertEquals("Database foundation verification failed", startup.getMessage());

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
                assertEquals(1, left.get(40, TimeUnit.SECONDS) + right.get(40, TimeUnit.SECONDS));
            }
            prior.migrations().load().validate();
            assertTrue(attested(prior));
            assertEquals(original, snapshot(admin));
            assertEquals("3", scalar(admin, "SELECT count(*) FROM " + HISTORY));
        }
    }

    @Test void rollsBackFailedTransactionalDdl() throws Exception {
        Files.writeString(temp.resolve("V4__synthetic_failure.sql"),
                "CREATE TABLE finance.rollback_probe(id uuid); SELECT 1/0;");
        var invalid = local.migrations().locations("classpath:db/migration", "filesystem:" + temp).load();
        assertSqlState("22012", assertThrows(FlywayException.class, invalid::migrate));
        try (var admin = local.bootstrap()) {
            assertNull(scalar(admin, "SELECT to_regclass('finance.rollback_probe')"));
            assertEquals("3", scalar(admin, "SELECT count(*) FROM " + HISTORY));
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
