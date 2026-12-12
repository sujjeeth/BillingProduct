# Stage 2 acceptance and security control matrix

## S1.2 · Maven dependency resolution · 12 December 2026

PR #3's previous merge candidate stopped at the Spring Boot 4.2.0 parent POM with HTTP 429 after a successful distribution bootstrap. The concurrent push passed. Local verification of the proposed fix used clean source copies from `273724c879676b07b0237dec78af46a043387311` plus the working changes. See [CI procedures](ci.md#maven-dependency-resolution) for the failed hosted run, transport settings, cache trust model and update procedure.

| Check | Local result |
|---|---|
| Resolver and bootstrap | 21 existing bootstrap tests passed. All 11 new resolution/cache tests passed on Windows and in a disposable Linux JDK container using the verified Unix wrapper. The real Maven client recovered from parent POM, dependency JAR and plugin JAR rate limits on a loopback server. Exhaustion, excessive Retry-After, invalid checksums, corrupt cache data and an intentionally failing plugin produced the expected failures. |
| Cold and restored builds | The final empty-repository build took 10m 00s and the validated-cache build took 2m 15s. Each passed all 46 named tests with zero failures, errors or skips. The named report and SBOM gate passed, along with eight report fixtures and two scan-evidence fixtures. |
| Artifact integrity | All 463 POMs and 244 JARs in the cache inventory matched Central origin markers and SHA-256 values in a second independently populated repository. Two clean-source builds produced identical application JARs (`37cdcceb0b1a7dd1769310bc5a1a7e4848631d56b15dca080947c1daf61cec0a`) and SBOMs (`ea4465acff8fa8223b441850cde628466dde468f0c8519dc1cdd7e036f85bce3`). |
| Database | All 21 business assertions passed. Both concurrent transactions completed with zero failures and final balances of 20.00 and 100.00. |
| Runtime | The pull/no-cache image build and constrained smoke test passed. Checks covered Flyway, isolation, read-only execution as UID/GID 10001, JAR identity, health probes, database outage and recovery, log redaction and graceful shutdown. |
| Fresh scans | Trivy 0.77.0 found zero source, history and image secrets and zero HIGH or CRITICAL dependency or image findings. The image had 62 MEDIUM, 12 LOW and 6 UNKNOWN findings. Of these 80 package findings, 73 concern Ubuntu and 7 concern a Go binary. Seven list a fixed version. Track those fixes and review the six unknown severities during runtime maintenance. |
| Workflow | actionlint 1.7.12 passed. GitHub reported `backend-dhanusri` unprotected with zero required checks at inspection. The repository owner must require `foundation` for GitHub to enforce a passing merge candidate. |

The local report in `target/s12-security-evidence.json` identifies image config `sha256:cf77bf994702ac276f9477d108fb61766e90b9cec2e1c169ffc51185ee744f43`. The vulnerability and Java databases were updated at 01:13 and 01:00 UTC on 12 December. Two direct transfers of the Java database were interrupted. For the successful scan, both current official GHCR artifacts were downloaded in ranges and verified against their OCI manifest and blob SHA-256 digests. Trivy imported them over local TLS into an empty volume at 04:38 and 04:39 UTC. This transfer recovery applies only to the local run. The hosted workflow retains its original scanner, database download path and blocking gate.

Hosted verification of these edits is pending publication. PR #3 must complete the full foundation job and retain sanitized scan evidence. Hosted cache acceptance additionally requires a successful cold integration push that saves a missing key, followed by a PR with a matching key that restores and verifies the cached files.

## S1 · CI reliability · 11 December 2026

Local review covers the uncommitted changes on `fix/ci-maven-reliability` based on `87d68608fd18b27e2b66ce6c1ee1e41c0e2a9c35`. The remote backend matched at inspection and includes PRs #1 and #2. The 37-test rows below describe earlier runs. The [merged QA baseline](../qa/foundation-acceptance.md) has 46 mandatory cases. See [CI procedures](ci.md) for incident links, verified pins, cache policy, reproduction and recovery.

