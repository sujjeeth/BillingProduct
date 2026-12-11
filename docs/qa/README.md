# Foundation QA handbook

Dhanusri owns QA, documentation and the assigned backend share (25%). Sujjeeth owns the remaining backend work (75%) and reviews security and architecture. Devanishanth owns frontend development. The working branch is `test/dhanusri-foundation-qa` and the PR targets `backend-dhanusri`. See the [acceptance report](foundation-acceptance.md) before deciding what can ship.

## Reproduce locally

Use a trusted checkout, JDK 21, Docker Desktop in Linux-container mode, PowerShell and Python 3. Use a local Docker context. No hosted database, production configuration, real account or bank access is needed. Run in the repository root. The clean goal replaces generated files in target, so retain any previous evidence you need first. Stop on a command failure.

```powershell
git status --short --branch
git rev-parse HEAD
java -version
docker version
python --version
.\mvnw.cmd -B -ntp clean verify
python ops/check-reports.py
python ops/test-gates.py
.\docs\architecture\probes\run.ps1
```

1. Compare the branch and base with [the recorded revision](foundation-acceptance.md). Do not reset or merge a colleague's work.
2. Verify starts a temporary PostgreSQL instance and the actual Spring application. Look for 10 unit and architecture checks and 36 integration checks. Surefire runs the former and Failsafe the latter. Inspect XML in `target/surefire-reports` and `target/failsafe-reports`. Never share raw XML that might include environment details.
3. The [checker](../../ops/check-reports.py) requires the named cases and dependency inventory. The [self-test](../../ops/test-gates.py) intentionally damages copies of evidence. PASS for a negative fixture means the checker rejected it. Keep all previous required names when adding new tests.
4. The [SQL probe](../architecture/probes/run.ps1) starts a separate network-isolated database. Check all 21 business assertions and the two-client balance check. It validates proposed invariants independently from the current application schema.
5. Follow the [Newman guide](../../qa/postman/README.md). Compare the output with the [test matrix](api-test-matrix.md), then explain the [authentication](authentication-testing.md) and [two-school boundaries](tenant-isolation-testing.md) using one successful and one denied request each.

## Review before adding features

- [Financial regression plan](financial-regression-plan.md) covers accounting invariants and replay.
- [Manual bank verification](manual-bank-verification-tests.md) covers the revised twice-daily observation process.
- [Employee Management](employee-management-acceptance.md) lists acceptance criteria and unresolved design decisions.

A PLANNED row has design evidence only. To promote a case, record the revision, fixture, command, actual result and redacted evidence. Mark a failed observation FAIL and link its defect. Use BLOCKED when the required environment is missing. Never infer a pass from an unexecuted case.

## Defects

Create one record per reproducible issue. Include a stable defect ID, severity and impact, owner, revision, affected method and path, preconditions, numbered steps and sanitized inputs, expected rule, actual status and behavior, correlation identifier, redacted evidence and retest result. Link the ID from the matrix. Assign architectural and security issues to Sujjeeth immediately. A cross-school disclosure or unauthorized write blocks acceptance. Keep secrets, personal data, database details and complete tokens out of defect records.

## Handoff

Review new files as well as tracked diffs. Only the authorized Dhanusri account may publish this assignment after review. Preserve genuine authorship and request a PR against the stated target. The [workflow](../../.github/workflows/verify.yml) additionally builds the image, runs constrained lifecycle and security checks, and records artifact identity. Local QA is only one part of that decision.
