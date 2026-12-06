# Feature inventory

Each identifier represents one module capability named in sections 8–29 of the Phase 2 brief. Reports has three subgroups. The 450 rows count feature requirements, not independent tests. Navigation, API readiness, security, accessibility and the financial scenarios have separate assessments. COMPLETE is bounded to the local frontend behavior verified by the cited evidence. A nearby passing suite is insufficient to establish an untested UI action.

[Machine-readable inventory with evidence, priority, proposed service dependency and correction for every feature](feature-inventory.json)

| Status | Count |
|---|---|
| COMPLETE | 246 |
| PARTIAL | 97 |
| UI ONLY | 1 |
| MISSING | 0 |
| BROKEN | 0 |
| BACKEND DEPENDENT | 9 |
| NOT VERIFIED | 97 |

| Module | Verified scope | Missing or broken | Highest priority |
|---|---|---|---|
| Accountant authentication | PARTIAL | 97 | P1 |
| Dashboard | PARTIAL | 97 | P1 |
| Students | PARTIAL | 97 | P1 |
| Fee Structure | PARTIAL | 97 | P0 for live integration |
| Collect Fees | PARTIAL | 97 | P1 |
| Fee Ledger | PARTIAL | 97 | P1 |
| Receipts | PARTIAL | 97 | P1 |
| WhatsApp Logs | PARTIAL | 97 | P1 |
| Employee Register | PARTIAL | 97 | P1 |
| Salary Ledger | PARTIAL | 97 | P1 |
| Expenditure Register | PARTIAL | 97 | P1 |
| Vendors & Payables | PARTIAL | 97 | P1 |
| Cash & Bank Balances | PARTIAL | 97 | P1 |
| Read-only banking | PARTIAL | 97 | P1 |
| Daily Closing | PARTIAL | 97 | P1 |
| Daily Report | PARTIAL | 97 | P1 |
| Monthly / Custom Report | PARTIAL | 97 | P1 |
| Meeting Report Builder | PARTIAL section generation | 0 | P2 |
| Staff & Access | PARTIAL | 97 | P1 |
| Audit Logs | PARTIAL | 97 | P1 |
| Settings | PARTIAL | 97 | P1 |
| Academic Year Transition | PARTIAL | 97 | P1 |
| Management Contacts | PARTIAL | 97 | P1 |
| Correspondent authorization | PARTIAL | 97 | P1 |

## Accountant authentication

Route `/login`. Primary implementation `src/features/auth/forms.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F8.01 | Accountant login page | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.02 | Email and password inputs | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.03 | Password visibility control | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.04 | Form validation | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.05 | Login loading state | NOT VERIFIED | No direct assertion of login loading state in this audit. |
| F8.06 | Authentication failure handling | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.07 | Forgot password | BACKEND DEPENDENT | A real session, password recovery, invitation dispatch and independent MFA require the identity service. |
| F8.08 | Reset password | BACKEND DEPENDENT | A real session, password recovery, invitation dispatch and independent MFA require the identity service. |
| F8.09 | Invitation acceptance | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.10 | Session expiration | PARTIAL | A real session, password recovery, invitation dispatch and independent MFA require the identity service. |
| F8.11 | Logout | NOT VERIFIED | No direct assertion of logout in this audit. |
| F8.12 | Protected routes | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |
| F8.13 | Unauthorized access handling | PARTIAL | A real session, password recovery, invitation dispatch and independent MFA require the identity service. |
| F8.14 | Conditional MFA preparation | COMPLETE | Verified in the synthetic frontend scope. The development adapter models a known accountant, expiry, recovery and invitation state. |

## Dashboard

Route `/dashboard`. Primary implementation `src/features/dashboard/dashboard.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F9.01 | Academic year selection | NOT VERIFIED | No direct assertion of academic year selection in this audit. |
| F9.02 | Financial period selection | COMPLETE | The month selector changes the cutoff and identifies future periods. September, October and November were exercised in Chrome. |
| F9.03 | Total students | PARTIAL | Dashboard summary or treasury link present. Dedicated browser assertion pending. |
| F9.04 | Assigned fees | COMPLETE | The dashboard and class bars show gross assigned paise before concessions and adjustments. |
| F9.05 | Total fee concessions | COMPLETE | The fee breakdown displays approved concessions effective by the cutoff and shows their non-cash impact. |
| F9.06 | Net assigned fees | COMPLETE | Net payable equals gross plus dated adjustments less approved concessions. |
| F9.07 | Collected fees | COMPLETE | The monthly receipts card filters by settled financial date across academic years. The ring uses settled allocations against selected-year obligations. |
| F9.08 | Outstanding fees | COMPLETE | Selected-year outstanding, prior-year arrears and combined outstanding use the same dated projection. |
| F9.09 | Previous-year arrears | COMPLETE | Earlier academic years contribute their dated outstanding once. Arrears are visible in the dashboard breakdown. |
| F9.10 | Overdue fees | COMPLETE | Overdue uses installments due strictly before the school-local cutoff with positive balances, including earlier years. A dated detail view lists the contributing students. |
| F9.11 | Total expenditure | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.12 | Net financial movement | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.13 | Cash balance | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.14 | Bank balance | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.15 | Fee collection percentage | COMPLETE | Collection percentage uses selected-year settled allocations divided by selected-year net payable. An empty denominator displays N/A. |
| F9.16 | Class-wise pending fee chart | COMPLETE | Class outstanding uses the same dated projection as the fee summary and report. |
| F9.17 | Compact assigned versus outstanding fee chart | COMPLETE | The class chart and accessible data links use gross assigned and selected-year outstanding at the reporting cutoff. |
| F9.18 | Pending approvals | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.19 | Unmatched bank transactions | PARTIAL | Dashboard summary or treasury link present. Dedicated browser assertion pending. |
| F9.20 | Reconciliation discrepancies | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.21 | Daily opening and closing status | PARTIAL | The selected month can disagree with the overdue cutoff and the fixed account year. |
| F9.22 | Recent financial activity | PARTIAL | Dashboard summary or treasury link present. Dedicated browser assertion pending. |

