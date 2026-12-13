# School Billing backend · Shared database foundation

Start with the [S3 integration acceptance](docs/architecture/shared-database-acceptance.md) for the current V6 release, local evidence, hosted gates and S4 handoff.

Earlier foundation material includes the [Stage 2 acceptance report and security matrix](docs/stage2/acceptance.md), [environment and staging instructions](docs/stage2/environment.md), [CI verification](docs/stage2/ci.md), [API conventions](docs/stage2/api.md) and [coverage gaps](docs/stage2/coverage.md).

This foundation serves invited school accountants. It resolves a selected school, reads its academic catalog, and updates its display settings with a version check and an audit entry. The two local schools contain synthetic data. Five schools are confirmed. Capacity for twenty remains a design target.

## Verify on Windows

Install JDK 21, Docker Desktop with the Linux engine, and Python 3.9 or later. The Maven wrapper supplies Maven 3.9.11. Run in PowerShell from the project directory. The first run downloads Maven dependencies and container images.

```powershell
docker desktop start
docker version
.\mvnw.cmd -B -ntp clean verify
if ($LASTEXITCODE -ne 0) { throw 'Maven verification failed' }
python .\ops\check-reports.py
python .\ops\test-gates.py
& .\docs\architecture\probes\run.ps1
```

The tests start PostgreSQL on an ephemeral port, apply the same role script and Flyway migration as local development, and serve ephemeral public signing keys on loopback. They need neither an environment file nor a Supabase account. Surefire and Failsafe write XML under `target`. CI checks individual required test names, errors and skips, scans the source for secrets and checks the resolved CycloneDX dependency inventory. Both scanner findings above the configured threshold and scanner failures fail their CI steps.

After verification, run `docker build -t schoolbilling-stage2:verify .`, then `python ops/smoke.py` and `python ops/scan.py`. The first script creates and removes a private synthetic database and application. The second downloads vulnerability data and scans the checkout, SBOM and image. Allow space for the scanner cache and a temporary image archive.

## Prepare a local development database

```powershell
powershell -NoProfile -File .\ops\local\prepare.ps1
docker compose ps
```

On first run the utility creates a Git-ignored `.env` with three independently generated local passwords, binds PostgreSQL to `127.0.0.1:55432`, runs Flyway under the migrator login, and seeds the two schools under the separate local bootstrap account. Repeat the command to validate migrations and fill any missing seed rows. The named volume retains data across restarts. Preserve the local passwords with that volume. Use `docker compose stop db` to stop it. The seed is outside the JAR and application image.

For interactive use, configure the development issuer, public JWKS URL and exact frontend origin in the generated `.env`. The placeholders are in [.env.example](.env.example). A developer using a separate synthetic identity provider must associate its actual invited test subject with the selected local membership through the trusted bootstrap process. The seed's subjects and school IDs are fixed in [seed.sql](ops/local/seed.sql). The verification suite exercises the entire API without that manual identity setup.

```powershell
powershell -NoProfile -File .\ops\local\run.ps1
# From a second terminal
Invoke-RestMethod http://127.0.0.1:8080/actuator/health/liveness
Invoke-RestMethod http://127.0.0.1:8080/actuator/health/readiness
```

| Variable | Meaning |
|---|---|
| `DB_URL`, `DB_PASSWORD` | JDBC endpoint and restricted runtime password. The default login is `finance_runtime`. |
| `AUTH_ISSUER`, `AUTH_JWKS_URI` | Exact project issuer and asymmetric public key set. Use HTTPS. |
| `AUTH_AUDIENCE` | Expected token audience, normally `authenticated` for project user tokens. |
| `CORS_ORIGIN` | One exact frontend origin, including the port in development. Use HTTPS for hosted environments. |
| `SPRING_PROFILES_ACTIVE` | Select `local`, `staging` or `prod`. Test overrides live under test resources. |
| `DB_CA_CERT` | Path to a trusted PostgreSQL CA certificate for the hosted profiles. |
| `LOCAL_BOOTSTRAP_PASSWORD`, `LOCAL_MIGRATION_PASSWORD` | Local database preparation only. The application requires neither. |

## Frontend handoff

The frontend uses Supabase Auth to sign in an invited accountant and complete MFA. Send the resulting access token as `Authorization: Bearer <access-token>`. Keep refresh tokens within the auth client. Refresh through Supabase on expiry. On a 403, check MFA and access to the selected school. Never send either token in a URL or support log. Turn off public signup in each project. The backend accepts RS256 and ES256 through its configured public JWKS. [Supabase JWT documentation](https://supabase.com/docs/guides/auth/jwts)

Call `GET /api/v1/me` with `X-School-Id` to resolve one selected membership. School-scoped routes use a path UUID. Reload settings on a 409 before editing again. [OpenAPI contract](docs/openapi.json)

## Handoff

- [Engineering decisions, privileges and staging procedure](docs/architecture.md)
- [Verification evidence and limitations](docs/verification.md)
- [Authoritative product and future engineering baseline](backend-blueprint.md)
