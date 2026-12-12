# Phase 1.3 acceptance report

**READY for the next implementation gate.** This decision accepts the database and security design for staged implementation. It gives no authorization to process real school records, activate banking, purchase services or deploy to production.

The figures and gates below record the historical Phase 1.3 review. The [current S2.1 catalog](catalog-review.md) supersedes its banking proposal. The [final audit](foundation-audit.md) records the revised catalog, rerun tests and outstanding gates.

## Initial acceptance evidence

| Check | Observed result | Limit |
|---|---|---|
| Design coverage | All twenty requested deliverables mapped in the [architecture index](README.md). Dictionary contains 96 distinct table entries with module, columns, keys/rules, lifecycle, access family and retention class | 9 tables exist in V1. The remaining 87 are proposed |
| Internal consistency | Checked all 191 explicit FK-target references in the dictionary. All resolve to dictionary tables. All 96 table names occur in the ten Mermaid ER diagrams, including the master view. Compared actual V1 CREATE TABLE names against the dictionary | Structural source check. Future physical migration DDL must be separately compiled and tested |
| Existing foundation | Inspected checked-in migration, grants, Java boundary, OpenAPI, prior report and local Surefire/Failsafe XML: 3 unit, 2 architecture and 22 integration tests with zero reported failures, errors or skips | Prior Stage 1 evidence. The Java suite was not rerun for this design-only change |
| Disposable PostgreSQL 17.12 | Ran the [PowerShell probe runner](probes/run.ps1) using a fresh container, tmpfs and no external network. The restricted login committed a balanced journal. An unequal journal failed deferred validation and left no header. Appending to a posted header failed | Small synthetic mechanism model with integer identifiers; target source/audit/outbox commands remain implementation tests |
| RLS and FK checks | Transaction-local tenant reset hid rows after commit. A foreign-school header insert was denied. The second school could neither see the first journal nor attach a line to its parent | Tests cover the fixture policies. Hosted grants, service roles, storage and all new tables require separate evidence |
| Decision consumption | Stale version and opposite decision affected zero rows. Correctly bound consumption changed one row on first use and zero on replay | Database predicate only. OTP cryptography, delivery, identity proofing, expiry abuse and multi-request rate limits await implementation |
| Concurrency | pgbench ran two independent sessions each attempting 80.00 against the same 100.00 obligation. Both transactions completed. Final balances were 20.00 in school A and 100.00 in school B | The guard permits one debit. This test establishes neither production throughput nor full journal correctness |
| Review | Reviewed tenant crossing, role bypass, posting/closing races, duplicate payments, OTP replay, bank imports and scope, audit tampering, worker crash windows and recovery. Design corrections and residual tests are recorded in [review and tests](review.md) | Independent human security/accounting review and a restore drill are outstanding |

The first disposable setup attempt encountered a PostgreSQL trigger-name syntax error. The corrected runner subsequently completed from an empty container, including its final decision-consumption and concurrency checks. The runner cleans up its own container. To repeat from the repository root with Docker Desktop running:

```powershell
& .\docs\architecture\probes\run.ps1
```

## Decisions and open gates

- **Owner with accountant:** approve fee recognition, chart and opening trial balance, concessions/refunds, treatment of dishonoured cheques, fiscal-year defaults and payroll/statutory handling before financial posting.
- **Owner with participating schools:** confirm the authorized correspondent, independent recovery and cooling-off rules, high-risk step-up thresholds, close/reopen exceptions, receipt numbering and approved principal/correspondent recipients.
- **Integration inputs:** the master plan and current API were available; the 17 referenced frontend specs and original DF-01–DF-12 directive were unavailable. Obtain them for interface parity and directive traceability. DurableFlow also needs verified reuse rights, pinned revision, hosted CI, tenant adaptation and crash-safe submission. No provider or banking entitlement has been validated.
- **Operational release gates:** qualified Indian legal/privacy and accounting review, retention terms, manual bank mandate and account scope, production-like Supabase privileges/extension/TLS tests, independent security review, restore and workload tests. Recovery targets require measured evidence and an approved budget.
- **Next phase:** perform the master plan's Stage 2 foundation gap check against the existing V1 implementation, then implement Stage 3 permissions and independently verified contact/approval migrations in small slices. Ratify financial policies before Stage 4 ledger commands.