## Students

Route `/students`. Primary implementation `src/features/students/directory.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F10.01 | Student directory | PARTIAL | The authenticated route rendered Students. Directory actions require their own behavior checks. |
| F10.02 | Add student | NOT VERIFIED | No direct assertion of add student in this audit. |
| F10.03 | Edit student | NOT VERIFIED | No direct assertion of edit student in this audit. |
| F10.04 | Student profile drawer | NOT VERIFIED | No direct assertion of student profile drawer in this audit. |
| F10.05 | Admission number | NOT VERIFIED | No direct assertion of admission number in this audit. |
| F10.06 | Class and section assignment | NOT VERIFIED | No direct assertion of class and section assignment in this audit. |
| F10.07 | Academic year selection | NOT VERIFIED | No direct assertion of academic year selection in this audit. |
| F10.08 | Enrollment status | NOT VERIFIED | No direct assertion of enrollment status in this audit. |
| F10.09 | Fee summary | COMPLETE | Verified in the synthetic frontend scope. The directory reads and edits the selected academic year. Admission and archived records remain visible. |
| F10.10 | Total paid | COMPLETE | Verified in the synthetic frontend scope. The directory reads and edits the selected academic year. Admission and archived records remain visible. |
| F10.11 | Outstanding fees | COMPLETE | Verified in the synthetic frontend scope. The directory reads and edits the selected academic year. Admission and archived records remain visible. |
| F10.12 | Previous-year arrears | COMPLETE | Year-labeled history and fee breakdown. Finalized graduation data unavailable. |
| F10.13 | Student search | NOT VERIFIED | No direct assertion of student search in this audit. |
| F10.14 | Class filters | NOT VERIFIED | No direct assertion of class filters in this audit. |
| F10.15 | Section filters | NOT VERIFIED | No direct assertion of section filters in this audit. |
| F10.16 | Fee status filters | NOT VERIFIED | No direct assertion of fee status filters in this audit. |
| F10.17 | Pagination | NOT VERIFIED | No direct assertion of pagination in this audit. |
| F10.18 | Student import | PARTIAL | Enrollment is a per-year Student object with Active, Inactive and Transferred states. |
| F10.19 | Student export | NOT VERIFIED | No direct assertion of student export in this audit. |
| F10.20 | Class transfer | PARTIAL | Enrollment is a per-year Student object with Active, Inactive and Transferred states. |
| F10.21 | Student withdrawal | PARTIAL | Enrollment is a per-year Student object with Active, Inactive and Transferred states. |
| F10.22 | Graduation status | PARTIAL | Year-labeled history and fee breakdown. Finalized graduation data unavailable. |
| F10.23 | Historical academic records | PARTIAL | Enrollment is a per-year Student object with Active, Inactive and Transferred states. |

## Fee Structure

Route `/fee-structure`. Primary implementation `src/features/fees/editor.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F11.01 | Academic year-wise fee structures | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.02 | Class-wise fee structures | NOT VERIFIED | No direct assertion of class-wise fee structures in this audit. |
| F11.03 | Fee categories | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.04 | Mandatory fee components | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.05 | Optional fee components | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.06 | Annual fee structures | NOT VERIFIED | No direct assertion of annual fee structures in this audit. |
| F11.07 | Monthly installments | COMPLETE | Chrome validated the mandatory fields, generated twelve calendar installments and opened review. The Node regression verifies the exact total and academic start. |
| F11.08 | Term-wise installments | NOT VERIFIED | No direct assertion of term-wise installments in this audit. |
| F11.09 | Custom installments | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.10 | Due dates | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.11 | Draft fee structures | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.12 | Activation | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.13 | Student-specific assignment | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.14 | Bulk class-wise assignment | PARTIAL | Annual, term and custom schedules exist. Concession details are readable on existing fixtures. |
| F11.15 | Selected student assignment | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.16 | Fixed-amount concessions | COMPLETE | Shared scope and component wizard with synthetic award preview. Sibling relationship checking requires server data. |
| F11.17 | Percentage-based concessions | COMPLETE | Shared scope and component wizard with synthetic award preview. Sibling relationship checking requires server data. |
| F11.18 | Individual concessions | COMPLETE | Shared scope and component wizard with synthetic award preview. Sibling relationship checking requires server data. |
| F11.19 | Group concessions | COMPLETE | Shared scope and component wizard with synthetic award preview. Sibling relationship checking requires server data. |
| F11.20 | Sibling concessions | PARTIAL | Shared scope and component wizard with synthetic award preview. Sibling relationship checking requires server data. |
| F11.21 | Scholarship concessions | COMPLETE | Shared scope and component wizard with synthetic award preview. Sibling relationship checking requires server data. |
| F11.22 | Copy previous-year fee structure | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.23 | Fee structure version history | COMPLETE | Verified in the synthetic frontend scope. Draft and active versions carry immutable assignment schedules. Edits preserve existing obligations. |
| F11.24 | Fee structure archiving | PARTIAL | Annual, term and custom schedules exist. Concession details are readable on existing fixtures. |
| F11.25 | Approved fee structure revision | PARTIAL | Direct revision activation is blocked. One request is bound to its parent and exact proposal. The shared service verifies independent decision, expiry and application before assignment. The browser reviewer uses an isolated matching fixture. Live cross-session handoff requires the backend. |

