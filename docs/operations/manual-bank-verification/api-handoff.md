# Nishanth’s handoff · Manual bank verification

**Proposed S2 contract.** The [live OpenAPI](../../openapi.json) covers foundation operations. These screens and endpoints are for implementation planning. Feature availability must come from the server. [V2 terms and exact source/destination/closing/report bindings](approval-change-request.md) govern the correction preview, decision and application receipt. Use “Manually observed”, “Recorded at” and “Verified by correspondent”. Never present “Bank connected”, a sync control or a bank credential field. [Lifecycle, policy and notification contract](README.md) · [QA cases](../../qa/manual-bank-correction-cases.md)

## Resource and command contracts

The proposed accountant prefix is `/api/v1/schools/{school}/bank-observation-slots`, abbreviated **S** below. The server resolves the AAL2 principal’s current school, account and action scope on every read, write and receipt lookup. Use UUID identifiers, local ISO business dates, UTC instants and exact fixed-point INR strings. A mutation includes a UUID `Idempotency-Key`. Include the expected aggregate version on updates and expected review version when replacing a pending review. Use `expectedVersion` for optimistic concurrency even on drafts. Do not send approver identity, recipients, ledger fields, computed differences, status or book balance. [Foundation API conventions](../../stage2/api.md)

| Proposed interface | Input | Response and UI behavior |
|---|---|---|
| GET S | `businessDate`, optional authorized `accountId`, page/size | 200 with the applicable accounts’ expected slots. Return both slots even when amounts are null. Paginate by account to keep each pair together. |
| GET S/{slotId} | Scoped slot | 200 slot detail and allowed actions. Refresh after a conflict or uncertain command outcome. |
| PUT S/{slotId}/draft | `expectedVersion, observedAt, observedAmount, currency` | 200 saved draft and new version. Editable only before submission. Invalid values identify fields. No review or notification yet. |
| POST S/{slotId}/submissions | `expectedVersion, draftVersion, slotAuthorizationId` | 201 immutable revision and pending review reference, with Location for the revision. Server reads the exact draft. For late entry also require `reason, lateAuthorityApplicationId` and independently applied authority for the exact late terms. Disable submit while awaiting response. After a timeout, reuse the original command key. |
| POST S/{slotId}/corrections | `expectedVersion, predecessorRevision, effectiveRevision` (nullable), `expectedRequestId, expectedReviewVersion` when pending, corrected `observedAt, observedAmount, currency, reason` | 201 frozen candidate and review reference. Before verification, fence the earlier review atomically. A new v2 change target creates a fresh request and revokes the old grants. After verification, keep the effective card visible with a separate pending proposal. Show rejection reason if the correction is refused. |
| POST S/{slotId}/reassignments | `expectedVersion, destinationSlotId, expectedDestinationVersion, destinationAuthorizationId` and corrected terms. For submitted evidence include predecessor, effective/review references and reason. | Draft move gives 200. Submitted move gives 201 linked proposal covering both exact slots. Occupied destination gives 409. A finalized source or destination needs historical authorization. Expose only when the reviewed multi-slot protocol is available. |
| POST S/{slotId}/historical-corrections | Correction terms plus the expected close and report manifest (each statement/snapshot ID, revision, cutoff/digest and report revision/hash) from the server preview. When authorized to fill a historical gap for the first time, send a null predecessor/effective reference, actual observation time, amount, historical reason and the exact slot authorization. The proposal creates revision 1 and preserves the original gap. For a late first entry include lateAuthorityApplicationId. For reassignment include both slot baselines, the destination authorization and all affected closing references. | 201 historical proposal. Server resolves affected outputs and rejects stale or incomplete references. Approval and application subsequently expose amendment status and authorized report revision links. |
| POST S/{slotId}/unavailability | `expectedVersion, attemptedAt, reason` | 201 unavailability evidence. Amount stays null for that evidence. A prior effective balance remains separately labelled with its own time. |
| GET S/{slotId}/revisions and GET S/{slotId}/revisions/{revision} | Scoped reader, page/size on list | 200 immutable history or revision detail. Show first amount, each successor, reason, actual and submission times, recorder, decision/outcome/time, correlation and supersession links as permitted. Use stable revision order. |
| POST S/{slotId}/review-renewals | `expectedVersion, targetRevision, previousRequestId, reason` | 201 new request for an expired initial review with unchanged evidence. Recheck authority, terms and current contact. Return 409 for a rejected submission, changed facts or released correction reservations. Use the appropriate correction endpoint with a fresh candidate instead. |
| POST S/{slotId}/investigations | `expectedVersion, revision, bookCutoff, reason` | 201 linked non-posting discrepancy case. Reads return the signed difference only for comparable inputs. Route a genuine posting error to the separate accounting process. |
| GET S/{slotId}/amendments | Scoped report entitlement | 200 original/amended report references with source revision, cutoff, publication status and supersession. Grant report download separately. |

Use the existing proposed accountant approval collection at `/api/v1/schools/{school}/approval-requests` to request a `BANK_SLOT_AUTHORIZATION`. An APPLIED result authorizes one eligible account/day/slot. Submission creates its verification request in the same transaction on the server. The client does not make a second creation call. For a challenge that expired while the review remains live, the verified correspondent requests a fresh challenge within the shared budget. A contact rotation requires a newly bound review with new authority.

