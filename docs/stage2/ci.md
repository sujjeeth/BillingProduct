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

### Dependency cache trust and updates

The cache contains only release POMs and JARs in the SHA-256 inventory. A successful integration push can publish blobs that carry the Central repository marker and match their expected digest. A consumer verifies each blob against the checked-out inventory, reconstructs approved paths and origin markers in staging, then atomically installs the repository. An unknown or corrupt blob fails the step. A miss starts empty. A partial set of valid blobs allows Maven to fetch missing coordinates from Central. Application outputs, credentials, settings, transfer metadata, snapshots and Maven installations are excluded. Fork PRs may read eligible base-branch caches, so all cached bytes must be public. [GitHub cache access rules](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)

Only a push to `backend-dhanusri` stages and saves a missing key, after all verification and artifact steps succeed. That push always builds cold. PR jobs use the separate restore action and have no save step. GitHub scopes caches created by PR runs to their merge refs. Trusted integration builds never consume those entries. Protect the integration branch and require review of POM, lock, workflow and validator changes. Anyone able to replace both a digest and its trust policy can change which bytes a build accepts. The pinned action's restore-only entry point supports exact-hit output and lookup-only mode. [Restore manifest](https://github.com/actions/cache/blob/55cc8345863c7cc4c66a329aec7e433d2d1c52a9/restore/action.yml) · [Save manifest](https://github.com/actions/cache/blob/55cc8345863c7cc4c66a329aec7e433d2d1c52a9/save/action.yml)

The key includes the namespace, runner OS/architecture, Ubuntu 24, Temurin 21, Maven 3.9.11, all POMs, the wrapper and Maven configuration, the hash inventory, validator and workflow. Publication uses the same key as lookup. Consumers require an exact hit. For an intentional dependency update, run strict `clean verify` against the CI settings and a fresh repository. Run `python -B ops/maven_cache.py inventory <repository>`, review the coordinate and digest changes against independently resolved artifacts, then update `.mvn/ci-dependencies.sha256` as ASCII in the same PR. Investigate any changed bytes for an existing release. On suspected poisoning, invalidate the affected GitHub cache and bump the namespace before resuming use. An uncached merge candidate must succeed even before the new key can be published.

PR verification retains the existing `foundation` check against the GitHub merge ref. New commits cancel older runs for that PR. Pushes to `backend-dhanusri` and the default branch `frontend` still run automatically. A feature branch receives automatic checks when its PR opens or updates. Require the current merge candidate's successful check in branch protection. For hosted acceptance, verify a complete PR run, a cold integration push that publishes a missing key, then a subsequent PR with the same dependency configuration that restores the base-branch entry and revalidates its bytes. A manual dispatch exercises cold verification independently.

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

## Repository owner

Require the foundation check on the default branch, enforce reviews for changes to workflows, scripts, Maven configuration, security code and migrations, restrict force pushes and require approval for external contributor workflows. Limit Actions to reviewed SHA pins, read-only tokens and isolated ephemeral runners. Enable secret scanning, push protection and dependency alerts. Keep deployment secrets in separate protected environments with reviewers, restricted refs and short-lived credentials. Run the full workflow on the authorized repository and inspect fetched history. Confirm retention, provenance verification and rollback before release.
