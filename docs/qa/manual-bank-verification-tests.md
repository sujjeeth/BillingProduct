# Manual bank balance verification

The [S2 correction architecture](../operations/manual-bank-verification/README.md) and [51-case QA matrix](manual-bank-correction-cases.md) extend B01–B14 with immutable revisions, independent correction approval, closing and recovery. These are planned implementation checks.

Assignment 01 withdrew provider banking. S2.1 updates [BR-10 and BR-24](../architecture/business-rules.md). Bank APIs, provider authentication, automatic synchronization and statement imports are cancelled. No bank connection or provider fixture belongs in these tests. The rule numbers below refer only to existing controls for authority, separation of duties, discrepancies, delivery and tenancy. The twice-daily requirement comes from the assignment. No new business-rule identifier has been assigned.

Use a simulated working day, separate A and B accounts, an A accountant, an independent A correspondent and a local mail sink. Establish a baseline of 1000.00 in A's authoritative bank book. The correspondent initiates or authorizes a request. The accountant enters the observed balance manually in the morning and evening. Email the submitted balance to the authorized correspondent for independent verification. Snapshot journal IDs, totals and book balances before and after **every** row. They must remain identical even after approval, rejection or correction. Capture redacted mail evidence only.

ID | Feature | Preconditions | Test inputs | Expected result | Related rule | Actual | Status | Evidence to collect | Defect
---|---|---|---|---|---|---|---|---|---
B01 | Morning entry | A correspondent initiated morning request | A accountant submits 1000.00 | One morning observation, verification pending and email contains submitted amount and slot | BR-12, BR-13, BR-28 | Unexecuted | PLANNED | Request, observation and sink | —
B02 | Evening entry | Morning recorded, evening authorized | Submit 925.50 in evening | Distinct second observation and matching email, morning preserved | BR-12, BR-13, BR-28 | Unexecuted | PLANNED | Two slot records and mail | —
B03 | Duplicate submission | Morning observation exists | Retry identical request and race different amounts in same slot | No second effective submission or duplicate verification, conflict requires correction | BR-04, BR-28 | Unexecuted | PLANNED | Revision and delivery counts | —
B04 | Unauthorized submission | No corresponding authorization | Accountant submits unsolicited balance, then unrelated user tries authorized slot | Both denied, no observation or balance email | BR-12, BR-23 | Unexecuted | PLANNED | Denials and empty sink | —
B05 | Missing verification | Delivered email, no decision | Advance past agreed review cutoff | Remains unverified and visible for follow-up, no implicit approval | BR-12, BR-28 | Unexecuted | PLANNED | Pending list and history | —
B06 | Independent approval | Pending observation | Authorized correspondent verifies exact revision twice | One attributable decision bound to that revision | BR-12 | Unexecuted | PLANNED | Decision history | —
B07 | Rejection | Pending observation | Correspondent rejects with reason | Record rejection and reason, preserve submitted evidence, no approval | BR-12, BR-28 | Unexecuted | PLANNED | Decision and revision | —
B08 | Mismatch | Book 1000.00 | Submit observed 990.00 and verify observation | Show shortfall 10.00 separately, no forced balancing | BR-28 | Unexecuted | PLANNED | Discrepancy and journal comparison | —
B09 | Audited correction | Incorrect 990.00 recorded | Correct to 995.00 with reason, try approving old revision | Keep both values, actor, time, reason and link, reject stale decision and reverify corrected amount | BR-12, BR-28 | Unexecuted | PLANNED | Revision audit and new email | —
B10 | Mail failure | Mail sink unavailable | Submit, restore sink and retry delivery | Preserve original, signal failure, successful retry sends correct balance without new submission or approval | BR-13, BR-29 | Unexecuted | PLANNED | Attempt history and mail | —
B11 | Tenant boundary | B has pending request | A submits, reads and decides B request | Deny each operation without B details or misdirected mail | BR-14, BR-23 | Unexecuted | PLANNED | Both school histories and sink | —
B12 | Ledger protection | Valid observation | Attach journal fields or attempt adjustment via verification | No posting authority or ledger changes, independent accounting process required | BR-12, BR-28 | Unexecuted | PLANNED | Journal IDs and totals | —
B13 | Self-verification | Accountant submitted balance | Submitter attempts decision | Deny, leave available only for independent correspondent review | BR-12 | Unexecuted | PLANNED | Denial and state | —
B14 | Missing slot | Working day with morning only | Reach end of working day | Evening remains missing, never infer zero or copy the morning value | BR-11, BR-28 | Unexecuted | PLANNED | Daily completeness view | —

## Decisions needed before automation

Sujjeeth should confirm the working calendar and time zone, slot cutoffs, account scope of a request, late entries, precision and overdrafts, correction permissions, recipient changes, retry limits and escalation rules. Review mail confidentiality and retention before sending financial amounts. Use synthetic amounts only. These are proposed checks pending implementation and approval. They do not change the architecture or database.
