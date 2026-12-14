# Manual bank correction domain and lifecycle

Combined Stage 1.3A.2B and 1.3A.2C · Nishanth · 14 December 2026

This is the approval module's decision record against `86f3397` and the [shared correction proposal at b6ab1d0](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/operations/manual-bank-verification/approval-change-request.md). It resolves the approval-owned parts of [D01–D09](v6-compatibility.md#decision-register-for-sujjeeth). The earlier documents describe their original checkpoints. Shared contracts, PostgreSQL enforcement and live school policies still require integration.

## Frozen terms and independent evidence

The immutable change ID is the target of `BANK_OBSERVATION_VERIFICATION`. Its target revision is the candidate's destination-local revision. Request versions advance independently. The outer destination is the verified delivery address reference. Each inner side binds a school, account, business day, slot, policy revision, applied slot grant, effective selection, reservation and post-reservation aggregate version. A move stays within one school and day. Both accounts require permission. The owner must prove destination vacancy including drafts, candidates and unrelated reservations. Rejected history alone does not occupy the destination.

| Mode | Frozen relationship and intended selection |
|---|---|
| AMOUNT | One slot and hold. `candidate.predecessor` is exactly the submitted `sourceRevision` reference as `{"id": UUID, "revision": integer}`. A rejected second submission can coexist with effective revision 1. The newer candidate selects itself on both sides. |
| MOVE_ACCOUNT | Different accounts and the same slot label. Retire the submitted source and use a fresh destination candidate under its own applied grant. |
| MOVE_SLOT | Same account and distinct MORNING and EVENING slots. Preserve a different verified source selection if the moved submission was ineffective. |
| MOVE_ACCOUNT_AND_SLOT | Both coordinates change. The two selections and two holds form one indivisible operation. Source and destination can both have revision 1. |
| HISTORICAL_FIRST_ENTRY | Closed day, authorized gap, no prior submission, effective selection or predecessor. Require an exact late grant and historical authority. Revision 1 can be an explicit INR 0.00. |

A move has a null candidate predecessor. `sourceSelectionAfter` is the exact remaining `{id, revision}` or explicit null. Moving an ineffective submission preserves the prior effective reference or gap. Moving the effective one allows an earlier distinct, independently revalidated source observation or a gap. The owner must rediscover that disposition under lock. No automatic fallback to the latest submission. The destination selection is always the signed candidate.

[ApprovalVersion](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalVersion.java) hashes allowlisted compact UTF-8, sorted keys, exact reason text, lowercase UUIDs, two-place INR strings and explicit V2 nulls. V2 UTC instants have six fractional digits. Reject finer precision before hashing. Preserve V1 timestamp formatting and optional fields. The trusted stored schema selects `fromCanonical`. Rebuilding and comparing every byte rejects duplicate, missing, extraneous or reordered fields, altered derived selections and mismatched manifest digests. Independently compare the stored envelope digest, tenant and owner evidence. Never trust a browser-supplied digest or schema.

Run `python -B src/test/python/approval_vectors.py` from the repository root. This [independent encoder](../../../src/test/python/approval_vectors.py) checks the committed data using Python JSON and SHA-256. The Java tests verify the same fixed bytes in both directions. The combined move is the published example. The other four are approval-owned vectors for consumer testing.

| Fixture | Bytes | SHA-256 |
|---|---:|---|
| v2-amount | 2589 | `fb9b4b924fc744540507fbb43c41ceca604a63fe3c92188a64e529b1716fa251` |
| v2-account | 2481 | `b86bd80b46193c45232f199a906adc01de14f6be176156d47139a4dbf583a449` |
| v2-slot | 3067 | `57b201dd5f5016a82a42c615a5124b37f1b36f4b46d1a4ac613e69ac42dba206` |
| v2-move | 3337 | `b5d8509cc8f4566cd395df7cf8e272968a96c0394ece5d140bb1d74cb8e5bc16` |
| v2-first | 2944 | `4bc0ff465efd6e17975bc8a214cb48a3a569c0def86e0f16721bce7b530c8598` |

