# Phase 1.3 · School finance database architecture

**[S3.5 integration acceptance](shared-database-acceptance.md)** is the current release assessment. Use its local, GitHub, staging and production decisions separately. Earlier acceptance documents are dated snapshots.

**[S4.1–S4.2 permission enforcement and allocation](permission-enforcement.md)** maps five business operations to live grants. Identity bootstrap remains membership-only. PUT requires SETTINGS_UPDATE. Withhold update-only allocations pending exposure review. Write serialization, restricted allocation and production acceptance remain open.

V6 changes policies and audit access. The local release includes nine V1, four V4 and one V5 business table. This package specifies a target of 104 tables with 237 named FK references, including those 14, across the existing Java 21 modular monolith. It is a dependency-ordered design for the five-school pilot and subsequent twenty-school workload tests. Each implementing migration has a separate verification gate.

| Requested deliverable | Document |
|---|---|
| 1. Database architecture | This overview and [architecture decisions](decisions.md) |
| 2–3. Master and domain ER diagrams | [Ten Mermaid ER diagrams](relationships.md) |
| 4–5. Table dictionary, constraints and indexes | [Dictionary](dictionary.md) and [index/workload plan](delivery.md) |
| 6–7. Tenant isolation, RLS and role privileges | [Security matrices](security.md) |
| 8–9. Posting matrix, transactions and concurrency | [Financial posting](posting.md) |
| 10. Authorization and OTP threat model | [Correspondent authorization](authorization.md) |
| 11–12. Manual bank verification and DurableFlow | [Integration boundaries](integrations.md) |
| 13. Privacy and retention | [Classification and review obligations](recovery.md) |
| 14–15. Flyway sequencing and frontend API | [Delivery design](delivery.md) |
| 16. Backup and disaster recovery | [Recovery procedure](recovery.md) |
| 17–18. Security verification and integration-test plan | [Security target](security.md) and [review and tests](review.md) |
| 19–20. ADRs and phase acceptance | [Architectural decisions](decisions.md) and [acceptance evidence](acceptance.md) |

## S3.4 shared database security

- [Authoritative development contract, table and privilege matrices, staging checklist](database-security.md)
- [Control inventory, change register and 55 scenarios](database-security-acceptance.md)

## S3.3 shared authorization

- [Fixed role, operation identifiers and permission lifecycle](shared-authorization.md)
- [Test matrix, scope and local evidence](authorization-acceptance.md)

## S3.2 shared identity

- [Implemented schema, trusted identity boundaries and S3.3 decisions](shared-identity.md)
- [Identity edge cases and local acceptance](identity-acceptance.md)
- [Current developer handoffs](persistence-handoffs.md)

## S3.1 shared migration foundation

- [Release manifest, generated registry and dependency graph](migration-registry.md)
- [Attestation, package gates, sequencing and recovery](migration-foundation.md)
- [Developer handoffs and integration dependencies](persistence-handoffs.md)
- [Local verification and edge-case evidence](migration-acceptance.md)

## Finalization and foundation audit

- [Master business rules and synchronization matrix](business-rules.md)
- [Academic transition and allocation policy](academic-transition.md)
- [Table necessity and constraint review](catalog-review.md)
- [Stage 2 audit and scenario evidence](foundation-audit.md)

## S2 manual bank verification

Daily operations records two manual observation slots per applicable bank account and business day. The S2 proposal covers correction authority, immutable evidence, closing and recovery. See the [architecture and policy decisions](../operations/manual-bank-verification/README.md), [Nishanth’s API handoff](../operations/manual-bank-verification/api-handoff.md) and [Dhanusri’s 51 planned acceptance cases](../qa/manual-bank-correction-cases.md). The provider-feed material in the earlier design is historical.

## Proposed collection workflow

An invited accountant selects a school and presents an AAL2 token. The application resolves identity, active membership and capability in the same transaction that sets school context. A posting command serializes that school's financial event, locks the open day and relevant obligations, and checks the remaining collectible amount. It commits the source, allocations, balanced journal, receipt snapshot, audit and outbox together. A receipt renderer can run after commit. A retry resolves the original intent and a reprint uses the same immutable receipt. Reports reconcile open items to the ledger as of a recorded school watermark.

Three kinds of evidence stay distinguishable in queries and reports. **Booked** amounts come from immutable posted journals. **Observed** amounts come from manual school bank observations and cash counts at a stated cutoff. **Authorized** means an independent correspondent approved a frozen operation. The separate application record establishes whether that operation actually took effect.

## Repository assessment

- Inspected the [existing blueprint](../../backend-blueprint.md), [Stage 1 decisions](../architecture.md), [verification report](../verification.md), [actual OpenAPI](../openapi.json), V1 SQL and grants, runtime verification SQL, Java tenant/security/settings/audit implementation, test artifacts, Maven configuration and local Compose bootstrap. The initial Phase 1.3 assessment preceded this integration checkout. Current exposed business operations cover membership, settings and selected academic catalogs. The S2.1 count of nine implemented tables was historical. The V6 registry covers 14 implemented and 90 planned tables.
- Read the 4 December backend engineering master plan from the user's Downloads directory. It retains 15 backend modules and references 17 frontend specifications. Those specifications and a standalone DF-01–DF-12 directive could not be identified in the available project and related inputs. The local starter kit contains the blueprint and Stage 1 prompt. The live OpenAPI anchors current interface claims. Frontend screen-by-screen parity and exact directive mapping remain pending.
- Examined the separate local DurableFlow README, migration filenames and Java controller/persistence entry points. Its documented repeated-submit behavior and independently committed mock effects require a different integration contract for school financial use. Rights, hosted CI, release revision and tenant adaptation remain gates. [Integration design](integrations.md)
- The earlier read-only banking proposal was withdrawn. The current scope has zero banking API integration. Internal transfers remain school-book entries. V1 retains a fixed accountant role and accountant-only audit FK. V4 implements protected identities, V5 adds explicit grants and V6 rechecks live membership. Independent verification, multi-actor audit and worker authority are future work.
- The product's Java modules continue to own their business logic. Data constraints may reference another module's table through a school-aware FK. Those constraints do not authorize cross-module Java repository imports or a worker to call posting tables directly. The existing auth, tenant, settings and audit interfaces remain the starting point.
