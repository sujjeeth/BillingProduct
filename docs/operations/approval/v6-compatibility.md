# Approval compatibility addendum for the V6 foundation

N-AP1 · Nishanth · The [approval source](https://github.com/sujjeeth/BillingProduct/commit/caae12d63c68941ae723a8c9eb024dc5fb8ca0c1) is ported onto the [S4.1 shared baseline](https://github.com/sujjeeth/BillingProduct/commit/4e7355251e2e030cccdce67f4606a4d7a3728d6d). The application keeps the shared [V6 security model](../../architecture/database-security.md) and [permission design](../../architecture/permission-enforcement.md). The [Java repository contract](persistence-contracts.md) and [in-memory reference model](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/ReferenceApprovalRepository.java) have no production storage adapter.

## Authority and access

- Reuse V4 protected operators, actor identity links, membership events and management contact versions. A membership identifies the accountant's assignment in a school. An actor identity link belongs to an account. Multiple accounts can represent one human. A contact ID denotes a specific school contact version. A destination must be verified and current. Keep proof custody, onboarding and key transitions with Sujjeeth.
- The [permission catalog](../../architecture/shared-authorization.md#operation-catalog) contains 80 identifiers. V5 permits only `ACADEMIC_CATALOG_READ`, `SETTINGS_READ` and `SETTINGS_UPDATE` for live lookup. The other 77 remain unavailable. S4.1 describes future enforcement. The six authenticated routes retain their current membership checks.
- Use the [future tenant guard](../../architecture/permission-enforcement.md#service-boundary) with the verified AAL2 subject, selected school and fixed server operation. Its `SchoolAccess.readAsAccountant` or `writeAsAccountant` callback must use the original thread, connection and READ COMMITTED transaction. Require `GRANTED` for each required action. Deny missing, failed, `DENIED` or `UNAVAILABLE` checks, including on replay. Neither the legacy membership projection nor a saved callback can authorize a later request.
- Within the future restricted S5 transaction, map [PersonComparison](../../../src/main/java/com/schoolbilling/auth/PersonComparison.java) results to [DecisionScope.Comparison](../../../src/main/java/com/schoolbilling/approvalnotification/domain/approval/DecisionScope.java) by meaning. `SAME_PERSON` and `UNRESOLVED` veto. `DIFFERENT_PERSON` clears only the independence check. Compare both requester and original recorder against the same independently authenticated current correspondent using compatible proof epochs. Privileged identity evidence stays outside the accountant runtime. See [GAP-06](approval-integration-acceptance.md#trusted-independence--gap-06).

| Future action | Required boundary |
|---|---|
| Read a request or recover a receipt | Fresh principal, `APPROVAL_REQUEST_READ` for accountant reads and applicable target visibility. For manual evidence require `BANK_OBSERVATION_READ` and account scope. Reauthorize every receipt against its bound actor. |
| Create a request | Require `APPROVAL_REQUEST_CREATE` and the exact target capability. For manual banking use `BANK_SLOT_REQUEST`, `BANK_OBSERVATION_SUBMIT` or `BANK_CORRECTION_REQUEST` as applicable. `BANK_OBSERVATION_DRAFT` is distinct. Validate grants on both accounts for moves. |
| Cancel | Original requester, `APPROVAL_REQUEST_CANCEL`, current target rights and expected version. |
| Decide | Only the S5 correspondent may use `APPROVAL_APPROVE` or `APPROVAL_REJECT` with the exact action, version, mandate, recipient, session and proof. |
| Apply | There is no accountant apply identifier. A dedicated target command must revalidate and consume the decision once. Workers require separate restricted authority. |

V6 adds restrictive live-school checks and limits audit reads to the active membership's correlation metadata. Statement-time checks alone do not serialize withdrawal. See the [shared handoff](../../architecture/persistence-handoffs.md#nishanth--approval-and-notification) and [lock dependencies](v2-domain.md#postgresql-integration-contract).

## Database and transaction prerequisites

The [migration registry](../../architecture/migration-registry.md) accounts for 104 designed tables and 14 implemented. V1 through V6 are occupied. No future Flyway version is assigned to Nishanth. The six migration identities, normalized checksums, resource hashes and exact V6 catalog are pinned. Additional tables or privileges require coordinated registry, MigrationContract, verify_runtime.sql, grants and release changes. Rehearse populated upgrades, rollback and mismatched deployment denial with the database owner.

| Package | Dependency and review |
|---|---|
| authority | Reuse management_contacts. Plan contact_destinations and communication_policies after approved proof and operator controls. |
| decision | Six planned core tables are approval_requests, approval_versions, approval_tokens, approval_sessions, approval_challenges and approval_decisions. `contact_changes` is a separate relation in the same package. Append immutable terms_schema, verified requester link, recipient generation, exact digest and decision evidence. Enforce current version, challenge uniqueness and one decision per version. |
| books and effects | The seventh core table is approval_applications. It follows decision and event identities. Require one application per APPROVE and effect uniqueness across lineages. Sujjeeth owns idempotency_requests and outbox_events. Nishanth owns approval applications, workflow submissions and effect receipts under the shared contracts. |
| observation and observation-links | Daily operations owns candidates, reservations, reviews and selections. Sujjeeth coordinates the late school-qualified FKs for approval_applications.bank_slot_id, approval_applications.bank_review_id and bank_observation_slots.effective_revision_id. Never activate consumption against unconstrained UUIDs. |
| closing and reporting | Daily operations provides stable evidence and closing references. Sujjeeth owns reporting tables, bank account permissions and the authoritative frozen report dependency interface. Preserve the original cutoff and version lineage. |

None of the seven core approval tables or their RLS policies is implemented on V6. Require forced RLS, deny-by-default grants, tenant-qualified FKs and school/ID unique keys, validated same-lineage references and restricted role-specific commands. Apply school and permitted account filters before pagination. Exercise missing context, same-school peers, foreign identifiers, pooled reuse and denied direct writes under actual restricted roles.

Decision consumes eligible proof once. Only APPROVE creates a PENDING application. Owner use revalidates target, authority, immutable terms, reservations, any separate application cutoff and affected manifests under lock. An approval deadline gates decision. An owner deadline gates use. The owner must commit all affected selections, typed result, APPLIED, receipt, S6 protected audit and S7 outbox together. For bank effects require the exact slot or review FK and null financial event. S8 owns actual journal posting. [BR-10, BR-12, BR-24 and BR-28](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/business-rules.md) exclude external bank integrations and automatic book changes.

Scope receipts by school, operation and stable key with either membership or contact version plus protected session binding. Bind a protected canonical intent digest, reauthorize access and distinguish replay from changed intent. Confirm worker identity separately. On rollback leave no successful receipt. Reconcile ambiguous commits before retry or release. Preserve reservations during in-lineage contact renewal and transient rollback. Release in the owner transaction on successful application or proven terminal disposition. Suppress obsolete invitations and never revive released corrections.

## Decision register for Sujjeeth

This register preserves the Stage 1.3A.2A review questions. The [V2 decision record](v2-domain.md) resolves the approval-owned domain choices in D01–D09. Shared adoption, operational policy and the remaining persistence and activation gates still require owner review.

| Gate | Decision for review | Evidence required before adoption |
|---|---|---|
| 2B domain · D01 | Approve v2 scope, precise predecessor representation, canonical text, microseconds, tuple identity, nulls and v1 coexistence | Independent vectors for each mode, v1 parity and pending-v1 cutover |
| 2B domain · D02 | Confirm immutable change as target and candidate revision as targetRevision, separate from approval version | Same-slot successor, independent source/destination revision 1, changed target or requester starts a fresh request |
| 2B domain · D03 | Define trusted comparison inputs for recorder and requester with S5 | Alias, unresolved and revoked authority scenarios. GAP-06 blocks production until integrated |
| 2B domain · D04 | Select a durable authority-withdrawal disposition without fabricating replacement facts | Revocation alone blocks use and leaves earlier decision evidence intact |
| 2B domain · D05 | Confirm typed application result and non-posting invariants | Reject wrong-school, wrong-type and duplicate effects |
| 2B domain · D06 | Confirm reservation retention, transfer prohibition, release and recovery ownership | Both move sides remain consistent through rejection, expiry, renewal, rollback and replay |
| 2B domain · D07 | Confirm [server-created verification](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/operations/manual-bank-verification/api-handoff.md) in the submission transaction | Lost response yields one revision, invitation and review |
| 2B domain · D08 | Confirm authoritative sorted close and report dependencies, explicit gaps and complete set discovery | New or amended report invalidates old review. Preserve original snapshots |
| 1.3B persistence · D09 | Agree protected contact/session replay identity and attribution for worker, S6 audit and S7 outbox | Reauthorize every replay. Altered intent conflicts. Lost acknowledgement reconciles |
| 1.3B persistence · D10 | Resolve S4, posting and bank lock ordering including rotation and finalization | Sign off [C1–C8](approval-integration-acceptance.md#race-matrix--risk-01) and test both orders in PostgreSQL |
| 1.3B persistence · D11 | Allocate migration packages centrally after reviewing parents and late links | Key, index, policy, transaction, rollout and recovery plan per package |
| 1.3B persistence · D12 | Approve RLS and narrow grants for accountant, verifier, target and worker | Two schools, cross-account denial, privilege drift and rollback tests |
| 1.3B persistence · D13 | Coordinate registry, Java and runtime attestation updates | Fresh install, seeded V6 upgrade, incompatible application and catalog drift checks |
| Activation · D14 | Approve S4 operation enforcement and account permission matrix | Both accounts checked under revocation races and prior to replay |
| Activation · D15 | Approve S5 trust, withdrawal, S6 evidence, S7 delivery, restoration and operating policies | Independent verification, fault injection and authorized staging evidence. Add S8 only for posting targets |

The [manual bank proposal](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/operations/manual-bank-verification/README.md#recommended-defaults-for-school-and-product-owner-review) leaves observation windows, different-date handling, overdrafts, delegation, late and historical assurance, closing exceptions, discrepancy treatment, notification disclosure and recovery with the school and product owners. Keep them disabled until confirmed. Ordinary verification cannot authorize a late entry or exceptional close.

## Integration checkpoint

[PR 15](https://github.com/sujjeeth/BillingProduct/pull/15) merged N-AP1 into `backend-dhanusri` at [0ddd2ec](https://github.com/sujjeeth/BillingProduct/commit/0ddd2ecddfe7ebcf08629f2797ab46e5766eadb8). [Post-merge verification](https://github.com/sujjeeth/BillingProduct/actions/runs/49456867254) passed. Independent review remains unconfirmed. The integrated scope covers both fingerprint schemas, the approval domain and repository contracts. The [DB-A.1 design](database-design.md) reconciles the proposed persistence model with those contracts. PostgreSQL approval storage, live requester authorization, independent correspondent authentication and production execution remain pending.