The [four original V1 vectors and 860-byte published manifest](fingerprint-conformance.md#fixed-oracles) remain unchanged. Sort closing tuples by day, statement and snapshot ID. Sort report tuples by run, numeric revision and snapshot ID. Use UUID text order and reject duplicate tuple keys. Freeze both complete arrays and their digest, including statement revision, original cutoff, snapshot and document hashes. An empty array requires successful discovery. The reporting owner must rediscover every affected current finalized input including reports over prior gaps, under a publication fence. Verify account and day ownership of every closing snapshot. Substitution, removal or addition requires a fresh review.

## Per-school V1 cutover

1. Deploy both decoders first. Lock the school's cutover state with all writers. Preserve immutable V1 bytes, digests, decisions and receipts. Continue ordinary V1 slot authorization and routine first observations. On activation use [CorrectionCutover](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionCutover.java) for every creation, renewal, challenge and decision entry point. Fence pending V1 corrections and suppress their invitations and proofs. No school is activated here.
2. Under the old request and target locks, cancel a pending V1 correction at its expected version with the authorized original requester and a protected reason. Without cancellation authority deny replacement and wait for authorized cancellation or the existing restricted expiry worker. If a decision won, reload and reconcile outstanding approved use before any new proposal. Retain terminal history.
3. For a linked replacement, daily operations resolves the exact immutable submitted row from the old target and revision. Check school, coordinates, identity, amount and observed time. Submit a new change, candidate, holds, review, request version 1 and proof. Retire old grants and commit the replacement and invitation together or roll back. Unresolvable legacy evidence requires independent review. No in-place schema rewrite or proof transfer.

## Trusted transaction boundary

[CorrectionReview](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionReview.java) owns one lineage. Only server composition may supply [CorrectionAuthority](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionAuthority.java) and [CorrectionApplication.Owner](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionApplication.java). No live providers are registered. Missing authority, unavailable facts and unresolved verification deny progress. Synthetic implementations live only under test. The old repository's generic scope and UUID effect paths cannot authorize V2.

- For each attempt, including replay, verify school and purpose before reading protected facts. Acquire the required locks and recheck current account grants, membership or restricted worker authority, mandate, contact generation, destination, policies and clock after waiting. Client identifiers, previous success and challenge possession convey no authority.
- At issuance, decision and application S5 resolves the frozen requester membership and the recorder of the original submission against the same active correspondent. Require two separate `DIFFERENT_PERSON` results using compatible verified links and proof epochs. `SAME_PERSON`, `UNRESOLVED`, absent links or a conflicting person ID veto the operation. Application checks the original decision person again without reusing proof. For a first entry use its authenticated recorder. Never accept comparison outcomes, session credentials or recipient choices from request bodies.
- Verify the latest live challenge for this school, session, action, recipient and exact version digest. Bound challenge expiry by session and request expiry. S5 enforces shared quotas and protected failed-attempt evidence across replacements. Replace the prior generation in the session. A live renewal keeps the immutable change, requester and holds, appends a version with a fresh review and retires old sessions. A material change requires a new proposal.
- Different recorder and requester require an explicit direct assignment bound to this school, change, recorder, requesting membership and person, both accounts and a validity interval covering submission through use. Freeze that grant alongside the immutable change and recheck the same record. A replacement grant cannot authorize an old change. Deny delegation unless enabled by the owner. This association preserves the published envelope.
- Require applied slot authority on each side. Determine timing from locked policy. Every late candidate requires independent applied authority covering its exact school, destination slot, time, amount and reason. A closed day requires historical permission and complete frozen closing evidence for affected accounts in every mode. No downgrade, reopening or inferred close exception. School policy owns recording windows, overdrafts and exceptional use. Missing policy denies the command.

## Dispositions, recovery and replay

Consume proof and session with one immutable decision and invalidate competing challenges. Only APPROVE creates one PENDING application. REJECT needs its own proof and protected reason. Request expiry gates the decision. The owner's independent application deadline is exclusive. A `Use` identifies school, request/version, digest, decision, change, candidate and typed review. It is a lookup key. Each use requires fresh authorization.

| Event | Decision or application | Reservation action |
|---|---|---|
| Propose, renew, issue or approve | Approval alone preserves selections | Keep all exact holds |
| Requester cancellation, pending expiry or rejection | Record terminal reason and retain evidence | Release all once |
| Confirmed withdrawal or rotation | Cancel pending by system disposition. Mark approved pending use STALE. Retain completed decisions and effects and deny obsolete receipt access | Release unless commit is uncertain |
| Changed locked facts, lost hold or elapsed use deadline | STALE, no target mutation | Release remaining owned holds only. Never take another change's hold |
| Lost reply, exception, inconsistent receipt or unknown commit | Fence the original attempt in RECONCILING | Keep every hold. No second invocation |
| Confirmed rollback | Transient is RETRYABLE. Confirmed withdrawal takes precedence. Permanent failure needs durable evidence for FAILED | Retain for bounded retry. Release on terminal outcome |
| Confirmed commit | Recover or record APPLIED with the exact typed review receipt | Release atomically with the result |

Persist one protected intent per school, operation, stable key and authenticated principal. Bind membership, or contact generation and protected session, or the dedicated worker. Bind action, reason, expected versions and immutable payload. Correlation may change. Replay reauthorizes and returns only the original outcome. Changed intent conflicts. Reconcile on a fresh connection against durable state before any retry. Bind the receipt's effective time to the original locked authorization time. A committed result predating withdrawal survives. An unconfirmed absence, timeout or failed authority lookup never establishes rollback. A release is final. Restoration must fence old proof and worker epochs and reconcile outstanding attempts before resuming.

## PostgreSQL integration contract

Use one READ COMMITTED transaction and one authorized connection per command. Require forced RLS, default-deny privileges, school-qualified keys and foreign keys, restricted role-specific writes and current account filters before paging. Persist immutable versions and evidence, unique live reservations per school and slot, one current review per version, one live challenge generation per session, unique consumed proof, a single decision per lineage and one application per APPROVE. Fence duplicate effects across lineages by school, change, candidate, review and expected slot baselines. The Java monitor only serializes one aggregate instance.

Daily operations checks pre-command versions, inserts the candidate, acquires all holds and freezes the resulting versions with the server-created review and invitation in one transaction. At use, re-read all terms and both selections. Commit the source disposition, destination selection, typed bank review FK, APPLIED, release, receipt, protected audit and unique amendment intents together. Require a null financial event. Preserve the original close, report versions, book cutoff and journal watermark. Reserve one report successor per affected predecessor and effect. Publish privately after commit. A pending amendment prevents conflicting publication. A stale attempt changes no observation or report. Roll back the entire failed transaction and discard its aggregate. Reconstruct state only from trusted persisted evidence.

**Shared lock conflict.** [S4](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/shared-database-acceptance.md#s4-entry-contract) places signatory and request before business period. [Posting](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/posting.md#command-transaction) takes the posting counter, fiscal year and day before approval, then accounts and sources. [Manual bank verification](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/operations/manual-bank-verification/approval-change-request.md#effect-by-mode) takes day, slots and report heads before approval. [Verification](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/authorization.md) orders request, version, contact, session and challenge. Combining those paths unchanged risks a day/request or contact/request deadlock.

Proposed common order for shared review follows below. All writers, including rotation, revocation, close and reporting, must honor the same order or abort and restart before taking an earlier lock.

1. Establish school, user, membership, grant and account authority locks, including a stable parent for absent grants. Reserve the scoped idempotency intent.
2. Where posting or closing requires them, take the counter and fiscal years first. Corrections do not post. Lock affected days by date and ID, then slots by UUID, then publication fences and report heads in stable order, including empty ranges.
3. Lock request, version, current contact, session, challenge and application as applicable. Use stable table rank and UUID order for downstream account, source and allocation locks. A decision needing owner locks must take them before the request. A pure verifier must never acquire a day or posting counter afterwards.
4. Re-read authoritative state and clock in a fresh statement after waits. Hold locks through commit. Retry deadlocks and serialization failures with bounded backoff, the same intent and fresh authority. Reconcile ambiguous commits first.

Sujjeeth coordinates S4 permissions, S5 comparison and proof custody, S6 protected audit, S7 idempotency and outbox, reporting discovery, lock order and centrally allocated migrations with catalog attestation. S8 remains the sole posting path. Nishanth integrates daily operations, V2 admission, typed effects and durable receipts alongside the legacy port. Dhanusri independently checks [C1–C8](approval-integration-acceptance.md#race-matrix--risk-01) in both commit orders with two schools, restricted roles, rollback and restoration. Require upgrade and drift tests, real zero-journal assertions and cross-consumer vectors before activation. No migration, production persistence, external banking action or shared policy change is included here.