## Collect Fees

Route `/collect-fees`. Primary implementation `src/features/collections/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F12.01 | Student lookup | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.02 | Student selection | NOT VERIFIED | No direct assertion of student selection in this audit. |
| F12.03 | Current academic year fees | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.04 | Previous-year outstanding fees | COMPLETE | Year-separated development balance readout in collection. |
| F12.05 | Installment selection | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.06 | Full payment | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.07 | Partial payment | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.08 | Oldest eligible obligation allocation | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.09 | Custom allocation where supported | PARTIAL | The available obligations belong to the student selected in one year. |
| F12.10 | Payment amount validation | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.11 | Cash payment | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.12 | UPI payment | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.13 | Bank transfer | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.14 | Cheque payment | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.15 | Receiving account selection | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.16 | Transaction reference | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.17 | Payment review | NOT VERIFIED | No direct assertion of payment review in this audit. |
| F12.18 | Payment confirmation | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.19 | Duplicate submission prevention | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.20 | Receipt preview | NOT VERIFIED | No direct assertion of receipt preview in this audit. |
| F12.21 | Receipt generation status | NOT VERIFIED | No direct assertion of receipt generation status in this audit. |
| F12.22 | Payment success state | NOT VERIFIED | No direct assertion of payment success state in this audit. |
| F12.23 | Payment failure state | NOT VERIFIED | No direct assertion of payment failure state in this audit. |
| F12.24 | Stale balance handling | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.25 | Financial day restrictions | COMPLETE | Verified in the synthetic frontend scope. recordPayment validates the financial day, reference, receiving account and installment allocation before recording. |
| F12.26 | Correction request handling | PARTIAL | The available obligations belong to the student selected in one year. |

## Fee Ledger

Route `/fee-ledger`. Primary implementation `src/features/ledger/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F13.01 | Student-wise ledger | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.02 | Transaction-wise ledger | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.03 | Fee assignments | NOT VERIFIED | No direct assertion of fee assignments in this audit. |
| F13.04 | Fee collections | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.05 | Concessions | PARTIAL | A correction request captures intent. Execution and cross-year balances require further work. |
| F13.06 | Refunds | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.07 | Reversals | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.08 | Current-year obligations | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.09 | Previous-year arrears | COMPLETE | Year-separated development balance readout in student ledger. |
| F13.10 | Installment status | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.11 | Overdue amounts | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.12 | Running outstanding balance | NOT VERIFIED | No direct assertion of running outstanding balance in this audit. |
| F13.13 | Financial transaction details | NOT VERIFIED | No direct assertion of financial transaction details in this audit. |
| F13.14 | Correction request interface | PARTIAL | The mock service has lifecycle coverage. The corresponding end-to-end screen action was not asserted in this pass. |
| F13.15 | Date range filtering | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.16 | Academic year filtering | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |
| F13.17 | Class filtering | NOT VERIFIED | No direct assertion of class filtering in this audit. |
| F13.18 | Student statement export | PARTIAL | A correction request captures intent. Execution and cross-year balances require further work. |
| F13.19 | PDF and Excel export preparation | PARTIAL | A correction request captures intent. Execution and cross-year balances require further work. |
| F13.20 | Historical financial activity | COMPLETE | Verified in the synthetic frontend scope. The register and statements derive amounts from payments, concessions and historical corrections. |

## Receipts

