# Build and release checks

Follow [local verification](../../README.md) with JDK 21, Python 3.9+, curl, Docker Linux and an online Maven wrapper. The build fixes the output timestamp, disables random BOM serials and uses UTC. Compare two clean outputs on an identical toolchain before claiming byte reproducibility.

The [workflow](../../.github/workflows/verify.yml) verifies PR merge candidates and pushes to the integration and default branches on fresh Ubuntu 24.04 GitHub-hosted VMs. Manual runs use an empty dependency repository. Jobs grant read-only repository access, disable persisted Git credentials and use a disposable Docker daemon. Keep deployment secrets and internal networks outside these jobs. Never promote PR artifacts.

## Maven bootstrap and recovery

Three first attempts failed fetching the Maven 3.9.11 ZIP before Maven started. See [48819644905](https://github.com/sujjeeth/BillingProduct/actions/runs/48819644905/attempts/1), [48819633738](https://github.com/sujjeeth/BillingProduct/actions/runs/48819633738/attempts/1) and [48362128545](https://github.com/sujjeeth/BillingProduct/actions/runs/48362128545/attempts/1). Wrapper 3.3.4 uses the [only-script distribution](https://maven.apache.org/wrapper/). On a cold Ubuntu runner it prefers quiet wget. A failed wget exits without trying curl. Its defaults provide no project-controlled retry budget or status diagnostics. Windows uses WebClient. Neither generated script rehashes an existing extracted installation. The logs cannot distinguish DNS, TLS, rate limits, incomplete transfers or a repository outage.

At commit `1193cea`, the [push run](https://github.com/sujjeeth/BillingProduct/actions/runs/48831919165) passed. The [PR run](https://github.com/sujjeeth/BillingProduct/actions/runs/48832131097) recorded four HTTP 429 responses from Maven Central despite waits of 2, 4 and 8 seconds. Bootstrap exited before application tests or scans. The previous logs did not record Retry-After.

[bootstrap_maven.py](../../ops/bootstrap_maven.py) accepts the reviewed wrapper configuration and an empty, absolute MAVEN_USER_HOME. The first request uses [Maven Central](https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.11/apache-maven-3.9.11-bin.zip). A transient failure allows the [Apache release archive](https://archive.apache.org/dist/maven/maven-3/3.9.11/binaries/apache-maven-3.9.11-bin.zip) to supply the same ZIP. The allowlist contains these two exact HTTPS URLs. Environment overrides, redirects and permanent failures stop the bootstrap. A checksum mismatch on either host aborts before extraction. Each transfer starts with fresh ZIP and header files in private temporary storage.

There are at most four transfers across both hosts and a 360-second monotonic deadline. The connect limit is 10 seconds. Central gets up to 90 seconds per transfer. The archive can use the remaining budget to complete a slower transfer. Both the subprocess timeout and curl time limit respect the deadline. Before retries, the helper samples a random wait in the range 2–4, 4–8 or 8–16 seconds respectively. A longer host cooldown takes precedence. The helper reads Retry-After seconds or HTTP dates from the final response to a retryable HTTP failure. A 429 puts that host on cooldown for at least 60 seconds, including when the header is absent or malformed. The other host remains eligible under its own cooldown. If neither host becomes eligible within budget, bootstrap exits. Selected transport failures and HTTP 408, 429, 500, 502, 503 and 504 permit another attempt. Logs identify the source, status, curl code and scheduled wait without printing response headers or bodies.

The two pins cover the same ZIP bytes. Check [Apache's independent archive checksum](https://archive.apache.org/dist/maven/maven-3/3.9.11/binaries/apache-maven-3.9.11-bin.zip.sha512) against [Central's checksum](https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.11/apache-maven-3.9.11-bin.zip.sha512) when updating. The build never downloads a replacement trust value.

- Apache SHA-512 `03e2d65d4483a3396980629f260e25cac0d8b6f7f2791e4dc20bc83f9514db8d0f05b0479e699a5f34679250c49c8e52e961262ded468a20de0be254d8207076`
- Wrapper SHA-256 `0d7125e8c91097b36edb990ea5934e6c68b4440eef4ea96510a0f6815e7eeadb`

During S1.1 verification, a controlled Central 429 selected the live archive. The two independent HTTPS downloads matched byte for byte (9,278,421 bytes) and passed both pins. The 21 bootstrap fixtures cover rate limits, cooldowns, interrupted transfers, integrity failures, budget expiry and atomic publication. Both normal and empty-cache Maven builds passed all 46 mandatory tests. Hosted acceptance requires successful push and PR #3 runs for the updated commit, including the complete foundation and security checks.

The helper extracts the verified bytes in private staging and renames the complete tree into the wrapper's URL-derived location on the same filesystem. The Unix script uses a 32-bit hash and Windows uses SHA-256 of the URL. Those keys select a directory. The content hashes verify ZIP integrity against reviewed pins. Review the location calculation and both launchers whenever upgrading the wrapper. CI runs the wrapper version check, exports the fresh home to subsequent steps including Flyway and provenance, then runs clean verify once. There are no application retries.

Each run bootstraps its own verified Maven distribution. The JDK and Trivy databases are outside the dependency cache. Local Maven uses its usual repository unless explicitly given an isolated one.

## Maven dependency resolution

PR #3 at head `273724c879676b07b0237dec78af46a043387311` verified the distribution from Apache's archive, then failed resolving `org.springframework.boot:spring-boot-starter-parent:pom:4.2.0` from Central with HTTP 429. Maven stopped before compilation. GitHub checked out merge candidate `c13b9fe2786086a05fc63e55a136388ad8d3625d`. The concurrent push and PR jobs each started with empty repositories. Their overlap establishes duplicate cold resolutions. The logs do not identify the rate-limit bucket, request totals or a shared egress IP. [Failed PR](https://github.com/sujjeeth/BillingProduct/actions/runs/48926031383) · [Successful push](https://github.com/sujjeeth/BillingProduct/actions/runs/48926023840)

Maven 3.9.11 bundles Resolver 1.9.24. Its default native HTTP transport handles 429 and 503. The original workflow used its defaults of three retries, a 5-second base interval and a 300-second maximum interval. The basic connector and breadth-first dependency collector each default to five threads. The PR log reports the final transfer error. A local debug fixture identifies the transport. The project now sets the native transport explicitly and limits both pools to two threads. These are per-pool limits. [Resolver configuration](https://maven.apache.org/resolver-archives/resolver-1.9.24/configuration.html)

The configured retry count is 3, interval is 15000 ms and intervalMax is 120000 ms. A 429 or 503 gets up to four HTTP attempts. The native handler accepts Retry-After seconds or an HTTP date. With a missing or unparseable header it waits 15, 30 and 45 seconds. A requested wait above two minutes ends the transfer. The build step expires after 20 minutes and the job after 40 minutes. The workflow invokes clean verify once. A checksum error, test failure or security finding can fail the job. [Native handler implementation](https://github.com/apache/maven-resolver/blob/maven-resolver-1.9.24/maven-resolver-transport-http/src/main/java/org/eclipse/aether/transport/http/HttpTransporter.java)

CI mirrors all artifact and plugin repositories to Maven Central over verified HTTPS, disables HTTP redirects and applies strict Maven checksums to downloads. The verified Apache archive fallback serves only the wrapper distribution. A checksum returned by Central establishes transfer integrity. The local repository also needs an independent check because Maven may reuse previously downloaded bytes without revalidating them.

### S1.4 incident and cache policy

The three full logs show the same key ending in `f25ae5e751d2d302d20b8499a5a2cbd7b47c3b5558c73ea964e970fe0d5cc571`. The cache API listed a 127,543,614-byte entry on `refs/heads/backend-dhanusri`.

| Run | Resolution evidence |
|---|---|
| [Integration 49003006487](https://github.com/sujjeeth/BillingProduct/actions/runs/49003006487) | Miss. Clean verification resolved 707 files. Flyway completed the 722-file set. The successful trusted job saved it. |
| [PR 4 · 49003666407](https://github.com/sujjeeth/BillingProduct/actions/runs/49003666407) | Merge candidate `083de0d8` restored all 722. Flyway ran offline and verification passed. |
| [Integration 49004739639](https://github.com/sujjeeth/BillingProduct/actions/runs/49004739639) | Merge `319de97` changed only documentation. The push found the exact key in lookup-only mode, forced CACHE_HIT false and restored zero files. The archive recovered the distribution 429. A separate Central HTTP 429 on spring-boot-starter-parent 4.2.0 then blocked project loading before compilation. |

[Selection policy](../../ops/ci_cache_policy.py) compares the checked-out candidate with the PR base or the push's previous commit. Full history avoids changed-file API limits. The `foundation` job checks out the event SHA for PRs, including the proposed merge. Existing PR cancellation and push triggers remain in force.

| Event or condition | Repository | Publication |
|---|---|---|
| Routine PR, integration or default branch push | Exact verified hit, otherwise a fresh repository | Only a successful push to `refs/heads/backend-dhanusri` may save a missing entry |
| Dependency input changed, including a revert to a previously cached version | Forced cold | Same integration-only rule |
| Initial push or unavailable comparison commit | Forced cold | Same integration-only rule |
| Manual dispatch on backend-dhanusri | Forced cold | Never |
| Weekly Monday 03:17 UTC | Forced cold on the current backend-dhanusri tip | Never |

The v2 key uses Ubuntu 24, runner OS/architecture, Temurin 21, Maven 3.9.11 and a SHA-256 fingerprint of all tracked POMs, `.mvn/` (including settings and the reviewed inventory), both wrappers, the bootstrap, policy, cache, Flyway and smoke implementations and this workflow. The same set drives change detection. Both v2 rollout events will start cold. Subsequent unrelated changes reuse the same key. There are no restore prefixes.

**Activation dependency.** [Scheduled workflows run on the default branch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). At review the default `frontend` had no workflows. A backend-only merge cannot activate the timer or expose [manual dispatch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch) by itself. Repository owners must arrange an approved default-branch workflow or default-branch change. Verify a real scheduled run checks out the backend revision recorded in provenance. Every scheduled failure stays red. Investigate the failed phase and service response before a rerun. A later warm success does not clear the incident.

### Dependency cache trust and updates

The [restore and publication implementation](../../ops/maven_cache.py) accepts an exact key and a complete bundle of reviewed public release POMs and JARs only. It verifies every blob against the checked-out SHA-256 inventory, creates approved Central markers in staging and installs atomically. Partial hits, unexpected files, altered hashes, symlinks and mismatched keys fail. A genuine miss starts empty. Build products, credentials, Maven homes, settings, transfer metadata and snapshots never enter the bundle.

CI creates an origin-specific [Maven Resolver trusted checksum summary](https://maven.apache.org/resolver-archives/resolver-1.9.24/configuration.html) from the reviewed lock on every path. Missing or changed pins fail resolution in addition to strict transport checksums. Normal `clean verify` stays online because CycloneDX needs online mode. The report checker requires the SBOM. [Flyway](../../ops/ci-flyway.md) resolves any plugin dependencies on a cold preflight and runs migration and validation offline. Check the final repository for unknown or missing releases and incorrect origins before scanning. Recheck all bytes at packing.

Separate pinned [restore](https://github.com/actions/cache/blob/55cc8345863c7cc4c66a329aec7e433d2d1c52a9/restore/action.yml) and [save](https://github.com/actions/cache/blob/55cc8345863c7cc4c66a329aec7e433d2d1c52a9/save/action.yml) actions keep publication after all gates and artifact uploads. [GitHub scopes PR caches to the merge ref](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#restrictions-for-accessing-a-cache). PR jobs have no publisher. Keep checkout credentials disabled, protect integration and review changes to workflow, code and lock together. A digest list cannot defend against approval of malicious changes to the trust policy itself.

For an intentional dependency change, use an isolated maintainer repository and the strict Central settings to resolve the candidate, including the Flyway info goal. Generate `python -B ops/maven_cache.py inventory <repository>`, compare new coordinates and hashes with an independent resolution and investigate any changed release bytes. Submit the reviewed ASCII inventory with the change. CI never generates or approves new pins automatically. Invalidate a damaged hosted entry before retrying. Require a successful cold PR and integration run, publication, then exact restoration on both a routine PR and a routine integration push.

### External downloads

| Dependency | Evidence and decision |
|---|---|
| Maven 3.9.11 distribution | Bootstrap is independent of the dependency cache. Both successful runs used Central. The failed run verified the Apache archive fallback. Retain both official sources, fresh installation and pinned integrity checks. |
| Maven dependencies and plugins | The two successes took 49.522 and 34.559 seconds for Maven on different runners. The avoidable parent download is demonstrated. Use exact restoration without claiming a timing guarantee. |
| Docker and PostgreSQL | Retain digest pins, fresh image verification, ephemeral containers and an uncached runtime build. No base image transfer error caused this incident. |
| Ubuntu packages | Both successful builds fetched 28.5 MB of indexes and 23.4 MB of updates. Preserve fresh indexes, security upgrades and minimum patched package checks. |
| Trivy databases | Both successful runs downloaded the vulnerability and Java databases separately. Keep the clean volume, current downloads, blocking thresholds and sanitized evidence. No database cache is shared. |
| Actions and Java | Retain full action commit pins and Java 21 setup. Action setup completed on all three runs. There is no evidence to justify a new mirror, self-hosted runner or shared tool cache. |

### Reproduce the bootstrap on Windows

Use a fresh PowerShell session from the repository root. Run the checks below before the remaining [QA steps](../qa/README.md). Keep this session for the smoke test. Close it afterward and discard only that dedicated temporary directory. Ordinary direct wrapper commands retain their original local cache behavior.

```powershell
python -B ops/test-bootstrap.py
if ($LASTEXITCODE) { throw 'Bootstrap tests failed' }
$env:MAVEN_USER_HOME = Join-Path $env:TEMP ("schoolbilling-" + [guid]::NewGuid())
python -B ops/bootstrap_maven.py
if ($LASTEXITCODE) { throw 'Bootstrap failed' }
.\mvnw.cmd -v
if ($LASTEXITCODE) { throw 'Wrapper check failed' }
.\mvnw.cmd -B -ntp clean verify
if ($LASTEXITCODE) { throw 'Build failed' }
python ops/check-reports.py
if ($LASTEXITCODE) { throw 'Report validation failed' }
python ops/test-gates.py
if ($LASTEXITCODE) { throw 'Gate self-test failed' }
python -B ops/test-scan-evidence.py
if ($LASTEXITCODE) { throw 'Evidence self-test failed' }
```

On Ubuntu use `export MAVEN_USER_HOME="$(mktemp -d)"`, `python3` and `sh ./mvnw` as in the workflow. After an interruption use a new empty directory. Never point the bootstrap at your regular .m2 folder. On exhaustion check Central availability, DNS, outbound HTTPS and rate limits using the recorded codes. On any digest mismatch stop, compare the reviewed release sources and investigate interception or a wrong version. Do not change a pin to match an unexplained download. Investigate test, migration and scanner failures in their own steps.

## GitHub Actions runtime

The workflow uses full upstream action release commits. The checkout, Java setup and upload pins were checked on 11 December 2026 and the cache pin on 12 December 2026. Each manifest declares Node 24. Review the relevant inputs and runtime on each update.

| Action | Previous | Selected release and commit | Preserved settings |
|---|---|---|---|
| checkout | v4.2.2 | [v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) · [3d3c42e5aac5ba805825da76410c181273ba90b1](https://github.com/actions/checkout/blob/3d3c42e5aac5ba805825da76410c181273ba90b1/action.yml) | Full history, no credential persistence |
| setup-java | v4.7.1 | [v6.3.0](https://github.com/actions/setup-java/releases/tag/v6.3.0) · [d1374f8ac74474200d16ef8ecee22c7ae7a51880](https://github.com/actions/setup-java/blob/d1374f8ac74474200d16ef8ecee22c7ae7a51880/action.yml) | Temurin 21, no settings overwrite, no shared cache |
| upload-artifact | v4.6.2 | [v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) · [cf430e030ddbb5b0abf93d22962f4752f3646cd9](https://github.com/actions/upload-artifact/blob/cf430e030ddbb5b0abf93d22962f4752f3646cd9/action.yml) | Required files, 14 days for sanitized evidence and 7 days for verified assets |
| cache/restore and cache/save | — | [v6.1.0](https://github.com/actions/cache/releases/tag/v6.1.0) · `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` | Separate restore and gated publication, digest-verified dependency blobs |

## Verification gates

The clean job requires the named Maven cases, XML counters, test outcomes, CycloneDX inventory and PostgreSQL scenarios. The negative fixture harness tests missing reports, missing tests, skipped cases, inconsistent totals, errors, failures and a missing inventory. Containers must pass constrained startup and shutdown. The scan job uses a pinned Trivy image without a Docker socket mount. It checks the checkout, fetched Git text history in Actions, Java inventory, OS and application image. Any secret, HIGH/CRITICAL vulnerability, missing report, missing inventory or scanner error blocks the job. Keep raw scan reports private. A clean scan covers its scanner scope and database snapshot.

Retain the verified JAR, inventory, SHA256SUMS and unsigned repository, commit, run, toolchain and image identity. Recompute hashes from the original checkout paths before promotion. A separate reviewed trusted release workflow must sign attestations and verify the originating repository, protected ref and digest before deployment.

Use a clean checkout for release comparisons. Git-ignored files under `src/main/resources` can enter the JAR even when Git status is clean. Check `git ls-files --others --ignored --exclude-standard -- src/main/resources` before building locally. Keep private values outside the resource tree and never substitute a developer JAR for the verified artifact.

## Diagnosing a blocked container build

Open the foundation job's `security-evidence-<run>-<attempt>` artifact. Its JSON records per-scan status, package/advisory IDs, installed and fixed versions, severity sources, secret counts, image identity, scanner digest and database timestamps. An incomplete status means verification stopped before that result was established. The workflow retains this allowlisted report for 14 days on success or failure. Raw Trivy output can contain secret matches and source snippets and stays outside the published artifact. The verified JAR and provenance step require all checks to pass.

For a local reproduction, use the same commit, Linux architecture and pinned images. Run the Maven build, `docker build --pull --no-cache -t schoolbilling-stage2:verify .`, `python ops/smoke.py` and `python ops/scan.py`. Set GITHUB_ACTIONS=true only for the local scan process to include fetched Git history. Read target/security-evidence.json. Each scan invocation starts with a new Trivy cache volume, downloads both databases and removes the volume on exit. Two runs on the same day can use different advisory snapshots.

## Updating the runtime

The Dockerfile pins the official Temurin 21 JRE on Ubuntu Resolute by OCI digest. The Linux/amd64 manifest stayed the same across the original and then-current general Temurin 21 tags during this incident. A tag refresh alone would have retained the affected packages. The build installs signed Ubuntu updates and requires all four glibc binaries to meet the Ubuntu release's fixed version. Package revisions may advance between builds. Promote the exact scanned image digest and retain the corresponding report.

On an Ubuntu or Temurin security notice, and during regular dependency review, resolve the official tag and architecture manifest, review the proposed digest and distribution, build without cache, inspect the installed packages and rescan. Reassess version floors against the new distribution before changing release families. Require the full Maven, PostgreSQL and constrained-runtime checks for each refreshed image. Sujjeeth owns the change and Dhanusri independently verifies the resulting evidence.

### Embedded runtime tools

The [PR #16 scan](https://github.com/sujjeeth/BillingProduct/actions/runs/50266383751) reported six HIGH findings in Go `stdlib v1.27.3`. The same records were UNKNOWN in the [earlier integration scan](https://github.com/sujjeeth/BillingProduct/actions/runs/49456867254). The PR changed only approval documentation. The scanner identified Go Vulnerability Database advisories and did not specify a separate severity source. See [97044](https://pkg.go.dev/vuln/GO-2026-7051), [97047](https://pkg.go.dev/vuln/GO-2026-7052), [97048](https://pkg.go.dev/vuln/GO-2026-7037), [97049](https://pkg.go.dev/vuln/GO-2026-7039), [97050](https://pkg.go.dev/vuln/GO-2026-7038) and [97053](https://pkg.go.dev/vuln/GO-2026-7049). All six have a fix in Go 1.27.5 on the affected release line.

Ubuntu supplies `/usr/bin/pebble` outside the dpkg inventory. Updating OS packages leaves its compiled Go library in place. The application starts Java directly and uses curl for health checks. The Dockerfile removes this unused supervisor after package updates and fails if the command remains on PATH. The original upstream layer still contains the file. Check the final runtime filesystem and the full Trivy image inventory on every base refresh. If a future entrypoint needs a supervisor, review its provenance and rebuild or obtain a maintained, patched binary before changing this policy.

For the pinned Linux/amd64 base, the manifest was `sha256:aefbdc418c9bc16e06e91394d74dfd3bb2084a59b9e6c0f4e2a87beff5d5cc0e` on 23 December 2026. The current official `21-jre-resolute` tag resolved to that same platform manifest. When investigating a new `gobinary` finding, inspect the affected target in local `target/image.json`. Keep raw reports private. Require a fresh scan with zero HIGH, CRITICAL or secret findings and retain the sanitized report with the exact image ID.

### Embedded Tomcat

On 23 December 2026 a fresh scan of the integration build also blocked `tomcat-embed-core` 11.0.27 for [CVE-2026-118028](https://tomcat.apache.org/security-11.html). Apache rates it Important. Trivy's GitHub advisory source rates it CRITICAL. Apache lists 11.0.29 as the first released fix and 11.0.30 includes further security fixes. The project overrides Spring Boot 4.2.0's `tomcat.version` once for core, EL and WebSocket. The three JARs and three POMs are pinned in the reviewed Maven inventory.

At the next Boot update, remove the override when the managed version includes these fixes, refresh the reviewed inventory and verify the versions in both the SBOM and packaged JAR. Recheck Maven Central artifacts against the [Apache Tomcat release keys](https://downloads.apache.org/tomcat/tomcat-11/KEYS) and require cold verification on the PR and integration runs.

## Repository owner

Require the foundation check on the default branch, enforce reviews for changes to workflows, scripts, Maven configuration, security code and migrations, restrict force pushes and require approval for external contributor workflows. Limit Actions to reviewed SHA pins, read-only tokens and isolated ephemeral runners. Enable secret scanning, push protection and dependency alerts. Keep deployment secrets in separate protected environments with reviewers, restricted refs and short-lived credentials. Run the full workflow on the authorized repository and inspect fetched history. Confirm retention, provenance verification and rollback before release.
