# Build and release checks

Follow [local verification](../../README.md) with JDK 21, Python 3.9+, curl, Docker Linux and an online Maven wrapper. The build fixes the output timestamp, disables random BOM serials and uses UTC. Compare two clean outputs on an identical toolchain before claiming byte reproducibility.

The [workflow](../../.github/workflows/verify.yml) runs push and pull_request on a fresh Ubuntu 24.04 GitHub-hosted VM. It grants contents read only, disables persisted Git credentials and shared build caches, and uses no deployment secrets or privileged trigger. Testcontainers needs a disposable Docker daemon. Keep untrusted jobs off persistent runners and away from internal networks. Never promote PR artifacts.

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

No shared distribution, dependency or JDK cache is restored or published. Faster cold starts would come with a trust boundary for writable plugin and executable content. A PR cannot populate a cache for a trusted run here. A fresh hosted runner resolves dependencies as usual. Local Maven can still use its normal dependency repository. The isolated home controls the wrapper distribution only. Trivy continues to fetch both databases in a new volume.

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

All four action invocations use full upstream release commits. GitHub release tags, Git refs and the pinned action manifests were checked on 11 December 2026. Each manifest declares Node 24. Use the hosted runner with current Node 24 support. Review the relevant inputs and runtime on each update.

| Action | Previous | Selected release and commit | Preserved settings |
|---|---|---|---|
| checkout | v4.2.2 | [v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) · [3d3c42e5aac5ba805825da76410c181273ba90b1](https://github.com/actions/checkout/blob/3d3c42e5aac5ba805825da76410c181273ba90b1/action.yml) | Full history, no credential persistence |
| setup-java | v4.7.1 | [v6.3.0](https://github.com/actions/setup-java/releases/tag/v6.3.0) · [d1374f8ac74474200d16ef8ecee22c7ae7a51880](https://github.com/actions/setup-java/blob/d1374f8ac74474200d16ef8ecee22c7ae7a51880/action.yml) | Temurin 21, no settings overwrite, no shared cache |
| upload-artifact | v4.6.2 | [v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) · [cf430e030ddbb5b0abf93d22962f4752f3646cd9](https://github.com/actions/upload-artifact/blob/cf430e030ddbb5b0abf93d22962f4752f3646cd9/action.yml) | Required files, 14 days for sanitized evidence and 7 days for verified assets |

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