Route `/receipts`. Primary implementation `src/features/receipts/register.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F14.01 | Receipt register | PARTIAL | The authenticated route rendered Receipts. Directory actions require their own behavior checks. |
| F14.02 | Unique receipt reference display | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |
| F14.03 | Receipt search | NOT VERIFIED | No direct assertion of receipt search in this audit. |
| F14.04 | Date filters | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |
| F14.05 | Payment method filters | NOT VERIFIED | No direct assertion of payment method filters in this audit. |
| F14.06 | Receipt status filters | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |
| F14.07 | Receipt details drawer | NOT VERIFIED | No direct assertion of receipt details drawer in this audit. |
| F14.08 | Receipt preview | NOT VERIFIED | No direct assertion of receipt preview in this audit. |
| F14.09 | Download | NOT VERIFIED | No direct assertion of download in this audit. |
| F14.10 | Print | NOT VERIFIED | No direct assertion of print in this audit. |
| F14.11 | PDF generation status | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |
| F14.12 | PDF retry | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |
| F14.13 | WhatsApp delivery status | PARTIAL | Production document storage, access checks and provider confirmation require backend services. |
| F14.14 | Resend WhatsApp interface | PARTIAL | The mock service has lifecycle coverage. The corresponding end-to-end screen action was not asserted in this pass. |
| F14.15 | Delivery history | PARTIAL | Production document storage, access checks and provider confirmation require backend services. |
| F14.16 | Refund and reversal indicators | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |
| F14.17 | Original receipt preservation | COMPLETE | Verified in the synthetic frontend scope. The document service retains the original receipt and coalesces regeneration and delivery retries. |

## WhatsApp Logs

Route `/whatsapp-logs`. Primary implementation `src/features/messaging/register.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F15.01 | Notification history | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.02 | Recipient masking | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.03 | Message type | NOT VERIFIED | No direct assertion of message type in this audit. |
| F15.04 | Receipt reference | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.05 | Request timestamp | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.06 | Delivery timestamp | PARTIAL | Production delivery and read timestamps require confirmed provider events. |
| F15.07 | Queued state | PARTIAL | Production delivery and read timestamps require confirmed provider events. |
| F15.08 | Processing state | PARTIAL | Production delivery and read timestamps require confirmed provider events. |
| F15.09 | Sent state | PARTIAL | Production delivery and read timestamps require confirmed provider events. |
| F15.10 | Delivered state | PARTIAL | Production delivery and read timestamps require confirmed provider events. |
| F15.11 | Failed state | PARTIAL | Production delivery and read timestamps require confirmed provider events. |
| F15.12 | Read state only when confirmed | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.13 | Failure reason | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.14 | Retry interface | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.15 | Resend interface | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.16 | Delivery attempts | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.17 | Search and filters | COMPLETE | Verified in the synthetic frontend scope. The local message journal models attempts, delivery state, recipient masking and consent. |
| F15.18 | Connection information | PARTIAL | Production delivery and read timestamps require confirmed provider events. |

## Employee Register

Route `/employees`. Primary implementation `src/features/employees/directory.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F16.01 | Employee directory | PARTIAL | The authenticated route rendered Employee Register. Directory actions require their own behavior checks. |
| F16.02 | Add employee | NOT VERIFIED | No direct assertion of add employee in this audit. |
| F16.03 | Edit employee | NOT VERIFIED | No direct assertion of edit employee in this audit. |
| F16.04 | Employee identity | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.05 | Teaching and non-teaching categories | NOT VERIFIED | No direct assertion of teaching and non-teaching categories in this audit. |
| F16.06 | Department | NOT VERIFIED | No direct assertion of department in this audit. |
| F16.07 | Designation | NOT VERIFIED | No direct assertion of designation in this audit. |
| F16.08 | Salary configuration | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.09 | Effective-dated salary revision | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.10 | Employee profile | NOT VERIFIED | No direct assertion of employee profile in this audit. |
| F16.11 | Payment history | NOT VERIFIED | No direct assertion of payment history in this audit. |
| F16.12 | Document references | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.13 | Employee search | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.14 | Filters | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.15 | Employee status | COMPLETE | Verified in the synthetic frontend scope. Employee records carry effective salary configuration and masked bank information. |
| F16.16 | Employee import and export | PARTIAL | The fixture is school-scoped in memory. Durable identity, file custody and concurrent edits need APIs. |
| F16.17 | Employee deactivation | PARTIAL | The fixture is school-scoped in memory. Durable identity, file custody and concurrent edits need APIs. |

## Salary Ledger

Route `/salary-ledger`. Primary implementation `src/features/salary/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F17.01 | Payroll month selection | NOT VERIFIED | No direct assertion of payroll month selection in this audit. |
| F17.02 | Salary generation | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.03 | Salary generation preview | NOT VERIFIED | No direct assertion of salary generation preview in this audit. |
| F17.04 | Gross salary | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.05 | Allowances | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.06 | Approved deductions | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.07 | Net salary | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.08 | Paid salary | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.09 | Pending salary | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.10 | Full salary payment | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.11 | Partial salary payment | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.12 | Previous-month pending salary | PARTIAL | Correction approval and application require distinct outcomes. Historical and grouped jobs need integration. |
| F17.13 | Payment account selection | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.14 | Salary payment history | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.15 | Salary adjustments | COMPLETE | Verified in the synthetic frontend scope. Generation, finalization, payment and pending corrections use different commands. |
| F17.16 | Salary slip | PARTIAL | Correction approval and application require distinct outcomes. Historical and grouped jobs need integration. |
| F17.17 | Correction requests | PARTIAL | The mock service has lifecycle coverage. The corresponding end-to-end screen action was not asserted in this pass. |
| F17.18 | Outstanding salary summary | NOT VERIFIED | No direct assertion of outstanding salary summary in this audit. |
| F17.19 | Export functionality | PARTIAL | Correction approval and application require distinct outcomes. Historical and grouped jobs need integration. |

