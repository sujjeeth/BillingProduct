# Module 01 · Approval Management

**Stage 1.1 design for review · Nishanth · 11 December 2026.** This package proposes business, HTTP, security and persistence contracts for the existing `approvalnotification` boundary. The integration baseline is `backend-dhanusri` at `87d68608fd18b27e2b66ce6c1ee1e41c0e2a9c35`. The published API still serves six accountant operations and two health probes. Approval endpoints, approval tables and a correspondent session service are future work. [Live OpenAPI](../../openapi.json) · [Foundation API](../../stage2/api.md)

An accountant may propose an operation within their school permissions. The verified correspondent decides on the exact terms. The target owner applies an approved decision under its own transaction and records the result. The initial acceptance slice covers a manually observed bank balance. Authorizing its collection and verifying its submitted revision are distinct operations. [Business rule BR-12](../../architecture/business-rules.md) · [Manual bank acceptance brief](../../qa/manual-bank-verification-tests.md)

| Review question | Document |
|---|---|
| Which operations already require approval, and which decisions are open? | [Requirements and target catalog](requirements.md) |
| Where do the services and transactions belong? | [Module architecture](architecture.md) |
| Which transitions are legal, and what happens on a race or retry? | [State transitions](state-transitions.md) |
| What may the accountant and correspondent clients call? | [Proposed HTTP contracts](api-contracts.md) |
| What proves identity, intent and independence? | [Security model](security-model.md) |
| What should the shared migration deliver? | [Database design and migration request](database-design.md) |
| What does the Java persistence port cover and what blocks PostgreSQL integration? | [Stage 1.3A contracts, dependency register and verification](persistence-contracts.md) |
| Who supplies each capability? | [Shared service dependencies](shared-dependencies.md) |
| How will the first implementation be accepted? | [Planned acceptance matrix](acceptance-test-matrix.md) |
| What can proceed independently and what gates integration? | [Implementation roadmap](implementation-roadmap.md) |

## Authority and evidence

The business-rule registry and correspondent protocol govern existing approved operations. The manual banking brief explicitly supersedes the provider portions of BR-10/24. Designs in the catalog describe future contracts. Migrations, controllers and the published OpenAPI establish the implemented surface. A frontend simulator supplies interaction requirements only. Proposed interface names, route names, wire shapes and migration additions in this directory require owner coordination. [Correspondent protocol](../../architecture/authorization.md) · [Catalog](../../architecture/dictionary.md) · [Foundation audit](../../architecture/foundation-audit.md) · [Runtime attestation](../../../src/main/resources/db/verify_runtime.sql)

Stage 0 verified Java 21, 46 passing Maven tests (36 PostgreSQL/HTTP and 10 unit/architecture), and 21 separate PostgreSQL business assertions. The BR-12 disposable model exercises limited version/action and one-time consumption checks. Stage 1.1 reviews documentation. The approval acceptance matrix records future tests. [Foundation QA evidence](../../qa/foundation-acceptance.md) · [Probe scope](../../architecture/foundation-audit.md)
