# Approval integration acceptance scenarios

Stage 1.3A.2A · Planned evidence for Nishanth, Sujjeeth and Dhanusri

These are future acceptance requirements. The [Java regressions](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalLifecycleRegressionTest.java) exercise the unchanged single-process reference repository. They cannot prove person identity, transaction isolation, durable rollback, journal invariants or delivery.

## Trusted independence · GAP-06

**Production security blocker.** Use the restricted S5 verifier with [PersonComparison](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/src/main/java/com/schoolbilling/auth/PersonComparison.java) and the [shared identity contract](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/shared-identity.md). Compare the exact frozen membership and verified person link against the current school-specific contact version in the authorized transaction. Independently check the recorder when different. UUID inequality cannot establish distinct people. Never send proofs or comparison data through the browser.

| Independent fixture | Required result |
|---|---|
| SAME_PERSON, requester is signatory | Deny. Consume no successful proof and create no decision. |
| Two account identities with one verified human | Deny even with distinct account and link UUIDs. Verify common proof scheme and key epoch. |
| UNRESOLVED, missing or ambiguous link, untrusted or incompatible proof generation | Deny. Restore evidence only through approved identity procedures. |
| DIFFERENT_PERSON for all relevant actors | Continue only after current mandate, school, contact, verified destination, session, challenge, action, frozen digest, permission and expiry checks. An accountant login alone fails. |
| Recorder and correction requester differ | Exercise each as verifier and deny each independently. An unrelated current correspondent must pass both comparisons. Missing recorder proof blocks verification. |
| Revoked authority with no successor | Deny issue, decision, receipt disclosure and pending use. Preserve completed evidence. Establish a durable withdrawal disposition with Sujjeeth. |
| Rotated contact or destination | Old grants, queued invitations and pending effects are fenced. Require a new binding and fresh proof. Never rewrite an old decision. |

Run the same-school peer, school-switch, unauthorized account and expired-session variants. Record protected denial evidence without exposing the existence of foreign records. Sujjeeth supplies verifier and permission fixtures. Nishanth exercises binding and outcomes. Dhanusri independently verifies the negative paths.

## Race matrix · RISK-01

