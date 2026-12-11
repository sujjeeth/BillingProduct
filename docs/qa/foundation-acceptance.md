# Assignment 01 · Foundation QA acceptance

**10 December 2026 · Local QA passed. Hosted verification pending.** This report covers the QA working tree on `test/dhanusri-foundation-qa`. Dhanusri is the assigned reviewer and maintainer. Human sign-off and publication are outstanding.

## Baseline and scope

The published PR target `backend-dhanusri` resolved to `a2eec44a67773c9c5ee7d74c21c7b30436fcf659` by remote reference and GitHub inspection. The separate `fix/backend-container-security` tip was `dbbc50c4c0bbdc5d0a1d32ce33daf9e26e519fd3`. That revision was absent from the target at inspection. No merged remediation PR was found. The QA branch starts at the published target. This records branch ancestry without claiming reviewer approval.

The [earlier Stage 2 report](../stage2/acceptance.md) provides historical context for 37 Maven tests. This assignment adds eight integration regressions and one money boundary test, preserves the original cases and makes all 46 mandatory in the [report checker](../../ops/check-reports.py). The optional Postman launcher runs separately. There are no production source, migration, frontend, banking design, workflow or authentication changes.

## Observed local evidence

Run the [handbook commands](README.md#reproduce-locally) and [Newman instructions](../../qa/postman/README.md) to regenerate evidence. Tests used Java 21, local Docker, disposable PostgreSQL 17 and synthetic users. A clean build ran in an isolated copy of the working sources to preserve existing generated security reports in the main checkout. The counts below describe one run of each suite, without adding retries.

Check | Executed | Passed | Failures | Errors | Skipped | Evidence
---|---:|---:|---:|---:|---:|---
Surefire | 10 | 10 | 0 | 0 | 0 | ArchitectureTest 3, HostedAuthTest 1, MoneyTest 4, DeploymentTest 2
Failsafe | 36 | 36 | 0 | 0 | 0 | FoundationIT XML and BUILD SUCCESS
**Maven clean verify** | **46** | **46** | **0** | **0** | **0** | target/surefire-reports and target/failsafe-reports in clean copy
PostgreSQL business assertions | 21 | 21 | 0 | 0 | 0 | [Probe](../architecture/probes/run.ps1) completed successfully
Newman requests | 37 | 37 | 0 | 0 | 0 | [Matrix](api-test-matrix.md) and target/newman-summary.log
Newman assertions within those requests | 111 | 111 | 0 | 0 | 0 | Three checks per request
Opt-in PostmanRun launcher | 1 | 1 | 0 | 0 | 0 | Separate Maven test invocation

The SQL concurrency workload completed 2 of 2 transactions with zero failures. Final remaining balances were A 20.00 and B 100.00. The probes are separate model checks. They do not establish implemented financial endpoints.

The [collection](../../qa/postman/foundation-api.postman_collection.json) passed Postman v2.1 Draft 4 schema validation using Ajv with format validation disabled. Both JSON files parsed. The environment contained 12 distinct empty enabled entries. Newman 6.2.3 exercised all seven folders against a fresh server and verified all eight documented method/path pairs, including GET and PUT on the same settings path. The final launcher saved the result without sending child-process output through Surefire's native channel.

Both Python CI checks passed. The fixture suite accepted complete evidence and rejected a missing report, omitted case, skipped case, inconsistent total, failure, error and missing inventory. An additional local mutation check removed each named case separately from temporary XML copies, adjusted the suite count and ran the checker. All 46 omissions were rejected by name.

## Security and defects

The [authentication](authentication-testing.md) and [tenant](tenant-isolation-testing.md) checks passed, including revoked or inactive access, invalid tokens, two-school denials, hidden foreign parents, unchanged B settings and cleared transaction scope. Competing HTTP writes produced one 200, one 409 and one audit event. The test pool uses one connection to exercise reuse. This does not measure multi-connection throughput.

No new reproducible application defect was observed. No production fix was applied. The [previous hosted foundation failure](https://github.com/sujjeeth/BillingProduct/actions/runs/48356405686/job/148490707928) reported four HIGH or CRITICAL image findings. The security remediation branch requires separate review and integration by Sujjeeth. This QA run did not repeat the container security scan or run GitHub Actions. Existing security gates remain blocking. Recheck target ancestry and require the full hosted workflow after authorized publication.

## Handoff decision

Local Assignment 01 is ready for Dhanusri's review. The [20 financial](financial-regression-plan.md), [14 manual banking](manual-bank-verification-tests.md) and [14 employee](employee-management-acceptance.md) scenarios remain PLANNED. Employee implementation awaits approval of schema, lifecycle, permission, audit and API contracts. No release, commit, merge, push or authorship change is implied.
