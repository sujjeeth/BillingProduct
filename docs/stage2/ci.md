# Build and release checks

Follow [local verification](../../README.md) with JDK 21, Python 3.9+, Docker Linux and an online Maven wrapper. The wrapper pins Maven 3.9.11 with a SHA-256 verified against the Central ZIP and its SHA-512. The build fixes the output timestamp, disables random BOM serials and uses UTC. Compare two clean outputs on an identical toolchain before claiming byte reproducibility.

The [workflow](../../.github/workflows/verify.yml) runs push and pull_request on a fresh GitHub-hosted VM. It grants contents read only, disables persisted Git credentials and shared build caches, and uses no deployment secrets or privileged trigger. Testcontainers needs a disposable Docker daemon. Keep untrusted jobs off persistent runners and away from internal networks. Never promote PR artifacts. Official checkout v4.2.2, setup-java v4.7.1 and upload-artifact v4.6.2 were resolved against their upstream Git tags. Review dependency and action upgrades by immutable digest.

The clean job requires the named Maven cases, XML counters, test outcomes, CycloneDX inventory and PostgreSQL scenarios. The negative fixture harness tests missing reports, missing tests, skipped cases, inconsistent totals, errors, failures and a missing inventory. Containers must pass constrained startup and shutdown. The scan job uses a pinned Trivy image without a Docker socket mount. It checks the checkout, fetched Git text history in Actions, Java inventory, OS and application image. Any secret, HIGH/CRITICAL vulnerability, missing report, missing inventory or scanner error blocks the job. Keep raw scan reports private. A clean scan covers its scanner scope and database snapshot.

Retain the verified JAR, inventory, SHA256SUMS and unsigned repository, commit, run, toolchain and image identity. Recompute hashes from the original checkout paths before promotion. A separate reviewed trusted release workflow must sign attestations and verify the originating repository, protected ref and digest before deployment.

## Diagnosing a blocked container build

Open the foundation job's `security-evidence-<run>-<attempt>` artifact. Its JSON records per-scan status, package/advisory IDs, installed and fixed versions, severity sources, secret counts, image identity, scanner digest and database timestamps. An incomplete status means verification stopped before that result was established. The workflow retains this allowlisted report for 14 days on success or failure. Raw Trivy output can contain secret matches and source snippets and stays outside the published artifact. The verified JAR and provenance step require all checks to pass.

For a local reproduction, use the same commit, Linux architecture and pinned images. Run the Maven build, `docker build --pull --no-cache -t schoolbilling-stage2:verify .`, `python ops/smoke.py` and `python ops/scan.py`. Set GITHUB_ACTIONS=true only for the local scan process to include fetched Git history. Read target/security-evidence.json. Each scan invocation starts with a new Trivy cache volume, downloads both databases and removes the volume on exit. Two runs on the same day can use different advisory snapshots.

## Updating the runtime

The Dockerfile pins the official Temurin 21 JRE on Ubuntu Resolute by OCI digest. The Linux/amd64 manifest stayed the same across the original and then-current general Temurin 21 tags during this incident. A tag refresh alone would have retained the affected packages. The build installs signed Ubuntu updates and requires all four glibc binaries to meet the Ubuntu release's fixed version. Package revisions may advance between builds. Promote the exact scanned image digest and retain the corresponding report.

On an Ubuntu or Temurin security notice, and during regular dependency review, resolve the official tag and architecture manifest, review the proposed digest and distribution, build without cache, inspect the installed packages and rescan. Reassess version floors against the new distribution before changing release families. Require the full Maven, PostgreSQL and constrained-runtime checks for each refreshed image. Sujjeeth owns the change and Dhanusri independently verifies the resulting evidence.

## Repository owner

Require the foundation check on the default branch, enforce reviews for changes to workflows, scripts, Maven configuration, security code and migrations, restrict force pushes and require approval for external contributor workflows. Limit Actions to reviewed SHA pins, read-only tokens and isolated ephemeral runners. Enable secret scanning, push protection and dependency alerts. Keep deployment secrets in separate protected environments with reviewers, restricted refs and short-lived credentials. Run the full workflow on the authorized repository and inspect fetched history. Confirm retention, provenance verification and rollback before release.
