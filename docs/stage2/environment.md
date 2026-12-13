# Environments and staging verification

Use exactly one profile. The local launcher uses generated .env credentials for loopback PostgreSQL. Run ops/local/prepare.ps1 again on a local database at V1 through V5 before starting this build. The test profile lives in test resources and uses temporary keys, a loopback JWKS server and disposable PostgreSQL. Both profiles still require a valid signature and AAL2. Provide separate projects, origins, users, CA mounts and secret scopes for staging and prod.

## Runtime

Use the names in [the hosted template](../../ops/staging/environment.example). Supply DB_URL as jdbc:postgresql://HOST:5432/postgres with a single DNS name and no parameters. DB_USERNAME is finance_runtime for direct access or finance_runtime.PROJECTREF for the shared session pool. Inject DB_PASSWORD from the environment's secret manager and mount the trusted CA as an absolute readable DB_CA_CERT. Hosted Hikari construction sets sslmode=verify-full directly. The driver verifies the chain and hostname at connection time. The pool defaults to five maximum connections and one idle, with DB_POOL_SIZE bounded to 1–5. Budget peak replicas including rollout overlap times pool size, plus migrations and operations, below both provider and pool limits. Confirm available headroom before scaling.

Prefer direct access for a long-running JVM and Flyway. Check IPv6 routing first. A shared session pool on port 5432 is a candidate when direct routing is unavailable. Verify its certificate, role identity, session settings and connection reuse independently. Port 6543 and transaction pooling are outside this baseline. Require prepared statement, SET ROLE, transaction-local scope, timeout, cancellation and concurrency tests before reconsideration. [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)

Configure AUTH_ISSUER as the exact project HTTPS issuer ending in /auth/v1 and AUTH_JWKS_URI as that issuer plus /.well-known/jwks.json. Use AUTH_AUDIENCE=authenticated for project users and a single HTTPS CORS_ORIGIN without path or trailing slash. Restrict configuration overrides to trusted deployment operators. Disable public signup. Keep service-role keys, signing keys, migration logins and bootstrap credentials outside the application. Keep HTTP bodies, SQL bind logging, debug logs, environment dumps and bearer headers out of logs and traces.

## Hosted verification procedure