## Expenditure Register

Route `/expenditure`. Primary implementation `src/features/expenses/register.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F18.01 | Expenditure directory | PARTIAL | The authenticated route rendered Expenditure Register. Directory actions require their own behavior checks. |
| F18.02 | Record expenditure | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.03 | Expenditure categories | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.04 | Expense date | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.05 | Description | NOT VERIFIED | No direct assertion of description in this audit. |
| F18.06 | Payee | NOT VERIFIED | No direct assertion of payee in this audit. |
| F18.07 | Payment amount | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.08 | Payment method | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.09 | Cash or bank account selection | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.10 | Supporting invoice or bill | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.11 | Expenditure voucher | NOT VERIFIED | No direct assertion of expenditure voucher in this audit. |
| F18.12 | Expenditure details | NOT VERIFIED | No direct assertion of expenditure details in this audit. |
| F18.13 | Approval status | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.14 | Correction request | PARTIAL | The mock service has lifecycle coverage. The corresponding end-to-end screen action was not asserted in this pass. |
| F18.15 | Reversal status | PARTIAL | Mock vouchers, file references and approvals need durable operation identities. |
| F18.16 | Category summary | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.17 | Daily and monthly filtering | COMPLETE | Verified in the synthetic frontend scope. Direct expenditure records model settlement, document evidence, corrections and reporting. |
| F18.18 | Export functionality | PARTIAL | Mock vouchers, file references and approvals need durable operation identities. |

## Vendors & Payables

Route `/vendors`. Primary implementation `src/features/payables/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F19.01 | Vendor directory | PARTIAL | The authenticated route rendered Vendors & Payables. Directory actions require their own behavior checks. |
| F19.02 | Add vendor | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.03 | Vendor profile | NOT VERIFIED | No direct assertion of vendor profile in this audit. |
| F19.04 | Supplier invoice creation | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.05 | Invoice due date | NOT VERIFIED | No direct assertion of invoice due date in this audit. |
| F19.06 | Invoice amount | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.07 | Paid amount | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.08 | Outstanding amount | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.09 | Overdue liability | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.10 | Full payment | NOT VERIFIED | No direct assertion of full payment in this audit. |
| F19.11 | Partial payment | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.12 | Multiple invoice allocation | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.13 | Vendor credit note | PARTIAL | Credit-note requests exist. The production execution and separate refund workflow need contracts. |
| F19.14 | Vendor refund | PARTIAL | Invoice-year and original-account validation, replay protection, footer access, preview and pending approval verified. Actual vendor refund application requires the backend. |
| F19.15 | Payment history | NOT VERIFIED | No direct assertion of payment history in this audit. |
| F19.16 | Vendor ledger | COMPLETE | Verified in the synthetic frontend scope. Invoice posting establishes liability. Allocated settlement changes account balances. |
| F19.17 | Vendor deactivation | NOT VERIFIED | No direct assertion of vendor deactivation in this audit. |
| F19.18 | Export functionality | NOT VERIFIED | No direct assertion of export functionality in this audit. |

## Cash & Bank Balances

Route `/cash-bank`. Primary implementation `src/features/treasury/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F20.01 | Total cash balance | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.02 | Total bank balance | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.03 | Combined account balance | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.04 | Multiple cash accounts | PARTIAL | Historical coverage starts at a fixed archive cutoff. Opening on a new account is an approval request. |
| F20.05 | Multiple bank accounts | NOT VERIFIED | No direct assertion of multiple bank accounts in this audit. |
| F20.06 | Account details | NOT VERIFIED | No direct assertion of account details in this audit. |
| F20.07 | Opening balance | PARTIAL | Historical coverage starts at a fixed archive cutoff. Opening on a new account is an approval request. |
| F20.08 | Expected closing balance | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.09 | Actual observed balance | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.10 | Reconciliation difference | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.11 | Account transaction history | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.12 | Cash-to-bank transfer | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.13 | Bank-to-cash transfer | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.14 | Bank-to-bank transfer | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.15 | Transfer review | NOT VERIFIED | No direct assertion of transfer review in this audit. |
| F20.16 | Other income recording | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.17 | Cash verification | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.18 | Bank verification | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.19 | Correction request | PARTIAL | The mock service has lifecycle coverage. The corresponding end-to-end screen action was not asserted in this pass. |
| F20.20 | Historical balances | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.21 | Financial day status | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |
| F20.22 | Account management | COMPLETE | Verified in the synthetic frontend scope. The book separates internal transfers, external flows and observed account balances. |

## Read-only banking

Route `/cash-bank`. Primary implementation `src/features/treasury/verify.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F21.01 | Connect Bank Account | BACKEND DEPENDENT | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.02 | Bank connection details | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.03 | Multiple linked school accounts | PARTIAL | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.04 | Consent status | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.05 | Connection status | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.06 | Bank-reported balance | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.07 | Software ledger balance | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.08 | Last synchronization timestamp | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.09 | Sync Now | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.10 | Imported bank transactions | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.11 | Matched transactions | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.12 | Unmatched transactions | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.13 | Manual reconciliation | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.14 | Bank transaction details | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.15 | Synchronization failure | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.16 | Stale balance indication | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.17 | Consent expiry | COMPLETE | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |
| F21.18 | Disconnect Bank Account | BACKEND DEPENDENT | Read-only fixture and versioned statement review. One populated feed, one preparation fixture. Provider operations unavailable. |

