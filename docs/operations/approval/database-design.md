# Approval database design and persistence contract

**DB-A.1 · Proposed for review · Reconciled against `backend-dhanusri` at `ebcced3`**
Nishanth owns this reconciliation. Sujjeeth coordinates the shared database, security and migration allocation. Dhanusri owns independent QA. The physical implementation owner is still open. This proposal leaves schema, privileges, authentication, hosting and runtime unchanged.

[Decisions](#reconciliation-decisions) · [Relationships](#relationships) · [Table specifications](#table-specifications) · [Evidence](#canonical-and-authority-evidence) · [Access](#security-and-database-access) · [Operations](#command-and-transition-matrix) · [Recovery](#durable-intent-and-outcome-recovery) · [Races](#transaction-order-and-races) · [Capacity](#pilot-capacity-and-retention) · [Dependencies](#dependencies-and-open-decisions) · [Release](#future-migration-checklist) · [QA](#database-acceptance-matrix)

**Review decision.** Keep the seven planned approval tables. Add explicit evidence, lineage and recovery constraints to the proposal. Reuse the shared services and owner records listed in [dependencies](#dependencies-and-open-decisions). Approval creates a pending application only. The target owner must separately commit the authorized effect. The [six decision groups](#decisions-to-record-before-db-a2) identify what remains open.

## Baseline and requested entities

The original [DB-A.1 proposal](https://github.com/sujjeeth/BillingProduct/commit/aa63531d6f6f4e0d20818316f3b69ffecfb832af) used [0ddd2ec](https://github.com/sujjeeth/BillingProduct/commit/0ddd2ecddfe7ebcf08629f2797ab46e5766eadb8), where [PR #15](https://github.com/sujjeeth/BillingProduct/pull/15) integrated [N-AP1](https://github.com/sujjeeth/BillingProduct/commit/65d5967fc31ba0a76ab2b4fbaa3df2fca40bc78f). That [historical run](https://github.com/sujjeeth/BillingProduct/actions/runs/49456867254) passed 243 unit and 84 integration tests, including 229 approval cases. Independent approval of N-AP1 remains unconfirmed.

This review compares the proposal with [ebcced3](https://github.com/sujjeeth/BillingProduct/commit/ebcced3a3f885a2978a30bcb4600beb85e0d2c61) after [runtime remediation in PR #17](https://github.com/sujjeeth/BillingProduct/pull/17) and [S4.2 enforcement in PR #18](https://github.com/sujjeeth/BillingProduct/pull/18). Neither change altered the approval domain, repository interface or migrations. The [integration run for that commit](https://github.com/sujjeeth/BillingProduct/actions/runs/51509390070) passed 345 Java tests (250 unit and 95 integration). Use the candidate release's mandatory inventory for future verification. [PR #16](https://github.com/sujjeeth/BillingProduct/pull/16) needs its own review and checks. The database acceptance cases below remain proposed.

PostgreSQL 17, [V1–V6](../../../src/main/resources/db/migration-registry.tsv), 14 of [104 business tables](../../architecture/dictionary.md), 356 [attestation entries](../../../src/main/resources/db/verify_runtime.sql), 20 policies and 21 foreign keys remain the baseline. None of the seven approval relations exists. V4 supplies protected identities, V5 stores three current permission types, V6 restricts live school access. The [registry](../../architecture/migration-registry.md) defines dependency packages. Package names convey no migration allocation.

## Reconciliation decisions

Read the [dictionary](../../architecture/dictionary.md#approval_requests), [relationship model](../../architecture/relationships.md#management-authorization) and [database security contract](../../architecture/database-security.md) with the [Java port](../../../src/main/java/com/schoolbilling/approvalnotification/application/approval/ApprovalRepository.java), [V2 lifecycle](v2-domain.md), [V6 handoff](v6-compatibility.md) and [manual bank contract](../manual-bank-verification/README.md). The following decisions express the behavior to preserve. The seven specifications retain all 57 dictionary fields plus the three inherited columns per table. They propose 26 additional fields and three nullability changes for controlled verifier retirement. This count includes the conditional S6 failure reference and excludes the alternative candidate key. Proposed columns, keys and policy changes still require coordinated adoption in the shared model.

| Mismatch or boundary | DB-A.1 resolution |
|---|---|
| Seven approval relations versus an entire workflow | Keep seven approval-owned relations. Reuse V4 identities and the planned destination, audit, receipt, observation, reservation, closing and reporting relations. No eighth approval table is assumed. The seven alone cannot establish live authority, durable command replay, quotas, reservations or owner effects. |
| Generic proposed targets versus the implemented `ApprovalKind` | Admit only `BANK_SLOT_AUTHORIZATION` and `BANK_OBSERVATION_VERIFICATION` in this slice. Both have null accounting impact. Current R.kind and V.target_kind must follow the three exact schema/kind/type combinations in the envelope mapping. The accountant proposes a slot. Correspondent initiation needs a different attributed command. Neither a school role nor an approval can post. |
| Early [state matrix](state-transitions.md) permits revised terms | V1 may append an eligible same-target successor. V2 renewal keeps the exact immutable correction and holds, appends a new version and gets a new review. Material change means a new change, candidate, request and proof. No request state called SUPERSEDED. |
| Older manual change request points to generic consume | `DecisionScope.matches` admits V1 only. For V2 route through `CorrectionReview`, trusted `CorrectionAuthority` and `CorrectionApplication.Owner`. A UUID returned by a generic operation cannot establish V2 application. |
| JSONB, digest and identity ambiguities | Store one protected copy of the exact signed bytes. Keep a minimal versioned JSONB projection. Separate payload hash, manifest hash, credential verifier, decision evidence and replay hash. Record requester and recorder links, contact version and signatory attribution separately. |
| Authority loss and communication failures | Distinguish requester cancellation from system withdrawal. Retain the original decision. Keep PENDING while a use is uncertain. Serialization in the [reference fixture](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ReferenceApprovalRepository.java) provides no durable fence. |
| Registry order versus apparent cycles | Build decision records before applications. Add the current-version pointer constraint after versions exist. Add observation result columns with their FKs at the shared late barrier. Block target-specific writes until all necessary guards exist. |
| Historical proposed APIs and test figures | [HTTP operations](api-contracts.md) remain design proposals. The current port seeks by original creation and UUID despite older page-number examples. [OpenAPI](../../openapi.json) has no approval operations. The older V1/V2 migration and test counts in the roadmap describe prior stages. |

### Implementation map

All 20 source files are in [domain/approval](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval) and [application/approval](../../../src/main/java/com/schoolbilling/approvalnotification/application/approval). The [contract suite](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalRepositoryContract.java) and `ReferenceApprovalRepositoryTest` run in test scope only.

| Java source | Durable interpretation |
|---|---|
| `ApprovalKind`, `ApprovalReason` | R.kind and V.target_kind choose the typed validation path. Validate exact UTF-8 reason, nonblank and at most 500 Unicode code points. Protect cancellation and rejection separately. |
| `ApprovalRequest`, `ApprovalVersion` | R points at the latest V. Creation command comes from S7 and S6. Decision and application remain separate D and A records. No in-place term update. |
| `ApprovalRepository`, `CommandIds` | Revision = school, request and version number. Attempt correlation goes to protected evidence. The stable retry key belongs to the authenticated principal and operation in S7. |
| `BankTerms`, `BankCorrection`, `CorrectionManifest` | V stores the immutable envelope. Daily operations and reporting validate the referenced coordinate, revision, candidate, disposition and complete dependency set. |
| `FingerprintSchema`, `BankFingerprint`, `BankFingerprintReader` | V.terms_schema selects a strict inverse and canonical re-encoder. Check V.digest, material fields and V.manifest_digest separately. |
| `ChallengeBinding`, `DecisionAction`, `DecisionScope` | C binds H and V, the signed hash, destination and decision. S5 supplies the person, contact generation, authority, session and purpose. |
| `CorrectionAuthority`, `CorrectionReview` | The authorized access instant, both independence checks, choice, review, locked facts, mandate and verified principal form protected evidence. Reconstruct from trusted records, never deserialize a private `Verified` object from input. |
| `CorrectionReservations`, `CorrectionApplication` | Daily operations owns the exact one- or two-slot hold set. A and S7 identify the authorized use, attempt, outcome, failure or recovery evidence. |
| `CorrectionCutover` | A school-specific activation fence distinguishes legacy pending corrections from routine V1 evidence. Preserve retired history and the link to any fresh proposal. |

## Relationships

The diagram shows the proposed end state using [Mermaid ER notation](https://mermaid.js.org/syntax/entityRelationshipDiagram.html). A request has at least one version and exactly one current version at commit. The D → R reference and current pointer strengthen the existing dictionary. A future S6 failure reference is omitted pending selection of its parent. Each school-owned entity also has a direct school FK. The current pointer, decision eligibility and late typed result references are detailed below. Optional edges cover construction and retained history.

```mermaid
erDiagram
    schools ||--o{ approval_requests : owns
    school_memberships ||--o{ approval_requests : requests
    approval_requests ||--|{ approval_versions : contains
    approval_versions ||--o| approval_requests : current_version
    school_memberships ||--o{ approval_versions : attributes
    actor_identities ||--o{ approval_versions : requester
    management_contacts ||--o{ approval_versions : nominates
    management_contacts ||--o{ contact_destinations : verifies
    contact_destinations ||--o{ approval_versions : addresses
    approval_versions ||--o{ approval_tokens : invites
    approval_tokens ||--o| approval_sessions : exchanges
    approval_versions ||--o{ approval_sessions : limits
    approval_sessions ||--o{ approval_challenges : issues
    approval_versions ||--o{ approval_challenges : binds
    contact_destinations ||--o{ approval_challenges : receives
    approval_requests ||--o| approval_decisions : closes
    approval_versions ||--o| approval_decisions : selects
    management_contacts ||--o{ approval_decisions : signs
    approval_challenges ||--o| approval_decisions : proves
    approval_decisions ||--o| approval_applications : permits
    financial_events |o--o| approval_applications : posting
    bank_observation_slots |o--o{ approval_applications : slot_result
    bank_observation_reviews |o--o| approval_applications : review_result
    approval_versions ||--o| bank_observation_reviews : freezes
    bank_observation_revisions ||--o{ bank_observation_reviews : reviews
    bank_observation_changes |o--o{ bank_observation_reviews : corrects
    bank_observation_changes ||--|{ bank_observation_reservations : requires
    bank_observation_slots ||--o{ bank_observation_reservations : excludes
```

## Table specifications

All seven belong to the `approvalnotification` module in `finance`. R, V, T, H, C, D and A below denote requests, versions, tokens, sessions, challenges, decisions and applications respectively. T/H/C have short-lived secret material and separate permanent nonsecret evidence. Security ownership of verifier writes belongs to S5. A is a participant in the target command. The [role matrix](#security-and-database-access) limits each writer.

| Relation | Cardinality and purpose | Write owner |
|---|---|---|
| [approval_requests](#r--approval_requests) | One stable request per lineage | Requester and restricted lifecycle commands |
| [approval_versions](#v--approval_versions) | One immutable snapshot per version | Proposal or renewal command |
| [approval_tokens](#t--approval_tokens) | Zero or more invitations per version | Authorized issuer and S5 |
| [approval_sessions](#h--approval_sessions) | At most one verified exchange per token | S5 |
| [approval_challenges](#c--approval_challenges) | Many generations, at most one LIVE per session | S5 |
| [approval_decisions](#d--approval_decisions) | At most one independent decision per request | S5 verifier command |
| [approval_applications](#a--approval_applications) | Exactly one application per affirmative decision | Decision command creates pending row, target owner resolves it |

### Column and key conventions

Apply these three columns to **every** table, in addition to its table-specific rows. PostgreSQL types are literal. An unmarked column is NOT NULL with **no default**. `?` means nullable with DEFAULT NULL. `=` denotes the only other defaults. Grouped names share the indicated type and nullability. A plus sign in the **change** column marks a proposed addition relative to the seven dictionary entries. All other columns retain dictionary names. Explicitly supply server-generated IDs already bound in a command, including request, challenge, session and decision IDs. A failed retry must not silently substitute a fresh identity.

| Column | PostgreSQL type and default | Rule |
|---|---|---|
| `id` | `uuid = gen_random_uuid()` | Global single-column PK, immutable. Use stable trusted ID if supplied. |
| `school_id` | `uuid` | Immutable FK to `schools(id)` and unique pair `(school_id,id)` with id. Derive exclusively from trusted scope. |
| `created_at` | `timestamptz = now()` | Finite immutable instant. Write explicit authoritative times for signed versions, proof issuance, decisions and guarded effects. R uses the first proposal's creation instant throughout. The V1 precision exception is defined below. |

- `U(x)` means UNIQUE(school_id,x), `I(x)` means a school-leading B-tree, `G-U` and `G-I` omit the prefix. A conditional U denotes a partial unique index. Every FK to a tenant parent uses `(school_id,field) → parent(school_id,id)` unless a longer composite is shown. Only global identities use a bare ID. Use NO ACTION for update and delete. No cascading deletion, nulling of history or reassignment. Optional FKs use an explicit null branch and the complete pair when present.
- Use the current `*_pk`, `*_uk`, `*_fk`, `*_ck` and `*_idx` naming style. Validate all constraints at release. Referenced keys must be nonpartial, nondeferrable unique keys. Make only the current-pointer FK deferred initially. Use deferred constraint triggers where a final multi-row assertion is required. A row CHECK must explicitly handle nulls and cannot validate another row. See [PostgreSQL constraints](https://www.postgresql.org/docs/17/ddl-constraints.html) and [constraint triggers](https://www.postgresql.org/docs/17/sql-createtrigger.html).
- Every timestamp must be finite. Bound positive counters before increment. Reject unknown enum names and unexpected transitions. Every required hash or MAC below is 32 bytes. Protected ciphertext is a versioned authenticated-encryption envelope with key reference, nonce, tag and school, table, record and purpose binding. Validation precedes encryption. DB checks enforce envelope presence, length bounds and format version. Private fields stay out of list projections.
- Per-row sizes below are planning estimates in bytes for one ordinary case, excluding indexes, page overhead, historical row versions and external storage. Re-measure exact tuples and TOAST after implementation. No limit below authorizes truncation of signed data.

### R · approval_requests

One school-owned lineage and its current decision state. Family Q, retention A. Accountant proposal and cancellation, restricted decision and lifecycle commands only. Read by ID, current pointer, pending queue and authorized history. Estimate 160–400 bytes plus any protected reason.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `kind` | `text` | Exact two ApprovalKind values above | |
| `requested_by` | `uuid` | FK school_memberships, immutable | |
| `current_version` | `integer` | Starts at 1, advances exactly one | |
| `status` | `text` | PENDING, APPROVED, REJECTED, CANCELLED, EXPIRED | |
| `cancellation_reason_cipher` | `bytea?` | Required only for requester cancellation | |
| `closed_at` | `timestamptz?` | Present exactly when terminal, at or after creation | |
| `close_cause` | `text?` | APPROVE, REJECT, REQUESTER, WITHDRAWN or EXPIRY according to final state | + |
| `last_transition_at` | `timestamptz` | Latest request transition, starts at first creation and never decreases | + |
| `withdrawal_code` | `text?` | One confirmed V2 invalidation, including after decision | + |
| `withdrawn_at` | `timestamptz?` | Paired with withdrawal_code, write once | + |

`(school_id,id,current_version) → V(school_id,request_id,version_no)` at commit. Require contiguous V rows starting at 1, current = highest, same kind and requester throughout. Require null close fields while pending. Once closed, `last_transition_at = closed_at`. Map APPROVED/REJECTED to their unique matching decision and EXPIRED to EXPIRY. CANCELLED requires either REQUESTER plus a protected reason or WITHDRAWN plus verified withdrawal evidence without a fabricated reason. A later withdrawal can append only its own two fields and audit, never recast an existing closure. Use the five `CorrectionApplication.Invalidation` values defined below. Withdrawal metadata is V2-only and requires a matching protected system event. Enforce withdrawn_at ≥ closed_at when present. If withdrawal closes PENDING require withdrawn_at = closed_at. A withdrawal cannot leave the request PENDING. Keep `I(requested_by)` and `I(status,created_at,id)`. The school/id unique pair finds at most one R for the reverse current-pointer check, so an additional three-column child index would duplicate that lookup.

### V · approval_versions

Immutable reviewed snapshot. Family Q, retention A and linked bank evidence holds. Insert only through a proposal or renewal command. Read by revision, credential binding and exact target. Estimate 250–500 bytes plus the protected canonical payload.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `request_id` | `uuid` | FK R | |
| `version_no` | `integer` | Positive Java int, U(request_id,version_no) | |
| `requested_by` | `uuid` | FK school_memberships, equals R.requested_by | |
| `requester_person_id` | `uuid` | Global FK actor_identities(id), same user as membership | |
| `target_kind` | `text` | Typed discriminator SLOT, OBSERVATION or CHANGE as defined below | |
| `target_id` | `uuid` | Frozen logical ID validated against the exact school-qualified target | |
| `target_revision` | `bigint` | Positive owner revision, independent of version_no | |
| `contact_id` | `uuid` | FK management_contacts for the exact recipient version | |
| `contact_generation` | `bigint` | Positive, equal to the V4 contact version under the proposed mapping | |
| `destination_id` | `uuid` | FK contact_destinations, belongs to contact_id | |
| `terms_schema` | `text` | `approval-bank-v1` or `approval-bank-v2` | |
| `decision_payload` | `jsonb` | Small, allowlisted, schema-versioned projection, no secrets or duplicate full envelope | |
| `impact` | `numeric(19,2)?` | Must be NULL for both current operations | |
| `digest` | `bytea` | SHA-256 of exact canonical plaintext bytes | |
| `expires_at` | `timestamptz` | Later than creation. Exact precision rule below | |
| `canonical_cipher` | `bytea` | Protected original UTF-8 bytes, required for every version | + |
| `manifest_digest` | `bytea?` | Required exactly for V2, including empty sets | + |
| `authority_evidence_hash` | `bytea` | Protected commitment to immutable authority context outside the signed envelope | + |

Use a scoped destination FK plus locked validation of contact ownership or a reviewed composite FK to a matching unique destination triple. Enforce same school and immutable requester person, target ID, schema, kind and target type across versions. For a successor require prior transition ≤ new creation ≤ guarded write < both version deadlines and reject integer overflow. Require nondecreasing target revision, nondecreasing generation for the same contact, valid successor chronology and no V2 change of material terms. Under the same lock, verify every nested reference and persist the exact review binding. A polymorphic UUID alone is insufficient.

Use `I(requested_by)`, `G-I(requester_person_id)`, `I(contact_id)`, `I(destination_id)`, `I(target_kind,target_id,target_revision)` and `I(expires_at,request_id,version_no)`. The revision U covers the R FK. Require a bounded object projection such as `{"projectionVersion":1,"kind":"BANK_OBSERVATION_VERIFICATION","mode":"AMOUNT"}` with allowed fields checked against the decoded version. No JSONB search index.

### T · approval_tokens

Single deliberate invitation exchange for a verified version, never authorization to decide. Family Q, retention S with a retained nonsecret reference. Issuer appends, S5 consumes or revokes once. Read by protected digest and by version for invalidation. Estimate 150–240 bytes.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `version_id` | `uuid` | FK V, immutable | |
| `token_digest` | `bytea?` | Required on issuance, G-U(token_digest) where present. Null only after controlled retirement | changed nullability |
| `expires_at` | `timestamptz` | Creation < expiry ≤ version deadline | |
| `consumed_at` | `timestamptz?` | One successful exchange inside the validity interval | |
| `purpose` | `text` | Fixed `APPROVAL_EXCHANGE` | + |
| `revoked_at` | `timestamptz?` | Explicit withdrawal at or after creation | + |
| `retired_at` | `timestamptz?` | Controlled verifier erasure, paired with null digest | + |

A consumed token must have one H at commit. An unconsumed token has none. Forbid consumption after revocation, retirement or expiry. Later revocation cannot undo consumption. Derive timed expiry without a mutable status. `I(version_id)` covers both rotation and the FK. Global digest equality is available only in the restricted exchange command and cannot select a tenant for a caller.

### H · approval_sessions

One restricted, independently assured recipient session per exchanged token. Family Q, retention S with nonsecret attribution retained. S5 creates and revokes. Read by protected digest, token or version. Estimate 200–330 bytes.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `version_id` | `uuid` | FK V, identical to T.version_id | |
| `token_id` | `uuid` | FK T, U(token_id) | |
| `session_digest` | `bytea?` | G-U(session_digest) where present. Required until controlled retirement | changed nullability |
| `expires_at` | `timestamptz` | Creation < expiry ≤ token and version deadlines | |
| `revoked_at` | `timestamptz?` | Terminal time on decision, logout, renewal or withdrawal | |
| `recipient_verified_at` | `timestamptz?` | Successful S5 verification instant at exchange | |
| `assurance_method` | `text?` | Paired with verification time, S5 allowlist | |
| `binding_hash` | `bytea` | Immutable, purpose-separated binding for protected receipt recovery | + |
| `retired_at` | `timestamptz?` | Paired with erased digest | + |

Reject unverified exchange in the pilot. The dictionary's nullable assurance pair cannot authorize reading terms, issuing or deciding. Require both by commit for every newly issued pilot session. Bind to the exact V contact and destination, verification time within the invitation interval and no later than session establishment. Act only before expiry and while unrevoked. No extension, migration between versions or change of principal. Enforce T ↔ H agreement in the locked exchange and deferred validator. Use `I(version_id)`, with the token U covering the other FK. Expiry retirement operates in bounded batches.

### C · approval_challenges

One action-specific generation in H. Family Q, retention S for verifier material and A for immutable binding and outcome. S5 alone issues, supersedes, counts failures and consumes. Read by ID with session and version, latest generation, and cumulative quota. Estimate 220–380 bytes.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `session_id` | `uuid` | FK H | |
| `version_id` | `uuid` | FK V, must equal H.version_id | |
| `destination_id` | `uuid` | FK contact_destinations, must equal V.destination_id | |
| `decision` | `text` | APPROVE or REJECT chosen before issuance | |
| `digest` | `bytea?` | Keyed challenge verifier only. Required until controlled retirement | changed nullability |
| `key_version` | `integer` | Positive external verifier key version | |
| `expires_at` | `timestamptz` | Creation < expiry ≤ session and version deadlines | |
| `tries` | `integer = 0` | 0 through 5, increments by one per newly checked wrong proof | |
| `generation` | `integer` | Positive, first 1, next exactly previous + 1 in H | |
| `state` | `text` | LIVE → USED, LOCKED, SUPERSEDED or EXPIRED | |
| `version_digest` | `bytea` | Frozen V.digest, distinct from C.digest | + |
| `ended_at` | `timestamptz?` | Present exactly in terminal states, at or after creation | + |
| `retired_at` | `timestamptz?` | Present exactly when the terminal verifier was erased | + |

U(session_id,generation) and partial U(session_id) WHERE state = LIVE. `I(version_id,created_at)` supports aggregate counting across sessions and `I(destination_id,created_at)` supports the recipient window. Use an additional pending-retirement index only if measured. At most one active generation per session even with different actions. A USED row has one matching D and vice versa. A LIVE row cannot have exhausted tries. LOCKED can reflect a cumulative limit before its own fifth attempt. Require EXPIRED at or after expiry and USED strictly before expiry. A superseded, used, expired or locked proof cannot become LIVE. Revoke by superseding outstanding challenges, preserving prior terminal outcomes.

### D · approval_decisions

One append-only verified choice per lineage. Family Q, retention A. Only the independent verifier command may insert. Query by request, immutable version, used challenge and historical contact. Estimate 250–500 bytes plus protected reason and evidence.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `version_id` | `uuid` | FK V, U(version_id) | |
| `contact_id` | `uuid` | FK management_contacts, identical to V.contact_id | |
| `challenge_id` | `uuid` | FK C, U(challenge_id) | |
| `decision` | `text` | APPROVE or REJECT, exactly C.decision | |
| `decided_at` | `timestamptz = now()` | Supply explicit guarded database time after waiting | |
| `evidence_hash` | `bytea` | Protected commitment to decision facts and proof reference | |
| `rejection_reason_cipher` | `bytea?` | Forbidden for approval, mandatory for rejected observation or correction, optional but valid if present for slot rejection | |
| `correlation_id` | `uuid` | Server correlation of the original successful attempt | |
| `request_id` | `uuid` | FK R, U(request_id) for single decision across all versions | + |
| `signatory_person_id` | `uuid` | Frozen verified signatory reference from S5, verified against this contact | + |
| `evidence_cipher` | `bytea` | Protected, versioned non-credential decision evidence | + |

`I(contact_id)` plus the unique indexes cover D's FKs. Under the R guard verify D.request_id = V.request_id, R.current_version = V.version_no and C.version_id = D.version_id. Require exact H, V, C, destination, contact generation, action, hash, verified signatory, current mandate and time. End C as USED at D.decided_at and close R at that instant. Reject a decision for a superseded version even if no other decision exists. A deferred check enforces one matching D for APPROVED or REJECTED and none in all other states. No second decision on a later version.

The S5 mapping proposal uses the exact contact's school-local `person_key` as signatory reference, validated against `contact_id`. The key repeats across generations and has no standalone FK. Do not equate that namespace with an actor link. S5 must ratify the principal projection and its binding to `DecisionScope.personId`. D keeps the contact FK and proof evidence independently.

### A · approval_applications

Single owner consumption record per APPROVE. Family L, retention A with linked B or F holds. The approval command inserts PENDING only. The scoped target owner or authorized reconciler alone may advance the record. Read by decision, approved work queue, unresolved attempt and typed result. Estimate 240–500 bytes plus separately retained receipt evidence.

| Column | Type | Invariant | Change |
|---|---|---|---|
| `decision_id` | `uuid` | FK D, U(decision_id), APPROVE only | |
| `state` | `text` | PENDING → APPLIED, STALE or FAILED | |
| `event_id` | `uuid?` | FK financial_events, partial U(event_id) where present. Always NULL for this slice | |
| `bank_slot_id` | `uuid?` | Late FK bank_observation_slots for an applied slot authorization | |
| `bank_review_id` | `uuid?` | Late FK bank_observation_reviews, partial U(bank_review_id) where present, only for applied verification | |
| `applied_at` | `timestamptz?` | Present exactly for APPLIED, successful attempt's locked authorization time | |
| `result_code` | `text?` | Closed allowlist by state, never free-form diagnostics | |
| `changed_at` | `timestamptz` | Starts at D.decided_at, tracks actual application transitions | + |
| `effect_kind` | `text` | SLOT, OBSERVATION or CHANGE, must equal V.target_kind | + |
| `effect_subject_id` | `uuid` | Immutable typed business identity verified by owner, as specified below | + |
| `effect_revision` | `bigint` | Positive frozen target revision | + |
| `attempt_phase` | `text = 'READY'` | READY, FENCED, RETRYABLE or RESOLVED. Recovery metadata only | + |
| `attempt_no` | `bigint = 0` | Nonnegative monotone execution generation | + |
| `attempt_binding` | `bytea?` | Stable protected hash of full typed attempt, fixed once armed | + |
| `failure_evidence_id` | `uuid?` | Required only for FAILED. Proposed scoped FK to immutable S6 failure evidence, pending S6 agreement | + |

- Enforce `D.decision = APPROVE ⇔ exactly one A` at commit through a deferred check on D and A. Guard the owning request and decision. Reject an A for rejection even if a matching FK exists. Terminal rows are immutable. Index `I(state,created_at,id)`, `I(bank_slot_id)` and `I(failure_evidence_id)` with their parent links. Use `I(changed_at,id) WHERE attempt_phase = 'FENCED'` for bounded recovery if needed.
- PENDING has no result, failure reference, code or applied time. READY has zero attempts and no binding. FENCED and RETRYABLE require positive generation and a binding. Terminal states require RESOLVED. APPLIED requires a binding, positive generation and exactly one typed bank result. STALE can precede the first attempt. FAILED requires a binding, a positive execution generation and confirmed rollback. Pair a nonzero generation with a non-null binding in every phase. Reject partial or contradictory result tuples, including a review for SLOT or a slot for OBSERVATION or CHANGE. Require `D.decided_at ≤ applied_at ≤ changed_at` when applied. Use SLOT_AUTHORIZED or OBSERVATION_VERIFIED on success. Use AUTHORITY_WITHDRAWN, CONTACT_REPLACED, RESERVATION_LOST, FACTS_CHANGED or APPLICATION_EXPIRED for proven V2 staleness, FACTS_CHANGED for the legacy stale path, and PERMANENT_FAILURE for FAILED. No typed result or effect timestamp on STALE or FAILED.
- Partial U(effect_kind,effect_subject_id,effect_revision) for APPLIED protects one business transition across request lineages. For a slot use the expected slot ID and exact owner-authorized generation. Do not use a lifetime unique constraint on the slot alone. For a routine or legacy verification use the actual submitted observation identity and number. For a V2 correction use the change ID and destination candidate number. Also require a unique applied selection for the actual candidate across all review IDs and V1/V2 lineages under the owner locks. See the adoption gate below.
- No untyped future effect link may become writable. Add the two bank columns **with** FKs at `observation-links`. Until then prohibit APPLIED bank results and leave these commands disabled. A failure evidence column must likewise wait for a concrete S6 parent and scoped FK, or a reviewed binding to an existing S6 event. No fake FK to a job, opaque exception string or improvised evidence row. `financial_events` precedes A even when the FK is null. Future posting needs a separate authorized event. A future bulk run needs a typed run reference and all required child receipts before completion.

### Cross-row integrity and transaction rules

Prefer direct FKs, simple row checks, immutable history guards and unique keys. Keep the two-ID relationships above even where stronger validation is needed. For joined conditions use a fixed, restricted command plus a database constraint trigger where the invariant must also hold on direct privileged DML. An additional triple FK is an alternative only after its parent key is explicitly unique. Do not add every redundant composite index.

| Guard | Database enforcement and rows to inspect |
|---|---|
| Request/version | Lock R before checking or adding V. An immediate guard blocks updates/deletes of V, skipped numbers and regressions. A deferred constraint trigger on R/V reads final R and V by school, checks both directions and the maximum version. Simultaneous first creation resolves through the PK. |
| Credential lineage | Lock the relevant R and H before issuance. Validate T.version = H.version = C.version, V.destination = C.destination, exact contact lineage, digest, bounded lifetime and generation. A guard rejects scope, principal, purpose or generation edits. Re-read final T/H and C/D pairs after consumption. |
| Decision/application | Lock R, V and existing D/A in the shared order. Validate D against V, C and R and the decision/application equivalence on final rows. Require the exact V2 review, candidate, change, target and typed result. Revalidate when any linked disposition is written. |
| Owner facts | Resolve references through restricted school-qualified paths. Lock a stable existing owner parent before excluding a missing relationship. Check the exact target, review and reservation set on every guarded operation. Enforce uniqueness across lineages under those same locks. Partial indexes alone cannot validate a join. |
| Trigger visibility | Reject missing or hidden required parents. A hidden child is not proof of absence. Effective validation roles need complete exact-lineage visibility within one school. Check final state in both directions under the guard, including direct-insert attempts. Deny writes until tested under FORCE RLS. |

**Typed target decision for Sujjeeth and daily operations.** The dictionary uses a polymorphic `target_id`. Reuse the exact `bank_observation_reviews(version_id,revision_id,change_id)` link for submitted observations. Validate one review per V, one current review per candidate, same-school revision, slot, change and digest. Use one reviewed owner-side exclusion per applied candidate. A candidate-keyed partial U on A with a late, tenant-qualified `candidate_id` FK to `bank_observation_revisions` is one possible expansion. Until adopted, require a serialized owner guard and deferred cross-check on every path including legacy application. Do not rely on unique review ID alone. Define whether an expected slot and aggregate revision can serve as the versioned proposal. A standalone slot-proposal relation has no dictionary entry. Keep unsupported targets disabled until this is settled.

## Canonical and authority evidence

### Exact representation

1. Resolve facts from the authorized target under lock. Generate the immutable `ApprovalVersion` with a trusted creation instant and deadline. Compute `canonicalBytes()` and SHA-256 **before** storage. V.terms_schema must match the encoded schema. Convert the lowercase 64-character Java digest to 32 binary bytes and back with a fixed hex codec. Never hash the digest text or ciphertext to obtain the version digest.
2. Store the encrypted exact byte sequence in V.canonical_cipher. Use metadata columns for constraints, joins and queues. [PostgreSQL JSONB](https://www.postgresql.org/docs/17/datatype-json.html) discards lexical details such as whitespace and field order. Keep the projection disposable. Bind the cipher to school, R, V, schema, version and digest. Keep encryption, MAC and identity keys separated and outside the database. Backup key versions and authenticated metadata with independent access controls. Rewrap data keys without changing the signed bytes.
3. For every verification, decrypt under restricted authority and invoke `ApprovalVersion.fromCanonical(storedSchema,bytes)`. Re-encode and compare every byte and digest. Check the school, requester, contact, target, time, projection, review and every referenced dependency against the immutable records. Reject malformed UTF-8, duplicates, unknown keys, wrong schema, reordered stored bytes, wrong types, missing explicit nulls, trailing content or digest drift. Quarantine mismatches. A DB trigger can protect bounds, linkage, immutability and declared hashes. It cannot inspect encrypted content using a key held outside PostgreSQL. Require trusted codec verification before insert and use plus independent restore checks.
4. Preserve compact sorted UTF-8, exact reason text including whitespace and Unicode, lowercase hyphenated UUIDs, canonical integer tokens and ISO dates. Preserve V1 omission of absent correction and `Instant.toString()` precision. PostgreSQL timestamps resolve to [microseconds](https://www.postgresql.org/docs/17/datatype-datetime.html). Generate new persisted instants on that grid. For historical submicrosecond V1 input retain original bytes, project times by explicit floor to microseconds and compare exact instants in the codec. Quarantine any ambiguous deadline or collapsed interval before use. V2 always has six UTC fractional digits. Reject finer inputs before JDBC without rounding. Reject nonfinite times and out-of-range integers.
5. Check the strict INR decimal wire grammar, exactly two places, up to 17 integer digits, no exponent, NaN or infinity. Reject fractional paise and overflow before [numeric typmod conversion](https://www.postgresql.org/docs/17/datatype-numeric.html). Preserve `InrAmount` and plain decimal strings. Observation amount belongs to the owner revision. V.impact and the envelope's financialImpact stay null. Zero is a real observation, a gap has no amount, unavailability has separate dated evidence, and negatives require explicit dated overdraft permission.

### Envelope and owner mapping

| Frozen fields | Storage and validation source |
|---|---|
| schema, schoolId, requestId, version, kind, requesterMembershipId, requesterPersonId | V.terms_schema, V.school_id, V.request_id, V.version_no, R.kind, V.requested_by, V.requester_person_id. Preserve the exact request and school even for globally unique IDs. |
| targetId, targetRevision, contactId, contactVersion, destinationId, createdAt, expiresAt | V.target_id, target_revision, contact_id, contact_generation, destination_id, created_at, expires_at. Destination here identifies the delivery endpoint. A correction's inner destination is an observation slot. |
| V1 SLOT / BANK_SLOT_AUTHORIZATION | Account ID, working date and MORNING or EVENING. Resolve the exact versioned slot proposal and its account, school, applicable policy and day. Only an APPLIED slot result can authorize later collection. |
| V1 OBSERVATION / BANK_OBSERVATION_VERIFICATION | Bind submitted ID and revision, account, date, slot, applied slotAuthorizationId, observedAt, observedAmount, INR and optional correction with earlier supersedesRevision and exact reason. Compare the submitted record, never infer the latest effective selection. Return the matching typed review. |
| V2 CHANGE / BANK_OBSERVATION_VERIFICATION | V.target_id = immutable `bank_observation_changes.id`. V.target_revision = candidate's destination-local revision_no. Freeze mode, historical flag, reason, original recorder link, both side records, sourceRevision, candidate, both selections after, explicit authority references, manifest and manifestDigest. Resolve the exact version-specific `bank_observation_reviews.id`. A new approval version does not renumber a candidate. |
| Each V2 side | Resolve `schoolId,accountId,dayId,businessDate,slotId,slot,policyId,policyRevision,aggregateVersion,effective,reservationId,slotAuthorityApplicationId` through `financial_days`, `financial_accounts`, `bank_observation_slots`, `bank_observation_policies`, `bank_observation_reservations` and A. Require applied slot grants, same school and day, authorized accounts, the exact immutable policy and the **post-reservation** aggregate versions. |
| Revision, candidate and remaining selection | Each revision reference is the pair of id and positive revision. Source submission and effective baseline can differ. Resolve `bank_observation_revisions` for both amounts and observed times. Candidate adds INR, submittedAt and same-slot predecessor or null. Require observedAt ≤ submittedAt ≤ review creation. Resolve remaining source independently. Confirm the candidate is the destination selection. Preserve explicit nulls. |
| Dependencies | `bank_change_closings` binds day, statement and snapshot IDs, positive statementRevision, nonnegative original cutoff and snapshotDigest. `bank_change_reports` binds run, numeric reportRevision, snapshot and document digests through `report_runs`, `report_snapshots` and `documents`. Check statement/snapshot ownership, revision widths and snapshot IDs. Resolve `report_observation_inputs` including gaps. |

Sort closing tuples by canonical day, statement and snapshot UUID text. Sort reports by run UUID text, numeric revision and snapshot UUID text. Reject duplicate tuple identities even with altered hashes. Freeze both arrays, hash the exact canonical manifest separately, and retain it inside the envelope. Empty arrays require completed discovery. Before effect, rediscover the entire affected set under publication locks, including newly published reports on missing evidence. Compare counts, members, order, cutoff, day/account ownership and all digests. Preserve prior snapshots. Reserve one successor per predecessor and applied change, using the original cutoff. Suppress conflicting publication pending amendment. Rendering and distribution occur after commit under fresh permissions.

| V2 mode | Required binding and effect |
|---|---|
| AMOUNT | Same side and one hold. Candidate names the submitted revision as predecessor and exceeds it and any effective revision. Candidate becomes both selections. |
| MOVE_ACCOUNT | Different account, same slot label. Require both account scopes, distinct slot grants, two distinct holds and vacant destination. |
| MOVE_SLOT | Same account, different labels. Enforce an independent destination grant and reservation. |
| MOVE_ACCOUNT_AND_SLOT | Both coordinates change. Validate and switch both selections atomically. The two sides can each have revision 1. |
| HISTORICAL_FIRST_ENTRY | Closed day with a proven gap and no prior submission. No predecessor or effective selection. Candidate revision 1, one hold, explicit late and historical authority. Zero is permitted. |

Moves have no destination predecessor. Check destination vacancy against drafts, candidates, effective selection and unrelated holds. Rejected history alone does not occupy it. Moving an ineffective submission preserves the prior source selection or gap. Moving an effective one requires a verified earlier distinct remaining selection or an explicit gap. Record the disposition through the immutable change plus its successful application. Never rewrite a submitted revision or create a journal. Every closed-day mode needs the historical grant and complete closing snapshots for affected accounts. Every late entry needs the exact destination grant matching slot, time, amount and reason. The ordinary V1 slot material lacks those extra facts. A separately approved late authority representation is a release dependency.

**Conformance.** Preserve all four [V1 fixtures and published V2 input](fingerprint-conformance.md), all [five V2 envelopes](v2-domain.md#frozen-terms-and-independent-evidence) and their manifest digests. Compare byte counts, exact arrays and SHA-256 on write, read, replay, restore and key rewrap. The signed combined move is 3,337 bytes. Its 860-byte manifest is included in that envelope. Run the [independent Python encoder](../../../src/test/python/approval_vectors.py) and Java round trips separately.

**Per-school cutover.** Agree a durable owner for the activation fence and replacement link. Lock it with all writers. Keep both decoders. Fence only legacy V1 corrections at creation, renewal, issue and decision after activation. Preserve routine V1 slot and first observation handling. Under RETIRE_V1 retire a pending legacy correction by authorized requester cancellation or eligible expiry. Reconcile any winning decision first. Validate exact old submission ID, revision, account, day, slot, time and amount. A linked replacement uses a fresh V2 change, candidate, request version 1, holds, review and proof. When performed together commit retirement and replacement together. No proof or hold transfers.

### Live authority versus historical evidence

- `app_users.id` identifies a stable account. `school_memberships.id` identifies its school assignment. Resolve `actor_identities.id` via the membership's user, with `TRUSTED_REGISTRATION`. Store that immutable link for the requester. For V2 resolve the original recorder's membership from the submitted revision, or the authenticated first-entry recorder. Verify the exact recorder link in the payload. Do not assume that the correction requester recorded the original.
- Reuse `management_contacts.id` for the exact school-specific contact version and require CORRESPONDENT, ACTIVE and verified. Verify destination ownership, validity, purpose and generation. Proposed contactGeneration = V4 `version_no` on that contact. V4 uses integer and Java uses long. Reject overflow or disagreement. Version substitution, replacement or destination revocation requires revalidation. A report recipient, subscription, principal, accountant or global operator has no implicit decision authority.
- Keep the V4 unique person/version pair, one active row per person and at most one active correspondent per school. Use [contact destinations](../../architecture/dictionary.md#contact_destinations) with school-bound encrypted addresses, keyed lookup and a new row on change. Require an enabled, time-valid communication policy for the purpose. [Contact changes](../../architecture/dictionary.md#contact_changes) need a unique proposed contact, separate initiating and verifying operators, evidence document and old decision where required. Fence both rotation and exceptional recovery against issuance, decision and application. Follow [stronger assurance and cooling-off review](security-model.md) without treating bank approval as a contact-change decision.
- [PersonComparison](../../../src/main/java/com/schoolbilling/auth/PersonComparison.java) requires the restricted transaction and current verified proofs. Resolve requester and, separately for V2, original recorder against **the same** active signatory at issue, decision and use. SAME_PERSON or UNRESOLVED vetoes either check. DIFFERENT_PERSON only clears independence. Enforce the domain's equal-ID veto as well. No inference from name, email, phone, UUID inequality or a role. V4 lacks a per-link proof epoch. Deny mixed or unconfirmed epochs and gate rotation on S5 reconciliation.
- A different recorder requires the same immutable direct delegation throughout, bound to school, change, recorder, requester membership and link, both accounts and interval from submission through guarded use. Replacements and transitive grants fail. No approved source for that grant or a general historical correction grant is assumed. A membership grant alone is insufficient.
- V.authority_evidence_hash commits at proposal or renewal to a versioned protected evidence record covering membership, actor links, account grants, mandate, destination, proof epoch, delegation and original grant identities. S6 must store the underlying protected evidence or provide immutable references. Each later challenge, decision, use or recovery has its own check and event. None rewrites the proposal evidence. D.evidence_cipher records the exact version/digest, review ID if applicable, signatory, recipient generation, original actor links, comparison outcomes and epoch, session binding, action, challenge generation, assurance method, decision time and scoped receipt identity. D.evidence_hash authenticates this evidence with a versioned, purpose-separated MAC. Bind any reason by protected commitment. Never copy identity HMACs or proof values into audit.
- Preserve the exact `membership_permissions` grant IDs used for each authorization and their `membership_events` references in protected evidence. V5 grant events do not prove historic entitlement by themselves. Keep enrollment, dual control and recovery attribution with operators. Re-read live scope after waiting and on every replay. Retirement preserves references. A new investigator needs independently authorized, redacted historical access. Prior participants receive no continuing right merely because they appear in a record.
- [V5 runtime access](../../../src/main/resources/db/migration/V5__membership_permissions.sql#L31-L46) permits `finance_runtime` to select only `school_id`, `membership_id` and `permission` on `membership_permissions`. A lookup by permission name cannot distinguish a revoked grant from a later grant of the same permission. S4.3 and S6 must agree how the trusted boundary verifies and records the original grant IDs without exposing them or grant history to runtime. If the required evidence cannot be bound, refuse the command. Keep runtime privileges unchanged.

## Security and database access

### Entry and RLS

The [S4.2 service boundary](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/permission-enforcement.md#service-boundary) at the audited commit protects five existing business operations. [SchoolOperations](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/src/main/java/com/schoolbilling/tenant/SchoolOperations.java#L20-L57) verifies a matching authenticated, unexpired AAL2 subject, checks one server-selected permission and passes only the verified membership to the work callback. [ArchitectureTest](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/src/test/java/com/schoolbilling/ArchitectureTest.java#L40-L77) permits `DatabaseSettings` as the sole external caller. The raw `SchoolAccess.read` exception is for `IdentityController` bootstrap alone. Only the guard may call `Accountant.decide`.

**Approval entry remains unresolved.** Of 80 [permission identifiers](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/shared-authorization.md#operation-catalog), only `SETTINGS_READ`, `SETTINGS_UPDATE` and `ACADEMIC_CATALOG_READ` support live lookup. All 77 others are unavailable. The current guard cannot authorize approval work or combine grants and account checks. Sujjeeth must approve how a shared entry point will support these checks and how architecture tests will prevent bypass. Approval code must never call `SchoolAccess` or `Accountant.decide` directly. Do not chain guard calls across transactions or infer rights from membership.

1. For future accountant work, require verified issuer, audience, matching subject, expiry and AAL2. The shared entry must own one [trusted school transaction](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/database-security.md#trusted-transaction). [DatabaseSchoolAccess](../../../src/main/java/com/schoolbilling/tenant/infrastructure/DatabaseSchoolAccess.java) rejects nested transactions and ambient `app.subject`, `app.request_school`, `app.school_id` or `app.operator_id`. The shared transaction binds subject and candidate locally, resolves the active school, user and ACCOUNTANT membership, then binds the resolved school locally. Keep the same READ COMMITTED connection, original callback, thread and synchronization. Close scope on commit or rollback. Discard contaminated connections.
2. Require `GRANTED` for every server-selected operation plus current target visibility, resource authority and school and account scope. Fail closed on unknown, denied or unavailable checks. Abort on lookup failure before disclosing results or conflicts. [Requester rights](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/persistence-handoffs.md#nishanth--approval-and-notification) remain unavailable. Reads need `APPROVAL_REQUEST_READ`. Creation and renewal need `APPROVAL_REQUEST_CREATE` plus `BANK_SLOT_REQUEST`, `BANK_OBSERVATION_SUBMIT` or `BANK_CORRECTION_REQUEST` as applicable. Cancellation needs the original requester, `APPROVAL_REQUEST_CANCEL` and current target rights. Draft authority is distinct. Evidence reads also require `BANK_OBSERVATION_READ`. Check planned [account permissions](../../architecture/dictionary.md#bank_account_permissions) on every affected account, including both sides of a move. Reauthorize each replay and restrict returned fields. Only the authorized target owner can apply an affirmative decision. No generic accountant apply permission exists.
3. Future S5 verifies a request-specific principal through a separate restricted entry. Use APPROVAL_APPROVE or APPROVAL_REJECT as the exact correspondent operation. Require trusted invitation routing, active school mandate and independently verified recipient before disclosure. A recovery or worker command must authenticate the service and validate its persisted work item, school and purpose. These paths bind the same local school context, with their own approved role checks. No fictional membership or caller-controlled context setter. A custom PostgreSQL setting cannot authenticate a principal.
4. Enable and FORCE RLS on every approval table. Use the existing tenant predicate `school_id = nullif(current_setting('app.school_id',true),'')::uuid`. Require explicit school and ID predicates in every parameterized query. A missing scope yields no rows. Invalid context aborts. Require operation, active actor and row scope **in addition** to the school predicate. Accountant access must match resolved and candidate school, verified subject and membership. Verifier access must match the exact recipient, version and session. Workers must match the bound command. Filter authorized accounts on both sides before counting or limiting.
5. Start with no permissible policy. For each approved effective command role supply the narrow permissive access it needs and restrictive school and purpose checks. SELECT uses USING, INSERT uses WITH CHECK and UPDATE uses both for old and new rows. No DELETE policy or broad ALL policy. Guard transitions and immutable columns independently. Test policy composition, row locks and definer visibility with the actual effective roles. [PostgreSQL integrity checks can bypass row filtering](https://www.postgresql.org/docs/17/ddl-rowsecurity.html). Map collision and FK errors to bounded, non-disclosing outcomes. Never expose raw constraint errors or indicate a foreign object's existence.

**Revocation safety.** S4.2 establishes permission at lookup time. A grant can be revoked before commit. V6 statement checks and forced RLS cannot close that gap. Protected writes and sensitive reads require the [S4.3 protocol under review](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/permission-enforcement.md#write-serialization). Serialize with revocation using conflicting locks, revalidate after waits and retain the locks through commit or rollback. Test both commit orders. No approval lock privilege is available today.

### Proposed privilege matrix

These are responsibilities from the [access design](../../architecture/security.md#role-and-privilege-matrix). Only the existing V6 roles have current application provisioning. Future functional names do not authorize new logins. No operational role has direct DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN, DDL, owner membership or BYPASSRLS. Commands below describe effective rights after separate review. Prefer named, tightly scoped EXECUTE to caller table access.

| Principal | Read | Insert | Update | Scope and exclusion |
|---|---|---|---|---|
| `finance_owner` NOLOGIN and `finance_migrator` LOGIN | Isolated Flyway and attestation only | Reviewed migration/backfill only | Reviewed migration/backfill only | Existing SET-only owner edge, NOINHERIT. FORCE applies to ordinary owner DML. DDL control is a separate trusted boundary. No app credentials. |
| `finance_runtime` | V6 rights unchanged. Future bounded redacted R/V/D/A projections via approved commands | No direct approval insert | No direct approval update | No T/H/C verifier access or decision/owner execution. Keep current settings audit restrictions. |
| Proposed requester command owner | Scoped R/V and approved target projections | R/V, scoped intent and audit through shared commands | R pointer or requester cancellation and scoped retirement via commands | Active requester, purpose checks, no change of identity or direct proof access |
| S5 verifier login and restricted NOLOGIN command owner | One exchange, verified session, current R/V/C and protected identity comparison | T/H/C and D, A PENDING only through approval command | Exchange, session revocation, challenge result, R decision | Verifier isolation. Never posts or applies. Signatory receives a redacted review, no verifier/identity data. |
| Daily operations owner / observation worker | Exact authorized decision, slot, revision, change and dependency set | Typed observation evidence and authorized receipt | A and affected owner selections, holds, amendment intents | Transaction-scoped bank operation. No journal rights or decision authority. |
| Lifecycle and recovery worker | Scoped due requests or fenced attempts | Typed attempt and recovery evidence | Conditional expiry, withdrawal or proven disposition only | No arbitrary school scanning, decision or discretionary application |
| Proposed `finance_command` | Future approved target and posting references | Future authorized posting records | A only with its matching future financial command | S8 excluded from this bank scope |
| Operator, dispatch and notification identities | Minimum governed control-plane or leased delivery data | Separate operator/delivery evidence | Own approved rotation/lease operations only | Rotation invokes a restricted fence. Dispatch cannot issue proof or decide. No blanket approval reads. |
| Proposed `finance_audit_writer` and evidence reader | Authorized redacted evidence only for reader | Append-only S6 actor evidence for writer | None | Independent evidence retention. No operational transition privileges. |
| Backup/restore administrator | Controlled encrypted backups and isolated restore | Isolated restore only | Reviewed recovery only | Sealed credentials and independently logged operations. `bootstrap_local` is disposable-fixture-only. |
| PUBLIC, browser, anon, authenticated and Data API roles | None | None | None | No managed schema usage or command execution. Keep private schemas outside provider exposure. |

Locking reads require privileges beyond existing runtime SELECT. Follow the [S4.3 proposal](../../architecture/permission-enforcement.md#write-serialization). If a privileged routine is necessary, review a dedicated non-table-owner NOLOGIN role with narrowly scoped table and column privileges, no login membership path, fixed qualified SQL and `pg_catalog, pg_temp` search path. Revoke PUBLIC execution atomically, allow only the exact approved signature and return no protected data. Provide explicit forced policies for that principal. A lock-only principal may see only the guarded rows and must be denied actual new row versions. Do not give runtime UPDATE to acquire locks. Isolate write-capable command roles from lock-only helpers. Keep normal integrity guards invoker-based where possible. [PostgreSQL routine security](https://www.postgresql.org/docs/17/sql-createfunction.html) · [Locking SELECT](https://www.postgresql.org/docs/17/sql-select.html)

### Invitation, session and challenge

The [existing security proposal](security-model.md) supplies pilot ceilings. S5 owns assurance approval, actual credential generation, independent verification, key custody and abuse controls. These are application-level proofs. Do not collect banking credentials or banking OTPs.

- A neutral GET, HEAD, preview or delivery confirmation has no authority or data effect. Send credentials only through a deliberate protected exchange. No secrets in URLs, records, audit, general outbox, logs, traces, exceptions or returned replay bodies. Use distinct cryptographically random opaque exchange and session secrets with at least 128 bits of entropy. Store only purpose-separated digests of high-entropy secrets. Route first to a restricted exchange service with verified scope. A raw school hint cannot choose the tenant. Never use a general digest search to expose ownership.
- Under a locked, unconsumed T, verify recipient possession or the required stronger factor, contact, scope and time. Atomically consume T and append H. Rotate the credential. Require origin checks, pre-session and session CSRF protection, host-only Secure HttpOnly SameSite=Strict cookies, narrow path and no-store. Loss requires authorized re-establishment with prior authority fenced. No token, code or session reissue through an idempotency receipt.
- Compute each deadline as the earliest of its own ceiling and every parent deadline. The ceilings are 30 minutes for T, 10 minutes for H and five minutes for C. Require V creation ≤ T creation ≤ T consumption = H creation ≤ C creation. All upper bounds are exclusive. Require explicit choice before issue. A replacement always creates a fresh C and invalidates the old generation even if the action is unchanged.
- C.digest uses an S5-owned keyed verifier over an unambiguous, versioned, purpose-separated encoding of school, request, version, V.digest, contact generation, destination, session, challenge ID, generation, selected action, expiry and candidate proof. Use protected external keys, constant-time verification and safe key rotation. No plain hash of a short code. H.binding_hash authenticates the protected receipt scope without the bearer secret. Require fresh S5 authorization before receipt disclosure. A consumed cookie alone is insufficient.
- Serialize on the version/recipient budget and on broader approved abuse buckets before issuing or checking. Pilot ceilings are five wrong attempts across sessions and generations per version/recipient, one resend per minute and three sends per 15 minutes. Define tenant, destination, origin and recovery limits separately. Use shared durable state or a restricted locked count of retained rows for the supported window. Per-challenge tries alone cannot enforce these limits. A new session, transport retry or resend cannot reset them. S5 must specify storage and rank for cross-request counters and rate limits before activation.
- On failure commit the checked attempt, cumulative budget, lockout if due and redacted denial atomically before responding. Deduplicate the exact wrong attempt using a protected S5 commitment. Refuse a changed candidate under a reused key before testing it. If protection or audit is unavailable, fail closed. Never invent an actor for anonymous abuse telemetry. Apply [server-side transaction binding](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) and [authentication throttling guidance](https://pages.nist.gov/800-63-4/sp800-63b.html) as review inputs.
- For T, H and C, allow retirement only after the authority ends. Enforce retired_at ≥ created_at and at least one matching boundary at or before retirement. Use consumption, revocation or expiry for T, revocation or expiry for H and ended_at for terminal C. A revocation cannot predate creation or an existing consumption. All closure and retirement times are write-once. The dictionary currently requires non-null credential digests. The nullable verifier fields and `retired_at` above are proposed to reconcile S retention with permanent foreign-key evidence. Immediately disable expired, consumed or revoked authority. Erase verifier material only under a separately approved, audited policy after the window, subject to holds. A retired reference can never return to service. Keep the globally unique reference ID reserved, never recycle credentials, and review tombstone needs if lifetime digest uniqueness is required. No deletion schedule is authorized.

### Immutable history matrix

| Evidence | Permitted transition | Protection and historical lookup |
|---|---|---|
| R identity and first creation | Pointer advances conditionally, terminal state once, separate withdrawal evidence once | Column grants, guarded compare-and-set and deferred current FK. Read original attribution through membership history. |
| V including superseded terms, immutable signed grant references | Append only | Revoke UPDATE/DELETE, immediate mutation guard, authenticated storage and digest checks. Read by school, request and revision. |
| T/H/C | Monotone consumption, counters, closure and exceptional verifier retirement only | Preserve full bindings and old generation metadata. Disallow resetting attempts or reopening proof. |
| D, attribution and evidence | Append once | Unique guards, no edit/delete, protected S6 event. Revocation only affects future eligibility. |
| A and typed receipt | Conditional pending metadata then one final disposition | No mutation of a final result or its effective time. Recover using a newly authorized lookup. |
| Change, snapshots, release, receipt, attempt, audit | Append evidence, one-way release or separately fenced dispatch changes | Hold related evidence and maintain independently protected history. Correct mistakes with a new linked operation. |

Reconstruct an internal snapshot in a consistent school-scoped read. Display the current request state, approval and application independently. Use restricted historical joins to retired rows without requiring an old actor to become active again. Require a currently authorized reader and log access. No relation permits cascading destruction of dependent evidence.

## Command and transition matrix

This maps the twelve operations in [ApprovalRepository](../../../src/main/java/com/schoolbilling/approvalnotification/application/approval/ApprovalRepository.java) and additional [CorrectionReview](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionReview.java) commands. Each state-changing command has a fresh authorized outer transaction. The proposed V2 preparation, business effect and recovery are separate commands, each with its own transaction. All participants join it. A read uses one consistent statement or an explicitly fenced read. A write follows the [proposed shared ordering](#transaction-order-and-races), checks expectations again after waits, appends S6 evidence and commits its S7 outcome and any authorized outbox intent atomically. No client IDs establish authority.

`n` means the expected R.current_version, with exact school and request. Ordinary pending business actions require PENDING and database time strictly before V.expires_at. Expiry cleanup is eligible at or after V.expires_at. Verified system withdrawal and authorized receipt recovery follow their own eligibility rules. Rebuild authoritative terms before decision/use. Maintain nondecreasing request and application transition times. For V2 require checkedAt at least the last transition and last trusted check. Persist a monotone check watermark through protected S6 evidence or a reviewed guard and refuse clock regression. Replays reauthorize before disclosing any result.

| Operation and input state | Required read, authority and lock | Allowed write and outcome | Conflict, replay and history |
|---|---|---|---|
| `find(schoolId,requestId)` | Authorized R with its exact current V, optional D and A by school | No write. Snapshot uses first creation, current version, status, decision ID/time, application status, typed result ID and latest business transition | Foreign or hidden request gives empty. Preserve APPROVED with an unapplied result. |
| `version(Revision)` | Scoped request plus exact V by school/request/number and current historical entitlement | No write. Verify canonical bytes and digest against the row | Missing or hidden gives empty. Never substitute the current revision. |
| `pending(schoolId,after,limit)` | Check school on cursor, current visibility and both account filters before limit. Only live PENDING R joined to current V | No write. Limit 1–100. Seek strictly after original `(R.created_at,R.id)` in PostgreSQL UUID order | Foreign cursor gives empty. Invalid limit rejected. Return complete internal [snapshots for the selected page](#query-and-index-plan) under current authority. Supersession keeps position. |
| `create` / PROPOSE / `open`, absent → PENDING | Active requester and exact school, membership, kind, owner authority, eligible contact and facts. Lock owner parents. Require version 1 and creation ≤ now < expiry | Insert R and V together with request key and immutable authority evidence. For V2 also commit candidate, reservation set, one fresh review and invitation intent | PK plus revision U. One original success receipt. Duplicate identity under a new key conflicts. No orphan change or hold. |
| `supersede` / RENEW, PENDING n → n+1 | Original authorized requester. Lock R and current V. Compare n, immutable identity, target, schema, active recipient and chronology. V2 requires equal terms, same delegation, closing ownership and holds | Append fresh V, advance pointer and transition time, revoke every prior T/H/live C. V2 inserts fresh review while retaining holds | Expected revision loses to a winning decision. V2 replay requires the same current successor and review. An earlier proof or review cannot be reused. |
| `cancel` / CANCEL, PENDING n → CANCELLED | Original membership, request and target rights, live n, valid protected reason | Set R to CANCELLED with cause REQUESTER. For this version, revoke active tokens and sessions, supersede outstanding live challenges and release only its own holds once. Preserve evidence, school membership permissions, account permissions and unrelated delegations. | Exact key, principal, n and reason replay after fresh checks even after the old deadline. Withdrawal vetoes V2 replay. |
| `expire` / EXPIRE, PENDING n → EXPIRED | Restricted worker, exact n, locked R and V, now ≥ expiry | Set R to EXPIRED with cause EXPIRY. For this version, enforce token and session expiry and mark remaining LIVE challenges EXPIRED. Release the exact held set once and record the cleanup correlation. Preserve history, school membership permissions, account permissions and unrelated delegations. | Already expired same n replays. Early, terminal or obsolete worker cannot expire a successor. No worker is required to enforce deadlines. |
| Invite / exchange, PENDING n | S5 confirms current contact, destination and grant. Serialize T and entitlement | Append single-purpose T. On deliberate exchange consume it once and append one H | One-time exchange, no cookie replay. Failed or expired exchange yields no session. |
| `issue` / ISSUE and replacement, PENDING n | Scoped signatory, verified H, live terms, bound choice and full authority. Lock H and quota rows in agreed ranks. V2 must match current review, holds and two comparisons | Mark older LIVE in H SUPERSEDED before inserting the new generation in the same transaction. Record delivery intent once | Follow [version-specific issuance replay](#challenge-issuance-replay). Reject changed identity and retired sessions. Other eligible sessions may compete. |
| Invalid proof, PENDING n | S5 checks latest exact C under budget locks | Commit redacted failed check, tries, aggregate counters and any LOCKED state. No D or A | Duplicate checked attempt costs once. Opposite action or unrelated evidence cannot consume a valid choice. |
| `decide` / DECIDE, PENDING n → APPROVED | Independent verified actor, matching Choice, digest, expected version, target and live generation. Lock R/V, contact, H/C and recheck after waiting | Consume proof, revoke outstanding authority, insert one D, close R, insert one A PENDING. Keep V2 holds. No owner mutation | Unique request, version, challenge and decision identity. Exact authorized DECISION_RECEIPT replay returns original ID, action and time. Opposite choice loses. |
| `decide` / DECIDE, PENDING n → REJECTED | Same gates with REJECT-specific challenge. Require reason for every observation rejection | Consume proof, fence competitors, append D, close R and release holds. No A | Same rules for replay. No replacement of an effective observation. |
| `withdraw` / WITHDRAW, confirmed V2 loss | Exact current version and restricted system evidence under rotation and owner fences | Pending becomes CANCELLED/WITHDRAWN. Approved, unused and held becomes STALE. If uncertain, record withdrawal, keep holds and reconcile. Preserve completed history | Same verified reason is idempotent. A changed reason conflicts. Block obsolete decisions, uses and receipt access immediately. |
| `authorization()` and `consume` / APPLY, APPROVED with A PENDING | Require matching principal, n, decision, exact use and permitted owner. Resolve locks and `TargetOperation.lockAndRead` or `CorrectionAuthority.facts` on this connection | On success `TargetOperation.apply` or `Owner.applyOnce` writes typed result and APPLIED, releases holds and commits receipt, audit and intents in one transaction | Exact authorized replay never invokes the owner. Legacy fresh attempt after APPLIED gives ALREADY_CONSUMED. V2 changed attempt conflicts. |
| `invalidate` or confirmed obsolescence, A PENDING → STALE | Legacy requires matching lineage/version/decision and changed facts. V2 requires confirmed changed facts, review, missing reservation, expired use or withdrawal | Discard tentative effects. Recheck under locks. Persist disposition and release only still-owned holds | Unrelated or inaccessible evidence denies without invalidating another request. Preserve D. Repeat legacy use returns INVALIDATED. |
| `fail`, A PENDING → FAILED | Same matching authorized decision and version, durable proof of permanent rollback and no result. Reconcile first | Separate guarded terminal transaction after rollback. Store evidence reference, release holds once. Never record success | An ambiguous or retryable failure cannot close A. A confirmed commit wins. Legacy use against FAILED conflicts. |
| Retryable failure, A PENDING → PENDING | Confirmed rollback, same protected attempt, no successful result, current authority rechecked before retry | Discard the failed aggregate. Record protected failure evidence separately. Restore HELD for V2 and permit a bounded retry | Same principal, operation, key and intent. Renew the execution generation. Withdrawal takes precedence. |
| Unknown outcome / RECONCILE, A last known PENDING | Restrict new owner calls. Reconcile the original attempt on a fresh connection | Confirmed receipt recovers APPLIED. Proven rollback follows the failure paths. An unresolved result keeps holds and denies new use | Never infer failure from timeout or missing reply. No new application row. |

**Legacy routing.** Match the [port outcomes](persistence-contracts.md#conditional-writes-and-recovery). Return SUCCESS on first committed use, REPLAY for a freshly authorized identical recorded success, NOT_FOUND for foreign or hidden school scope, STALE_VERSION for wrong n, CONFLICT for changed intent or incompatible state, DENIED for mismatched authorization, EXPIRED for elapsed pending eligibility. For the V1 owner cutoff, `consume` returns EXPIRED without marking A terminal. V2 instead records STALE with APPLICATION_EXPIRED. A request deadline never independently expires an already-approved decision. Preserve the different V2 recovery outcomes and the remaining ALREADY_CONSUMED and INVALIDATED cases above. Abort on infrastructure failure.

**Legacy revocation.** A lost mandate or revoked contact immediately blocks further use and revokes the affected credentials. For V1, `recordStale` requires genuinely changed facts for the same school, request, version, requester, schema, kind and target. If revocation alone provides no valid replacement facts, deny the use, record restricted revocation evidence and keep the unapplied record blocked. Do not invent a new recipient or use a V2 withdrawal on V1. Resolve the final V1 disposition under G3 before activation. Preserve prior decisions, receipts and already applied effects.

**Typed receipt.** V1 `Snapshot.resultId` is the consumed bank slot or review ID, with change time from the latest business transition. V2 `Use` binds school, request, version, digest, decision, change, candidate ID and number, and exact review ID. `Attempt` adds principal and stable key. `Receipt` carries this attempt and the original authorizedAt as appliedAt. Review identity comes from the unique V-to-owner review. Decisions preserve it even when no effect exists. Compare every field before accepting a receipt. Never allow a callback to re-enter the aggregate or apply a second time.

## Durable intent and outcome recovery

### Challenge issuance replay

Reauthorize the principal and receipt scope before disclosure. For a replacement in the same session, only the latest eligible generation can support a decision. Neither replay path sends another code, reactivates a challenge or resets the attempt budget.

- **V1.** In the [repository contract](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalRepositoryContract.java#L214-L224), the original APPROVE issuance is replaced by REJECT. An exact retry of the original issuance with the same scope, revision, binding and idempotency key may recover its receipt (`REPLAY`). The old APPROVE proof still fails. The replacement remains current.
- **V2.** [CorrectionReview.issue](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionReview.java#L217-L235) rechecks authorization and requires the original issuance to match both its stored receipt and the session's current binding. An exact retry while current may return without issuing again. Once replaced, even the original key and identical binding are [rejected](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionAuthorityTest.java#L219-L230).

### One shared replay authority

Use [S7 idempotency_requests](../../architecture/dictionary.md#idempotency_requests) and its unique school-scoped key. Accountants use membership, operation and key. For restricted attempts, S7 proposes uniqueness by contact version, protected session binding, operation and key. Require exactly one authorized principal. Verify proof-bearing retries with an S5-purpose MAC, never an offline-testable hash of a guess. Pre-session exchange and workers need an approved principal mapping. Do not borrow an accountant ID or make an approval-specific receipt service.

**Issuance intent.** Check domain intent independently of S7 uniqueness. V1 finds the receipt by school, principal, operation and idempotency key, then compares scope, revision and binding. V2 looks up the key within the correction review aggregate and checks the principal, binding and current session issuance. A session change alone cannot turn conflicting intent into a fresh command. Before implementing issuance, agree the durable principal mapping and cross-session retry tests under [G4](#decisions-to-record-before-db-a2).

Hash a versioned, unambiguous canonical intent including school, authenticated purpose, original actor, operation, target and expected revision, request/version, immutable digest and relevant choice, challenge, protected reason, cutoff or use facts. Preserve server-generated identifiers, salts where applicable and original resolved terms across retries. Exclude the new correlation and transport time. Store a minimal typed receipt, protected pointers and original outcome. Sensitive evidence stays with the restricted record.

1. After scope checks reserve intent in the shared rank. On collision wait, read the committed winner using a fresh statement, and compare under current authorization. Apply the operation's replay rules, including the [issuance distinction](#challenge-issuance-replay), before returning any receipt. A changed intent conflicts without an effect. Independent schools can use the same key.
2. Transition S7 CLAIMED to DONE in the command transaction. Rollback removes that claim. Distinct keys cannot bypass one decision, one consumed challenge, one application, one candidate or one effect. On a lost reply resolve the original key against durable state before any redrive.
3. For V2, recheck the currently assigned review and all current facts for renewal and issuance replay. Recheck the original actor, choice, session binding, action, reason and key for decision replay. Enforce APPLICATION_RECEIPT scope on result recovery. A denied private receipt does not reverse the committed business outcome.
4. S7 outbox intent and authorized result commit with their source. A workflow's `effect_receipts` tracks dispatch effects separately. It cannot establish APPLIED. Deduplicate amendment, invitation and delivery keys. Expired credentials suppress dispatch. Never call an external service under DB locks.

**V1 persistence.** Keep the single V1 owner transaction. On a committed use write the binding, first positive execution number and RESOLVED together with the result. A stale disposition can resolve from READY without a use. A confirmed permanent failure carries the attempted identity and S6 evidence. For a lost response, reconcile the locked application, owner and S7 on a fresh connection before retry. Keep a scoped operational hold while commit is in doubt. No V2 owner callback or assumed in-memory transaction crosses this boundary.

### Proposed crash fence for V2

An in-process `RECONCILING` flag disappears on restart. A failed transaction cannot also preserve its own rolled-back marker. The following is a **proposal requiring S7, owner and S6 agreement**. It uses the same A row and ordinary S7 transactions. It adds no approval idempotency table. Until approved, keep owner use disabled.

| Step | Persisted state and required check |
|---|---|
| Arm once | Subject to joint approval, use a separate short, fully authorized preparation command with its own S7 operation identity. Lock in the shared order. Verify A PENDING, exact use and HELD set. Persist a protected commitment to the stable attempt, positive generation, FENCED and protected preparation audit. Record the preparation receipt only. No owner effect, success-of-use receipt or hold release. A lost preparation reply requires lookup. The protected S7 preparation result must identify Use, purpose, original authenticated execution principal, stable key reference and generation. A hash by itself cannot reconstruct the attempt. |
| Run owner once | Only the authorized holder of the current execution generation may proceed. Resolve holder identity and dispatch status from restricted, durable control records. Reauthorize from scratch, claim the actual use key, lock the entire set and require that unchanged generation, binding, no withdrawal and matching FENCED state. Under the A lock record the final authorized time. Verify every dependency, consume once, commit selections, typed receipt, APPLIED/RESOLVED, release, protected audit, S7 DONE and amendment intents together. A second caller waits or receives AWAITING_RECONCILIATION. |
| Establish outcome | On timeout, invalid receipt, dropped connection or worker death, do not call apply again. Treat the surviving fence as RECONCILING. A recovery principal reads the primary under the same locks, serializing with any original operation. Compare S7, A, audit and typed owner result against the full attempt. An exact commit is authoritative, including after withdrawal. Never generate a later effect or replace its effective timestamp. |
| Prove non-commit | Resolve the original transaction and fence any delayed holder under the A lock before accepting rollback. Require authoritative evidence that the original effect could not have committed or still be in flight. Exclude replica lag, restore divergence and unobserved effects. If proof is absent or contradictory, preserve FENCED and all live holds, quarantine and escalate. Absence of a visible row alone is insufficient. |
| Resolve rollback | Revoke eligibility for the old generation atomically. A delayed or duplicated delivery must check the current generation and phase under the A lock immediately before mutation. A confirmed withdrawal now wins and makes use STALE. A permanent rollback with immutable evidence produces FAILED. Otherwise record RETRYABLE, keep HELD and rearm only the same attempt at a higher generation with fresh eligibility. A stale worker never qualifies again. Pending work before the first owner call follows the same fence and resolution protocol. |

For an already-fenced request, withdrawal stops future use and disclosure while recovery remains permitted. Never release holds while outcome is uncertain. `bank_observation_reservations.released_at` records release once under the change and ordered slot locks. Derive HELD/RECONCILING from the exact live set and A fence. Evidence for APPLIED, REJECTED, CANCELLED, EXPIRED, WITHDRAWN, STALE or FAILED release belongs to the corresponding transition and S6 event. Losing one side invalidates eligible use. Release only the remaining matching holds, never a replacement. Preserve all failed-attempt evidence and do not overwrite the final decision.

## Transaction order and races

**Open decision under G5.** The [database security guidance](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/database-security.md#L71) and [S3.5 outline](../../architecture/shared-database-acceptance.md#s4-entry-contract) put signatory and request checks before the period. The [financial and approval proposal](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/permission-enforcement.md#financial-and-approval-boundaries) places day locks before request locks, as in [posting](../../architecture/posting.md#command-transaction). The [manual bank contract](../manual-bank-verification/README.md#transactions-closing-and-recovery) also locks affected slots before the request. A verifier holding a request and waiting on a day can deadlock a writer holding that day and waiting on the request.

The sequence below retains the day-first proposal for review. Sujjeeth and the affected owners must ratify one cross-module order for writers, verifiers, revocation and recovery before joint implementation. No global order is approved here.

1. Acquire the shared authority prefix in order. School → users → operator, proof and mandate when applicable → membership → live permission → resource authority. Account permissions belong here. Lock by permission then ID for grants and stable UUID within each other class. Business guards use SHARE. Administrators use UPDATE on changed rows and the assignment fence for absent grants. KEY SHARE cannot adequately fence a non-key status change.
2. Continue to scoped intent → posting counter only when applicable → fiscal year → day by date and ID → slots by UUID → publication fences including gaps and report heads → R/V → contact → session/challenge → D/A → financial accounts → stable ordered sources and allocations → sequence last. Take the strongest required mode first, using ordered statements. Skip unused ranks. Observation work never advances the posting counter. Rotation or decision-only commands must discover all needed day dependencies before R.
3. Propose locking live reservation rows under the ordered slot parents before publication locks. Acquire one slot for an in-place change and both for a move. A unique live reservation per school and slot plus the stable parent lock protects first insertion. Check pre-command versions, acquire all holds and advance both aggregate versions before freezing them. The contact/destination and token exchange suborder, quota buckets, reservation release, publication gap rows, recovery attempts, audit and outbox insertion order need joint ratification. If discovery reveals an earlier key after a wait, roll back and restart.
4. At READ COMMITTED re-resolve with a fresh statement after waiting. Require the trusted authorization boundary to revalidate participants and exact live grant IDs internally. Reject replaced grants. Recheck owner state, versions and exact hashes. Use the database's [actual clock](https://www.postgresql.org/docs/17/functions-datetime.html) at the guarded write. Transaction start time can predate a wait. Refuse backdating and elapsed exclusive deadlines. The final successful check with required locks held is the authority decision point. Hold to commit or rollback.
5. Follow the [S4.3 retry proposal](../../architecture/permission-enforcement.md#lock-order-and-decision-point). Initial test budgets are 1 s per lock wait, 3 s per statement and 5 s per transaction with an overall deadline including pool wait. Tune with measurements. For 40P01 or 40001 retry at most once with jitter only for proven idempotent whole commands within budget, using fresh identity, connection scope and original stable key. No partial retry, lock upgrade, skipped contested row, arbitrary savepoint release or denial retry. An uncertain commit requires reconciliation.

### Concurrency matrix

Use barriers, two independent restricted transactions in both orders, a fresh observer and school B controls for each case. “First” means the first eligible guarded transaction that commits. A failed contender rolls back all its tentative changes. Each row supplies a future test and the recovery rule. [C1–C8](approval-integration-acceptance.md#race-matrix--risk-01) cover the joint races.

| Race | Contested rows and constraint | First and losing outcomes | Recovery and proposed test |
|---|---|---|---|
| Create and retry | Intent U, owner parent, R PK, V revision U | First creates once. Same intent replays, changed intent or duplicate ID conflicts | Disconnect at commit and compare one R/V, receipt and invitation. DB08, DB22 |
| Concurrent revisions or stale submit | Slots, R/V, current pointer and revision U | First n+1 invalidates n. Other n writer gets STALE_VERSION. No duplicate holds | Re-read winner, no silent revision substitution. DB09–10, DB39 |
| Opposing decisions or duplicate proof | R/V, H/C, unique D per R/V/C | One eligible decision, lost race yields conflict or hidden denial. APPROVE alone creates A | Recheck exact receipt and no live competing proof. DB13, DB16–17 |
| Cancellation versus decision | Same R, current V, proof and held slots | Cancel first fences every challenge. Decision first prevents requester cancellation | Recover one terminal history, inspect release. DB18 |
| Expiry versus decision | R/V, H/C, post-wait clock | Decision before cutoff survives cleanup. At cutoff deny decision even before worker commit | Worker repeats safely, stale n cannot close n+1. DB19 |
| Resend, exchange or failed proof | T U, H, C generation/live U, S5 budget fence | One exchange, latest generation only, one budget debit per checked failure | Count over restarts and sessions. DB31–33 |
| Competing consumers or different lineages | Owner parents, A, application U, candidate and effect exclusion | One eligible generation applies. Other caller waits, replays or is denied | Verify exact one result under new key and new review. DB20, DB40 |
| Two sources compete for one slot | Ordered slot parents, change and partial live-hold U | One complete hold set. Loser leaves no partial candidate or invitation | Refresh vacancy before proposing. C4, DB41 |
| Authorization, contact rotation or withdrawal | Shared authority prefix, affected days, R, contact, D/A | Revocation first blocks. A previously guarded commit survives. Fence remaining authority | Recover ambiguity before release, recheck both humans. C1–C3, DB34–36 |
| Closing, reporting or posting races | Days, slots, publication gap fences, report heads, version and predecessor uniqueness | First commit changes the other's eligibility. Re-read complete set, refresh close or fail stale. Only separate posting can move books | Preserve original cutoff and one amendment per effect. C5–C7, DB44–46 |
| Unknown commit, recovery and redrive | S7 intent, exact A binding and generation, reservations, owner receipt | Recovery waits for live writer. Commit wins, proven rollback fences old execution, unknown stays fenced | Crash before and after each commit and race delayed worker. C8, DB21–22, DB47 |
| Reverse input order or newly discovered key | Authority, ordered slots, parent and dependent ranks | Same lock order for both inputs. Abort if earlier key discovered late | Verify bounded full rollback and retry, no double use. DB30 |

## Pilot capacity and retention

### Query and index plan

- **Point lookups.** Always bind school before request or historical version. R → V uses the revision unique key, D joins by request or version, A by decision. Use one snapshot statement for detail. Verify all inner joins against expected counts. Surface a missing required row as an integrity incident.
- **Pending work.** Seek on school, PENDING, original creation time and ID using the R index. Include current-version equality, deadline and access predicates before the limit. Use PostgreSQL UUID order, never Java signed-long order. Sign or validate school-qualified cursors. Avoid deep offsets. Benchmark a smaller partial pending index as a replacement for the full queue index if terminal volume dominates.
- **Internal page results.** Use lightweight keys for selection and sorting. In the same consistent statement, join only the selected keys back to the exact school, request and immutable version, preserving page order. Within the authorized transaction, decrypt and [verify the canonical bytes](#exact-representation) for those rows only. Fail closed on missing or inconsistent evidence. Build each complete [`Snapshot`](../../../src/main/java/com/schoolbilling/approvalnotification/application/approval/ApprovalRepository.java#L51-L56) with its full `ApprovalVersion`, original creation time, status, latest transition and empty decision ID, decision time, application and result fields for PENDING. The [contract test](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ApprovalRepositoryContract.java#L159-L176) checks complete snapshots and versions across pages.
- **External disclosure.** A future API must map authorized results to a separately reviewed, field-limited response before leaving the transaction. Never serialize an internal snapshot, canonical payload, credential or authority evidence. Reauthorize each page.
- **Expiry and retirement.** Seek V by school, expires_at, request_id and version_no. Join back to the current R and exclude closed or superseded versions. Discovery is advisory. In a separate bounded command acquire all earlier ranks and check expected n and the clock again before expiry. Never pre-lock a queue row and then acquire its day. Suppress stale invitation work by version. Reuse version and session indexes for revocation and counters. Add an expiry or retirement index only after measuring actual scans.
- **Recovery and history.** Seek A by state or the partial FENCED index, ordered by age and ID. Keyset-page audit by school, entity, event time and ID under approved S6 access. Scope report history to the current entitlement and frozen report inputs. Use the PK or the leading columns of an existing index before adding another. Avoid standalone status, boolean, payload GIN and full-digest indexes without a demonstrated access path. Unique tokens and sessions are the exceptional global lookups.
- **Plan acceptance.** On a future restricted fixture compare selectivity for a small school and a large retained history. Capture actual rows scanned versus returned, buffers, sort and spill, index size, WAL, p50/p95/p99, pool wait, retries and lock waits under requests, revocation, expiry, report publication and backup. Test skew where one school dominates, old versions outnumber current ones and most requests are terminal. Measure write cost and autovacuum before replacing an index. Do not assume a small-table sequential scan is a defect.

### Estimated pilot workload

**Capacity example only.** The [shared release plan](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/permission-enforcement.md#release-and-recovery) still requires allocation review across five schools, independent acceptance and authorized Supabase staging. A single-school estimate cannot satisfy those requirements. Keep multi-school isolation, two-school negative tests and recovery checks. Hosting provider, capacity, production topology and any change to staging require separate approval.

The proposed Hostinger KVM 1 envelope is **approximately 1 vCPU and 4 GB RAM**, subject to validation. One pilot school with about 1,000 students still uses school-qualified records and the complete isolation model. Enrollment does not predict approvals. Model bank accounts, operating days, corrections, repeats, authentication retries and report dependencies instead.

| Illustrative input | Planning implication |
|---|---|
| Five eligible accounts × two slots × 250 school days | 2,500 possible slot observations. With a slot request plus a verification per submitted slot, 5,000 requests before corrections or replacements. |
| 10% extra requests and 1.2 versions per request | 5,500 R and about 6,600 V rows. At an assumed 3 KiB mean canonical payload, approximately 19.3 MiB of plaintext terms. The nine fixed vectors span 697–3,337 bytes. Large manifests may exceed these values substantially. |
| One invitation and session and 1.5 challenges per version | About 6,600 T, 6,600 H and 9,900 C rows. At most 5,500 D and 5,500 A for this workload. Count resends and denials separately. |
| Illustrative combined 8–16 KiB per version including related approval tuples and indexes | About 52–103 MiB per such year for the core seven. This planning range has no enforced upper bound. Measure heap, indexes, TOAST, dead tuples, S6/S7, observations, WAL, reports, private objects and temporary restore space separately. |

Budget all JVM heap, native buffers, threads, PostgreSQL shared and per-query memory, Docker and host cache together. Start load tests with a small bounded pool, for example 2–3 application connections within the current Hikari maximum of five. Count verifier, worker, migration, maintenance and backup connections separately. Reserve administrative headroom. Start with a single bounded cleanup batch at a time, modest pages and off-peak backup scheduling. Avoid remote calls under locks, unbounded history loads and holding a transaction while rendering, waiting for human input or delivering messages. Reject oversized evidence before submission through reviewed bounds. Never truncate a signed dependency set.

Verify sustainable latency, peak RSS, CPU saturation, disk headroom, WAL growth and restore time under concurrent usage before accepting the VPS. No capacity claim, Redis, Kafka, additional microservice, paid dependency or early partitioning is required. Database placement is independent of Supabase Auth. Keep issuer and audience trust, TLS, role isolation, secrets and connection assumptions under separate deployment review.

### Annual archives and disaster recovery

| Evidence class | Online and archive rule |
|---|---|
| Live obligations, outstanding use, restricted recovery and disputes | Keep available through authorized paths. Never archive away a current pointer, retry key, disputed item, active hold, undecided request or unresolved receipt. |
| Terminal R/V/D/A, bank changes, prior selections and audit | Preserve digitally with exact payloads and decryptable evidence, key versions, historical actors, receipt identity, years and source cutoffs. Keep an indexed reference path. A later cold tier requires approved lossless rehydration and verified referential integrity before any relocation. |
| Financial and academic-year reports | Map to owner business dates, financial year and academic reporting calendar. Preserve both when they differ. Retain original and amended versions, template, input and document hashes, distribution proof and original posting watermark. Do not assign a school year by request creation time alone. |
| Short-lived credentials and personal material | Disable secrets immediately, separate short-lived verifier retention from protected history. Retain only necessary personal evidence under approved access, legal hold and key-recovery rules. School management and qualified legal review decide periods and disposal. No automatic history deletion. |

1. Produce an immutable school/year manifest containing schema and codec versions, authorized cutoff, ordered request/version/decision/result counts and checksums, linked observations, audit, journals where applicable, private object versions and outstanding obligations carried forward. Sign or authenticate it independently. Verify a sampled dispute reconstruction. A printed report cannot restore any of these records.
2. Automate encrypted database and object backups to independently controlled off-site storage. For self-hosted PostgreSQL evaluate tested [base backup plus continuous WAL archiving](https://www.postgresql.org/docs/17/continuous-archiving.html) and periodic logical exports. Budget retained base sets × measured base size plus WAL per day × recovery window, private object versions, catalogs and independent audit copies. Measure compression, upload lag and full restore scratch space. Monitor failed archives and disk pressure. Keep roles, grants, migration identities, trusted Auth mappings and separately recoverable keys in the recovery plan.
3. Restore to an isolated destination with outbound delivery, old proof, worker generations and writes fenced. Verify backup chain, timestamps, identities, exact owner/ACL catalog and migration history. Follow the reviewed [V6 ACL recovery exception](../../architecture/recovery.md#v6-logical-restore-checkpoint) only when its exact preconditions hold. Reapply later revocations, holds and disposal tombstones. Reconcile contacts, accounts, decisions, applications, live holds, S7 effects, journals, cutoffs and every referenced report or private object before reopening. Quarantine unresolved acknowledgements.
4. For a single-school incident use an isolated full restore followed by reviewed school-scoped extraction, validation and compensating import. Never rewind other schools. Rehearse quarterly and after significant changes per [shared recovery](../../architecture/recovery.md#backup-and-incident-recovery). Its proposed RPO ≤15 minutes and RTO ≤4 hours require owner acceptance and end-to-end measurement including objects and keys.

## Dependencies and open decisions

“Schema” means prerequisite for the affected physical objects, “repository” for a correct enabled adapter, and “activation” for production use. A dependency can block one operation without delaying an unrelated design or a closed, independently reviewable package.

| Dependency and lead | Current state and earliest gate | Required agreement or proof |
|---|---|---|
| V1–V6, S4.1 and N-AP1 | Available for design | Reuse membership, operator, contact, grants, transaction boundary, domain, tests and proposal. No migration reserved. |
| Shared authority package · Sujjeeth coordinates | Schema for V/T/H/C | `contact_destinations` and `communication_policies`, owner keys, protected addresses and active version rules. Keep `contact_changes` in decision package with document and decision parents. |
| S4.2 · Sujjeeth | Integrated for five existing business operations. Approval entry pending | Preserve membership bootstrap and existing grant checks. Agree a shared entry for combined approval, target and account checks with architecture tests that continue to prevent bypass. No approval grants are allocated. |
| S4.3 · Sujjeeth and owners | Proposed. Required for protected writes and sensitive reads, earlier for affected role or routine DDL | Ratify lock order, restricted lock privileges, grant identity checks, parent locks and timeouts. Verify revocation in both commit orders. |
| S4.4 · Sujjeeth | Proposed administration depends on S4.3. Needed for rollout and any affected grant schema | Review school-specific duty allocations, account scope, delegation, revocation, history and recovery. [Withhold update-only allocations](https://github.com/sujjeeth/BillingProduct/blob/ebcced3a3f885a2978a30bcb4600beb85e0d2c61/docs/architecture/permission-enforcement.md#service-boundary) pending review of the full settings view and version returned by PUT. |
| S4.5 · Sujjeeth with QA | Combined acceptance pending before activation | Verify allocation evidence and pass the shared regression and security gates. Require authorized Supabase staging, deployment and rollback rehearsal, independent approval and successful PR and integration checks. |
| S5 · Sujjeeth | Schema for principal, evidence, credential and budget shapes. Repository for restricted decisions | Approve generation, trusted proof epochs, identity projection, delegation, independent mandate, destination, token retirement and shared quotas. Require actual verification before activation. |
| S6 · Sujjeeth | Schema for failure link, evidence and actor model. Repository for all transitions | Define immutable failure and attempt evidence, historical read rules, denied-event durability and monotone checks. Backfill accountant audit before admitting contact, operator or worker attribution. Enforce exactly one matching typed actor FK per [audit row](../../architecture/dictionary.md#audit_logs). |
| S7 · Sujjeeth and Nishanth | Schema for attempt fields and missing principal shapes. Repository for command/replay and delivery | Approve pre-session and worker keys, crash fence, evidence binding and outbox uniqueness. Keep idempotency_requests and outbox_events shared. |
| S8 · Sujjeeth | Schema for the financial_events parent of A. Posting activation only for actual financial targets | Books identities precede effects. Full financial posting is independent of non-posting design. Never create a dummy event. |
| Financial day · daily operations with Sujjeeth | Repository for owner commands | School calendar, year/day identity, open/closed fence, observation windows, close coverage and independent exceptions. |
| Observations · daily operations | Schema for late links, repository for bank effects | Confirm slot-proposal binding, account and policy scope, posted slot authority, candidate uniqueness, actual late-grant facts and precise typed results. |
| Correction reservations · daily operations | Repository for V2 proposal and use | Same ordered slot fences, one live hold per slot, exact two-side releases and restart recovery. No second reservation table. |
| Reporting and closing · Sujjeeth with daily operations | Repository for historical effects | Freeze exact statement and report parents, publication gaps, complete dependency discovery and one amendment per predecessor/change. |
| Hosting and delivery · approved operational owners | Not blocking current design. Activation requires evidence | Capacity, backups, independent key recovery, authenticated dispatch and confidentiality. No dependency on a specific workflow engine for design. |

### Decisions to record before DB-A.2

| ID | Owner decision and corrective action |
|---|---|
| G1 | Sujjeeth reviews the column deltas, choice of trigger versus additional composite keys, pointer cycle, extra D → R link and optional candidate exclusion. Update dictionary, relationships, registry generator and expected graph only through an approved shared change. |
| G2 | S5 and security owner agree the actor mapping, per-version mandate and destination, proof epoch and durable quota storage. The seven lack cross-request origin/recipient buckets and grant administration. If existing shared control storage cannot serve them, submit a separately reviewed dictionary expansion. |
| G3 | Daily operations and S4 agree exact slot proposal, late, historical and delegation evidence, cutover fence, V1 revocation disposition when facts cannot be reconstructed, and V1 replacement linkage. Neither a new role nor an improvised table is implied. Define target ownership and reject unsupported operations. |
| G4 | S6/S7 approve immutable evidence, authorization watermark, non-accountant intent scope, attempt generation and proof of rollback. If their planned records cannot reconstruct a failure or uncertain attempt, request a reviewed evidence extension before enabling consumption. |
| G5 | Sujjeeth, security, daily operations and reporting ratify all shared ranks, effective RLS roles, contact rotation, reservation and publication conflicts, compatibility rollout and named migration owner. Confirm release order against the latest branches. |
| G6 | School and product owners agree calendar, deadlines, overdraft, retention, dispute and disclosure policy. Operations validates VPS and restore objectives. These govern activation and do not prevent design review. |

## Future migration checklist

For the eventual assigned implementer and Sujjeeth. No number is allocated or requested by this file. Keep [historical identities](../../../src/main/resources/db/migration-registry.tsv) and the [migration foundation](../../architecture/migration-foundation.md) intact.

- [ ] Fetch current shared and database branches, compare scripts and deployed history, resolve collisions and identify the exact parent release. Confirm ownership, G1–G5 for the affected scope, approved upgrades and rollback evidence. Allocate centrally only after review.
- [ ] Reconcile every accepted addition with [dictionary](../../architecture/dictionary.md), [ER model](../../architecture/relationships.md), [registry](../../architecture/migration-registry.md) and [graph validation](../../../ops/migration_plan.py). Existing totals describe V6 and the current planned graph. Do not force future deltas to match old totals.
- [ ] Verify schools, memberships, V4 identities, grants and authority package. Create R before V, then attach the deferred current pointer. Add T, H, C and D in dependency order. Add contact recovery only with approved document, operator, old/new contact and decision dependencies. Keep commands disabled during partial installation.
- [ ] Respect books before effects. Add A after D and financial_events. Coordinate S7 and actor-audit with their owners. Place the optional failure link only when the S6 evidence parent exists. Introduce observations, slots, candidates, reservations and reviews under the daily operations owner. The `observation-links` barrier installs `approval_applications.bank_slot_id`, `approval_applications.bank_review_id` and `bank_observation_slots.effective_revision_id` with validated school-qualified FKs. Add closing and reporting bindings before historical workflows. No partially constrained command becomes reachable.
- [ ] Add constraints, indexes, transition guards, forced policies, role-specific commands and default ACLs in the approved release. Include absence and same-lineage checks, dual-control evidence and denial of direct writes. Preflight data, bounded lock time and upgrade validation. Coordinate DBA provisioning outside application runtime.
- [ ] Register the future reviewed script with its actual version, identity, Flyway CRC and normalized SHA-256. Pin [MigrationContract](../../../src/main/java/com/schoolbilling/shared/persistence/MigrationContract.java) release and registry/catalog digests, [verify_runtime.sql](../../../src/main/resources/db/verify_runtime.sql) history and exact object multiset. Review every changed owner, relation, column, constraint, default, index, trigger, routine body, configuration, ACL, policy and membership edge. Include new object kinds explicitly. Maintain both-direction comparisons, fail-closed startup and readiness. Never learn expectations from an unreviewed live database.
- [ ] Prepare an encrypted verified backup. Rehearse empty install, populated V6 upgrade, failure mid-upgrade, rollback, zero-work rerun, Flyway validation and isolated restore. Quiesce mixed releases unless a separate compatibility plan is approved. Restore matching binaries, database, roles and keys on failure. Verify the original data, settings audit, attestation and both schools. Never edit old SQL or use checksum repair to accept drift.
- [ ] Run the latest mandatory regression inventory plus new named suites and omission controls. Retain restricted-role evidence, fault injection, query plans, security results and sign-offs. Require authorization before staging, hosted execution or production activation.

## Database acceptance matrix

**All DB cases below are proposed, unexecuted acceptance tests.** Run on an approved disposable migrated PostgreSQL fixture with the actual restricted identities. Dhanusri verifies independently. Start with schools A and B, distinct accounts and recipients, one multi-school user, one peer without target scope, two linked aliases and separate controlled workers. Verify an allowed A and B control before trusting any denial. Compare committed rows from a third authorized connection. For races run both orders with explicit barriers, post-wait clock control and bounded waits. Record masked case IDs, build, role, preconditions, affected counts, receipts, audit, outbox, holds and final status. Preserve school B unchanged throughout A-only cases.

| ID | Exercise | Required result |
|---|---|---|
| DB01 | Persist authorized request, version 1 and intent | One R/V, valid pointer, scoped audit and one receipt. Clean restart reproduces terms. |
| DB02 | Unknown or inactive school | Unknown school fails FK. Inactive school fails authorization. No partial history. |
| DB03 | Inject valid B parent into A for each tenant FK including nullable results | FK rejects the pair even through a privileged fixture. No foreign evidence. |
| DB04 | Read B detail, version, queue, receipt or cursor through A | Hidden or empty result. No leaked count, actor or account. |
| DB05 | Mutate B from A or wrong account in A | Denied with zero change to both schools. |
| DB06 | Reassign school, primary ID, requester or creation time | Guard or ACL rejects all changes. |
| DB07 | Edit or delete V, leave dangling pointer or skip a version | Reject immediately or at commit. Original timeline survives. |
| DB08 | Simultaneous same request ID and fresh key | One lineage. Exact original key replays, other key conflicts. |
| DB09 | Insert duplicate n or race two n+1 revisions | Unique key and expected n allow only one successor. |
| DB10 | Stale supersede, stale cancellation or old expiry worker | STALE_VERSION or safe denial. Successor stays eligible. |
| DB11 | Decide terminal request, skip approval or reopen final A | No illegal transition or extra effect. |
| DB12 | Challenge expires while blocked on a lock | Recheck after waiting. No consumption or decision. |
| DB13 | Reuse a consumed or replaced generation | No second decision. A spent session alone cannot recover a receipt. |
| DB14 | Alter V.digest, C.version_digest or material terms | Fail integrity or binding. Reject before consumption. |
| DB15 | Present APPROVE proof for REJECT or omit required reason | Deny. Reject reason on approval and invalid UTF-8 or overlong reason. |
| DB16 | Insert duplicate D by version, lineage or challenge | Unique guards reject each. One matching D at commit. |
| DB17 | Opposite decisions from independent eligible sessions | One decision. Exactly one pending A only if APPROVE wins. |
| DB18 | Cancellation competes with approval | One closure and matching grant and hold disposition. No cancellation of approved history. |
| DB19 | Expiry competes with decision at and around deadline | Valid earlier decision survives. At the deadline only expiry is eligible. |
| DB20 | Two application consumers with same and distinct keys | One owner effect and typed receipt. No repeat invocation after success. |
| DB21 | Inject transient and permanent owner failures | Confirm rollback before retry or FAILED. No successful receipt or partial selection. |
| DB22 | Drop acknowledgment after request, decision or effect commit | Fresh authorized lookup recovers original result and effective time. No duplicate effect. |
| DB23 | Same key in two schools, two principals and altered intent | Independent scopes succeed separately. Same-scope changed intent conflicts. |
| DB24 | Use runtime, PUBLIC, anonymous and wrong-purpose credentials directly | No decision DML, privileged locks, private reads, role escalation or execution. |
| DB25 | Delete or cascade from parent, scrub frozen terms, revoke membership | Deny destructive changes. Revocation blocks live access and preserves governed evidence. |
| DB26 | Persist and reload four V1 and five V2 vectors and published input | Exact canonical bytes and digests including manifests. Reject altered order, nulls, unknown and duplicate keys. |
| DB27 | Exercise zero, signed overdraft, scale, maximum, overflow and nonfinite values | Exact allowed paise only. No rounding and no bank accounting impact. |
| DB28 | UTC boundary, equivalent offsets, V1 nanoseconds and excess V2 precision | Preserve V1 bytes. Exact six-digit V2 UTC. Reject unsupported input before storage. |
| DB29 | Fail after each owner mutation, receipt, audit or outbox write | Entire effect transaction rolls back. Only legitimate pre-existing fence or separate failure evidence survives. |
| DB30 | Contend in reversed account/slot input order and inject timeout or deadlock | Stable shared order, bounded abort and whole-command retry only where allowed. |
| DB31 | Preview link, forward it, race exchanges and lose cookie | No passive disclosure, one verified H at most. Re-establishment fences old authority. |
| DB32 | Concurrent wrong guesses and resends across sessions and restart | Durable cumulative five-attempt and send budgets. Exact redelivery costs once, distinct failed checks count. |
| DB33 | Substitute same-school token, destination, contact, session or version | Cross-lineage substitutions fail even when ordinary FKs are valid. |
| DB34 | Try aliases, missing actor or mixed proof epoch against either actor | Veto SAME_PERSON and UNRESOLVED. Two DIFFERENT_PERSON results alone remain insufficient. |
| DB35 | Revoke membership or account grant before and after guard | C1. Revocation first denies. Guard first may finish once. Later reads reauthorize. |
| DB36 | Rotate contact before decision, during application or after commit | C2/C3. Fence old grants and pending effects. A revoked V1 contact alone cannot supply new facts. Preserve prior decisions and committed receipts. |
| DB37 | Bind wrong recorder, expired delegation, replacement grant or one account only | Reject before proof or use. Original direct assignment must still match. |
| DB38 | Renew V2 contact, reuse old session, then change material data | New V and review preserve holds only for valid renewal. Changed terms require fresh change and proposal. |
| DB39 | Change target revision or submit stale aggregate versions | Deny stale write. Confirmed obsolete use closes safely. Foreign evidence never invalidates a local request. |
| DB40 | Two lineages or reviews for one candidate and a second slot grant generation | Exactly one effective use per business transition across lineages. Distinct eligible generation remains possible. |
| DB41 | Two changes claim one destination, or one hold disappears | C4. One full set wins. No partial move, borrowed hold, automatic reacquisition or duplicate release. |
| DB42 | All move modes, amount correction and historical first entry | Validate one versus two holds, submitted versus effective, predecessor, destination-local sequence, remaining selection and explicit zero. |
| DB43 | Missing applied slot, historical or exact late authority, absent closing, pending draft | Deny each ineligible operation. Gaps remain distinguishable from zero. |
| DB44 | Ordinary use versus close, late correction on closed day | C5. Refresh coverage or stale the ordinary correction. Never reopen the book. |
| DB45 | Publish a new report over a gap or amend a predecessor under review | C6. Full set comparison catches changes. One successor per authorized predecessor and effect. |
| DB46 | Manual observation alongside an independent posting | C7. Only legitimate posting changes journal or watermark. Preserve observation-only arithmetic below. |
| DB47 | Crash around arming and effect, delay old worker, withdraw during recovery | C8. No second use under ambiguity. Commit survives, confirmed rollback plus withdrawal releases once. |
| DB48 | Restoration with older grants, proof, effect keys or missing object | Fence old epochs and quarantine mismatches. Verify evidence and one-school recovery without shared rewind. |
| DB49 | V1 cutover racing a decision and linked replacement | Retain originals. No legacy correction bypass or proof transfer. Reconcile winning approved use first. |
| DB50 | Reuse one physical connection across schools, denial and rollback | No residual context, no nested switch, no grants from expired callback. |
| DB51 | Fresh install, populated upgrade, rollback, rerun and deliberate catalog drift | Attestation accepts only the reviewed release. Changed policies, trigger, ACL, role or checksum fail closed. |
| DB52 | Page 1 and 100 rows, equal timestamps, invalid limits, foreign cursor and many historical versions | Stable keyset, authorized rows only, no accidental duplicate or missing eligible peer. Capture plans and resource use. |
| DB53 | Inspect logs, exports, audit, responses, credential retirement and holds | No reusable secret, protected payload or raw proof exposed. Preserve the nonsecret chain. |
| DB54 | V1 versus V2 deadline and stale owner results | V1 use cutoff returns EXPIRED. V2 reaches STALE. Neither loses a valid decision to request cleanup. |
| DB55 | Roll back failed audit or quota persistence and simulate provider outage | Fail closed without false success or unauthorized delivery. Redrive only committed intents. |
| DB56 | Reconstruct a prior academic year after key rotation and contact departure | Verify original and amended digests, evidence, hold register, authorization and reporting cutoff. |

Use the [financial fixture](approval-integration-acceptance.md#financial-evidence-fixture). At a comparable INR 1,000.00 book cutoff, a verified 990.00 shows −10.00 through a pending, approved-but-unused or rejected 995.00 correction. Only successful application selects 995.00 and changes the difference to −5.00. Missing evidence has null discrepancy. Verified 0.00 gives −1,000.00. Compare actual ledger identities, balances, journal counts, amounts and watermark before and after every isolated observation case. Require zero posting delta. For concurrent legitimate posting, isolate its full delta. Retain the [36 proposal cases](acceptance-test-matrix.md), [51 correction cases](../../qa/manual-bank-correction-cases.md), [B01–B14](../../qa/manual-bank-verification-tests.md), [tenant checks](../../qa/tenant-isolation-testing.md) and [financial regressions](../../qa/financial-regression-plan.md) as companion coverage.

## Integration request and release gates

**DB-A.2 physical implementation is blocked.** Owner review and contract preparation can proceed. Record the shared authorization entry and lock order under G5, protected grant evidence under G4 and the pilot and staging decisions under G6. Resolve G1–G5 for the affected package before implementation. Activation remains a separate decision.

- **Nishanth** can prepare field and fixture crosswalks, exact codec oracles, authorized receipt examples and proposed owner invariants. Preserve the reference model for contract tests. The Java aggregate lacks a general public database rehydration path. Agree a trusted module-internal reconstruction boundary before repository implementation. Never replay effects to rebuild history.
- **Sujjeeth** coordinates G1–G5, confirms the migration implementer, reviews the approved parent graph and sequences the smallest closed package. Settle destination, actor, failure, budget and recovery shapes before the affected DDL. Coordinate transactional authority and role testing before enabling commands.
- **Dhanusri** can prepare synthetic two-school fixtures, independent expected results, race barriers, disclosure checks and rollback evidence in parallel. Sign off only after running the acceptance matrix against the approved implementation.
- **School, product and operations owners** settle G6. Preserve deactivation until the applicable evidence is accepted. Review, hosted QA, allocation, migration and production readiness are separate decisions.