1. Use an authorized, isolated **synthetic staging project**. Confirm PostgreSQL 17 compatibility, btree_gist operator availability and the extension search path. Enable SSL enforcement in project settings, schedule any required restart and verify plaintext rejection independently. Download the project's trusted CA through a verified administrative channel. Prove successful verify-full plus separate wrong-CA and hostname-mismatch failures with the actual driver. [SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)
2. Have the project DBA review the [local role model](../../ops/local/01-roles.sql) against provider grants. Provision a NOLOGIN finance_owner, NOINHERIT finance_migrator assuming only that owner, and an independent NOINHERIT finance_runtime. Deny privileged flags, runtime role membership, schema creation, database TEMP/CREATE and history usage. Exclude finance and finance_history from exposed API schemas. Check PUBLIC, anon, authenticated, service roles, functions and inherited defaults. Database-wide revokes in the local initializer need separate hosted impact assessment. Fail the gate if required restrictions conflict with provider grants.
3. Use an isolated migration runner with FLYWAY_USER=finance_migrator, a secret FLYWAY_PASSWORD and a direct FLYWAY_URL with sslmode=verify-full and URL-encoded sslrootcert path. Run the wrapper with flyway:migrate flyway:validate and repeat to confirm zero pending changes. Verify V1 through V6 against the [release manifest](../../src/main/resources/db/migration-registry.tsv). Follow the [coordinated cutover](../architecture/migration-foundation.md#upgrade-and-recovery). On a dedicated empty fixture have the DBA create equivalents of the [synthetic rows](../../ops/local/seed.sql) with the exact school, subject and membership pairs. That script enforces local bootstrap identity. Never run local bootstrap against a shared project.
4. In a short-lived verification job with psql and Python, set SPRING_PROFILES_ACTIVE=staging, STAGING_PROJECT_REF and CONFIRM_SYNTHETIC_STAGING to the same approved reference, STAGING_DB_HOST to the direct host, DB_CA_CERT, STAGING_MIGRATION_PASSWORD and DB_PASSWORD. Run `python ops/staging/verify.py`. The script uses read-only sessions, checks login assumptions, validates effective grants and migration checksums, and reuses one runtime session across commit and rollback. Repeat independently with the approved session host if needed. Treat timeout, unsupported options or any failed check as pending. Retain only pass counts and sanitized failure categories. Remove verification secrets after the job.
5. Run the app as runtime only. Exercise synthetic invited AAL2 users for both schools, invalid signatures, revoked membership, foreign settings access, audit append, mixed-school foreign keys, portal/API denial, pool reuse and lifecycle probes. Repeat under a controlled outage. Record project alias, artifact hash, mode, time, reviewer and results. Test a backup restore on an authorized isolated target.

## S3.5 synthetic staging execution

These commands are pending. Use an approved empty or restorable synthetic staging project, the reviewed checkout and its verified Maven repository. Require the [recovery checkpoint](../architecture/recovery.md#v6-logical-restore-checkpoint) before cutover. Keep the old application quiesced when changing schema versions. The DBA must compare the exact previous release, establish the approved roles, btree_gist and extension location and withhold browser access to both managed schemas. Stop if the provider cannot satisfy these requirements.

On the **isolated migration runner**, use the direct staging host only. Inject the approved staging reference, independent confirmation, profile, absolute CA path and migration secret into a private PowerShell process. Supply no runtime or production secrets. Verify the CA and hostname, including expected failures under an incorrect CA and wrong hostname, before writing. Run from the repository root with logging of environment values and shell tracing disabled.

```powershell
$ErrorActionPreference = 'Stop'
if ($env:SPRING_PROFILES_ACTIVE -cne 'staging' -or $env:STAGING_PROJECT_REF -cnotmatch '^[a-z0-9]+$' -or
    $env:CONFIRM_SYNTHETIC_STAGING -cne $env:STAGING_PROJECT_REF -or
    $env:STAGING_DB_HOST -cne "db.$($env:STAGING_PROJECT_REF).supabase.co" -or
    [string]::IsNullOrWhiteSpace($env:STAGING_MIGRATION_PASSWORD) -or
    -not [IO.Path]::IsPathFullyQualified($env:DB_CA_CERT) -or
    -not (Test-Path -LiteralPath $env:DB_CA_CERT -PathType Leaf)) { throw 'Staging inputs rejected' }
$env:FLYWAY_USER = 'finance_migrator'
$env:FLYWAY_URL = "jdbc:postgresql://$($env:STAGING_DB_HOST):5432/postgres?sslmode=verify-full&sslrootcert=$([Uri]::EscapeDataString($env:DB_CA_CERT))"
$env:FLYWAY_PASSWORD = $env:STAGING_MIGRATION_PASSWORD
try {
    .\mvnw.cmd -B -ntp -o flyway:info
    if ($LASTEXITCODE) { throw 'Migration preflight failed' }
    foreach ($pass in 1,2) {
        .\mvnw.cmd -B -ntp -o flyway:migrate flyway:validate
        if ($LASTEXITCODE) { throw 'Stop and reconcile migration history' }
    }
} finally {
    Remove-Item Env:FLYWAY_PASSWORD,Env:STAGING_MIGRATION_PASSWORD -ErrorAction SilentlyContinue
}
```

Require the second pass to apply zero changes. Compare all original mappings, memberships, historical rows and grants before traffic. Have the DBA supply the synthetic fixture from step 3. In a **separate short-lived verification job** with both staging login secrets, CA, confirmed project, profile and host from step 4, run the following.

```powershell
python -B ops/staging/verify.py
if ($LASTEXITCODE) { throw 'Reject staging acceptance' }
```

Require one migrator and six runtime assertions. Repeat for session mode only when proposed, including JDBC reuse, transaction cleanup and timeout checks. Deploy the verified image with only the staging runtime variables from the template. Check both health routes for 200 and UP. Run step 5 and repeat the role and catalog checks. Confirm outage gives readiness 503 with liveness 200 and restores cleanly. Record sanitized results with build and backup identifiers. Stop and keep traffic closed on any mismatch. Rotate affected secrets and restore an independently rehearsed matched release or approve a forward correction. Never run automatic repair or a blind schema downgrade.

## Rotation and shutdown

Rotate one environment and credential at a time. Drain the affected workload, change the login password through the DBA channel, publish a new secret version, restart pools and verify readiness and scoped requests. Revoke old sessions and confirm obsolete credentials fail. Rotate migrator credentials separately between jobs. For JWKS rotation publish the successor first, validate both keys through cache refresh, then retire the previous key after token lifetime and clock skew. Revoke compromised sessions immediately. Rehearse CA overlap before switching certificates. On exposure rotate first, restrict logs and artifacts, and coordinate any history remediation with the owner.

Allow at least the measured cold-start time with headroom. Use a startup probe and route only after readiness. Check liveness independently of PostgreSQL. Restrict both probe paths to monitoring and the internal load balancer, with rate limits at ingress. Drain traffic before SIGTERM and allow at least 35 seconds for the 20-second Spring shutdown phase and resource cleanup. Verify in-flight draining at target load.