## Daily Closing

Route `/daily-closing`. Primary implementation `src/features/closing/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F22.01 | Day opening | PARTIAL | Live independent opening, closing, locking and recovery need an authoritative server. |
| F22.02 | Previous approved closing balance | PARTIAL | Live independent opening, closing, locking and recovery need an authoritative server. |
| F22.03 | Expected opening balances | PARTIAL | Live independent opening, closing, locking and recovery need an authoritative server. |
| F22.04 | Actual opening balances | PARTIAL | Live independent opening, closing, locking and recovery need an authoritative server. |
| F22.05 | Opening verification | PARTIAL | Live independent opening, closing, locking and recovery need an authoritative server. |
| F22.06 | Opening authorization | PARTIAL | Live independent opening, closing, locking and recovery need an authoritative server. |
| F22.07 | Daily receipts | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.08 | Daily payments | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.09 | Internal transfers | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.10 | Expected closing balances | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.11 | Actual cash verification | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.12 | Actual bank verification | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.13 | Reconciliation differences | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.14 | Daily review | NOT VERIFIED | No direct assertion of daily review in this audit. |
| F22.15 | Closing approval request | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.16 | Pending approval state | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.17 | Approved state | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.18 | Financial day lock | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.19 | Finalized daily financial slip | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.20 | Closing history | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.21 | Reopening request | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |
| F22.22 | Historical closing versions | COMPLETE | Verified in the synthetic frontend scope. The closing service freezes an approved version and gates ordinary postings. |

## Daily Report

Route `/reports/daily`. Primary implementation `src/features/reports/daily.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F23.01 | Opening balance | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.02 | Fee collections | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.03 | Other income | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.04 | Salary payments | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.05 | Vendor payments | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.06 | Direct expenditure | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.07 | Internal transfers | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.08 | Expected closing balance | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.09 | Actual closing balance | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.10 | Reconciliation differences | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.11 | Financial day status | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.12 | Approval status | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.13 | Daily financial slip | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.14 | Transaction drill-down | NOT VERIFIED | No direct assertion of transaction drill-down in this audit. |
| F23.15 | Print | NOT VERIFIED | No direct assertion of print in this audit. |
| F23.16 | PDF export | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.17 | Excel export | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |

## Monthly / Custom Report

Route `/reports/monthly`. Primary implementation `src/features/reports/monthly.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F23.18 | Month selector | NOT VERIFIED | No direct assertion of month selector in this audit. |
| F23.19 | Custom date range | NOT VERIFIED | No direct assertion of custom date range in this audit. |
| F23.20 | Financial year | NOT VERIFIED | No direct assertion of financial year in this audit. |
| F23.21 | Academic year filtering where appropriate | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.22 | Total receipts | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.23 | Total payments | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.24 | Net financial movement | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.25 | Opening and closing balances | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.26 | Fee summaries | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.27 | Class-wise outstanding fees | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.28 | Salary summaries | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.29 | Expenditure categories | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.30 | Vendor outstanding | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.31 | Cash and bank statements | COMPLETE | Verified in the synthetic frontend scope. Daily and period reports derive financial lines and use captured versions for approved daily slips. |
| F23.32 | Financial comparison | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |
| F23.33 | Report export | PARTIAL | Document preview, print, exports and meeting selections each need independent output checks. |

## Meeting Report Builder

Route `/reports/monthly`. Primary implementation `src/features/reports/schedules.ts`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F23.34 | Executive summary | COMPLETE | The report test generates a board document with selected executive summary and checks its section contents. |
| F23.35 | Fee collection | NOT VERIFIED | No direct assertion of fee collection in this audit. |
| F23.36 | Outstanding student fees | NOT VERIFIED | No direct assertion of outstanding student fees in this audit. |
| F23.37 | Class-wise fee analysis | NOT VERIFIED | No direct assertion of class-wise fee analysis in this audit. |
| F23.38 | Salary summary | NOT VERIFIED | No direct assertion of salary summary in this audit. |
| F23.39 | Expenditure summary | NOT VERIFIED | No direct assertion of expenditure summary in this audit. |
| F23.40 | Vendor liabilities | NOT VERIFIED | No direct assertion of vendor liabilities in this audit. |
| F23.41 | Cash and bank balances | NOT VERIFIED | No direct assertion of cash and bank balances in this audit. |
| F23.42 | Reconciliation status | NOT VERIFIED | No direct assertion of reconciliation status in this audit. |
| F23.43 | Pending approvals | NOT VERIFIED | No direct assertion of pending approvals in this audit. |
| F23.44 | Financial observations | COMPLETE | The report test generates a board document with selected accountant remarks and checks its section contents. |

## Staff & Access

Route `/staff-access`. Primary implementation `src/features/access/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F24.01 | Staff directory | PARTIAL | The authenticated route rendered Staff & Access. Directory actions require their own behavior checks. |
| F24.02 | Invitation-only onboarding | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.03 | Role display | NOT VERIFIED | No direct assertion of role display in this audit. |
| F24.04 | Permissions | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.05 | Access status | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.06 | Account suspension | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.07 | Account restoration | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.08 | Password recovery request | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.09 | MFA status | PARTIAL | Production identity, invitation delivery and session revocation depend on server enforcement. |
| F24.10 | Session management | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |
| F24.11 | Audit history | PARTIAL | Production identity, invitation delivery and session revocation depend on server enforcement. |
| F24.12 | Protected permission change interfaces | COMPLETE | Verified in the synthetic frontend scope. Membership records, grants, role changes and mock sessions use school-aware commands. |

