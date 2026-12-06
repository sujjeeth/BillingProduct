# Phase 4 stability and optimization

**Partial.** Devanishanth owns the frontend. Sujjeeth reviews the proposed backend boundaries and Dhanusri owns independent verification. The workspace has no Git metadata.

## Reliability investigation

Windows, Node 22.19.0, Next 16.4.6 with webpack, Chrome 158.0.8127.108 and Playwright Core. The navigation harness uses the browser's default network settings. It records status, content type, content and transfer encodings, failed requests, console errors, page errors and syntax checks on inline scripts. It never retries a route or a financial action. The server is bound to loopback. Five desktop cycles cover direct navigation, nested settings, modal dismissal, four module switches, sidebar, history, refresh, dashboard return and persisted theme. See [test source](evidence/phase4-nav.cjs).

The ordinary development baseline passed 22/27 steps. Four failures waited for the sidebar immediately after opening the bank connections drawer. The other failure involved history navigation. After the first implementation pass, 25/27 passed. Both timeouts had a mounted main element, initialized Next runtime and 3,235 characters of content. Neither represented an empty page. The accessibility tree hides background navigation while a modal is open. The harness now verifies the bank drawer, dismisses it, then checks the sidebar.

A further 27-step run on the final source captured four failed steps and one dashboard page error, “Router action dispatched before initialization.” A bank timeout recorded one active dialog and background navigation hidden with 19 links, confirming the harness issue. The separate Next router error remains unresolved. See [diagnostic run](evidence/phase4-final.json).

No invalid inline scripts appeared in either development capture. Documents were served as HTML with gzip and chunked transfer. The server logged Fast Refresh full reloads. There was no evidence establishing compression as the cause of the older invalid-token or blank-page reports. Route changes can abort pending requests. Those requests are recorded individually in the JSON. The session guard now displays a loading status and manual reload link during initialization. Production login and financial approval controls remain in force. Type checking ran separately from the build to avoid deletion of generated types.

An isolated production-build shell with a loopback-only synthetic session passed 27/27 checks. Its service adapters retained the production denial checks. The separate, unmodified production build passed all 17 protected-route redirect checks and exposed no workspace links. The isolated test build was removed after validation. This evidence covers shell navigation and denial behavior. Real production authenticated financial operations require a backend.

[Baseline](evidence/phase4-before.json) · [Initial recheck](evidence/phase4-after.json) · [Synthetic build](evidence/phase4-synthetic.json) · [Unmodified production](evidence/phase4-production.json)

The corrected ordinary-navigation run passed all 27 user actions with no retry. The process still exited 1 because Chrome reported a Next router initialization error on Settings. There were nine aborted requests and zero malformed inline scripts. Nine request cancellations do not establish nine user-visible failures. The matching message exists in the installed Next prefetch and sequential router queue modules. The event is associated with development route transitions; a causal application call site has not been established. Keep this as a release blocker and capture the originating dispatch stack in a hydrated staging environment. [Corrected run](evidence/phase4-checked.json)

## Component, architecture and presentation changes

- Moved identical definition-list markup into src/components/ui/facts.tsx. Eighteen financial form and detail consumers now import it directly, removing dependencies on the entire student detail module. The old named export remains compatible. Workflow values retain their existing class. No production source file was deleted. The payables drawer action bar now wraps when all invoice actions are visible, so the refund button stays inside the drawer.
- Shared transitionRows between the exception table and preview service. Indexed mappings and exceptions replace repeated linear searches. Group counts take one pass. Graduation, repeat, leaving and unassigned-section outcomes now agree. Explicit exceptions retain precedence.
- Monthly installment drafts use configured academic dates, one row per calendar month and exact existing minor-unit splitting. They remain editable in the custom installment editor.
- Vendor refund proposals resolve the original invoice's academic year. Preview rejects a mismatched year or changed account, and request replay preserves the original vendor records.
- Banking continues to use query-scoped observations, consent and reconciliation versions. Concessions and corrections retain the common preview, approval and history primitives. Receipt exports and staff verification use separate permissions and domain models. No new UI framework, dependency, production financial engine or browser store was introduced.