| Check | Local evidence |
|---|---|
| Distribution | The 9,278,421-byte Central ZIP matched Apache's archived SHA-512 and the existing SHA-256 pin. Fresh Windows and Ubuntu homes both launched Maven 3.9.11. |
| Bootstrap | All 10 tests passed on Windows with Python 3.13 and Ubuntu 24.04 with Python 3.12. The local Ubuntu container ran the workflow bootstrap block with LF line endings and a failing wget sentinel. Two wrapper version calls used the same verified home. |
| Clean verification | Windows Java 21.0.11 passed ArchitectureTest 3, HostedAuthTest 1, MoneyTest 4, DeploymentTest 2 and FoundationIT 36. Total 46 with zero errors, failures or skips. A separate temporary project with one deliberately failing JUnit test returned exit 1. |
| Gates | Named report checker passed with 153 CycloneDX components. All 8 report fixtures and 2 security evidence tests passed. actionlint 1.7.12 reported no workflow errors. |
| Database | 21 business assertions and 2/2 concurrent transactions passed. Zero failed transactions. Remaining balances were 20.00 and 100.00. |
| API | Separate PostmanRun passed 37 Newman requests and 111 assertions with zero failures. The launcher is outside the 46-test total. |
| Runtime | The pull and no-cache build passed. Smoke checks passed for migration, six isolation assertions, UID/GID 10001, restricted read-only runtime, probes, outage and recovery, log redaction, packaged JAR identity and graceful shutdown. |
| Empty cache | A second clean verification started with empty Maven distribution and dependency directories in a temporary source copy. All 46 mandatory tests and the named report checker passed. Its independently built image passed the same smoke assertions. |
| Security scans | Both images passed with Trivy 0.77.0 and separately refreshed databases. Each scan reported zero source, history and image secrets, zero HIGH/CRITICAL dependency findings, and image counts of 0 CRITICAL, 0 HIGH, 65 MEDIUM, 12 LOW and 6 UNKNOWN. |

The normal checkout JAR had SHA-256 `41175e62632dcd1d0d096f39d7850ea238095a08c697f49d866f2f6461919ba6`. The clean-source JAR had SHA-256 `37cdcceb0b1a7dd1769310bc5a1a7e4848631d56b15dca080947c1daf61cec0a`. The developer JAR included one extra Git-ignored resource, `application-local.properties`, containing a pool-name setting. Every shared ZIP entry had identical content. Both SBOMs had SHA-256 `ea4465acff8fa8223b441850cde628466dde468f0c8519dc1cdd7e036f85bce3`.

The sanitized local reports in `target/security-evidence.json` and `target/s1-cold-evidence.json` identify the developer and clean-source image configs beginning `4005d86e454d` and `dc9a9edc804b` respectively. Both used the vulnerability database updated at 13:30 UTC and the Java database updated at 01:00 UTC on 11 December. Trivy warned about POM version inference, unsupported supplementary hashes and severity selection from other vendors. The resolved CycloneDX inventory and required OS and JAR scans completed. Review the 83 lower or unknown image findings during base-image maintenance.

**Hosted acceptance is pending.** After authorized publication, inspect the new commit's push and PR runs. Require a successful foundation job on the first attempt, Node 24 actions without Node 20 warnings, Java 21 and the verified Maven 3.9.11 home. Confirm one clean verification invocation, all required XML, database and runtime checks, fresh Trivy timestamps, no blocking findings, sanitized evidence retained for 14 days and verified outputs with matching hashes and provenance for 7 days. A failed scan must still block verified artifacts and retain sanitized evidence. Never promote a PR build.

## Container security incident · 9 December 2026