## Audit Logs

Route `/audit-logs`. Primary implementation `src/features/audit/register.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F25.01 | Financial audit events | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.02 | Security audit events | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.03 | Approval events | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.04 | Configuration changes | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.05 | Academic year transition events | PARTIAL | Local request or review audit event. Durable lifecycle and filter verification pending. |
| F25.06 | Bank reconciliation events | PARTIAL | Local request or review audit event. Durable lifecycle and filter verification pending. |
| F25.07 | Actor information | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.08 | Event timestamp | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.09 | Financial effective date | PARTIAL | Bank-feed matching and promotion runs lack source events. Persistence requires a backend. |
| F25.10 | Before and after changes | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.11 | Related transaction references | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.12 | Search | NOT VERIFIED | No direct assertion of search in this audit. |
| F25.13 | Filters | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |
| F25.14 | Pagination | NOT VERIFIED | No direct assertion of pagination in this audit. |
| F25.15 | Audit detail drawer | NOT VERIFIED | No direct assertion of audit detail drawer in this audit. |
| F25.16 | Authorized export preparation | COMPLETE | Verified in the synthetic frontend scope. An append-only mock store records actor, time, reference, changes and approval information. |

## Settings

Route `/settings`. Primary implementation `src/features/settings/page.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F26.01 | School Profile | NOT VERIFIED | The section exists in Settings. Its full edit/save/error sequence lacks a passing end-to-end assertion in this audit. |
| F26.02 | Academic Configuration | PARTIAL | Some changes affect shared mock configuration. Durable historical branding and policies depend on snapshots. |
| F26.03 | Financial Configuration | NOT VERIFIED | No direct assertion of financial configuration in this audit. |
| F26.04 | Cash & Bank Accounts | NOT VERIFIED | No direct assertion of cash & bank accounts in this audit. |
| F26.05 | Receipts & Documents | NOT VERIFIED | No direct assertion of receipts & documents in this audit. |
| F26.06 | Notifications | NOT VERIFIED | The section exists in Settings. Its full edit/save/error sequence lacks a passing end-to-end assertion in this audit. |
| F26.07 | Management Contacts | NOT VERIFIED | The section exists in Settings. Its full edit/save/error sequence lacks a passing end-to-end assertion in this audit. |
| F26.08 | Approval Policies | PARTIAL | Some changes affect shared mock configuration. Durable historical branding and policies depend on snapshots. |
| F26.09 | My Preferences | NOT VERIFIED | No direct assertion of my preferences in this audit. |
| F26.10 | School branding | NOT VERIFIED | No direct assertion of school branding in this audit. |
| F26.11 | Academic year creation | NOT VERIFIED | No direct assertion of academic year creation in this audit. |
| F26.12 | Class and section configuration | NOT VERIFIED | No direct assertion of class and section configuration in this audit. |
| F26.13 | Financial year configuration | NOT VERIFIED | No direct assertion of financial year configuration in this audit. |
| F26.14 | Fee categories | NOT VERIFIED | No direct assertion of fee categories in this audit. |
| F26.15 | Expense categories | NOT VERIFIED | No direct assertion of expense categories in this audit. |
| F26.16 | Income categories | NOT VERIFIED | No direct assertion of income categories in this audit. |
| F26.17 | Payment methods | NOT VERIFIED | No direct assertion of payment methods in this audit. |
| F26.18 | Receipt configuration | NOT VERIFIED | No direct assertion of receipt configuration in this audit. |
| F26.19 | Management communication preferences | COMPLETE | Verified in the synthetic frontend scope. Settings contains nine internal sections and uses versioned commands for protected changes. |
| F26.20 | Protected configuration changes | COMPLETE | Verified in the synthetic frontend scope. Settings contains nine internal sections and uses versioned commands for protected changes. |
| F26.21 | Unsaved change handling | NOT VERIFIED | No direct assertion of unsaved change handling in this audit. |
| F26.22 | Save and discard behavior | NOT VERIFIED | No direct assertion of save and discard behavior in this audit. |
| F26.23 | Historical configuration preservation | PARTIAL | Some changes affect shared mock configuration. Durable historical branding and policies depend on snapshots. |
| F26.24 | Global appearance settings | NOT VERIFIED | No direct assertion of global appearance settings in this audit. |