The [S4 proposal](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/shared-database-acceptance.md#s4-entry-contract) places signatory and request checks before business period locks. [Manual corrections](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/operations/manual-bank-verification/approval-change-request.md#effect-by-mode) need day, slot and publication protection before application. [Financial posting](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/posting.md#command-transaction) places the counter, years and days before approval. Sujjeeth must approve a compatible resource order and revocation protocol. This matrix specifies observable outcomes only.

Use two real restricted database connections, coordinated barriers before the contested write, both commit orders and bounded timeouts. Re-read authority and data after waiting. On deadlock or serialization failure roll back the whole losing transaction, retry with fresh authority and stable keys, and reconcile lost acknowledgements from durable state. Never retry a stale approval against new facts. For every case compare protected audit, receipts, reservations, outbox and affected row counts before and after, including a school B control.

| Case and initial state | Transaction A | Transaction B | A commits first | B commits first | Revalidate and verify | Rollback or retry | Infrastructure and operation owners |
|---|---|---|---|---|---|---|---|
| C1 · Live grants and approved pending use | Revoke required permission | Consume and apply | B denied, no effect | Keep the authorized result, block later access after revocation | User, membership, grant and every affected account at the write. At most one result | Losing use rolls back. Reauthorize any receipt lookup | Sujjeeth S4, Nishanth |
| C2 · Pending request and live challenge | Rotate contact | Decide | B denied under obsolete contact | Preserve decision, fence any unconsumed application | Mandate, generation, recipient, session, choice, deadline, digest. One decision maximum | Rebind and reverify after rotation. Never reuse a grant | Sujjeeth S5, Nishanth |
| C3 · Approved pending application | Withdraw or rotate contact | Apply | B blocked and outstanding use fenced | Preserve APPLIED and historic actor | Exact contact and disposition under lock. No retrospective rewrite | Resolve uncertain commit before recording stale or releasing reservations | Sujjeeth S5/S6, Nishanth |
| C4 · Two valid sources, one vacant destination | Reserve for change A | Reserve for change B | A alone reserves, B conflicts | B alone reserves, A conflicts | Both scopes, slot versions, baseline, vacancy and live reservations. No partial move | Roll back losing candidate, review and invitation. Refresh before proposing again | Sujjeeth database, Nishanth daily operations |
| C5 · Open day, ordinary correction pending use | Apply correction | Finalize close under approved policy | B must include the new evidence or refresh the snapshot | If B can finalize, ordinary A becomes stale and needs historical authority | Day status, policy, required coverage, evidence and cutoff. No posting-day reopen | Hold an ineligible close. Roll back stale application and confirm disposition | Sujjeeth period controls, Nishanth daily operations |
| C6 · Frozen report set, historical correction | Apply and reserve amendment | Finalize or supersede affected report | B rechecks inputs and reserved successor, waits or refreshes | A detects changed dependency set and requires review | Rediscover all report heads including new reports over prior gaps. Preserve original cutoff and artifact | Roll back stale work. Deduplicate amendment by predecessor and effect | Sujjeeth reporting, Nishanth |
| C7 · Approved target and concurrent legitimate posting | Apply non-posting observation | Post through accounting | B alone may move the book watermark | A must check any affected approved baseline and reject stale inputs | Verify approved version, day, comparable cutoff and separate source identities. Only B can post. Also race two posting attempts for a single financial approval and require one event | Roll back failed posting with its authorization receipt. No partial or duplicate journal | Sujjeeth S8, Nishanth |
| C8 · Live reservations and owner failure | Attempt application with injected fault | Reconcile outcome and release if terminal | On A rollback B finds no committed result. Retain reservations for transient retry. Release once on confirmed permanent disposition | B may close only a proven terminal failure. A must then be fenced. Otherwise B waits or defers | Verify durable result, fault classification, pending state and reservation ownership. No partial selection or false APPLIED | Inject after first mutation and before receipt, audit and outbox. A committed result with lost reply recovers by lookup | Sujjeeth S6/S7, Nishanth |

Dhanusri should run [cases 25, 31–32, 37–38 and 41–51](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/qa/manual-bank-correction-cases.md) using independent fixtures and both commit orders. Verify restoration with old proof and worker epochs fenced.

## Financial evidence fixture

School A, one INR account, one comparable cutoff and a fixed booked balance of 1000.00. Start with verified revision 1 and submit a correction candidate at revision 2. Rejection and successful application are alternative paths from the same pending state. Use a separate missing slot and explicit zero control.

| Evidence or transition | Manual evidence in INR | Effective verified value | Observed minus booked | Required history |
|---|---|---:|---:|---|
| Existing APPLIED revision 1 | 990.00 | 990.00 | −10.00 | Original recorder and decision retained |
| Pending correction | 995.00 | 990.00 | −10.00 | Separate proposal with reason |
| APPROVED, application PENDING | 995.00 | 990.00 | −10.00 | Separate decision, no replacement yet |
| Rejected correction | 995.00 rejected | 990.00 | −10.00 | Protected rejection reason and unchanged selection |
| Successful authorized application | 995.00 | 995.00 | −5.00 | Revision 1 superseded and still readable, one new result |
| Missing or unavailable without prior evidence | null | null | null | Distinguish absent observation from a dated unavailability declaration |
| Explicit verified zero | 0.00 | 0.00 | −1000.00 | Actual evidence and applied verification |

On the isolated correction path the book remains INR 1000.00 and journal count delta must be zero. Capture actual journal identities, amounts, event count, posting watermark and book snapshots before and after every transition, replay and failure. Compare unchanged school B controls. At an incomparable cutoff require a null discrepancy and explanation. A genuine book correction requires separate authority and accounting. The test observer checks only which candidate reaches the owner and the arithmetic at a fixed book input. No journal or PostgreSQL assertion is inferred from it.
