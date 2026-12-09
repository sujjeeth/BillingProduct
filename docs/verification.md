# Stage 1 verification · 4 December 2026

Historical evidence. Use [Stage 2 acceptance](stage2/acceptance.md) for current deployment controls, checks and limitations.

**PASS for the local Stage 1 foundation.** A clean Windows build ran on Java 21.0.11 and Maven 3.9.11. Testcontainers started a fresh PostgreSQL 17.12 instance. Spring Boot served real HTTP requests using a local JWKS endpoint. The tests logged in separately as bootstrap, migrator and restricted runtime.

| Final Maven XML suite | Tests | Failures | Errors | Skipped |
|---|---:|---:|---:|---:|
| MoneyTest · unit | 3 | 0 | 0 | 0 |
| ArchitectureTest · module boundaries and cycles | 2 | 0 | 0 | 0 |
| FoundationIT · HTTP, PostgreSQL and migrations | 22 | 0 | 0 | 0 |
| **Total** | **27** | **0** | **0** | **0** |

## Observed behavior

- HTTP accepted a correctly signed accountant token and rejected malformed tokens, an untrusted signature, the wrong algorithm, issuer and audience, an invalid subject, absent or expired expiration and a future not-before time. The API rejected missing MFA, foreign or unknown schools, inactive users, inactive schools and inactive memberships.
- Tests changed settings once, checked the correlated audit entry, retried the stale version and received HTTP 409. Validation responses returned safe fields and a correlation ID. OpenAPI path/method coverage matched the application's MVC routes.
- Restricted SQL transactions could see their own settings. An unfiltered read returned no rows without a school. Cross-school reads and updates affected zero rows. A foreign-school audit insert failed with SQLSTATE 42501. A mixed-school membership reference failed with 23503. DELETE, audit mutation, TRUNCATE, privileged SET ROLE and changes to RLS or schema were denied.
- The single-connection pool reused the same PostgreSQL backend PID across schools A and B and a subsequent unscoped read. Both commit and rollback cleared the transaction-local settings. The read path ran with PostgreSQL transaction_read_only enabled. A nested school switch was rejected.
- Flyway applied V1 to an empty schema. A second migration applied zero changes, a second Spring context completed Hibernate validation, and Flyway validated again. The separate local Compose setup applied V1 and seeded both schools. The privilege SQL returned true when executed directly as finance_runtime on that database.
- Trivy 0.77.0 completed the source secret scan and returned zero findings. The resolved dependency scan returned zero HIGH or CRITICAL findings across the 148-component CycloneDX inventory. Trivy warned about unsupported optional hash algorithms while reading the inventory and completed Java vulnerability detection. These results reflect the vulnerability database available on the run date.
- The local application image ran as UID and GID 10001. The JAR SHA-256 inside the final image matched the artifact from the clean Maven build.

## Reproduce

```powershell
.\mvnw.cmd -B -ntp clean verify
if ($LASTEXITCODE -ne 0) { throw 'Verification failed' }
python .\ops\check-reports.py
powershell -NoProfile -File .\ops\local\prepare.ps1
Get-Content -Raw .\src\main\resources\db\verify_runtime.sql | docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U finance_runtime -d schoolbilling_local
docker build -t schoolbilling-stage1:local .
docker run --rm --network none --entrypoint id schoolbilling-stage1:local
```

The scanner commands and failure thresholds are in [.github/workflows/verify.yml](../.github/workflows/verify.yml). Clean builds regenerate Surefire and Failsafe XML reports under `target`. The inventory is `target/classes/META-INF/sbom/application.cdx.json`.

The supplied workspace started empty without Git metadata. A file inventory and a byte comparison of the supplied blueprint were used for the handoff. A Git diff and a hosted GitHub Actions run require a repository. Verification used synthetic identities and local PostgreSQL. Hosted Supabase compatibility, restore testing, independent security review and the 20-school workload remain open. [Staging procedure](architecture.md)