## Academic Year Transition

Route `/settings?section=academic`. Primary implementation `src/features/settings/directories.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F27.01 | Current academic year | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.02 | Next academic year | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.03 | Configurable next-class mapping | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.04 | Eligible student count | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.05 | Promotion preview | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.06 | Student-specific exceptions | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.07 | Repeat-year students | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.08 | Graduating students | COMPLETE | A shared selector gives graduation mappings the same outcome in exception review and preview. Explicit repeat overrides are preserved. |
| F27.09 | Withdrawn students | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.10 | Non-continuing students | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.11 | Section allocation | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.12 | Previous-year pending fee visibility | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.13 | Optional assignment of approved new-year fee structures | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.14 | Independent authorization where required | BACKEND DEPENDENT | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.15 | Transition progress | PARTIAL | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.16 | Partial failure reporting | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.17 | Retry status | BACKEND DEPENDENT | Development wizard and historical status examples. Independent execution, progress and resume require job service. |
| F27.18 | Transition history | COMPLETE | Development wizard and historical status examples. Independent execution, progress and resume require job service. |

## Management Contacts

Route `/settings?section=management-contacts`. Primary implementation `src/features/management/ui.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F28.01 | Name | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.02 | Designation | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.03 | Mobile number | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.04 | Email address | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.05 | WhatsApp number where applicable | PARTIAL | Queued delivery is simulated. Real dispatch, recipient verification and private report access need providers. |
| F28.06 | Verification status | UI ONLY | Verify Contact displays stored status and describes the future provider. It performs no live mobile or email verification. Independent replacement verification has a separate demo path. |
| F28.07 | Active status | PARTIAL | Queued delivery is simulated. Real dispatch, recipient verification and private report access need providers. |
| F28.08 | Last updated timestamp | PARTIAL | Queued delivery is simulated. Real dispatch, recipient verification and private report access need providers. |
| F28.09 | Day opening notifications | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.10 | Day closing notifications | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.11 | Daily report delivery | BACKEND DEPENDENT | Sharing prepares a local document or availability event. No live delivery or time-limited retrieval was exercised. |
| F28.12 | Monthly report delivery | BACKEND DEPENDENT | Sharing prepares a local document or availability event. No live delivery or time-limited retrieval was exercised. |
| F28.13 | Management report sharing | PARTIAL | Sharing can queue a synthetic report for configured recipients. This run of the browser workflow stopped at the preceding retry dialog. Service checks verify queue snapshots. |
| F28.14 | Important discrepancy alerts | PARTIAL | Queued delivery is simulated. Real dispatch, recipient verification and private report access need providers. |
| F28.15 | Notification preferences | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.16 | Protected contact replacement | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.17 | Notification history | COMPLETE | Verified in the synthetic frontend scope. Verified destinations, a preference matrix, notifications and report sharing use shared mock records. |
| F28.18 | Delivery status | PARTIAL | The queue records local attempts. Delivery confirmation needs authenticated provider events. |

## Correspondent authorization

Route `/authorize/[requestReference]`. Primary implementation `src/features/management/authorize.tsx`. Regional checks and corrections are recorded per ID in the JSON inventory.

| Feature ID | Expected behavior | Status | Observed behavior |
|---|---|---|---|
| F29.01 | Secure request-specific access | BACKEND DEPENDENT | An invalid reference rendered Request unavailable. Valid synthetic reviews require an isolated development identity. Live expiring grants require server validation. |
| F29.02 | Mobile-friendly interface | PARTIAL | The earlier isolated correspondent browser test exercised the positive mobile decision screen. This audit sampled the invalid grant at six widths. |
| F29.03 | Request details | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.04 | Original values | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.05 | Proposed values | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.06 | Financial impact | PARTIAL | Server validation, attempt limits, OTP delivery and durable application need independent authority. |
| F29.07 | Reason | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.08 | Supporting evidence references | PARTIAL | Server validation, attempt limits, OTP delivery and durable application need independent authority. |
| F29.09 | Approve | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.10 | Reject | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.11 | OTP verification interface | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.12 | Expiry display | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.13 | Resend state | PARTIAL | Server validation, attempt limits, OTP delivery and durable application need independent authority. |
| F29.14 | Attempt limit feedback | PARTIAL | Server validation, attempt limits, OTP delivery and durable application need independent authority. |
| F29.15 | Already completed state | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.16 | Invalid request state | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.17 | Superseded request state | PARTIAL | Server validation, attempt limits, OTP delivery and durable application need independent authority. |
| F29.18 | Verification success | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
| F29.19 | Verification failure | COMPLETE | Verified in the synthetic frontend scope. The isolated development fixture binds one request to the correspondent decision and a sample challenge. |
