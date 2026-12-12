# Change request for Nishanth · Approval of manual bank corrections

**Proposed by Sujjeeth for S2.1 review.** The published [approval version](https://github.com/sujjeeth/BillingProduct/blob/d2c6f4736ccb8aeb451ce10fb7c96760a635810f/src/main/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalVersion.java), [request lifecycle](https://github.com/sujjeeth/BillingProduct/blob/d2c6f4736ccb8aeb451ce10fb7c96760a635810f/src/main/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalRequest.java) and [repository port](https://github.com/sujjeeth/BillingProduct/blob/d2c6f4736ccb8aeb451ce10fb7c96760a635810f/src/main/java/com/schoolbilling/approvalnotification/application/approval/ApprovalRepository.java) at `d2c6f47` are the compatibility baseline. This is a request for review, with no change to that branch or its Java contracts.

### Compatibility and ownership

Keep `approval-bank-v1` byte-for-byte for existing receipts, history, open routine slot authorization and routine first-entry verification. It already binds an amount correction’s reason and predecessor within the same target. For newly issued corrections, use the proposed `approval-bank-v2` envelope with the existing `BANK_OBSERVATION_VERIFICATION` kind and an immutable change ID as typed target. Use a new request when the target or requester changes, including migration from a v1 observation target to a v2 change target. Fence the older pending review and its grants in the same transaction under its cancellation/supersession rules. A pending v2 request for the same change can renew contact/proof by appending a request version with the original requester. A change to frozen correction facts creates a new change and candidate. Do not reinterpret a stored v1 digest, accept v1 proof for v2, or use v1 to move or amend historical evidence. Coordinate cutover of already-pending same-slot corrections before activating v2. Readers must retain both decoders.

Approval owns identity proof, canonical version, challenge, decision, receipt and application state. Daily operations supplies typed terms from its own rows and consumes the approved non-posting result. Reporting supplies the authoritative dependency set. The browser supplies user intent and expected versions. It cannot choose the affected report set, recipient or application outcome.

### Mapping to the existing repository

- Under the day and slot locks, use supersede only for a live pending request with the same requester, kind and target. A contact renewal keeps the frozen candidate and live reservations. Revoke former grants. Do not release a reservation just because one version ceased to be current.
- For a changed target, cancel the pending request at its expected version as the original authorized requester with a reason. Release old reservations, create the replacement, reserve its slots and enqueue its invitation in the same transaction. If cancellation authority is absent, return 403 without changes. Wait for authorized cancellation or expiry. If a decision won the race, return 409 and reload. Resolve any pending application before proposing again.
- Use expire for a timed-out pending request and decide for a current challenge. On rejection preserve the protected reason. Release reservations on terminal cancellation, expiry or rejection with the disposition. Once released, never renew that change. Recompute baselines and create a fresh change, candidate, reservations and request even if the proposed amount repeats.
- The owner takes the day, slot and publication locks before calling consume. TargetOperation.lockAndRead rechecks the locked facts and any separate application cutoff. TargetOperation.apply returns the typed review result ID in the same transaction. The decision deadline alone does not expire an approved effect. Invalidate a confirmed stale pending application under the same locks. Use fail only after rollback, durable outcome lookup and confirmation of permanent failure. Reconcile unknown commit outcomes before retry or release.

### V2 fields to freeze and display

| Field | Canonical content and validation |
|---|---|
| Common envelope | Preserve v1 school, request ID/version, requesting membership and verified person, typed target ID/revision, contact ID/generation, destination ID, creation/expiry instants, kind and null financialImpact. Set schema to `approval-bank-v2`. Use targetId for the immutable change ID and targetRevision for the candidate’s revision number. Reject an unknown field, schema or mode. |
| Operation and authority | Mode is AMOUNT, MOVE_ACCOUNT, MOVE_SLOT, MOVE_ACCOUNT_AND_SLOT or HISTORICAL_FIRST_ENTRY. Historical is an independent flag for any correction mode. Freeze change ID, reason, recorder/person, policy revisions and validated slot authorization application references. Include independent late or historical authority references where required. Never store challenge secrets in material terms. |
| Source and destination | Each side includes school, financial account ID, day ID/business date, slot ID and MORNING/EVENING, aggregate version and effective revision ID/number or explicit null. Bind the submitted source revision ID/number, exact old amount/as-of or null for first historical entry. Bind candidate revision ID/number, new INR amount, actual observation instant, server submission instant and revision predecessor. Both sides refer to the same school and business date for the routine moves in this scope. An unrelated date correction needs separate historical authority. |
| Old and proposed state | Include the source selection after application (candidate for an in-place change, exact remaining valid revision or null for a move), destination selection after application (candidate ID), affected reservation IDs, plus baseline and proposed signed amounts. Show a wide exact-decimal difference and masked account labels. Derive presentation labels from those IDs. A vacant destination has no effective revision, live draft, active candidate or unrelated reservation. Retained rejected history alone does not occupy it. |
| Close references | Bind a sorted array of tuples `{dayId, statementId, statementRevision, snapshotId, cutoff, snapshotDigest}` for **every** affected finalized closing input. Require an immutable closed baseline for historical mode. Check current authoritative statement revision and that the snapshot belongs to the corresponding account and day. No historical flag downgrade after closing. |
| Report references | Bind a sorted array of `{runId, reportRevision, snapshotId, snapshotDigest, documentDigest}` for every affected *current finalized* report revision. Derive membership from frozen report inputs including gaps. Empty array means discovery completed and found none. Omission is invalid. Also sign a digest of the complete close/report arrays. No wildcard, latest-pointer or client-only list. |

Daily operations compares the caller’s pre-command versions while proposing. It inserts the candidate and reservations, advances slot versions and freezes the resulting **post-reservation, pre-application** versions in the envelope in that same transaction. In-place correction acquires one slot/version and one reservation. A move binds two. Any correction that loses the reservation cannot later consume its decision.

Serialize the reviewed schema with sorted UTF-8 object keys, fixed case-sensitive enum tokens, lower-case hyphenated UUIDs, exact two-place INR strings and UTC instants at agreed PostgreSQL microsecond precision. Reject higher precision before hashing. Preserve validated reason text exactly. Sort close tuples by day/statement/snapshot ID and reports by run/revision/snapshot ID. Reject duplicate tuple identities, null required fields, floating point and partial manifests. Hash canonical bytes with SHA-256. Bind proof to school, action, request/version digest, current recipient generation and live session. Require legacy-vector parity and cross-language v2 byte/digest fixtures before rollout.

### Effect by mode

| Frozen operation | Validation under lock | One successful application |
|---|---|---|
| Amount correction | Same account/day/slot both sides. Candidate names the source predecessor and reviewed baseline. | Advance that slot to the exact candidate. |
| Move between accounts | Different accounts, same slot label/day. Authorized in both. Destination vacant at reservation. | Retire erroneous source selection and activate the pre-created destination candidate together. |
| MORNING ↔ EVENING | Same account/day, different slot IDs and labels. Destination authorization must name its own slot. | Update both existing routine slots and their history. |
| Combined move | Both account and slot label differ. Reject a changed destination or verified occupied destination. | One linked result for the exact two sides, with zero internal transfer or journal. |
| After close, including an originally missing balance | Recheck historical privilege, exact close and report manifests. For a first entry require source predecessor/effective null and authorized closed slot. | Append historical observation evidence and durable amendment intents. Preserve original snapshot, report, day status and ledger watermark. |
| Finalized report affected | Lock report lineage heads, compare exact reviewed revisions/hashes and rediscover affected set under the day/slot publication fence. A newly finalized report also makes the old review stale. | Reserve one successor per affected predecessor and change. Amend the latest approved predecessor including any earlier amendments. Reproduce the original book cutoff. |

**Decision and effect.** Verify independent signatory against both requester and recorder. Commit one decision for the exact frozen version and create PENDING application only on APPROVE. A refusal preserves both slot selections and releases reservations through the owner disposition. For apply, lock affected days then slots in stable UUID order, report heads in stable order, and request/version, contact and application in the shared order. All writers that publish or supersede report inputs acquire the same day/slot fences, including for formerly missing observations. Revalidate scope on both accounts, policies, contact, reservations, effective revisions, post-reservation versions and the complete close/report manifests. A stale baseline yields STALE, with no pointer, document, journal or outbox change. Keep approved decision evidence and release reservations with the stale disposition.

In one PostgreSQL transaction write the source disposition, destination selection, typed result, APPLIED status, receipt, protected audit and amendment intents. The committed source disposition is recoverable from the immutable change and its unique successful application. An amendment intent reserves the successor report run under lock. A later authorized correction must wait for pending publication or obtain a new review against the newly finalized head. Render privately after commit from frozen inputs. A bounded transient retry uses the same decision and stable effect identity. A rolled-back write leaves both old selections intact. A permanent fault records FAILED separately and releases reservations. Unique review/result and per-slot baseline checks prevent a second effect across request lineages. Replays with fresh authority return the original receipt. A consumed proof cannot authorize another effect or disclose a receipt by itself.

**Review gates for Nishanth.** Confirm v1 compatibility, v2 canonicalization and challenge binding, single-target identity at the change aggregate, and typed non-posting result/retry semantics. Add vectors changing only destination, old effective revision, candidate amount, close digest, report digest/set, historical flag and recipient generation. Each must invalidate the old proof. Demonstrate both commit orders for approval, rejection, rotation, simultaneous proposals, report finalization and apply failure. A late grant may extend slot-authorization terms to bind the exact late observation and reason. A close exception needs an independently reviewed close operation binding a coverage manifest. Neither can be inferred from an ordinary verification decision. These schema/kind changes and team acceptance precede activation. [QA scenarios](../../qa/manual-bank-correction-cases.md)

## Conformance vector for cross-team review

Synthetic example of a historical account-and-slot move. The two frozen close snapshots belong to the same statement, one per account. Revision 1 at the destination is distinct from revision 1 at the source. The outer destinationId identifies the signatory’s verified delivery destination. The inner destination identifies the bank observation slot. For this schema serialize each instant with exactly six fractional UTC digits. Hash the compact canonical object without whitespace or a trailing newline. The manifest digest covers exactly the object with the closings and reports arrays. Field names and nulls below are part of the proposed contract.

```json
{
  "schema": "approval-bank-v2",
  "schoolId": "00000000-0000-4000-8000-000000000001",
  "requestId": "00000000-0000-4000-8000-00000000000c",
  "version": 1,
  "requesterMembershipId": "00000000-0000-4000-8000-000000000002",
  "requesterPersonId": "00000000-0000-4000-8000-000000000003",
  "targetId": "00000000-0000-4000-8000-00000000000d",
  "targetRevision": 1,
  "contactId": "00000000-0000-4000-8000-00000000000e",
  "contactVersion": 2,
  "destinationId": "00000000-0000-4000-8000-00000000000f",
  "createdAt": "2026-12-12T04:00:00.000000Z",
  "expiresAt": "2026-12-12T04:30:00.000000Z",
  "kind": "BANK_OBSERVATION_VERIFICATION",
  "financialImpact": null,
  "materialTerms": {
    "mode": "MOVE_ACCOUNT_AND_SLOT",
    "historical": true,
    "reason": "Evening balance recorded under the morning account",
    "recorderPersonId": "00000000-0000-4000-8000-000000000003",
    "source": {
      "accountId": "00000000-0000-4000-8000-000000000005",
      "slotId": "00000000-0000-4000-8000-000000000007",
      "policyId": "00000000-0000-4000-8000-00000000001e",
      "policyRevision": 2,
      "schoolId": "00000000-0000-4000-8000-000000000001",
      "dayId": "00000000-0000-4000-8000-000000000004",
      "businessDate": "2026-12-10",
      "slot": "MORNING",
      "aggregateVersion": 8,
      "effective": {"id": "00000000-0000-4000-8000-00000000000a", "revision": 1},
      "reservationId": "00000000-0000-4000-8000-000000000021",
      "slotAuthorityApplicationId": "00000000-0000-4000-8000-000000000023"
    },
    "destination": {
      "accountId": "00000000-0000-4000-8000-000000000006",
      "slotId": "00000000-0000-4000-8000-000000000008",
      "policyId": "00000000-0000-4000-8000-00000000001f",
      "policyRevision": 2,
      "schoolId": "00000000-0000-4000-8000-000000000001",
      "dayId": "00000000-0000-4000-8000-000000000004",
      "businessDate": "2026-12-10",
      "slot": "EVENING",
      "aggregateVersion": 2,
      "effective": null,
      "reservationId": "00000000-0000-4000-8000-000000000022",
      "slotAuthorityApplicationId": "00000000-0000-4000-8000-000000000024"
    },
    "sourceRevision": {
      "id": "00000000-0000-4000-8000-00000000000a",
      "revision": 1,
      "amount": "990.00",
      "observedAt": "2026-12-10T11:00:00.000000Z"
    },
    "candidate": {
      "id": "00000000-0000-4000-8000-00000000000b",
      "revision": 1,
      "predecessor": null,
      "amount": "995.00",
      "currency": "INR",
      "observedAt": "2026-12-10T11:00:00.000000Z",
      "submittedAt": "2026-12-12T04:00:00.000000Z"
    },
    "sourceSelectionAfter": null,
    "destinationSelectionAfter": {"id": "00000000-0000-4000-8000-00000000000b", "revision": 1},
    "lateAuthorityApplicationId": null,
    "historicalPermissionGrantId": "00000000-0000-4000-8000-000000000027",
    "manifest": {
      "closings": [
        {
          "dayId": "00000000-0000-4000-8000-000000000004",
          "statementId": "00000000-0000-4000-8000-000000000014",
          "statementRevision": 3,
          "snapshotId": "00000000-0000-4000-8000-000000000015",
          "cutoff": 120,
          "snapshotDigest": "1111111111111111111111111111111111111111111111111111111111111111"
        },
        {
          "dayId": "00000000-0000-4000-8000-000000000004",
          "statementId": "00000000-0000-4000-8000-000000000014",
          "statementRevision": 3,
          "snapshotId": "00000000-0000-4000-8000-000000000016",
          "cutoff": 120,
          "snapshotDigest": "2222222222222222222222222222222222222222222222222222222222222222"
        }
      ],
      "reports": [
        {
          "runId": "00000000-0000-4000-8000-000000000017",
          "reportRevision": 2,
          "snapshotId": "00000000-0000-4000-8000-000000000018",
          "snapshotDigest": "3333333333333333333333333333333333333333333333333333333333333333",
          "documentDigest": "4444444444444444444444444444444444444444444444444444444444444444"
        }
      ]
    },
    "manifestDigest": "94cb5e46b6bdf3285c436a3fa25a75301a5ffb5c65c205d8b671189818911be9"
  }
}
```

Expected envelope SHA-256: `b5d8509cc8f4566cd395df7cf8e272968a96c0394ece5d140bb1d74cb8e5bc16`. Test the vector independently in each consumer and retain byte-compatibility fixtures for v1. For AMOUNT use the same slot and reservation on both sides and select the candidate as the effective result. For a first historical entry use the same slot on both sides, null prior effective references, null sourceRevision and null predecessor. Require both historical permission and independent late authorization. The example corrects existing evidence, so it grants no new late entry. An open, timely correction carries null historical and late authorities. Send empty arrays only when discovery confirms no applicable closings or finalized reports. For an independently authorized late entry use the slot authority that binds the late facts and supply its application ID as the late authority reference.
