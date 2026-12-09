# Stage 1 engineering decisions

## Runtime and persistence

Java 21 is the project's LTS baseline. Spring Boot 4.2.0 is a released version compatible with this JDK and the Maven 3.9.11 wrapper. Its parent pins the Spring stack, Hibernate 7.4.15.Final, JDBC 42.7.14, Flyway 12.11.0 and Testcontainers 2.0.5. ArchUnit 1.4.1 checks dependencies in compiled classes. The build emits a CycloneDX inventory with transitive and test dependencies. [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html)

Local development and Testcontainers share the pinned PostgreSQL 17.12 image digest. This choice follows the available local image. Record the actual Supabase major version, installed extensions and pooler behavior before staging acceptance. JVM and JDBC event times use UTC. School calendar dates use Asia/Kolkata. INR values use exact two-decimal precision and reject fractional paise. The first migration has no monetary transactions.

One service runs Spring MVC and a small Hikari pool. Hibernate validates the settings entity at startup. Flyway checks versioned database migrations through a separate job. RLS, SQL privileges, composite keys and integration tests cover the JDBC-managed catalog and audit tables. ArchUnit checks module cycles and cross-module dependencies on private packages.

## Boundaries

| Module | Responsibility |
|---|---|
| auth | Bearer authentication, MFA and the selected-membership endpoint |
| tenant | Active user, school and membership lookup and transaction scope |
| settings | School preferences, academic years, classes and sections |
| audit | Append a settings-change entry within the caller's transaction |
| student | Future enrollments, guardians and imports |
| fee | Future fee obligations, allocations, receipts and refunds |
| income / expenditure / salary | Future other income, vendors and payroll |
| cashbank / accounting | Future cash movements, transfers, accounts and postings |
| dailyoperations / report | Future opening, closing and reproducible reporting |
| approvalnotification / document | Future approvals, delivery and private artifacts |

Cross-module Java dependencies use public types in module root packages. Implementation packages are internal. Shared code handles HTTP errors, correlation, database checks and money. Platform operators, job dispatch and invitations have no application endpoints in this stage. The local bootstrap scripts provision the synthetic accounts. Later modules and their invariants remain in the supplied blueprint.

## Tenant authorization

1. Spring Security verifies the signature against the configured JWKS, issuer, audience, time bounds and canonical UUID subject. All accountant endpoints require AAL2. School and role claims cannot grant membership.
2. A fresh Spring transaction obtains the runtime connection. Parameterized transaction-local settings identify the token subject and candidate school. RLS on the three identity tables limits lookup to active records. The join returns at most one membership through uniqueness on subject and on school/user. No definer function or elevated lookup login is needed.
3. Only a successful lookup supplies the verified school UUID to `set_config('app.school_id', ?, true)`. JPA, JdbcClient and audit share the transaction manager and connection. Queries also filter by school. A missing context yields zero rows or a policy error. Invalid UUID context fails the SQL statement. Commit or rollback releases the context before pool reuse.
4. A settings update checks its expected version, increments it and records its actor, resource and correlation ID in the same transaction. Read-only transactions use the same resolution sequence. Nested school scopes are rejected. A future independent transaction or worker must perform its own authorization before any business SQL.

RLS addresses missing tenant filters and accidental unscoped database access. An attacker with arbitrary SQL execution as the trusted backend can set custom PostgreSQL settings. Protect the application and runtime credential accordingly. Membership decisions are made per request. An in-flight transaction may finish during a concurrent revocation. Audit records are append-only for the runtime login. Database administrators remain privileged. [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)

## Database privilege matrix

| Principal | Allowed | Boundary |
|---|---|---|
| Local bootstrap | Initialize roles, schemas, extension and synthetic identity records | Dedicated development container |
| finance_owner | Own the finance and migration-history schemas and their objects | NOLOGIN. FORCE RLS also applies to owned tenant tables during ordinary DML |
| finance_migrator | Connect and assume finance_owner to apply Flyway migrations | Only the migration process receives this credential |
| finance_runtime | Connect, schema USAGE, scoped identity columns, catalog/settings/audit reads, three settings update columns, five audit insert columns | NOINHERIT, NOBYPASSRLS, zero role memberships, no owner/DDL, TEMP, TRUNCATE or audit mutation privileges |
| PUBLIC / anon / authenticated | No finance schema access | Keep both schemas outside the Data API exposed schema list |

`finance_history` is private to migrations. The startup privilege check tests the actual connected principal, role memberships, schema/database privileges, ownership and forced policies. Direct runtime SQL integration tests also attempt prohibited operations and assert SQL states. [Runtime check SQL](../src/main/resources/db/verify_runtime.sql)

## Hosted staging and later production setup

Use independent Supabase projects, auth signing keys, runtime credentials, database certificates and origin allowlists. Keep real school data out of development and staging. Prefer direct PostgreSQL. For session-mode testing set `DB_USERNAME` to the provider's project-qualified runtime login. The underlying database session must identify as finance_runtime. Supply the exact hostname, a parameter-free JDBC URL and the approved CA. Hosted connections enforce verify-full. [Stage 2 staging guide](stage2/environment.md)

A privileged DBA provisions the NOLOGIN owner, the two restricted logins, migration-role assumption, both private schemas and the btree_gist extension before Flyway. Review inherited PUBLIC privileges, database TEMP/CREATE, CREATE on writable schemas, hosted API role grants, and provider-specific default privileges. Make any changes in a dedicated staging project after reviewing provider service dependencies. The startup check must pass for the real login. On a hosted project where btree_gist resides in an extensions schema, verify operator-class resolution and grant the owner the required usage during migration. The local init/seed scripts are for the dedicated Docker database only.

From a separate migration process inject `FLYWAY_URL`, `FLYWAY_USER` and `FLYWAY_PASSWORD` from the environment secret store. Use a verified-TLS direct connection as finance_migrator, assuming finance_owner. Run `.\mvnw.cmd -B -ntp flyway:info flyway:validate flyway:migrate flyway:validate`. Configure the trusted CA in the migration JDBC connection too. Never edit applied migrations. Use a reviewed forward migration for corrections. Before a hosted change, verify a recoverable backup and exercise the change on the same PostgreSQL major, extension layout and pool mode in staging. Run the runtime SQL check under the real runtime login, then verify the synthetic accountant flow with that project's issuer. Remove migration credentials from the runtime environment.

Deployment requires separate staging evidence for hosted grants, invite-only Auth, signing-key rotation, MFA, certificate trust, privileged-role behavior and Data API exposure. The future pilot also requires accountant sign-off, school approval-flow validation, retention decisions, a restore exercise and representative load tests. The stage does not establish capacity, recovery times or regulatory compliance.