The correspondent surface uses `/api/v1/correspondent/schools/{school}/approval-sessions`. A neutral GET landing page changes no state. Deliberate POST exchange with body-only credential and recipient proof returns 201 and a restricted session. POST `current/challenges` with the expected version and choice returns 202. POST `current/approve` or `current/reject` with expected version, bound challenge, generation and proof returns 200. Require the nonblank rejection reason for observations. Protect it with the decision and exclude it from mail, logs and public receipts. Apply session-specific CSRF and origin controls. An approved receipt shows application PENDING. Poll the authorized observation/application read for APPLIED, STALE or FAILED. [Published approval API](https://github.com/sujjeeth/BillingProduct/blob/d2c6f4736ccb8aeb451ce10fb7c96760a635810f/docs/operations/approval/api-contracts.md)

### Closing and historical review interactions

Request a scoped preview before historical submission or reassignment. Proposed GET S/{slotId}/correction-context accepts a scoped destination slot ID when needed and returns the authorized source/destination versions, expected effective revisions and relevant close/report manifest. A preview does not reserve either slot. A permission-filtered client preview cannot remove affected records from the server manifest. Deny proposals if the requester lacks requisite scope. POST uses those expected facts for conflict detection. On 409 reload both sides and require a deliberate new proposal. Render old/effective, proposed, actual observation time, reason, late/historical authority and all affected masked coordinates and frozen report revisions.

For a close hold show the missing/unverified evening accounts and unresolved discrepancies the user may see. The proposed exceptional-close request supplies statement revision, cutoff, coverage digest, explanation and linked gaps/discrepancies. Independent approval through the closing workflow authorizes exactly that exception. It never marks an observation verified. Display the closing result and pending amendments separately. A terminal application failure leaves prior verified values visible and requires authorized follow-up. Link verification messages to the exact revision and suppress stale invitations as specified in the [email contract](README.md#correction-email-contract).

## Read model example

Selected fields for a slot with verified revision 1 and a pending correction to revision 2 follow. Identifiers and display permissions are omitted from the example. Amounts are INR. The decision UI must show the same immutable material terms that the server bound.

```json
{
  "businessDate": "2026-12-12",
  "slot": "MORNING",
  "maskedAccount": "Operating •1234",
  "version": 5,
  "coverage": "OBSERVED",
  "book": {"amount": "1000.00", "cutoff": "2026-12-12T04:00:00Z"},
  "effective": {"revision": 1, "observedAmount": "990.00", "observedAt": "2026-12-12T04:00:00Z"},
  "candidate": {"revision": 2, "predecessorRevision": 1, "observedAmount": "995.00", "observedAt": "2026-12-12T04:00:00Z", "submittedAt": "2026-12-12T05:20:00Z"},
  "review": {"requestVersion": 1, "status": "PENDING", "application": null},
  "differenceFromPredecessor": "5.00",
  "effectiveDiscrepancy": "-10.00",
  "delivery": "QUEUED",
  "historical": false
}
```

The complete scoped read also includes slot/account/school IDs, server version, authorized actions, revision and request references, any unavailable declaration, currency, audit-visible recorder/verifier and report references. Coverage is a projection of manual evidence, separate from review, delivery and the effective selection. For MISSING or UNAVAILABLE with no prior verified evidence return `effective: null`. If there is only a pending first submission, show its observed amount labelled unverified. A verified zero renders INR 0.00. An incomparable cutoff yields a null discrepancy with a reason. Never calculate book or effective balances from UI form state.

## Screen behavior

| State or action | What Nishanth should display or do |
|---|---|
| Edit draft | Show the account, date/slot and editable amount and observation time. Save the returned version. Use the scoped draft move for a wrong account/slot. |
| Submit observation | Show applied collection authorization, preview of the exact terms, and actual observation time separately from entry time. Preserve the key through lost responses and repeat clicks. |
| Request correction and correction reason modal | Prepopulate from the selected revision, show original and proposed amounts, signed difference and affected account/slot. Require 1–500 Unicode code points, nonblank, no sensitive identifiers. Submit once against the displayed revision. |
| Pending correction | Display proposed revision and independent review status beside the current verified value. An APPROVED/PENDING decision reads “Approved, awaiting application”. A delivery receipt updates only the delivery indicator. |
| Verified or rejected | Show effective revision, verifier and time when applied. On rejection show the permitted reason, prior effective revision if any and authorized resubmission action. |
| View revision history | Display the ordered revisions, supersession, rejection, expiry and application separately. Retain access to original evidence. No delete or replace action for submitted items. |
| Missing or unavailable | “Morning observation missing” and “Evening observation unavailable” have different meanings. Display no inferred balance. For unavailable, show the declared reason/time as permitted and a later-entry action if authorized. |
| Historical correction | Show the frozen close and original report revision, historical reason/authority and impact preview. After application, show amendment pending or its new report link. Never offer to reopen the posting day from this screen. |
| Verification link or challenge expired | A public or consumed link shows a neutral expired/unavailable message. A verified current session may request a new challenge if the request is live. An expired request needs authorized renewal. A stale notification directs the user to their current authorized review. |
| Discrepancy investigation | Show book and *manually observed* balances side by side with source, times and signed difference. Open an investigation only on comparable evidence. Do not offer “sync”, “fix balance” or an automatic adjustment. |

All errors use the foundation problem response and a new `X-Correlation-ID`. Map 400 to invalid input, 401 to invalid/expired authentication, 403 to missing authority or failed proof, 404 to absent/foreign objects within an authorized scope, 409 to a visible stale version, terminal state, key conflict or closed day, 429 to a rate limit with Retry-After, and 503 to an unavailable required service. Generic invalid exchange returns 401. A caller entitled to the resource can get 409 for an expired challenge or superseded review. A fresh denial never leaks a foreign balance or a prior success receipt. No deletion endpoint is proposed. UI action visibility is a convenience. The server enforces each rule.
