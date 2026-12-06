# Phase 3.1 and 3.2 financial integrity acceptance

5 December 2026 · Greenwood School development workspace · Implementation owner designated by the brief: Devanishanth.

| Phase | Status | Evidence |
|---|---|---|
| 3.1 Fee revision authorization | **PARTIAL** | One shared-store request passed the entire draft, independent decision, application and assignment sequence in the automated suite. Chrome verified both roles in isolated development fixtures. Delivery of the accountant’s actual request to a separate correspondent session remains unavailable. |
| 3.2 Dashboard financial accuracy | **VERIFIED WITHIN FRONTEND SCOPE** | Dated student balances, class totals and the report reconcile. Chrome exercised historical, current and future months, opened the overdue detail, confirmed a visible difference between gross and net and posted a settled payment. |

## Fee revision

The editor previously passed the same activation flag for a first configuration and a revised schedule. The service archived the parent immediately and the admission screens could then use the unapproved revision.

A revision now starts as a draft. Its review shows the previous and proposed components, installment amounts and dates, effective date, year, classes, reason and eligible unassigned count. Submission creates a request in the existing correspondent approval queue. A request identifies the school, requester, exact draft generation, original family version and canonical proposal. An edit cancels the prior authorization, including an edit that later restores the original amounts.

Only the registered independent development reviewer can record the simulated decision for the configured reference. Approval and activation are separate steps. At activation the service checks the approved request, expiry, reviewed contents, parent, eligibility and effective date again. A successful operation replaces the active version in a single catalog update. Failure records the failed application and keeps the parent available. Identical application retries return the applied version. Archived predecessors retain their superseding version reference.

Individual and bulk selection use the canonical active structure. Admission and import recheck the applicable class, year, version, components and schedule on save. Existing obligations keep their version and installment snapshot, including when a new intake uses revised rates. The service records request events and application history. The public mock snapshots for the fee catalog and approval directory are immutable.

## Reporting definitions

| Figure | Basis |
|---|---|
| Reporting cutoff | School-local ISO financial dates in Asia/Kolkata. Historical months end on their last day. The current month uses the effective demo treasury day, 31 October 2026. Future months identify the future period and display the last available fee position. Custom reports use the selected end date within available history. |
| Gross, concessions and adjustments | Gross is the original assigned amount effective by cutoff. Subtract approved concessions and add signed approved adjustments effective by the same date to obtain net payable. |
| Settled allocations and collection rate | Sum settled allocations against the selected year's obligations through cutoff, reduced by effective refunds and reversals. Divide by net payable in the same scope. Zero payable displays N/A. |
| Outstanding and arrears | Selected-year net payable less settled allocations. Earlier completed academic years supply their remaining obligations once. The dashboard labels the combined balance and exposes both components. |
| Overdue | Sum positive installment balances with due dates strictly earlier than cutoff. Pending cheques provide no settlement. The detail dialog includes the originating year, student and amount. |
| Cash activity | Monthly settled fee receipts use the calendar period across academic years. The expanded breakdown distinguishes bank-attributed gross fee receipts and recorded net fee cash movement after applicable refunds or reversals. Imported opening-ledger allocations can have an unknown receiving account. Cash and bank position is explicitly labeled with its current book date. |

The ₹60,000 regression gives ₹55,000 net after a ₹5,000 concession. A settled ₹20,000 leaves ₹35,000 outstanding and a 36.4% collection rate. The concession changes neither cash nor bank balances. A separate synthetic materials charge now takes effect on 1 July, after the 12 June concession. This makes gross and net visibly different in the June browser fixture and preserves October closing amounts.

## Verification

| Check | Result |
|---|---|
| Existing and new Node tests | 62 baseline tests plus 9 new tests. 71 passed, 0 failed, 0 skipped, 0 cancelled, 0 unavailable. The existing revision test now obtains independent authorization before asserting the original historical guarantees. The staff test clones its session fixture before adding a test session. |
| Financial synchronization | The settled ₹10,000 bank payment increased receipt and bank totals, reduced student, class, school and report outstanding, and produced a matching receipt audit entry. The ₹8,000 cash expense increased payments and reduced cash. The ₹20,000 transfer preserved combined funds and external inflow/outflow. |
| TypeScript and ESLint | Both commands exited 0. |
| Production build | Next.js completed all 29 static-generation steps. A sandbox filesystem denial during an earlier prerender required a build retry. |
| Dependency audit | Registry audit completed with 0 reported vulnerabilities across 600 dependencies. |
| Chrome | Six checks passed, 0 failed, 0 skipped in the final run. The requested five scenarios include a revision lifecycle whose two browser roles were verified separately. One genuine cross-session handoff remains unavailable. |

[Automated test output](evidence/phase3-tests.log) · [Browser assertions](evidence/phase3-browser.cjs) · [Browser results](evidence/phase3-browser.json)