[Component inventory and consolidation decisions](phase-4-components.md) · [Review of all 196 baseline partial, UI-only and unverified items](phase-4-feature-review.md)

## Performance and visuals

| Measurement | Before | After |
|---|---:|---:|
| Development transition preview median, same 238 students and 238 explicit exceptions, 4 warmups and 21 timed samples | 4.88 ms | 3.88 ms |
| All emitted production static JavaScript, uncompressed | 3,949,673 bytes | 4,011,250 bytes |
| Median direct development dashboard check in first two navigation runs | 2,536 ms | 3,123 ms |
| Identical synthetic wizard screenshots at 1440 × 960 | Baseline | Zero changed pixels |

The [selector benchmark](evidence/phase4-preview-benchmark.cjs) measures development preview work only. Chunk totals grew by 61,577 bytes. They include shared and route-specific chunks and do not measure bytes delivered to one browser. Concurrent host load and development compilation affect navigation timings. No overall speedup is established. Existing pagination, lazy workspace loading, local fonts, chart boundaries, semantic colors, reduced motion and table layouts were retained. [Before screenshot](evidence/phase4-before.png) · [After screenshot](evidence/phase4-after.png)

## Verification and ownership

All 81 prior Node tests and 4 new tests passed, zero failed or skipped. New assertions cover monthly totals, promotion consistency, vendor correction integrity and escaped accessible fact labels. The prior suite covers fee settlement, salary and vendor settlement, transfers, expenses, historical cutoffs, arrears, receipts, revisions and closed-day restrictions. TypeScript, ESLint, production build and npm audit exited 0. Audit reported zero vulnerabilities.

The ordinary-network financial run passed 12/14 scenarios. Bank sync timed out after a cash-bank page error (“Invalid or unexpected token”, no usable stack), and an invoice footer overflow placed the refund button under the scrim. A focused Chrome test passed after the footer fix, including preview and pending independent authorization. The standalone vendor check exited 0. [Vendor recheck](evidence/phase4-focused-browser.json). Financial posting was never retried. [Financial results](evidence/phase4-finance-browser.json) · [Browser error](evidence/phase4-finance-errors.json).

All 450 original feature identifiers are preserved. Evidence was updated for monthly installments, vendor refunds and graduation mappings. Counts remain 245 complete, 98 partial, zero missing, zero broken, one UI only, nine backend dependent and 97 unverified. Full editor/browser verification, vendor document controls, audit filtering, final graduation data, export authorization, screen-reader coverage and unaudited flows remain open.

Production integrations still require session issuance, school isolation, independent review, provider consent, durable audit and transactional application. Missing service contracts must fail closed. No production credential or school record was used for verification.

## Changed files

New shared renderer, navigation runner, this report, component inventory and feature review. No security boundary or dependency manifest changed. The source changes include features/auth/boundary.tsx, fees/editor.tsx and model.ts, operations/model.ts, shared.tsx and transition.tsx, students/detail.tsx, services/school-operations.ts and tests/frontend-completion.test.ts. Also changed src/app/workflows.css and the financial browser runner to use ordinary network negotiation and single navigation attempts. Both audit inventories and the audit index are updated. The fact renderer import changes are listed below.


- src/features/closing/dialogs.tsx
- src/features/closing/page.tsx
- src/features/employees/details.tsx
- src/features/employees/forms.tsx
- src/features/expenses/dialogs.tsx
- src/features/expenses/form.tsx
- src/features/ledger/details.tsx
- src/features/ledger/dialogs.tsx
- src/features/messaging/details.tsx
- src/features/payables/details.tsx
- src/features/payables/forms.tsx
- src/features/receipts/detail.tsx
- src/features/receipts/dialogs.tsx
- src/features/salary/detail.tsx
- src/features/salary/forms.tsx
- src/features/salary/payment.tsx
- src/features/treasury/details.tsx
- src/features/treasury/forms.tsx
