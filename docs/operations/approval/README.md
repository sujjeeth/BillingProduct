# Module 01 · Approval Management

**N-AP1 · V6 domain integrated.** [PR 15](https://github.com/sujjeeth/BillingProduct/pull/15) merged the approval domain into `backend-dhanusri`. The `approvalnotification` module includes the versioned approval domain, repository contracts and manual bank correction lifecycle from [caae12d](https://github.com/sujjeeth/BillingProduct/commit/caae12d63c68941ae723a8c9eb024dc5fb8ca0c1). The in-memory repository is a test fixture. PostgreSQL approval storage, live requester authorization, independent correspondent authentication and production execution are pending. The [published API](../../openapi.json) retains six authenticated operations and two public health probes. Approval routes remain proposals.

**Shared authorization at [ebcced3](https://github.com/sujjeeth/BillingProduct/commit/ebcced3a3f885a2978a30bcb4600beb85e0d2c61).** [PR #18](https://github.com/sujjeeth/BillingProduct/pull/18) integrated S4.2 for settings GET and PUT and the three academic catalog lists. `/api/v1/me` remains available to an authenticated AAL2 member without an operation grant. Approval permissions remain unavailable and unallocated. The [approval entry point and combined authorization checks](database-design.md#entry-and-rls) still need shared review.

**DB-A.1 · Schema proposed for review.** Start with the [seven table specifications](database-design.md#table-specifications), [owner decisions](database-design.md#decisions-to-record-before-db-a2) and [future database acceptance cases](database-design.md#database-acceptance-matrix). No migration number or physical implementation owner is assigned.

Use [V6 compatibility](v6-compatibility.md) for shared integration and the [V2 decision record](v2-domain.md) for corrections. The Stage 1.1 state matrix describes the original proposal. For a V2 correction only a contact or proof renewal can retain the frozen change. New material facts require a new change, candidate and request. The Stage 1.2 roadmap's migration and verification counts are historical. The [shared migration registry](../../architecture/migration-registry.md) governs the database. Bank fingerprint versions are independent of Flyway versions.

In the proposed workflow, an accountant needs both request authority and the applicable rights over the target and each affected account. The verified correspondent decides on the exact terms. The target owner applies an approved decision under its own transaction and records the result. The initial acceptance slice covers a manually observed bank balance. Authorizing its collection and verifying its submitted revision are distinct operations. [Business rule BR-12](../../architecture/business-rules.md) · [Manual bank acceptance brief](../../qa/manual-bank-verification-tests.md)

| Review question | Document |
|---|---|
| Which operations already require approval, and which decisions are open? | [Requirements and target catalog](requirements.md) |
| Where do the services and transactions belong? | [Module architecture](architecture.md) |
| Which transitions are legal, and what happens on a race or retry? | [State transitions](state-transitions.md) |
| What may the accountant and correspondent clients call? | [Proposed HTTP contracts](api-contracts.md) |
| What proves identity, intent and independence? | [Security model](security-model.md) |
| How should approvals be stored and verified? | [DB-A.1 database design and persistence contract](database-design.md) |
| What does the Java persistence port cover and what blocks PostgreSQL integration? | [Stage 1.3A contracts, dependency register and verification](persistence-contracts.md) |
| Where are the correction examples and release scenarios? | [Canonical vectors](fingerprint-conformance.md) · [Future integration acceptance](approval-integration-acceptance.md) |
| Who supplies each capability? | [Shared service dependencies](shared-dependencies.md) |
| How will the first implementation be accepted? | [Planned acceptance matrix](acceptance-test-matrix.md) |
| What can proceed independently and what gates integration? | [Implementation roadmap](implementation-roadmap.md) |

## Authority and evidence

The business-rule registry and correspondent protocol govern existing approved operations. The revised BR-10 and BR-24 require [manual verification](../manual-bank-verification/README.md). Designs in the catalog describe future contracts. Migrations, controllers and the published OpenAPI establish the implemented surface. A frontend simulator supplies interaction requirements only. Proposed interface names, route names, wire shapes and migration additions in this directory require owner coordination. [Correspondent protocol](../../architecture/authorization.md) · [Catalog](../../architecture/dictionary.md) · [Foundation audit](../../architecture/foundation-audit.md) · [Runtime attestation](../../../src/main/resources/db/verify_runtime.sql)

Stage 0 verified Java 21, 46 passing Maven tests (36 PostgreSQL/HTTP and 10 unit/architecture), and 21 separate PostgreSQL business assertions. The BR-12 disposable model exercises limited version/action and one-time consumption checks. The approval acceptance matrix records future tests. [Foundation QA evidence](../../qa/foundation-acceptance.md) · [Probe scope](../../architecture/foundation-audit.md)