[June gross and net breakdown](evidence/phase3-dashboard.png) · [Pending revision](evidence/phase3-revision.png) · [Applied independent fixture](evidence/phase3-applied.png) · [Settled bank payment](evidence/phase3-payment.png)

The first browser launch timed out reaching a sandboxed localhost server. Running Chrome and both loopback fixtures in the same network context resolved it. An intermittent Next development-server JSON parse error and redirects appeared during dashboard navigation even on the successful retry. The cause remains open under A08. These checks cover the financial paths in this phase. The broader Phase 2 browser timeouts and accessibility findings retain their original evidence.

### Reproducing the checks

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and `npm audit` in the project. For Chrome, start two independent development builds in separate output directories. Use the normal accountant configuration for the first and set `NEXT_PUBLIC_DEMO_STAFF_ID=GW-U002`, `NEXT_PUBLIC_MANAGEMENT_REVIEW_REF=AC-00001` and `NEXT_PUBLIC_MANAGEMENT_REVIEW_FIXTURE=fee-revision` on the second. Start both on loopback. Set `ACCOUNTANT_URL`, `CORRESPONDENT_URL`, `PLAYWRIGHT_CORE` and `CHROME_PATH` for the local installations, then run `node docs/frontend-audit/evidence/phase3-browser.cjs`. Screenshot and result files are generated beside the script. The review fixture seeds a matching synthetic proposal in its own process. Opening it cannot approve the accountant browser’s in-memory request.

## Inventory and release dependencies

All 450 identifiers are preserved. The current distribution is 208 complete, 93 partial, 44 missing, 0 broken, 1 UI only, 5 backend dependent and 99 unverified. F9.02 moved out of unverified after browser assertions on the month selector. F9.04, F9.05, F9.06, F9.09 and F9.10 now have calculation and display evidence. F11.25 retains partial status for the cross-session handoff. No new feature identifiers were added.

**P0 for live assignment** is server-enforced independent identity, request-specific OTP verification, version binding, one-time consumption and atomic application across sessions. **Remaining P1 findings** cover enrollment promotion, concession management, read-only bank reconciliation, durable authorization and postings, refund/credit application and release infrastructure. Legacy fee records without a distinct assignment event fall back to joining date. Imported bank positions before the available archive and missing settlement history require authoritative backend events. [Financial API contracts](phase-3-financial-api.md) · [Prioritized backlog](prioritized-backlog.md)

The next implementation stage is staging integration of the request handoff and atomic posting contract, followed by a two-session end-to-end run against the same request. Sujjeeth is the proposed backend contract reviewer and Dhanusri is the proposed independent QA contributor. Review and sign-off are pending.

## Changed files

| Area | Paths relative to the project root |
|---|---|
| Fee model and assignment | `src/features/fees/model.ts`, `src/features/fees/editor.tsx`, `src/features/fees/page.tsx`, `src/services/fees.ts`, `src/services/workspace.ts` |
| Independent authorization | `src/features/access/model.ts`, `src/features/access/shared.tsx`, `src/services/staff-access.ts`, `src/features/management/review.ts`, `src/features/management/verification.ts`, `src/features/management/authorize.tsx`, `src/lib/immutable.ts` |
| Reporting and fixtures | `src/features/dashboard/dashboard.tsx`, `src/features/dashboard/charts.tsx`, `src/services/reports.ts`, `src/services/treasury.ts`, `src/services/treasury-store.ts`, `src/features/collections/model.ts`, `src/lib/finance.ts`, `src/mocks/workspace.ts` |
| Shared UI | `src/components/ui/primitives.tsx`, `src/components/layout/shell.tsx`, `src/app/globals.css` |
| Tests | `tests/fee-review-environment.ts`, `tests/fee-structure.test.ts`, `tests/fee-reporting.test.ts`, `tests/financial-synchronization.test.ts`, `tests/staff-access.test.ts` |
| Audit documents | Under `docs/frontend-audit/`: `README.md`, `feature-inventory.json`, `feature-inventory.md`, `prioritized-backlog.md`, `business-logic-audit.md`, `security-audit.md`, `testing-audit.md`, `mock-data-audit.md`, `api-readiness.md`, `phase-2-acceptance.md`, `phase-3-financial-api.md` and this acceptance document. Evidence files are linked above. |

The workspace has no Git metadata. Changes are local. Proposed branch `feature/frontend-financial-integrity`, PR target `dev`, title **Fix fee revision authorization and dashboard financial accuracy**. Suggested commit subjects for the genuine checkout are `fix(fee-structure): enforce independent revision authorization`, `fix(dashboard): correct reporting cutoff and gross fee metrics`, `test(finance): verify fee approval and reporting invariants` and `docs(frontend): record financial integrity verification`.
