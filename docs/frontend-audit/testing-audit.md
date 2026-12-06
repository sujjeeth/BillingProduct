# Testing audit

The [Phase 3 completion report](phase-3-frontend-completion.md) supersedes earlier findings on transitions, concessions, banking and corrections. See the [proposed contracts](../frontend-integration/remaining-feature-contracts.md) for production dependencies.

The subsequent financial integrity regression and Chrome results are recorded in the [Phase 3 acceptance report](phase-3-1-3-2-acceptance.md).

| Execution | Result | What was verified |
|---|---|---|
| npm ci in an isolated copy of package.json and package-lock.json | Passed, 497 packages installed in 36 seconds | Deterministic install with the supplied lockfile. The regular workspace supplied the build and test dependencies. |
| npm ls --depth=0 | Exit 0 | Installed top-level versions recorded in evidence/dependencies.log. |
| npm run typecheck / npm run lint | Both exited 0 | TypeScript project and ESLint src coverage. |
| npm run build | Exit 0 | Production build compiled in 14.9 seconds, ran TypeScript in 6.8 seconds and generated 29/29 pages. |
| npm test | Exit 0 | 62 tests passed, 0 failed, 0 skipped, 0 cancelled. Node test runner reported 9.64 seconds. |
| Local financial probe | Exit 0 on final run | Fee posting and class/school/bank/report deltas, concession arithmetic, direct expenditure and internal transfer. |
| HTTP smoke | 28 loopback URLs | Production shell response, headers and redirect behavior. All returned HTTP 200, including the unknown URL. |
| Chrome route sweep and targeted recheck | Mixed | 30 route/section visits, plus targeted rechecks. Active navigation, six viewport widths, scanner results and transient failures are preserved per route. |
| Component test command | Unavailable | No dedicated component-rendering suite or script found. Node suites chiefly test models, services and generated documents. |
| Cached login E2E script | Exit 1 | Timed out waiting for the Dark radio menu item after opening appearance settings. System-to-dark resolution passed independently. |
| Cached management E2E script | Exit 1 | Timed out finding Simulate provider failure inside the preview dialog. Contact edit/submit steps preceded the failure. Browser retry and later sharing steps in this run are unverified. |
| npm audit | First exit 1, registry DNS unavailable. Approved registry retry exited 0. | Zero reported advisories at audit time. No packages were upgraded. |

A desktop history assertion timed out twice when the harness tried to locate the Students link. Mobile navigation succeeded. Management Contacts emitted an unexpected-token error on its first visit and rendered on retest. Keep both outcomes in the regression evidence. The first local HTTP launch failed with “fetch failed”; the authorized loopback run succeeded. The initial browser run on the existing server exceeded its navigation timeout; the isolated preview served the route sweep. The financial probe initially failed to resolve aliases from a cache directory, then correctly rejected insufficient cash and incomplete setup income. The final probe uses module-relative imports and an explicit funded test balance.

## Required test matrix

| Workflow | Executed evidence | Next assertion |
|---|---|---|
| Fee posting and concession | collections, fee-structure, finance and scenario A/B | UI and API confirm gross-to-net, cross-year allocation, no cash effect from concession |
| Salary payment | salary-ledger, reports | Assert one settlement in the posting, payslip, dashboard and frozen report |
| Direct expense | expenditures and scenario D | Compare voucher, bank/cash movement, dashboard and report after retry |
| Vendor settlement | payables | Test credit, refund and reversal without double-counting the invoice |
| Internal transfer and reconciliation | treasury, reports and scenario F | Add provider consent expiry, duplicate cursors, ambiguous matching and zero posting on ingestion |
| Year transition | Settings configuration only | Add permanent identity, exceptions, arrears, partial failure, retry and no duplicate receivable |
| Receipt generation and notification failure | receipts and whatsapp-logs | Production PDF bytes, time-limited access, worker failure after commit and delivery reconciliation |
| Authorization | management, staff-access and daily-closing | Separate actors on separate clients, stale challenges, failed application and resumption |
| Closed day | daily-closing and guarded posting tests | Concurrent writer vs close across two clients with server-enforced lock |
| Authentication | accountant-auth, staff permissions and guest redirect | Staging identity, expiry, logout, revocation, recovery and second tenant |
| Accessibility and navigation | Chrome, local axe and focused keyboard probes | Fix scanner violations, desktop history, screen-reader feedback and real keyboard-only submission |
| Cross-module synchronization | New scenario A/D/F probes and existing domain tests | One dated event must reconcile on all financial surfaces after mutation and reload |

Retain tsx and Node test. Establish a repository-pinned Playwright suite with independent synthetic fixtures. Add focused component tests for the financial value field, review dialog and error states. Reuse the current domain contract tests against the future API adapter. Hosted CI, live backend flows, full manual accessibility testing and code coverage remain unverified.

[Executed tests](evidence/tests.log) · [Build output](evidence/build.log) · [Scenario deltas](evidence/scenarios.json) · [Chrome observations](evidence/browser.json)
