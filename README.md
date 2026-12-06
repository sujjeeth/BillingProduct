# Greenwood School Billing & Accounts

A Next.js App Router frontend for school accountants. Open Dashboard, Students, Fee Structure or Collect Fees to explore the October 2026 demonstration. Student edits, imports and archives last for the current browser session and reset on page reload. The sidebar preference is saved in local storage.

## Run locally

Use Node.js 22 and npm.

```sh
npm ci
npm run dev
```

Open [the dashboard](http://localhost:3000/dashboard) or [the student directory](http://localhost:3000/students). For a production preview, run `npm run build` followed by `npm start`.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The automated finance tests check both academic years, class and school reconciliation, monthly collections, currency formatting, due-date boundaries and atomic rejection of duplicate imports.

## Source map

| Directory                      | Responsibility                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `src/app`                      | Server-rendered route entry points, metadata, responsive layout and semantic color tokens       |
| `src/components/layout`        | Shared sidebar, account menu, notifications and keyboard search                                 |
| `src/components/ui`            | shadcn/ui skeletons and shared controls built with Radix, Tailwind and class-variance-authority |
| `src/features/dashboard`       | Recharts summaries, account balances, approval requests and daily status                        |
| `src/features/students`        | TanStack Table directory, detail panel, validated forms, CSV import and export                  |
| `src/features/fees`            | Class configurations, editor, schedules, categories, year copies, versions and assignments      |
| `src/features/modules`         | Shared route previews for the remaining financial workflows                                     |
| `src/lib`                      | Integer-paise calculations, Indian currency formatting and typed HTTP client                    |
| `src/mocks` and `src/services` | Deterministic financial fixtures and in-memory student service                                  |
| `src/config/navigation.ts`     | Sidebar groups and module routes                                                                |

### Fee Structure and appearance change list

| Change | Location | Files |
| --- | --- | --- |
| Added | `src/app` | `appearance.css`, `fees.css`, `fee-structure/page.tsx` |
| Added | `src/components` | `theme.tsx` |
| Added | `src/features/fees` | `model.ts`, `shared.tsx`, `page.tsx`, `editor.tsx`, `assignment.tsx`, `management.tsx` |
| Added | Mock data and tests | `src/mocks/fees.ts`, `src/services/fees.ts`, `tests/fee-structure.test.ts` |
| Updated | Application shell | `src/app/layout.tsx`, `src/app/globals.css`, `src/app/workflows.css`, `src/components/providers.tsx`, `src/components/layout/shell.tsx` |
| Updated | Existing routes | `src/app/[module]/page.tsx`, `src/features/modules/module-view.tsx`, `src/features/dashboard/charts.tsx`, `src/features/dashboard/dashboard.tsx`, `src/features/students/detail.tsx`, `src/features/students/forms.tsx` |
| Updated | Financial records | `src/lib/finance.ts`, `src/mocks/workspace.ts`, `src/services/workspace.ts` |
| Updated | Project | `package.json`, `package-lock.json`, `README.md` |

## Demo accounting model

Each academic year includes 238 student records across 14 classes. The default year has ₹1,86,40,000 assigned and ₹1,43,80,000 collected. The resulting ₹42,60,000 outstanding and 77.1% collection rate reconcile with the class chart. The month selector filters dated transactions. October net movement includes ₹1,84,500 in collections and ₹12,000 in other income, less ₹74,500 in expenditure.

Fee summaries and student statuses use the academic-year demo snapshot. Cash and bank figures are manually observed balances dated 31 October 2026. Import accepts the supplied CSV template with up to 1,000 rows and a 1 MB size limit. The entire batch must validate before records are inserted.

## Spring Boot integration

The Fee Structure module uses the school catalog in `src/services/fees.ts`. Replace its category, draft, activation, revision, year-copy and assignment operations with authorized transactions. The server should enforce one active version per class and year, unique obligations per student and year, exact installment totals, and version checks on edits. Persist the component and installment snapshots accepted at assignment time. Existing balances stay associated with the version that created them.

The demo opens with 12 configured classes. Classes XI and XII retain opening ledger records from archived configurations. Revisions apply to new assignments only. Draft and catalog edits last until the browser reloads. Optional services have individual due dates and require explicit selection per student.

The topbar appearance menu uses a single `next-themes` provider. Light is the initial preference. Dark and System use the same semantic surface, text, status and chart tokens throughout the workspace. Only appearance and sidebar preferences are persisted in local storage.

Replace `listStudents` and `saveStudents` in `src/services/workspace.ts` with school-scoped REST calls. Replace the account, transaction and approval fixtures with corresponding Spring Boot read models. The HTTP client in `src/lib/api.ts` uses `NEXT_PUBLIC_API_BASE_URL`, credentialed requests, response decoding and typed errors. Setting the URL alone leaves the mock adapter active.

Connect the workspace shell to a verified Supabase Auth session. Include the authenticated school ID in query keys and clear cached queries with `clearSchoolSession` on school changes and sign-out. Spring Boot must authorize each request and calculate authoritative fees, payments and balances. Store private documents behind permission-checked retrieval.

## Collect Fees

Open **Collect Fees** or use the contextual action on a student record. The open demo financial day is 31 October 2026. The previous academic year is closed. Search is limited to eight results and supports name, admission number, guardian phone, class and section. Existing opening-ledger balances retain their recorded due date. New fee assignments use their captured installment and optional-service schedules.

The collection workspace supports partial and full payments, oldest-due-first allocation within the selected installments, manual allocation, review, duplicate warnings, and receipt preview, printing and PDF download. Cash, UPI and bank transfers update settled fees and book balances. Cheques reserve the selected amounts and issue an acknowledgement. Observed account balances remain separately visible. WhatsApp actions add an entry to the demo queue for a consenting student. Financial records, receipt snapshots and submission keys reset when the page reloads.

For Spring Boot, derive tenant, operator, posting day, account access and notification permissions from the authenticated session. Revalidate allocation limits in integer paise inside a database transaction. Check the obligation version, enforce tenant-scoped idempotency and reference uniqueness, and atomically write the payment, allocations, immutable document snapshot, balanced journal entries for settlements, audit events and transactional outbox. Look up the original submission key after ambiguous failures. Generate documents and dispatch notifications after commit. Cheque clearance and reversals require separate authorized transactions.

### Collection source changes

| Area | Files |
| --- | --- |
| New route and styles | `src/app/collect-fees/page.tsx`, `src/app/collections.css` |
| New collection components and domain logic | `src/features/collections/page.tsx`, `search.tsx`, `student.tsx`, `workspace.tsx`, `dialogs.tsx`, `receipt.tsx`, `guard.ts`, `model.ts` |
| New service, navigation helper and tests | `src/services/collections.ts`, `src/lib/navigation-guard.ts`, `tests/collections.test.ts` |
| Shared accounting and data | `src/lib/finance.ts`, `src/services/workspace.ts`, `src/mocks/workspace.ts` |
| Existing screens and shell | `src/features/dashboard/dashboard.tsx`, `src/features/modules/module-view.tsx`, `src/features/students/detail.tsx`, `src/features/students/forms.tsx`, `src/components/layout/search.tsx`, `src/components/layout/shell.tsx` |
| Routing and dependencies | `src/app/layout.tsx`, `src/app/[module]/page.tsx`, `src/app/fee-structure/page.tsx`, `src/features/fees/page.tsx`, `package.json`, `package-lock.json`, `README.md` |

## Fee Ledger

Open **Fee Ledger** for the school register, or choose **View fee ledger** from a student record. The academic year selects obligations. Financial dates filter transaction activity within those obligations. The four annual totals use the same integer-paise records as Collect Fees and Dashboard. Net assigned includes signed posted fee adjustments and concessions. Net collected deducts executed refunds and reversals. Pending cheques reserve collectible amounts and remain outstanding until settlement.

The student sheet includes the running statement, brought-forward balances, installment and category details, original receipts and adjustment history. Older records can lack a recording time, payment method or per-term category allocation. The interface identifies unavailable fields and labels annual category figures. Full or partial refund requests and full reversal requests each have their own eligibility rules. The demo allows one pending correction per payment, checks the financial version on submission and returns the original request on an identical retry. Dashboard shows the same pending request. Submission leaves all posted amounts intact.

Excel and PDF generation runs locally. The export dialog covers the filtered register across all pages, selected students, a single statement or the full academic year. Selecting students exports their financial summaries. Individual statements contain financial movements, installments and adjustments. The Excel workbook stores monetary values as numbers in rupees.

The register reuses the school shell, global themes, stat cards, badges, Radix dialogs and menus, shared field, facts and receipt components, TanStack Query and Table, and Sonner notifications. The segmented view indicator and detail tabs use Motion. Row and sheet transitions use CSS and respect the device’s reduced-motion preference. Wide workspaces support side-by-side inspection. Smaller screens use a focus-contained sheet.

### Ledger source changes

| Area | Files |
| --- | --- |
| New route and styles | `src/app/fee-ledger/page.tsx`, `src/app/fee-ledger/ledger.css` |
| New feature | `src/features/ledger/page.tsx`, `model.ts`, `table.tsx`, `filters.tsx`, `details.tsx`, `dialogs.tsx`, `exports.ts` |
| New service and tests | `src/services/ledger.ts`, `tests/ledger.test.ts` |
| Shared financial records | `src/lib/finance.ts`, `src/services/workspace.ts`, `src/services/collections.ts`, `src/mocks/workspace.ts`, `src/features/collections/model.ts` |
| Existing screens and routing | `src/features/dashboard/dashboard.tsx`, `src/features/modules/module-view.tsx`, `src/features/students/detail.tsx`, `src/features/students/forms.tsx`, `src/features/collections/page.tsx`, `src/features/collections/receipt.tsx`, `src/features/collections/student.tsx`, `src/app/[module]/page.tsx` |
| Export dependencies and documentation | `package.json`, `package-lock.json`, `README.md` |

### Ledger backend integration

The current adapter uses in-memory demonstration records. Reloading resets requests and new collections. Historical corrections are seeded, and the accountant can request approval. Execution, bank transfers, document uploads and external messaging require backend integration.

Spring Boot should derive the school and user from the verified Supabase Auth session. Authorize each page query, detail lookup, export and correction independently. Implement the register query contract with server-side filtering, stable sorting, pagination and snapshot-consistent totals. Preserve the original receipts and post correction entries with their own references, allocation changes and audit trail in PostgreSQL. Model an associated cancellation or concession separately from a money refund. Separate request creation, independent approval, execution and settlement.

Recheck refundable amounts, cleared funds, permissions and version under a database lock. Enforce tenant-scoped idempotency and uniqueness on pending corrections. Return validation or conflict responses so the accountant can refresh the original transaction before retrying. For large exports, enqueue an authorized, audited job bound to the selected snapshot and provide a short-lived download after completion.

## Receipts

Open **Receipts** to locate a document by receipt number, student, admission number or payment reference. The academic year selects the underlying fee obligations. Payment-date filters use the recorded financial date. The operational cards use the demo school day, 31 October for the selected year. The delivery failure count uses the latest event per document. Cheque acknowledgements stay identifiable throughout the register and preview.

The register shares its table, pagination, sheet, dialogs, status badges, themes and notifications with the rest of the workspace. Previewing a document preserves the register filters and position. The drawer has Receipt, Payment Details and Delivery History tabs. Wide screens allow side-by-side inspection. Smaller screens use a focus-contained sheet. The drawer slides in, tab content fades and reduced-motion settings shorten the transitions. The school document stays white in every theme.

Collect Fees, Students and Fee Ledger use the same printable receipt component. It displays original student and payment details, recorded allocation lines and any captured balance at payment time. Quick print uses A5. Print settings support A4 and up to three copies. The browser controls the printer and final print result. The sample address, contact information, paper preference and WhatsApp text live in the school receipt configuration.

Original PDF bytes are generated from each demo payment snapshot and retained in memory for the session. A corrected document has a separate marked current copy and links to the posted ledger correction. Retrying a failed PDF reuses the original number. The application permits WhatsApp requests only for eligible documents and registered recipients with consent. Requests from this demo remain queued. Historical sent, delivered and failed events are sample provider history. The demo limits retries to three attempts and prevents overlapping delivery jobs for the same document. Reloading resets the workspace.

Register exports include the filtered results across pages, selected receipts, or the selected year's register. Excel stores amounts as numeric rupee values. The PDF export is a register of records. Neither format includes guardian contact details.

### Receipt source changes

| Area | Files |
| --- | --- |
| New route and styles | `src/app/receipts/page.tsx`, `src/app/receipts/receipts.css` |
| New receipt components and rendering | `src/features/receipts/page.tsx`, `register.tsx`, `detail.tsx`, `dialogs.tsx`, `paper.tsx`, `document.ts` |
| New configuration, services and tests | `src/config/receipts.ts`, `src/services/receipts.ts`, `src/services/receipt-documents.ts`, `tests/receipts.test.ts` |
| Shared data and receipt actions | `src/lib/finance.ts`, `src/mocks/workspace.ts`, `src/services/collections.ts`, `src/features/collections/receipt.tsx`, `src/features/collections/workspace.tsx` |
| Existing routing and screens | `src/app/[module]/page.tsx`, `src/features/ledger/table.tsx`, `src/features/ledger/page.tsx`, `src/features/modules/module-view.tsx`, `README.md` |

### Receipt backend integration

Spring Boot must derive the tenant and operator from a verified Supabase Auth session and authorize register queries, details, document access, exports and communication requests. Enforce a database uniqueness constraint on school, numbering scope and receipt number. Commit the payment, allocations, immutable receipt snapshot, audit and outbox together in PostgreSQL. Workers should generate PDFs after commit, store versioned originals in private Supabase Storage and issue short-lived downloads after an access check. Keep corrections and their marked copies linked to the original.

Use provider-approved templates, verify the current recipient and consent at dispatch, enforce retry and idempotency limits and process verified provider callbacks before recording sent or delivered events. Audit document access, download authorization, print requests and communication attempts. Use server-side pagination and background exports for large registers. The institution should verify its address, receipt fields, approval rules and print format before commercial use.


## WhatsApp Logs

Open `/whatsapp-logs` to review fee receipt notifications for the selected school year. The period applies to each original request in school time (Asia/Kolkata). The four summary cards count logical notifications. The table tabs also respect the search and advanced filters. A receipt link into the register opens that document’s history across its academic year.

Each recorded request captures its submitted text, receipt attachment reference, student, guardian and registered contact version. Opening a message shows its original masked target, payment amount, delivery attempts and linked receipt. Historical records without a captured message identify missing content. A legacy receipt with only a coarse queue flag keeps that status in Receipts.

Retry adds an attempt to the original notification. Resend asks for separate confirmation and creates a new notification linked to the existing receipt. The demo checks the document, settlement, corrections, registered recipient, consent, existing jobs, retry delay and attempt limit at acceptance. Recipient corrections belong in Students. The two operations update communication history without posting financial entries. When Collect Fees requests automatic delivery, the payment is recorded first and the notification waits for its PDF before joining the queue.

The demo operates in one school workspace in browser memory. Reloading resets changes. Historical sent, delivered and read events are sample records. New requests stop at Queued. The connection dialog identifies the demo adapter and unconfigured provider. Its refresh action reads adapter status. It does not probe a live provider or store messages in localStorage.

### WhatsApp Logs source changes

| Area | Files |
| --- | --- |
| New route and styling | `src/app/whatsapp-logs/page.tsx`, `src/app/whatsapp-logs/messages.css` |
| New register, filters and detail views | `src/features/messaging/page.tsx`, `src/features/messaging/register.tsx`, `src/features/messaging/details.tsx` |
| New notification model, query service and tests | `src/lib/messaging.ts`, `src/services/whatsapp-logs.ts`, `tests/whatsapp-logs.test.ts` |
| Shared receipt, collection and student financial records | `src/lib/finance.ts`, `src/mocks/workspace.ts`, `src/services/receipt-documents.ts`, `src/services/receipts.ts`, `src/services/collections.ts`, `src/features/collections/model.ts` |
| Shared sending, document links and route integration | `src/features/receipts/dialogs.tsx`, `src/features/receipts/detail.tsx`, `src/features/receipts/register.tsx`, `src/features/collections/workspace.tsx`, `src/features/ledger/page.tsx`, `src/app/[module]/page.tsx`, `src/features/modules/module-view.tsx`, `README.md` |

### Production messaging integration

Spring Boot should verify Supabase Auth sessions and derive school, operator and permissions for queries, recipient searches, retries, resends and document access. Save the immutable notification snapshot and financial outbox record in the PostgreSQL transaction. Enforce tenant isolation, request idempotency, active-job uniqueness, retry limits, backoff and rate limits in the database and worker. Release jobs after the receipt PDF is available in private Supabase Storage. Recheck receipt eligibility and current consent at dispatch.

Use the official WhatsApp Business Platform from the worker. Keep sender credentials server-side, use approved templates, authenticate webhook signatures and deduplicate provider event IDs. Preserve event and attempt history. Reconcile ambiguous submission outcomes before retrying. Serve masked, paginated views, audit access and new delivery authorizations, and apply the school’s retention policy to message contents and recipient snapshots.


## Employee Register

Open `/employees` for the school-wide employee directory. Employee IDs and records are independent of the selected academic year. The opening dataset contains 20 fictional employees, including the existing EMP-004 record. The teaching and non-teaching tabs include active and inactive employees. Monthly Fixed Payroll sums current recurring gross configurations for active employees on the school date in Asia/Kolkata. The card identifies excluded pending setups.

Registration and profile editing use the same validated drawer. Selecting a person opens Overview, Salary, Payments, Documents and Activity. Salary structures use integer paise, dated versions and a required revision reason. A future revision takes effect on its configured date. Finalized periods require a separate authorized adjustment. The profile keeps its ID through edits, deactivation and reactivation. Status changes preserve salary versions, payment records and dated employment history.

The shared demo service checks the school, operation permission and record version before sensitive changes. Profile and salary edits, private document uploads, payment preference changes and employment transitions write employee audit events. Bank account numbers are masked in ordinary views. The Payments tab and Salary Ledger read the same posted payment records. The opening register contains no posted salary payments. Dashboard expenditure only includes actual paid records.

The import dialog accepts CSV and the first sheet of an Excel workbook, previews validation issues and commits the entire validated batch together. The template includes profile fields only. Exports support filtered, selected, active or authorized records. The accountant can explicitly include effective gross and estimated net in Excel or PDF. The document tab validates file signatures, extensions and a 5 MB limit for PDF, JPEG and PNG. Its preview and download use temporary browser object URLs.

### Employee Register source changes

| Area | Files |
| --- | --- |
| New route and responsive styles | `src/app/employees/page.tsx`, `src/app/employees/employees.css` |
| New employee screens | `src/features/employees/directory.tsx`, `details.tsx`, `forms.tsx`, `dialog-shell.tsx`, `transfers.tsx` |
| New domain model, demo source, services and tests | `src/features/employees/model.ts`, `src/mocks/employees.ts`, `src/services/employees.ts`, `tests/employees.test.ts` |
| Existing search, navigation and financial views | `src/components/layout/search.tsx`, `src/app/[module]/page.tsx`, `src/features/modules/module-view.tsx`, `src/features/dashboard/dashboard.tsx`, `src/mocks/workspace.ts` |
| Excel reader and documentation | `package.json`, `package-lock.json`, `README.md` |

The interface reuses the application shell, theme, table, pagination, badges, field and sheet components, navigation guard and report writers. The page enters over 180 ms, rows highlight over 120 ms, sheets slide in over 255 ms and tab changes take 160 ms. Component edits animate over 180 ms and respect reduced-motion preferences.

### Production employee integration

The demo uses one accountant and in-memory employee, bank and file storage. Reloading resets the workspace. Bank format validation checks the entered format. Ownership verification requires a separate authorized process.

Spring Boot should derive the tenant, operator and permissions from a verified Supabase Auth session. PostgreSQL should enforce per-school ID uniqueness, optimistic concurrency, effective-date uniqueness, finalized-period locks, approval state and immutable salary and audit history. Apply the school’s approved correspondent-approval policy before activating revisions that require approval. The demo assumes the accountant has direct salary configuration authority.

Store encrypted bank instructions behind a separate permission. Store employee files in private Supabase Storage, validate them server-side and authorize every retrieval. Audit exports and sensitive document access. Salary Ledger should generate monthly obligations from eligible employment periods and approved salary versions, then maintain adjustments, actual payments and final settlements through its own financial workflow.

## Salary Ledger

Open `/salary-ledger` from Salary & Expenditure. The demo starts in October 2026, the school's current open financial period. On first load 18 employees are eligible, 16 have a salary configuration and two need setup. The register starts with no generated salaries. A dash marks an unavailable figure. KPI totals use finalized obligations and posted payments.

1. Choose the salary month and select **Generate Salaries**. Preview the scope, missing configurations, existing records and cases needing review. A second run skips existing drafts. A mid-month joining date, employment change or salary revision requires policy review before generation.
2. Open a draft to inspect the effective recurring salary, enter a one-month earning or deduction with a reason, and review the net payable. Confirm finalization for one draft or a selection. Finalization locks the calculation and records gross salary expense, deductions payable and net salary payable as a balanced accrual.
3. Record an actual full or partial cash or bank payment against a finalized balance. The payment date belongs to the open financial day, independently of the salary month. Review the school paying account, employee allocation, amount and bank reference before confirmation. Batch posting validates every allocation before committing any of them. A repeated submission with an identical key and payload recovers the original payment references.
4. The employee drawer contains Breakdown, Payments, Adjustments and Salary Slip. A monthly statement shows earnings, deductions, net pay, cumulative payments and outstanding balance. A payment acknowledgement identifies an individual disbursement. Both offer a school-branded print view and PDF. The register exports PDF and Excel for the chosen scope.
5. File a correction against a specific payment with the proposed amount, reason and supporting explanation. The request appears in correspondent approvals and retains the original payment. Pending requests have no financial effect.

Employee Register, Expenditure Register, Cash & Bank Balances, Daily Closing, Dashboard, Reports and Audit Logs read the shared entries. Cash-basis expenditure screens recognize actual disbursements on the payment date. The settlement journal debits salary payable and credits the selected account. This clears the accrued obligation without booking salary expense twice.

The module reuses the application shell, appearance provider, sortable grid, pagination, sheets, dialogs and report writers. The drawer becomes full screen on phones. The progress indicator, tab underline, adjustment editor and confirmation use short transitions and honor the application's reduced-motion settings.

| Area | New or updated files |
| --- | --- |
| Route and styles | `src/app/salary-ledger/page.tsx`, `src/app/salary-ledger/salary.css` |
| Register, workflow and documents | `src/features/salary/page.tsx`, `detail.tsx`, `forms.tsx`, `payment.tsx`, `documents.tsx` |
| Salary model, service and tests | `src/features/salary/model.ts`, `src/services/salary-ledger.ts`, `tests/salary-ledger.test.ts` |
| Employee records and cash position | `src/features/employees/model.ts`, `src/services/employees.ts`, `src/services/collections.ts` |
| Dashboard, approvals, reports and routing | `src/features/dashboard/dashboard.tsx`, `src/features/modules/module-view.tsx`, `src/app/[module]/page.tsx`, `README.md` |

### Production salary integration

The frontend uses synthetic employee data and an in-memory accounting service. A reload resets the demo. The payment workflow records a disbursement already made outside the app. The demo leaves advance recovery, statutory calculations, proration and correspondent approval decisions to the school's authorized processes.

Spring Boot should derive the school and operator from a verified session and check permissions on each action, lookup, document and export. Store amounts as integer paise. In PostgreSQL, enforce one obligation per employee, school and month, record versions, financial-day locks, unique payment references and tenant-scoped idempotency keys bound to payloads. Commit allocations, balanced journals, audit entries and account movements in one database transaction. Provide a status lookup for interrupted submissions. Preserve historical snapshots and post authorized corrections as linked compensating entries. Generate private documents from authorized server-side records and control access to any stored copies.

## Expenditure Register

Open `/expenditure` to record direct operating expenses. The default period uses the school's October 2026 financial calendar. Cash and bank cards, category bars and the dashboard use settlement dates. The register also includes expenses with a recording date or approval request in the selected period. A supporting bill is the supplier's original file. A voucher is the school's own record.

### Opening register and posting behavior

The two existing October expenses total ₹74,500. The opening register classifies ₹18,500 as cash stationery and ₹56,000 as bank-paid maintenance. These amounts are already included in the opening cash and bank balances. Two existing correspondent requests are proposals. One additional demonstration cheque for ₹14,250 illustrates pending clearance and has no opening cash movement.

- **Record Expense** accepts cash, UPI, bank transfers and cheques. Account choices follow the method. Save an incomplete draft or review the payee, invoice, amount, paying account, reference and bill before confirmation. Demo policy requires bills for Maintenance & Repairs and Insurance. An external payment reported for reconciliation may carry a missing-bill flag. Attach the supplier file later from Documents to clear the flag and add an audit event.
- **Prior authorization** creates a pending request. **Payment reported for review** preserves the reported external payment for reconciliation. Both are visible in Dashboard approvals. Recording a cheque retains its reference and date. A confirmed clearance posts the outflow once. Rejection leaves the balance unchanged.
- Exact payee/invoice and account/transaction matches open a duplicate warning. A similar description, amount and date allows an accountant to identify a genuinely separate expense. Resubmitting the same request returns the same reference. Record versions protect drafts and cheque decisions.
- The detail drawer provides Overview, Documents and Activity. PDF, JPEG and PNG bills up to 5 MB can be selected or dropped, validated, previewed and downloaded during the session. White A4/A5 vouchers support preview, print and direct PDF download. Excel and PDF register exports support the filtered list, selected records or the entire period.
- A correction requests a specific change with a reason, explanation and optional evidence. The request appears in correspondent approvals. Any later approved adjustment requires its own posting. Posted expense amounts and payment history remain available throughout review.
- Category management supports search, creation, renaming and activation. Recorded vouchers retain the original category name. The register groups by stable category IDs. Salary payments have separate links to the Salary Ledger. The vendor preview shows direct expense history. Supplier invoice settlement awaits Vendors & Payables.

### Implementation and integration

| Area | Files |
| --- | --- |
| New route and styles | `src/app/expenditure/page.tsx`, `src/app/expenditure/expenses.css` |
| New expense screens and model | `src/features/expenses/register.tsx`, `form.tsx`, `dialogs.tsx`, `documents.tsx`, `model.ts` |
| New mock data and service | `src/mocks/expense-register.ts`, `src/services/expense-store.ts`, `src/services/expenditures.ts` |
| Shared navigation, search and reporting | `src/app/[module]/page.tsx`, `src/components/layout/search.tsx`, `src/features/dashboard/dashboard.tsx`, `src/features/modules/module-view.tsx`, `src/services/collections.ts` |
| Shared printing, tests and documentation | `src/features/collections/receipt.tsx`, `tests/expenditures.test.ts`, `README.md` |

The module shares the app shell, theme, TanStack grid, pagination, field and dialog components, print frame and report writers. Recharts renders category bars. The page, drawers, tab indicator, method fields and success feedback use short transitions and honor reduced motion.

All expense records and attachments live in memory for one browser session. Reloading resets them. Production integration requires Spring Boot authorization scoped to the school, server-side expense policy, durable idempotency keys and immutable voucher numbers. Commit settlement, corrections, account movements and audit events atomically. Reconcile reported external payments against real evidence. Apply the school's expense and capital account mappings. Store bill files in private storage with authorized retrieval. The frontend performs no bank transfers or approval decisions.

## Vendors & Payables

Open `/vendors` to switch between Supplier Invoices and the Vendor Directory. The school-wide cards use the demo financial day of 31 October 2026. Invoice filters affect the register independently. The opening dataset contains six suppliers, nine posted invoices, one draft and one historical bank payment already reflected in opening balances.

Posting a supplier invoice establishes a liability. A confirmed cash, UPI or bank payment creates one outflow with one or more invoice allocations. A cheque reserves the allocated amounts pending clearance. Vendor statements carry forward the payable balance before the selected dates. Deactivation preserves existing liabilities and supports further settlement. Supplier credit and financial correction requests appear in Dashboard approvals.

The screens reuse the shared table, pagination, account selector conventions, theme, drawers, attachment preview, print frame and Excel/PDF writers. The segmented view switch animates over 180 ms, schedule widths over 300 ms and drawers over 255 ms. Reduced-motion settings apply across the workspace.

| Area | Files |
| --- | --- |
| Route and responsive styles | `src/app/vendors/page.tsx`, `src/app/vendors/vendors.css` |
| Register, drawers, documents and financial calculations | `src/features/payables/page.tsx`, `forms.tsx`, `details.tsx`, `model.ts` |
| Shared supplier records and operations | `src/services/vendor-store.ts`, `src/services/payables.ts` |
| Routing and financial integrations | `src/app/[module]/page.tsx`, `src/features/dashboard/dashboard.tsx`, `src/features/modules/module-view.tsx`, `src/components/layout/search.tsx`, `src/services/collections.ts`, `src/services/expenditures.ts`, `src/features/expenses/form.tsx` |
| Financial regression coverage | `tests/payables.test.ts` |

Records, evidence and payment instructions live in browser memory and reset on reload. Cheque clearance, approval decisions and historical opening migration require future backend workflows. Spring Boot must authorize every read and mutation against the verified school and operator, keep attachments private, protect bank instructions and commit idempotent payment allocations, account movements and audit events atomically. Supplier credits and reversals require authorized postings linked to their source transaction.

## Management communications and independent authorization

Open **Settings → Management Contacts** to edit the Principal or Correspondent profile and request a verified destination change. **Settings → Notifications** contains the recipient matrix, opening and closing previews, and delivery history. **Send to Management** on either report page prepares a delivery for eligible registered recipients. An approved closing uses the frozen financial slip.

The accountant workspace and the independent correspondent preview use separate in-memory fixtures. Each reload resets its records. To run the isolated synthetic contact-change example, use a separate development checkout, install the project dependencies, then run these commands in PowerShell.

```powershell
$env:NEXT_PUBLIC_DEMO_STAFF_ID = 'GW-U002'
$env:NEXT_PUBLIC_MANAGEMENT_REVIEW_REF = 'AC-00001'
$env:NEXT_PUBLIC_MANAGEMENT_REVIEW_FIXTURE = 'principal-change'
npm run dev -- --hostname 127.0.0.1 --port 4322
```

Visit `/authorize/AC-00001` in that preview. Select a decision and enter six sample digits. The demonstration records the independent decision. For a contact change, the separate replacement-verification action activates the new destination. The ordinary accountant session and production build show an unavailable state on the private review route. These public fixture settings contain no authorization secrets.

Spring Boot must validate school, identity, recipient, request version and expiry, enforce challenges and replay protection, and commit financial postings and audit events atomically. A transactional outbox can feed DurableFlow for document preparation, delivery, retries and reconciliation. Production delivery requires verified providers and private, time-limited report access.

### Files for this feature

| Area | Files |
|---|---|
| New management components and adapters in `src/features/management` | `ui.tsx`, `use-management.ts`, `store.ts`, `financial.ts`, `financial-requests.ts`, `request-dialog.tsx`, `approval-info.tsx`, `review.ts`, `authorize.tsx`, `management.css` |
| New route and regression coverage | `src/app/authorize/[requestReference]/page.tsx`, `tests/management.test.ts` |
| Updated workspace components under `src/features` | `settings/page.tsx`, `settings/controls.tsx`, `access/page.tsx`, `access/model.ts`, `access/dialogs.tsx`, `dashboard/dashboard.tsx`, `auth/boundary.tsx` |
| Updated report and finance components under `src/features` | `reports/daily.tsx`, `reports/monthly.tsx`, `reports/document.tsx`, `closing/slip.tsx`, `treasury/forms.tsx`, `salary/forms.tsx`, `ledger/dialogs.tsx`, `expenses/dialogs.tsx`, `expenses/model.ts`, `payables/forms.tsx`, `payables/model.ts` |
| Updated mock services in `src/services` | `staff-access.ts`, `daily-closing.ts`, `treasury.ts`, `treasury-store.ts`, `ledger.ts`, `salary-ledger.ts`, `expense-store.ts`, `vendor-store.ts` |
