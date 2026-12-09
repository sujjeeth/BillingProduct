# Architecture review and database integration-test plan

This is a second-pass design review against failure cases. An external independent security and accounting assessment remains a release gate. Run the future implementation suite with synthetic schools A and B sharing natural identifiers, two accountant subjects, two distinct operators, a principal and a trusted correspondent. Tests use real PostgreSQL, actual restricted logins and independent client connections. Concurrency tests use barriers to force both ordering outcomes. Capture SQLSTATE, expected affected rows, persisted outcomes, returned correlation and report cutoffs. Reject skipped suites in CI.

| Risk or race | Required test and pass criterion | Evidence in this phase |
|---|---|---|
| Tenant crossing or role escalation | Exercise HTTP, direct SQL, views, every worker and export, cross-school composite FKs and reused connections after commit/rollback. No B data or privileged mutation under A | Limited mechanism probes now; prior V1 HTTP/SQL suite covers existing routes |
| Broken object/field authorization | Try accountant-only fields under principal/correspondent session, stale/revoked grants, unauthorized documents and expired signed URLs. Reject before data release | Design review; new routes pending |
| Unbalanced or mutable journal | Attempt empty, one-line, unequal, orphan, wrong-school, invalid account, forbidden mutation and line reassignment. Only complete, balanced same-school events commit | Balanced commit, unequal rollback, foreign-school insert/FK denial and append denial probed |
| Duplicate collections and over-allocation | Parallel identical intents, different keys with same source, payment versus concession and concurrent refund/reversal. Exactly one logical effect; open balance never negative; same intent returns same receipt | Two-client remaining-amount guard probed; full aggregate/intent paths pending |
| Cross-period/reopen | Pause post before day lock and race close and year close. Then reverse order. Open revision determines one legal outcome. Unauthorized reopen and dependent finalized successor prevent change | Design review; gated before ledger rollout |
| Incomplete atomic financial operation | Fail after each source, allocation, journal, sequence, audit and outbox write. Roll back all rows and original next number; neither report nor worker sees partial state | Deferred constraint rollback probed; full failure-injection suite pending |
| Self-approval, OTP replay and brute force | Same verified person via separate identities, rotated contact, prior request version, opposite action, concurrent verify, attempts and resends, expired link, expired OTP and lost response. Max one independent decision/application; failed guesses consume durable budget | Version/action mismatch and one-use DB predicate probed; delivery, cryptography, identity and rate-limit implementation pending |
| Authorization bypass after decision | Change beneficiary, amount, closed-day state or contact before application. Expect STALE with no journal and an auditable outcome. Race two executions; unique decision result wins | Design review; no live approval integration |
| Bank credential or feed integrity | Contract test exact read-only scopes, unauthorized school, revocation during fetch, unknown scopes, overlapping pages, unstable IDs, revised transaction, wrong-account line and ambiguous match. No credentials leave adapter; no journal from feed | Provider-neutral design; provider eligibility and evidence pending |
| Audit manipulation | Runtime UPDATE/DELETE/TRUNCATE and incorrect actor fail. Force mismatched financial_event, missing outbox, redacted PII, and unauthorized archive; off-system evidence verifies integrity after privileged changes | Prior V1 append-only evidence; independent archive and target actor union pending |
| Worker crash or uncertain external result | Kill at claim/submit/ack/provider-success boundaries with test adapter, use stale lease and old handler version, replay signed webhook. One logical effect or explicit UNKNOWN; no double send after restore | DurableFlow documented submission gap reviewed; implementation pending |
| Recovery and workload | Isolated restore of DB + object versions + keys; reconcile open items, ledger, audit evidence, sequence and object hashes. Measure RPO/RTO and ensure zero external sends. Run mixed 5/20-school load and record p95/p99 and lock waits | Planned; no capacity or recovery guarantee |

## Defects resolved in the design review

- A journal line could otherwise be added after balancing. The proposed DB guard locks the parent on every line mutation and freezes posted headers. The deferred final-state trigger also covers empty headers.
- Concurrent aggregate reads could approve two allocations. All financial mutations of the same school obtain the same posting-counter lock before checking eligible amounts. The probe demonstrates the complementary guarded-row update; it does not substitute for implementing the full lock order.
- An approval stored only as a status could authorize changed terms. The immutable version binds the independent decision; a separate application revalidates the target and enforces unique execution. A replaced OTP consumes the same aggregate attempt budget.
- Repeated names/emails are unreliable evidence of person separation. Bind both the requester and signatory to independently verified person identity; restrict lookup and enforce unequal person keys at decision and application.
- A unique in the outbox sender leaves a duplicate-engine-run window after lost acknowledgement. Require an idempotent receiver or atomically recorded embedded receipt. Until demonstrated, persist UNKNOWN.
- Matching a bank reference or equal amount could merge distinct receipts. Reserve stable IDs per account, quarantine ambiguous import identities and cap matching on both sides. Keep direct paid expense and invoice recognition mutually exclusive through a durable purchase identity.
- Restoring only the database could strand receipt objects or repeat outbound sends. Restore the object manifest, verify hashes and reconcile provider evidence before releasing workers.

## ASVS evidence assignments

| Versioned requirement | Design evidence | Implementation verification |
|---|---|---|
| v5.0.0-8.1.1 and 8.1.2 | Function/data/field policies in security matrix and recipient model | Review against every route, command, projection and export |
| v5.0.0-8.2.1 and 8.2.2 | Scoped membership, permissions, row policies and composite FKs | Two-tenant role tests under real runtime, verifier and worker identities |
| v5.0.0-8.2.3 | Minimized read/write DTOs, masked bank and contact projections | Forbidden-field/request and response serialization tests |

Use the full official ASVS 5.0 L1/L2 checklist as the implementation acceptance inventory. Record versioned IDs and evidence for all applicable controls and a reviewed reason for every exclusion. OTP links, sensitive contact changes and disbursement authorization receive additional assurance controls. [OWASP ASVS authorization requirements](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md)
