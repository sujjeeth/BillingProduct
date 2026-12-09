# Stage 2 acceptance and security control matrix

9 December 2026 · Windows, Java 21.0.11, Maven 3.9.11, Spring Boot 4.2.0 and disposable PostgreSQL 17.12

| Environment | Decision | Scope |
|---|---|---|
| Local | **Pass** | The synthetic foundation meets the local test and HIGH/CRITICAL scan gates. Stage 3 may begin locally under a separate instruction. |
| Supabase staging | **Pending** | No authorized project and credentials were available for this run. Provider ACLs, network, TLS, identity and deployment checks remain open. |
| Production | **Blocked** | Requires staging evidence, owner-controlled CI, release review, restore and workload evidence. |

The approved 99-table design and 30-rule registry remain the design baseline. V1 defines nine business tables. V2 adds a read-only migration identity view and removes default PUBLIC execution on future owner routines. Apply both through the separate migrator before launching this build. The app rejects other versions or checksums. Coordinate future migrations with the compatibility check before rollout.

## Local security control matrix

| Control | Local evidence | Remaining gate |
|---|---|---|
| Startup and health | Startup checks actual grants and migrations. Anonymous GET liveness and readiness expose only status. Aggregate health, component paths, environment and runtime documentation are denied. The stopped database produced readiness 503 and liveness 200. Restart restored readiness 200. | Restrict probe ingress, check cold start and drain in the deployment environment. |
| Roles and RLS | Restricted runtime, separate migrator, NOLOGIN owner, forced RLS, policy identities, table and column privileges, private routine access and history restrictions checked against PostgreSQL. Extra grants, BYPASSRLS, weakened RLS and a callable routine each made readiness fail. | Compare provider grants and defaults. Review policy expressions on every migration. Catalog checks alone cannot detect every semantic change. |
| Isolation | Synthetic school A/B tests cover active membership, missing context, composite keys, denied mutations, audit protection, same-PID pool reuse after commit and rollback, and nested switch denial. Six staging SQL assertions also passed locally. | Run with actual hosted principals and selected connection mode. |
| Migration integrity | Fresh V1 and V2, validation and zero-change rerun passed. Altering the disposable history checksum failed validation and readiness. | Rehearse upgrades and restores on the provider version and extension layout. |
| Hosted configuration | Tests reject mixed or missing profiles, unsafe JDBC inputs, administrator login, untrusted auth transport, invalid origins, missing settings and oversized pools. Driver properties require verify-full. | Real certificate, wrong-host, wrong-CA, SSL enforcement and session-pool tests pending. |
| Authentication and API | Signed JWTs, issuer, audience, time, malformed input, MFA, live membership, CORS and default denial exercised. Six API operations matched MVC. JSON Schema tests cover live success, validation, auth errors, stale writes, correlation and probes. | Hosted signing-key rotation, invite flow and browser handoff pending. |
| Image and logging | Packaged JAR digest matched. Runtime used UID/GID 10001, read-only root, bounded temporary storage, dropped capabilities, no new privileges, 768 MiB, one CPU and 160 PIDs. No javac or Maven. Health check and SIGTERM graceful completion passed. Synthetic credentials were absent from captured application logs. | Check hosted log sinks, resource headroom and in-flight shutdown at load. |
| CI | Local clean verify, test manifest, negative fixtures, PostgreSQL scenarios, SBOM, image build and scanner stages passed. Workflow uses pinned actions, read-only permissions and isolated hosted jobs. | Zero commits and no remote. Git history, hosted Actions, branch settings and signed provenance are unverified. |

## Verification evidence

| Maven suite | Passed | Failures | Errors | Skips |
|---|---:|---:|---:|---:|
| MoneyTest | 3 | 0 | 0 | 0 |
| ArchitectureTest | 3 | 0 | 0 | 0 |
| DeploymentTest | 2 | 0 | 0 | 0 |
| HostedAuthTest | 1 | 0 | 0 | 0 |
| FoundationIT | 28 | 0 | 0 | 0 |
| **Total** | **37** | **0** | **0** | **0** |

All 27 baseline cases and 10 additions passed. The separate PostgreSQL runner passed 21 business assertions, restricted-role mechanism checks and 2/2 concurrent transactions with zero failed transactions. Remaining balances were 20.00 and 100.00. The evidence harness accepted one complete fixture and rejected seven incomplete or failing fixtures. An offline build omitted the SBOM and failed the inventory gate. The final online clean build produced 153 CycloneDX components.

Trivy 0.77.0 used the 9 December vulnerability and Java databases. Source and image secret scans returned zero findings. Source scope excludes local .env, generated target and Git metadata. The SBOM scan returned zero HIGH or CRITICAL findings. The image scan returned 0 CRITICAL, 0 HIGH, **136 MEDIUM, 12 LOW and 6 UNKNOWN**. Ubuntu accounted for 147 findings and a Go binary for seven. The Java image inventory returned zero findings. Sixty package findings list a fixed version. Review the six unknown severities and refresh the pinned base with validated fixes before release. Repeat the full suite and scan after any image change.

- JAR SHA-256 `41175e62632dcd1d0d096f39d7850ea238095a08c697f49d866f2f6461919ba6`
- SBOM SHA-256 `ea4465acff8fa8223b441850cde628466dde468f0c8519dc1cdd7e036f85bce3`
- Scanned image ID `sha256:a90a2bccc59efb7e7b725188f0547fa916d060c71f5f963bccb17fdfeb4ceea7`

Local evidence is in target/surefire-reports, target/failsafe-reports, target/classes/META-INF/sbom, target/source.json, target/dependencies.json, target/image.json and the ignored stage2 build, smoke, scan and scenario logs. Rebuilds replace this evidence. Checksums identify this run. Independent reproducibility and signing remain release checks.

## Changes and owner actions

- Runtime changes cover SecurityConfiguration, DeploymentConfiguration, RuntimePrivilegeCheck, ApiExceptionHandler, application profiles, verify_runtime.sql and V2. Tests cover FoundationIT, ArchitectureTest, DeploymentTest and HostedAuthTest.
- Build and operations changes cover pom.xml, Maven wrapper properties, Dockerfile, the verification workflow, report checks, negative fixtures, smoke and scan scripts, staging probes and the hosted template.
- Documentation includes README, historical audit pointers, architecture guidance, OpenAPI and the Stage 2 guides. Follow [local instructions](../../README.md), [API conventions](api.md), [staging and rotation](environment.md), [repository controls](ci.md) and [coverage and blockers](coverage.md).
- The owner must supply an authorized isolated staging project, configure protected hosted verification and provide the 17 frontend originals and DF-01 through DF-12 directive. Those specifications and live integrations remain outside local acceptance.
