# Approval acceptance matrix

**36 planned end-to-end cases · 0 executed end to end.** The rows below retain their proposed production oracles. The Stage 1.2 crosswalk at the end records executed domain tests separately. Earlier foundation evidence includes 46 existing Maven tests and 21 separate SQL business assertions. [Foundation QA](../../qa/foundation-acceptance.md) · [Mechanism probe scope](../../architecture/foundation-audit.md#executed-business-scenarios)

## Fixture and evidence

Use two disposable schools, A and B, an AAL2 accountant per school, an independently proofed correspondent per school, and an unauthorized principal. Use generated identifiers and a synthetic delivery sink. Set the application and database deadlines deterministically at their respective enforcement boundaries. Use separate committed transactions and separate connections with barriers for all race cases. Recheck outcome from a fresh authorized connection, including the other school's control rows.

In the tables, “no app” means there is no application row. `APPROVED / PENDING` means a committed independent decision awaits the target owner's command. For every case, compare school-scoped request/version, challenge, decision, application, domain result, audit and dispatch counts before and after. Capture only redacted evidence and a server-issued correlation ID. Authenticated denials record a safe reason. Unauthenticated failures use sanitized security telemetry without attributing the request to a school or signing identity supplied by the caller.

## Request, identity and decision

| ID and case | Preconditions | Action | Expected response | Expected state | Database invariant | Audit result |
|---|---|---|---|---|---|---|
| A01 Valid request | A requester permitted on enabled current target. Active independent A signatory. | Create with fresh intent and expected target revision, then retry same intent. | 201 and original authorized result on retry. | PENDING, current v1, no app. | One lineage, one frozen version and one invitation intent. Digest binds owner-derived terms. | One creation attributed to A membership, version and correlation. |
| A02 Valid approval | PENDING v1, current verified A correspondent, live APPROVE-bound proof. | Deliberately confirm exact terms through restricted session. | 200 with APPROVED and application PENDING. | APPROVED / PENDING. | One decision, used challenge, revoked session, one application. Decision changes no target row. | One approval names the verified signatory and version separately from requester. |
| A03 Valid rejection | Current session, REJECT selected, valid reject-bound proof. | Reject v1 with required safe reason where applicable. | 200 with REJECTED. | REJECTED, no app. | One immutable rejection, proof consumed, zero target effects. | One attributed rejection tied to exact v1 and correlation. |
| A04 Unauthorized requester | A membership active, AAL2 valid, operation permission absent. | Submit an otherwise valid proposal. | 403. | No new request. | No version, token or dispatch. | Safe permission denial. |
| A05 Unauthorized approver | A accountant bearer or principal report recipient with no decision session. | Attempt decision through the correspondent surface. | 401 for missing scoped credential. | PENDING, no app. | No decision, consumption or added authority. | Safe authentication failure. Neither identity gains a decision audit. |
| A06 Same person | Distinct accounts, contact and membership resolve to the same trusted person at decision time. | Attempt confirmation. Repeat with unprovable linkage. | 403 when identity can be authenticated but independence cannot be established. | PENDING, no app. | No decision or authorized consumption in either case. | Redacted independence denial without identity digest. |
| A07 Foreign school request access | A accountant has no B membership. B owns a request. | Read with B school selector, then use B request ID under authorized A path. | 403 on denied school, 404 on concealed object. | A and B records unchanged. | No B fields in response or history. | Denials correlate to caller; B history receives no A-generated business event. |
| A08 Foreign decision | Verified A restricted session, B has pending request. | Send decision to B's school path with A's session. Separately add an unrecognized B request selector to A's decision body. | School-bound credential denied. Added selector fails shape validation (400). Neither response confirms that B has a request. | B PENDING, no app. | B decision count zero. A credential is never consumed for B. | Safe scope or validation denial, no B decision actor. |
| A09 Expired request | Authority was valid before version deadline. Database time now reaches deadline. | Try to decide at boundary, then repeat expiry worker. | No decision. 409 for authorized state conflict, 401 if session expired. | Effectively EXPIRED immediately, persisted EXPIRED after cleanup. | Zero decisions/apps. One expiry transition despite retries. | One expiry audit plus sanitized denial or credential failure. |
| A10 Expired challenge | Request and session current, challenge deadline reached. | Submit previously valid proof. | 409 for expired scoped challenge. | Request PENDING, no app. | Challenge unusable, zero decisions. | Safe expiry rejection. |
| A11 Replayed challenge | A recorded APPROVE and revoked decision session. | Reuse the consumed challenge as a fresh command from spent session. | 401. No receipt or cookie recovery by replay. | APPROVED / PENDING. | Still exactly one decision and app. | Credential failure only, no second decision audit. |
| A12 Invalid challenge | Live challenge with at least two attempts left. | Submit one distinct incorrect proof. | 403 with safe detail. | PENDING, no app. | One durably committed failed attempt despite HTTP denial, zero decisions. | Sanitized failure containing no proof. |
| A13 Exceeded retry budget | One remaining attempt for this version/recipient. | Send parallel distinct wrong proofs; try a new key/resend and then correct proof. | Wrong proof denied. Exhausted quota returns 429. | PENDING, challenge LOCKED, no app. | Durable quota cannot reset by new session, resend or key. No accepted proof after lock. | Safe failures and one lockout transition. |
| A14 Passive opening | Issued invitation, unconsumed token. | Load landing page with browser GET and preview agent. Replay delivery acknowledgement. | Neutral page. Acknowledgement affects delivery tracking only. | PENDING, no app. | No exchange, challenge, decision or domain effect. | No signatory decision or implied approval audit. |
| A15 Changed terms | A is PENDING v1, live scoped grants. | Authorized domain workflow appends v2 after amount or material term changes. Attempt decision on v1. | New v2 requires fresh verification. Old authenticated intent conflicts, revoked credential gets 401. | PENDING v2, no app. | Preserve v1 and its digest. One current v2, old grants invalid, no v1 decision. | Version supersession links old/new IDs, plus safe denial. |
| A16 Stale target | APPROVED / PENDING. Target revision changed before consumption. | Owner attempts to apply original decision. | Owner returns STALE outcome; authorized application-status read returns 200. | APPROVED / STALE. | No target effect, capture obsolete revision evidence, no changed terms inherit authority. | One stale application audit linked to decision. |
| A17 Rotated contact | One pending request and one approved/unapplied request bound to old verified generation. | Trusted operator rotates or revokes contact, then use old proof and attempt application. | Old session denied, pending application reports STALE. | Pending request fenced; approved request remains APPROVED / STALE. | Old link/session/challenge cannot authorize. Replacement inherits no prior approval. | Attributed authority change and invalidations, retained historical contact reference. |
| A18 Cancelled request | Original requester permitted to cancel current pending v1. | Cancel, retry same intent, then try to decide with old session. | 200 cancellation and original authorized result; revoked session denied. | CANCELLED, no app. | One cancellation, no decision or target write. | One cancellation by membership and a safe stale-credential denial. |

## Concurrency, application and manual bank evidence

| ID and case | Preconditions | Action | Expected response | Expected state | Database invariant | Audit result |
|---|---|---|---|---|---|---|
| A19 Duplicate approval | A02 committed, caller lost response. | Retry exact decision intent with consumed credential; resolve via a currently authorized scoped reader. | Spent credential gets 401. Authorized lookup returns the recorded outcome. | APPROVED / PENDING. | Same immutable decision and result identity. | One decision only, authorized lookup under reader's identity. |
| A20 Concurrent approvals | One pending version and one live challenge. Two transactions start together. | Submit same approval twice through separate connections. | One 200 commit. Other obtains same previously authorized result or safe denial after session consumption. | APPROVED / PENDING. | Unique version and challenge can yield only one decision and one app. | One approval audit irrespective of HTTP timing. |
| A21 Concurrent approve and reject | Same current version, correspondent selecting different actions. Include a change of challenge generation. | Race the two action confirmations with proofs for their claimed actions. | Only the still-live action-bound proof can win. Losing command denied or conflicts. | Exactly one final APPROVED or REJECTED. | One immutable decision; app count equals one for APPROVED and zero for REJECTED. | One winning decision, safe losing-attempt telemetry. |
| A22 Repeated application | Committed APPROVE, an authorized owner and an applicable typed target. | Consume twice concurrently and retry after an ambiguous acknowledgement. | Owner returns same completed result to an authorized retry. | APPROVED / APPLIED. | Exactly one business effect and result receipt, including with different retry keys. | One successful application evidence record. |
| A23 Failed target application | APPROVED / PENDING. Owner detects definitive permanent failure, confirms zero committed effects. | Attempt apply and repeat after failure is recorded. | Stable FAILED result, safe reason, no retry execution. | APPROVED / FAILED. | Zero target effect. One terminal transition with an attributable diagnostic reference. | Failure committed after target rollback, no success event. |
| A24 Atomic rollback | APPROVED / PENDING. Inject a transient database failure after tentative target write but before commit. | Apply, inspect all rows through fresh connection, then retry same intent after recovery. | First operation fails retryably, later retry returns the typed result. | Initially APPROVED / PENDING, then APPROVED / APPLIED. | First transaction leaves zero effect/receipt/success audit. Retry writes exactly one of each. | Safe failure-attempt evidence outside rollback, one eventual committed application audit. |
| A25 Audit attribution | Independent request, decision and apply actors. Server-generated correlations differ per attempt. | Complete workflow and inspect restricted history. | Authorized reader receives scoped chronological history. | APPROVED / APPLIED. | Evidence binds membership, verified contact generation, target-owner actor, version/digest and result ID. | Three distinguishable actors/actions with their own correlations; no sensitive proof material. |
| A26 Unauthorized application | APPROVED / PENDING. Accountant, correspondent or delivery worker lacks target-owner apply authority. | Attempt target consumption at internal service boundary. | Authorization denied, no public apply endpoint. | APPROVED / PENDING. | No effect or receipt, decision survives. | Safe authorization denial with truthful actor classification. |
| A27 Sensitive information disclosure | Live invitation/session. Include secret-shaped synthetic canaries in controlled fixture. | Inspect passive page, pre-verification detail, errors, logs, telemetry, audit, browser referrers and cache policy. | Minimal neutral data before verification, generic problem on failure, no-store/no-referrer response where applicable. | PENDING, no app. | Only approved digest/protected delivery material persists; raw tokens, codes and session cookies absent from logs and general audit. | Safe correlation and outcome only. Restricted history never exposes proof secrets. |
| A28 Zero journal effect | Book A 1000.00, correspondent authorized a specific slot before manual entry. School B control captured. | A accountant manually submits 990.00, sink receives it, correspondent verifies revision, discrepancy 10.00 recorded. Repeat as rejection and as corrected revision with new verification. | Scoped observation and verification statuses, distinct book/observed/discrepancy values. | Each accepted version has independent decision and typed evidence outcome. Rejection has no app. | Before/after each step, journal IDs, posting count, debit/credit totals, book cutoff and both books identical in fixture. No new financial event, entry or line. Keep corrected predecessor. | Distinct slot authorization, manual submission, observation decision, discrepancy and correction evidence. |
| A29 Cookie CSRF | Valid verified correspondent cookie, pending version and proof. | Submit state-changing request with missing/invalid CSRF protection or rejected origin. | 403 or browser preflight denied. | PENDING, no app. | No proof consumption, attempt quota change or decision. | Safe request rejection, never a signatory decision. |
| A30 Changed idempotent intent | Request creation already committed. | Reuse its key with a changed amount, target or version under same actor and scope. | 409. | Original PENDING request intact. | One lineage and version, unchanged frozen digest, one dispatch. | One original creation, conflict diagnostic tied to the new correlation. |
| A31 Challenge binding | Two valid requests or generations and one live APPROVE proof on first. | Present proof against the other version/session, changed destination or REJECT action. | Safe denial/conflict per credential and binding, no success. | Both PENDING, no app. | No cross-binding verification, decision or target write. Count failed authenticated proof checks per budget. | Safe binding denial, secrets and remote tenant IDs withheld. |
| A32 Single-use exchange | A verified signatory has an unused exchange credential and valid, independently attested recipient proof. Two concurrent submissions meet the Origin and pre-session CSRF requirements. | Race both exchanges, then retry the consumed credential after a simulated lost response. Separately try the neutral link alone in an unrelated browser. | One 201 restricted session. The spent credential cannot reissue it. The neutral link alone only opens the landing page. Loss of the session requires authorized recovery. | Request PENDING. | At most one session for the token, no second bearer secret reissued from a cached response. | One successful exchange with safe secondary failure. |
| A33 Recovery and contact race | Verified operator-initiated rotation/recovery and a still-live decision share old generation. | Race contact activation with confirmation in separate transactions. | Consistent ordered outcomes; no successful confirmation against already revoked generation. | If decision won first, old unapplied approval becomes STALE. Otherwise pending version is fenced. | At most one decision, recovery cannot transfer old proof or skip dual control. | Verified operator and independent verifier attributable; decision audit only for actual winner. |
| A34 Delivery failure | A authorized manual slot and submitted revision, synthetic sink temporarily unavailable. | Fail send, retry delivery with same effect identity, process duplicate acknowledgement. | Delivery history shows failed/accepted outcome and verified receipt status per provider evidence. Observation awaits decision. | PENDING observation verification, no app for pending request. | One observation revision and one intended message effect. Retry adds delivery attempts only. Zero journal delta. | Delivery/retry events distinct from independent decision. |
| A35 Unresolved authority dependency | Proofing or permission service unavailable, or verified independent destination unavailable. | Request creation or decision while required authority evidence is unavailable. | 503 for service outage or safe denial for absent authority. | No new request/decision acquired on failed check. | No security fallback, no consumption or target effect. | Sanitized dependency/authority denial with correlation. |
| A36 Missing or unauthorized slot | A has authorized morning slot only; evening remains missing. B controls captured. | Attempt manual entry without correspondent authorization and inspect end-of-day completeness. | Denied entry, evening shown as missing. | No evening authorization or verified observation. | No inferred zero/copied balance, no verification email, no journal delta in either school. | Redacted denial and unchanged morning evidence. |

Future execution requires Sujjeeth's tenant-scoped permission, independent person/recipient verification, actor-aware audit and approved persistence contracts. Dhanusri can independently verify journal invariants and QA evidence using the [B01–B14 manual bank scenarios](../../qa/manual-bank-verification-tests.md). The [state matrix](state-transitions.md) governs transaction outcomes and the [API contract](api-contracts.md) governs response visibility and HTTP status by credential.

## Stage 1.2 domain evidence

The focused Java 21 run executed **52 tests**: 20 request lifecycle tests, 12 immutable version/terms tests and 20 challenge/scope checks. All passed with zero failures, errors or skips. Each method below maps to the acceptance case whose **domain predicate** it exercises. The two parameterized methods contribute nine scope-mismatch and seven challenge-mismatch invocations. Each invocation identifies its specific case in the parameter name. All times, IDs and amounts are synthetic.

**[ApprovalVersionTest](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalVersionTest.java)**

| Stage 1.1 cases | Executed JUnit methods |
|---|---|
| A01, A28 | `slotCanonicalVector`, `rejectsInvalidObservationAmounts` |
| A15, A28 | `correctedObservationCanonicalVector`, `unicodeCorrectionCanonicalVector`, `changedMaterialRetainsOriginalFrozenTerms`, `bindsCorrectionReasonExactlyAndRejectsMalformedText` |
| A08, A15, A16, A17 | `versionDigestBindsSchoolVersionContactAndTargetRevision` |
| A28, A31 | `authorizationAndVerificationBindDistinctPurposesAndSlots` |
| A01 | `rejectsMissingBindingAndNonpositiveVersions` |
| A01, A09 | `rejectsEmptyOrBackwardsValidityInterval` |
| A01, A15, A28 | `rejectsFutureObservationAndInvalidCorrectionPredecessor` |
| A27 | `diagnosticTextRedactsFrozenFacts` |

**[ApprovalRequestTest](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalRequestTest.java)**

| Stage 1.1 cases | Executed JUnit methods |
|---|---|
| A01 | `createsPendingRequest`, `refusesLaterVersionAtCreation` |
| A02, A25 | `approvalStartsPendingApplication` |
| A03, A19 | `rejectionIsTerminal` |
| A03 | `missingRejectionReasonChangesNothing` |
| A03, A18 | `rejectsInvalidReasonWithoutChangingState` |
| A18 | `cancellationRequiresOriginalRequesterAndCurrentVersion` |
| A09 | `expiryBoundaryRejectsLateDecision` |
| A09, A10 | `allowsDecisionImmediatelyBeforeExpiry` |
| A19, A21 | `refusesDuplicateOrOppositeDecision` |
| A15, A31 | `supersedesWithoutChangingPreviouslyReviewedTerms` |
| A15 | `enforcesSuccessorOrder` |
| A22 | `recordsApplicationSeparatelyAndRefusesSecondResult` |
| A22, A26 | `applicationRejectsMissingOrMismatchedDecisionAndVersion` |
| A16 | `staleTargetCannotApply`, `originalDecisionCannotApplyChangedTerms` |
| A23 | `recordsPermanentFailure` |
| A24 | `transientFailureAllowsRetry` |
| A09, A22 | `rejectsBackdatedApplication` |
| A28, A31 | `manualSlotApprovalCannotDecideSubmittedObservation` |

**[ChallengeBindingTest](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ChallengeBindingTest.java)**

| Stage 1.1 cases | Executed JUnit methods |
|---|---|
| A31 | `bindsExplicitAction` |
| A06, A08, A15, A17, A31 | `rejectsMismatchedScope` |
| A08, A15, A17, A31 | `rejectsMismatchedChallenge` |
| A10 | `expiresAtChallengeDeadline` |
| A09, A10 | `refusesPreCreationUseAndOverlongChallenge` |
| A27 | `redactsDecisionInputsInDiagnostics` |

**Acceptance still open.** None of A01–A36 has executed its full actor, HTTP, database-invariant and audit oracle against a production approval implementation. For example, sequential duplicate rejection supports A19, while A20/A21 still require competing transactions on separate connections. A22/A24 exercise aggregate transitions only. A25 retains decision references without producing a durable audit. A26 checks matching decision evidence; the permission service remains outstanding. A28 exercises two non-posting intents without any accounting dependency. The before/after PostgreSQL journal comparison remains Dhanusri's integration QA responsibility. Foundation HTTP and SQL results measure only the existing foundation.