The published `backend-dhanusri` foundation job at `a2eec44a67773c9c5ee7d74c21c7b30436fcf659` failed its image gate with 161 findings, including four HIGH, and zero image secrets. Source, fetched history and dependency scans passed. The hosted log gives counts and image identity. The run retained no scanner artifact. [Failed GitHub job](https://github.com/sujjeeth/BillingProduct/actions/runs/48356405686/job/148490707928)

Rescanning the previously accepted image reproduced 161 findings, including exactly four HIGH and zero CRITICAL. All four records identify **CVE-2026-136270**, one Ubuntu glibc source-package advisory affecting **libc-bin, libc-gconv-modules-extra, libc6 and locales**. Each package was installed at `2.43-2ubuntu2.7`. Ubuntu assigns HIGH and publishes `2.43-2ubuntu2.8` as the Resolute fix. The Java inventory and embedded Pebble binary had zero blocking findings. Individual IDs come from this matched reproduction. [Ubuntu security notice USN-9730-1](https://ubuntu.com/security/notices/USN-9730-1)

| Build or scanner input | Earlier local acceptance | Failed hosted job | Local reproduction |
|---|---|---|---|
| Application image config ID (SHA-256) | `a90a2bccc59efb7e7b725188f0547fa916d060c71f5f963bccb17fdfeb4ceea7` | `b8122bc493ad03412265a543f5f0b06f7f0c540b101133caddece28d41e840a8` | Same local config ID |
| Temurin base index (SHA-256) | `6685f53f44eb3e4878625c6995e05384066e9d400df2eb18fcc7888740492ec7` | Same pin | Same pin |
| Scanner | Trivy 0.77.0, digest beginning `6c905f47` | Same pin | Same pin |
| Advisory data, UTC | Vulnerability DB updated 01:22. Java DB updated 01:01. | Clean runner fetched databases at 17:03. Database publication timestamps unavailable. | Fresh vulnerability DB updated 13:20. Java DB updated 01:01. |
| Build context | Windows host, Java 21.0.11 build, Linux runtime | Ubuntu runner, Java 21.0.13.1 build, Linux runtime | Rescanned the original local image without rebuilding |

The old image had four HIGH findings when only the vulnerability database was refreshed. Its previous database still counted as current in Trivy's local cache. Different application image IDs do not prevent this comparison of the unchanged Ubuntu package inventory.

The fix keeps the pinned Temurin 21 JRE, applies updates from signed Ubuntu repositories during the build, and checks the four package versions explicitly. The verified build upgraded 21 packages, installed each affected binary at `2.43-2ubuntu2.8`, and ran as UID/GID 10001. The full scan now begins with empty databases. CI retains an allowlisted package report even when the scan blocks the job. See the [CI and update procedure](ci.md).

### Remediation verification

| Image scan | CRITICAL | HIGH | MEDIUM | LOW | UNKNOWN | Total | Image secrets |
|---|---:|---:|---:|---:|---:|---:|---:|
| Earlier local image, morning DB | 0 | 0 | 136 | 12 | 6 | 154 | 0 |
| Failed hosted scan | Combined HIGH and CRITICAL = 4 | — | — | — | — | 161 | 0 |
| Original local image, refreshed DB | 0 | 4 | 139 | 12 | 6 | 161 | 0 |
| Patched local image, same refreshed DB | 0 | 0 | 66 | 12 | 6 | 84 | 0 |

The patched Linux/amd64 image config is `sha256:6b40192a46f2139dea86ff46f1b216db248ac5bc0e27d1bc8a5b44b03ef3f471`. The JAR and 153-component SBOM hashes match the earlier snapshot below. All four glibc records disappeared from the image report. The remaining inventory is:

- **Ubuntu packages:** 65 MEDIUM and 12 LOW. Trivy lists no fixed Ubuntu package version for these 77 records in this snapshot. Reassess on Ubuntu advisories and rebuild as signed updates arrive.
- **Embedded Go runtime in /usr/bin/pebble:** one MEDIUM (CVE-2026-97054) and six UNKNOWN (CVE-2026-97044, -97047, -97048, -97049, -97050 and -97053). Pebble contains Go stdlib v1.27.3. The report lists Go 1.27.4 for the MEDIUM and 1.27.5 for the other six on that release line. The Java entrypoint launches the JRE directly. Review the UNKNOWN records with upstream and select a maintained base with a rebuilt or absent Pebble binary. An Ubuntu package upgrade alone does not replace that embedded standard library.
- **Application JAR inventory:** zero reported image vulnerabilities. No application dependency or database migration change was required.

Local verification passed all 37 Maven tests with zero failures, errors or skips, Flyway V1/V2, 21 PostgreSQL business assertions and both concurrent transactions. The constrained image passed startup, minimum privilege, read-only filesystem, health, database outage/recovery and graceful SIGTERM tests. Eight existing CI evidence checks passed. Two new negative tests verified blocked package and secret output redaction and incomplete evidence on scanner failure.

The complete local CI scan exited 0 with fresh vulnerability and Java databases (published at 13:20 and 01:01 UTC respectively). It confirmed 84 image findings, zero HIGH/CRITICAL, zero source/history/image secrets and zero blocking SBOM findings. The local before and after reports are target/original-security-evidence.json and target/security-evidence.json. The checkout field records the baseline commit because the remediation is uncommitted.

The last observed hosted run of the original commit failed. Hosted verification of the uncommitted remediation awaits authorized publication and a successful foundation job. Dhanusri can compare the retained package report with the reproduced failing inventory before approval. Supabase staging and production acceptance remain open.

## Earlier foundation acceptance snapshot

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
