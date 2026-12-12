# Manual bank evidence and delivery boundaries

Accountants manually record observations for the school’s two authorized slots. Daily operations compares verified observations with the internally posted account at a comparable cutoff. No bank connection, consent flow, credential, adapter, statement import, polling job, banking callback or payment initiation belongs in the target. A school may record an internal transfer through its existing accounting command. A correction to an observation never creates such a transfer.

The previously proposed provider design is retained in the [historical baseline](https://github.com/sujjeeth/BillingProduct/blob/078030367d6f764164b3100109661f85611156a5/docs/architecture/integrations.md). See the [manual architecture](../operations/manual-bank-verification/README.md) and [table disposition](catalog-review.md) for its replacement. Provider callbacks below apply to authorized message delivery only.

# Transactional outbox and conditional DurableFlow boundary

The master plan refers to DF-01 through DF-12. Its standalone directive was unavailable. This design preserves the known prerequisites and leaves mapping to each original directive item open. A local DurableFlow checkout exists; its README describes versioned workflows, fenced leases, mock effects and a new independent run for a repeated submission. No integration feasibility or right to reuse has been established.

| Boundary | Stable identity and authority | Recovery rule |
|---|---|---|
| Financial command | School, operation, actor, intent + immutable event/source key | Commit ledger, source, allocations, receipt, audit and outbox together |
| Outbox dispatch | School + outbox event ID, lease generation and token | Claim per tenant using bounded FOR UPDATE SKIP LOCKED; commit claim before calling engine |
| Workflow submission | School + outbox ID + workflow type + pinned definition version | Both bridge and receiving engine must durably recognize the submission key and return original run across lost acknowledgements |
| Business effect | School + effect kind + immutable business object/revision | A single effect_receipts row and stable provider idempotency key survive worker and run retries |
| External delivery | Verified destination and purpose + stable effect key | Query status or process authenticated deduplicated webhook on unknown result. Mark manual reconciliation when outcome cannot be established |

A local unique bridge row alone cannot close the crash window after remote acceptance and before acknowledgement. Require an atomic receiver-side unique constraint and lookup, or an embedded integration admitting work and recording the bridge receipt in a single shared transaction. If neither can be proven, leave the event in UNKNOWN and stop automatic resubmission. Fencing guards database writes; an expired worker might already have completed an external effect.

Backoff with jitter (example 10 seconds to 15 minutes, up to eight transient attempts), per-tenant fairness, bounded leases and renewals, bounded queues, timeouts and circuit breaking protect the pool. Worker transitions and redrives require matching generation/token and current tenant permission. Persist redacted outcome code, durable evidence, next attempt and oldest-event age. Provider callbacks authenticate before resolving tenant via server-owned registration and dedupe namespace. Workers pass minimal IDs and versioned schemas, fetch authorized inputs in a new scoped transaction, and return only an effect reference. Keep handler versions until all their runs finish or a reviewed migration explicitly supersedes them.

First candidate is rendering an immutable receipt to a deterministic private artifact key with conditional create plus checksum validation. Next are notifications and reproducible reports. Manual correction notifications use the same durable outbox with version and recipient rechecks. Financial posting must remain synchronous and atomic inside its own domain command. No workflow/step engine tables are introduced in the school catalog. Before reuse identify source revision, license, supplier consent, hosted CI evidence, dependency and migration compatibility, isolated schema/role, tenancy and lease tests, operational budget and recovery ownership.
