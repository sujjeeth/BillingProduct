# Mock data and state

The [Phase 3 completion report](phase-3-frontend-completion.md) supersedes earlier findings on transitions, concessions, banking and corrections. See the [proposed contracts](../frontend-integration/remaining-feature-contracts.md) for production dependencies.

The synthetic scholarship starts on 12 June and its separate materials adjustment on 1 July. June now exercises different gross and net totals, while October retains the original financial amounts. Newly assigned obligations carry an explicit school financial date. See the [Phase 3 acceptance report](phase-3-1-3-2-acceptance.md).

The demo uses one school identifier and separate in-memory stores. The JavaScript module cache retains data during client navigation. Reloading a tab recreates records. A second browser or independently hosted correspondent fixture cannot see newly submitted accountant requests. Displayed staff and school records are synthetic.

| Domain | Source and consumers | Risk and correction |
|---|---|---|
| Students and fee structures | src/services/workspace.ts maps years to mutable Student arrays. src/mocks/workspace.ts seeds them. Fees, collections, ledger, dashboard and reports project those records. | The same admission can occur across separately seeded years. There is no permanent student plus versioned enrollment relationship. Introduce identity and enrollment keys before building promotion. |
| Payroll and expenses | employees.ts, salary-ledger.ts, expense-store.ts and vendor-store.ts feed treasury.history and report schedules. | A vendor invoice is a liability. Its settlement alone should create an account movement. Retain regression tests for invoices, salary accruals, reserved cheques and later settlement. |
| Books and observations | accountBook in collections.ts and position/history in treasury.ts reconstruct account movements using different selectors. | Current-account views can mix fixed-year records and current totals with a selected reporting period. Centralize dated selectors and explicitly mark the historical archive cutoff. |
| Receipts and communications | receipt-documents.ts, whatsapp-logs.ts and management/store.ts hold job state and attempt histories. | Payment, PDF generation and provider delivery have independent outcomes. Persist a committed posting ID, document ID, event ID and attempt ID separately. |
| Settings, decisions and audit | settings configuration uses versions. Management, Staff & Access and closing share mock requests or projection adapters. audit-store.ts appends sanitized entries. | Page reload clears history. Production needs a school-scoped event log, immutable snapshots and optimistic concurrency. |
| UI cache | TanStack Query, useSyncExternalStore, component state and a small set of local/session storage preferences coexist. | Define stable school, year and period keys. Invalidate the same projections after one acknowledged posting. Clear protected caches when a session ends. |

The fixed demo financial date is 31 October 2026. Historical seed amounts use deterministic proportions. They explain the screenshot totals, but neither they nor the selected year establish an external bank balance. Introduce one typed development adapter with deterministic fixtures and projection tests, then replace its command/query implementations with Spring APIs. Keep financial arithmetic in integer paise within JavaScript's safe range or agree on a lossless decimal wire format.

The scoped service tests exercise representative foreign-school denials, stale versions and import rejection. They do not establish database isolation, durable sequence uniqueness or recovery across devices.
