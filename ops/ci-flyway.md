# S1.3 · Flyway runtime verification

## Incident evidence

The [failed PR run](https://github.com/sujjeeth/BillingProduct/actions/runs/48942623758) restored 707 reviewed files. The [reference push](https://github.com/sujjeeth/BillingProduct/actions/runs/48933553578) started cold. Both exposed the same Central settings and isolated repository path to the runtime step. Both passed the test suite, including V1/V2 migration on the separate Testcontainers database.

On the PR, the distribution request received HTTP 429 and the verified Apache archive recovered at 06:38:43 UTC. The disposable runtime database became ready at 06:40:26. The wrapper timed out at 06:45:26. The reference went from database startup to completed staging SQL in 3.1 seconds. The old wrapper discarded stdout, leaving no evidence of the last plugin operation, HTTP response, JDBC session or lock wait during the timeout.

Restoring the original 707 digests and running the original goals offline reproduced a missing Flyway Maven plugin. A clean verify resolves the Flyway test libraries but does not execute the plugin. Resolving its info goal added 15 release files, including the 12.11.0 plugin and its Commons Text and Jackson dependencies. The inventory now covers 722 files. This closes a demonstrated runtime download dependency. The exact wait in the failed hosted process remains unknown.

## Execution and failure handling

1. Keep the verified wrapper, Central-only settings, strict Maven checksums and isolated repository from the workflow. The runtime compares CI_MAVEN_REPOSITORY with MAVEN_ARGS. An absent CI path, unexpected origin or digest mismatch fails closed. Only the trusted integration push may publish a cache after all checks pass.
2. Run normal clean verify with the mandatory evidence checker. CycloneDX requires online mode to generate the SBOM, even with a complete cache. Keep the Docker build, disposable SQL probes and all security gates.
3. Smoke checks the mapped loopback port, migrator login and history-schema privilege. Flyway info uses the host JDBC URL and the same credentials as the migration. On a complete reviewed repository it runs offline. Missing artifacts may resolve only during preflight in CI. Recheck the inventory before migration. Standalone local smoke without CI_MAVEN_REPOSITORY resolves info using the local wrapper settings.
4. Run migrate and validate together offline exactly once. Never retry a failed migration automatically. Check the six isolation assertions, runtime restrictions, artifact digest, health probes, outage recovery, log safety and graceful shutdown.

| Boundary | Limit and action |
|---|---|
| Workflow | 40 minutes overall. Individual step limits share that ceiling and cannot extend it. |
| Setup and verification | Wrapper download budget 360 seconds within an 8-minute step. Resolver and process fixtures 5 minutes, Maven verification 20, business probes 5. |
| Packaging and gates | Docker build 10 minutes, smoke 12, security scans 12. A failed gate blocks publication. |
| Smoke | Monotonic 90-second readiness windows with bounded individual probes. Seed and verification SQL each have 30 seconds. Container and network removals each have 20 seconds. |
| Flyway | 180 seconds for info and 120 seconds for offline migration plus validation. JDBC connect 5 seconds, socket read 30 seconds, server lock timeout 10 seconds and Flyway lock retry count 10. These settings apply only to the disposable database. |
| Timeout | Sample only aggregate migrator, waiting and blocked counts with a 5-second cap. Stop the POSIX process group or Windows process tree and reap the wrapper. Cleanup and diagnostics are outside the two command budgets. |

Use the phase, elapsed time, exit status and fixed progress labels for triage. A transfer error belongs to preflight. An offline miss requires inventory and repository review. A lock timeout requires checking the disposable database and concurrent actors. A migration checksum or validation error must remain blocking. Keep raw output, SQL, environment variables and connection details out of evidence.

## Updating the reviewed cache

For a dependency change, use a fresh repository and the workflow settings. Run normal clean verify, then exercise Flyway info and the offline goals on a disposable smoke database before generating the inventory with ops/maven_cache.py inventory. Review new release coordinates and compare the hashes against a second independent resolution. Investigate changes to an existing digest. Prove the resulting bundle restores into a fresh repository and passes the complete workflow. Use the same runner configuration for both phases.

Run ops/test-flyway-runtime.py alongside the existing bootstrap, resolver and evidence tests. Hosted acceptance needs a cold run with the new key, a successful trusted integration publication, then a PR restoring all reviewed files and completing offline Flyway, runtime and security verification. A documentation-only PR must include the updated base in its tested merge candidate to exercise this change.
