# Approval compatibility addendum for the V6 foundation

Stage 1.3A.2A · 14 December 2026 · Nishanth

The [Stage 1.3A handoff](persistence-contracts.md) describes `d2c6f47` with V1/V2. This addendum compares that unchanged production baseline with [shared S3.5 at b6ab1d0](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/shared-database-acceptance.md). The two histories have not been integrated. See [fingerprint evidence](fingerprint-conformance.md) and [acceptance scenarios](approval-integration-acceptance.md).

## Authority and access

- Reuse V4 protected operators, actor identity links, membership events and management contact versions. A membership identifies the accountant's assignment in a school. An actor identity link belongs to an account. Multiple accounts can represent one human. A contact ID denotes a specific school contact version. A destination must be verified and current. Keep proof custody, onboarding and key transitions with Sujjeeth.
- V5 has 80 permission identifiers in Java. Only ACADEMIC_CATALOG_READ, SETTINGS_READ and SETTINGS_UPDATE support live lookup. S4 must enable actual commands, account-specific grants, administration, revocation serialization and server-side checks. Require approval read/create/cancel permissions separately from underlying target authority on every attempt, including replay. Enforce both accounts for a move. Never default to membership when a lookup returns DENIED, UNAVAILABLE or fails.
- In S4 use SchoolAccess.readAsAccountant or writeAsAccountant with a verified AAL2 subject and requested school. Resolve actor and decide within the fresh READ COMMITTED callback. Reuse the callback connection. Never cache actor or access across transactions, retries or threads. Compatibility read/write callbacks preserve the membership projection. No accountant capability grants APPROVAL_APPROVE or APPROVAL_REJECT. S5 supplies the independent verifier described in [GAP-06](approval-integration-acceptance.md#trusted-independence--gap-06). Workers need their own restricted authority.
- V6 adds restrictive live-school checks and limits audit reads to the active membership's correlation metadata. Statement-time checks alone do not resolve concurrent permission withdrawal. Agree on revalidation and lock ordering before enabling protected writes. See [developer handoffs](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/persistence-handoffs.md#nishanth--approval-and-notification).

## Database and transaction prerequisites

The [migration registry](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/migration-registry.md) accounts for 104 designed tables and 14 implemented. V1 through V6 are occupied. No future Flyway version is assigned to Nishanth. The six migration identities, normalized checksums, resource hashes and exact V6 catalog are pinned. Additional tables or privileges require coordinated registry, MigrationContract, verify_runtime.sql, grants and release changes. Rehearse populated upgrades, rollback and mismatched deployment denial with the database owner.

| Package | Dependency and review |
|---|---|
| authority | Reuse management_contacts. Plan contact_destinations and communication_policies after approved proof and operator controls. |
| decision | Six planned core tables are approval_requests, approval_versions, approval_tokens, approval_sessions, approval_challenges and approval_decisions. Contact_changes is a related seventh package relation. Append immutable terms_schema, verified requester link, recipient generation, exact digest and decision evidence. Enforce current version, challenge uniqueness and one decision per version. |
| books and effects | The seventh core table is approval_applications. It follows decision and event identities. Require one application per APPROVE and effect uniqueness across lineages. Sujjeeth owns idempotency_requests and outbox_events. Nishanth owns approval applications, workflow submissions and effect receipts under the shared contracts. |
| observation and observation-links | Daily operations owns candidates, reservations, reviews and selections. Sujjeeth coordinates the late school-qualified FKs for approval_applications.bank_slot_id, approval_applications.bank_review_id and bank_observation_slots.effective_revision_id. Never activate consumption against unconstrained UUIDs. |
| closing and reporting | Daily operations provides stable evidence and closing references. Sujjeeth owns reporting tables, bank account permissions and the authoritative frozen report dependency interface. Preserve the original cutoff and version lineage. |

None of the seven core approval tables or their RLS policies is implemented on V6. Require forced RLS, deny-by-default grants, tenant-qualified FKs and school/ID unique keys, validated same-lineage references and restricted role-specific commands. Apply school and permitted account filters before pagination. Exercise missing context, same-school peers, foreign identifiers, pooled reuse and denied direct writes under actual restricted roles.

Decision consumes eligible proof once. Only APPROVE creates a PENDING application. Owner use revalidates target, authority, immutable terms, reservations, any separate application cutoff and affected manifests under lock. An approval deadline gates decision. An owner deadline gates use. The owner must commit all affected selections, typed result, APPLIED, receipt, S6 protected audit and S7 outbox together. For bank effects require the exact slot or review FK and null financial event. S8 owns actual journal posting. [BR-10, BR-12, BR-24 and BR-28](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/architecture/business-rules.md) exclude external bank integrations and automatic book changes.

Scope receipts by school, operation and stable key with either membership or contact version plus protected session binding. Bind a protected canonical intent digest, reauthorize access and distinguish replay from changed intent. Confirm worker identity separately. On rollback leave no successful receipt. Reconcile ambiguous commits before retry or release. Preserve reservations during in-lineage contact renewal and transient rollback. Release in the owner transaction on successful application or proven terminal disposition. Suppress obsolete invitations and never revive released corrections.

## Decision register for Sujjeeth

The following decisions are open. A decision in one group does not imply permission to activate another. Isolated domain fixtures can proceed independently of the accounting implementation.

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

The local `feature/approval-correction-vectors` branch starts at `d2c6f47`. Its proposed stacked PR base is `feature/approval-persistence-contracts`. Publication and PR creation await Nishanth's review. When separately authorized, prepare a history-preserving candidate from the updated shared integration tip, include the approved approval history and run shared Maven, catalog, security, runtime and PostgreSQL gates with independent review. No combined V6 acceptance is claimed here.
