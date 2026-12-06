# Phase 4 feature review

196 open baseline items reviewed. A = implementation defect, B = missing interaction, C = backend operation, D = evidence gap, E = policy decision. Each row records its primary next action. The two corrected code defects are described in the stability report.

| Feature | Capability | Primary action | Follow-up |
|---|---|---|---|
| F8.05 | Login loading state | D | Exercise the named control through its normal entry point. |
| F8.10 | Session expiration | D | Exercise invalid, expired and signed-out cases on a staging tenant. |
| F8.11 | Logout | D | Exercise the named control through its normal entry point. |
| F8.13 | Unauthorized access handling | D | Exercise invalid, expired and signed-out cases on a staging tenant. |
| F9.01 | Academic year selection | D | Exercise the named control through its normal entry point. |
| F9.03 | Total students | D | Verify against the proposed contracts and independent QA scenarios. |
| F9.11 | Total expenditure | D | Use one as-of summary and specify which values remain current across periods. |
| F9.12 | Net financial movement | D | Use one as-of summary and specify which values remain current across periods. |
| F9.13 | Cash balance | C | School and period financial summary |
| F9.14 | Bank balance | C | School and period financial summary |
| F9.18 | Pending approvals | C | School and period financial summary |
| F9.19 | Unmatched bank transactions | D | Verify against the proposed contracts and independent QA scenarios. |
| F9.20 | Reconciliation discrepancies | D | Use one as-of summary and specify which values remain current across periods. |
| F9.21 | Daily opening and closing status | C | School and period financial summary |
| F9.22 | Recent financial activity | D | Verify against the proposed contracts and independent QA scenarios. |
| F10.01 | Student directory | D | Introduce persistent person identity, dated enrollment, exit events and an arrears view. |
| F10.02 | Add student | D | Exercise the named control through its normal entry point. |
| F10.03 | Edit student | D | Exercise the named control through its normal entry point. |
| F10.04 | Student profile drawer | D | Exercise the named control through its normal entry point. |
| F10.05 | Admission number | D | Exercise the named control through its normal entry point. |
| F10.06 | Class and section assignment | D | Exercise the named control through its normal entry point. |
| F10.07 | Academic year selection | D | Exercise the named control through its normal entry point. |
| F10.08 | Enrollment status | D | Exercise the named control through its normal entry point. |
| F10.13 | Student search | D | Exercise the named control through its normal entry point. |
| F10.14 | Class filters | D | Exercise the named control through its normal entry point. |
| F10.15 | Section filters | D | Exercise the named control through its normal entry point. |
| F10.16 | Fee status filters | D | Exercise the named control through its normal entry point. |
| F10.17 | Pagination | D | Exercise the named control through its normal entry point. |
| F10.18 | Student import | B | Introduce persistent person identity, dated enrollment, exit events and an arrears view. |
| F10.19 | Student export | D | Exercise the named control through its normal entry point. |
| F10.20 | Class transfer | D | Introduce persistent person identity, dated enrollment, exit events and an arrears view. |
| F10.21 | Student withdrawal | D | Introduce persistent person identity, dated enrollment, exit events and an arrears view. |
| F10.22 | Graduation status | C | Student identity and annual enrollment |
| F10.23 | Historical academic records | C | Student identity and annual enrollment |
| F11.02 | Class-wise fee structures | D | Exercise the named control through its normal entry point. |
| F11.06 | Annual fee structures | D | Exercise the named control through its normal entry point. |
| F11.07 | Monthly installments | D | New adapter regression passes. Verify the full form in Chrome. |
| F11.08 | Term-wise installments | D | Exercise the named control through its normal entry point. |
| F11.14 | Bulk class-wise assignment | D | Add authorized concession and revision commands with a preview of affected obligations. |
| F11.20 | Sibling concessions | E | Confirm policy with the school and backend owner. |
| F11.24 | Fee structure archiving | D | Add authorized concession and revision commands with a preview of affected obligations. |
| F11.25 | Approved fee structure revision | D | Implement the server-enforced authorization and cross-session contract. |
| F12.02 | Student selection | D | Exercise the named control through its normal entry point. |
| F12.09 | Custom allocation where supported | E | Confirm policy with the school and backend owner. |
| F12.17 | Payment review | D | Exercise the named control through its normal entry point. |
| F12.20 | Receipt preview | D | Exercise the named control through its normal entry point. |
| F12.21 | Receipt generation status | D | Exercise the named control through its normal entry point. |
| F12.22 | Payment success state | D | Exercise the named control through its normal entry point. |
| F12.23 | Payment failure state | D | Exercise the named control through its normal entry point. |
| F12.26 | Correction request handling | C | Settlement, allocation, idempotency and receipt |
| F13.03 | Fee assignments | D | Exercise the named control through its normal entry point. |
| F13.05 | Concessions | D | Compare receipt, statement and account references after every correction decision. |
| F13.12 | Running outstanding balance | D | Exercise the named control through its normal entry point. |
| F13.13 | Financial transaction details | D | Exercise the named control through its normal entry point. |
| F13.14 | Correction request interface | C | Student obligations, transactions, statement and corrections |
| F13.17 | Class filtering | D | Exercise the named control through its normal entry point. |
| F13.18 | Student statement export | B | Compare receipt, statement and account references after every correction decision. |
| F13.19 | PDF and Excel export preparation | B | Compare receipt, statement and account references after every correction decision. |
| F14.01 | Receipt register | D | Keep the verified invariant in API contract tests. |
| F14.03 | Receipt search | D | Exercise the named control through its normal entry point. |
| F14.05 | Payment method filters | D | Exercise the named control through its normal entry point. |
| F14.07 | Receipt details drawer | D | Exercise the named control through its normal entry point. |
| F14.08 | Receipt preview | D | Exercise the named control through its normal entry point. |
| F14.09 | Download | D | Exercise the named control through its normal entry point. |
| F14.10 | Print | D | Exercise the named control through its normal entry point. |
| F14.13 | WhatsApp delivery status | C | Immutable original, document jobs and authorized export |
| F14.14 | Resend WhatsApp interface | C | Immutable original, document jobs and authorized export |
| F14.15 | Delivery history | C | Immutable original, document jobs and authorized export |
| F15.03 | Message type | D | Exercise the named control through its normal entry point. |
| F15.06 | Delivery timestamp | C | Delivery events, consent, retry and reconciliation |
| F15.07 | Queued state | C | Delivery events, consent, retry and reconciliation |
| F15.08 | Processing state | D | Connect reconciled provider events and test delayed, duplicate and out-of-order callbacks. |
| F15.09 | Sent state | D | Connect reconciled provider events and test delayed, duplicate and out-of-order callbacks. |
| F15.10 | Delivered state | D | Connect reconciled provider events and test delayed, duplicate and out-of-order callbacks. |
| F15.11 | Failed state | D | Connect reconciled provider events and test delayed, duplicate and out-of-order callbacks. |
| F15.18 | Connection information | D | Connect reconciled provider events and test delayed, duplicate and out-of-order callbacks. |
| F16.01 | Employee directory | D | Retest effective dates, inactivity, import rejection and document access across tenants. |
| F16.02 | Add employee | D | Exercise the named control through its normal entry point. |
| F16.03 | Edit employee | D | Exercise the named control through its normal entry point. |
| F16.05 | Teaching and non-teaching categories | D | Exercise the named control through its normal entry point. |
| F16.06 | Department | D | Exercise the named control through its normal entry point. |
| F16.07 | Designation | D | Exercise the named control through its normal entry point. |
| F16.10 | Employee profile | D | Exercise the named control through its normal entry point. |
| F16.11 | Payment history | D | Exercise the named control through its normal entry point. |
| F16.16 | Employee import and export | B | Retest effective dates, inactivity, import rejection and document access across tenants. |
| F16.17 | Employee deactivation | C | Employee identity, effective salary and private documents |
| F17.01 | Payroll month selection | D | Exercise the named control through its normal entry point. |
| F17.03 | Salary generation preview | D | Exercise the named control through its normal entry point. |
| F17.12 | Previous-month pending salary | C | Monthly payroll, allocations, posting and corrections |
| F17.16 | Salary slip | B | Verify gross-to-net, paying-account movement, voucher and report using one posting reference. |
| F17.17 | Correction requests | C | Monthly payroll, allocations, posting and corrections |
| F17.18 | Outstanding salary summary | D | Exercise the named control through its normal entry point. |
| F17.19 | Export functionality | B | Verify gross-to-net, paying-account movement, voucher and report using one posting reference. |
| F18.01 | Expenditure directory | D | Verify draft, cheque, corrected and vendor-origin entries reconcile once per posting. |
| F18.05 | Description | D | Exercise the named control through its normal entry point. |
| F18.06 | Payee | D | Exercise the named control through its normal entry point. |
| F18.11 | Expenditure voucher | D | Exercise the named control through its normal entry point. |
| F18.12 | Expenditure details | D | Exercise the named control through its normal entry point. |
| F18.14 | Correction request | C | Expense, voucher, evidence and settlement |
| F18.15 | Reversal status | C | Expense, voucher, evidence and settlement |
| F18.18 | Export functionality | B | Verify draft, cheque, corrected and vendor-origin entries reconcile once per posting. |
| F19.01 | Vendor directory | D | Test invoice, credit, refund and settlement using their own financial events. |
| F19.03 | Vendor profile | D | Exercise the named control through its normal entry point. |
| F19.05 | Invoice due date | D | Exercise the named control through its normal entry point. |
| F19.10 | Full payment | D | Exercise the named control through its normal entry point. |
| F19.13 | Vendor credit note | D | Test invoice, credit, refund and settlement using their own financial events. |
| F19.14 | Vendor refund | C | Chrome verified request submission after repairing the invoice drawer footer. Server application and durable approval remain open. |
| F19.15 | Payment history | D | Exercise the named control through its normal entry point. |
| F19.17 | Vendor deactivation | D | Exercise the named control through its normal entry point. |
| F19.18 | Export functionality | D | Exercise the named control through its normal entry point. |
| F20.04 | Multiple cash accounts | D | Reconcile per-account and consolidated balances against the same dated movements. |
| F20.05 | Multiple bank accounts | D | Exercise the named control through its normal entry point. |
| F20.06 | Account details | D | Exercise the named control through its normal entry point. |
| F20.07 | Opening balance | C | Account movements, observations and balances |
| F20.15 | Transfer review | D | Exercise the named control through its normal entry point. |
| F20.19 | Correction request | C | Account movements, observations and balances |
| F21.03 | Multiple linked school accounts | D | Verify against the proposed contracts and independent QA scenarios. |
| F22.01 | Day opening | D | Test changing source versions, failed finalization, closed-day writes and notification independence. |
| F22.02 | Previous approved closing balance | C | Independent opening, close, snapshot, lock and reopen |
| F22.03 | Expected opening balances | C | Independent opening, close, snapshot, lock and reopen |
| F22.04 | Actual opening balances | C | Independent opening, close, snapshot, lock and reopen |
| F22.05 | Opening verification | C | Independent opening, close, snapshot, lock and reopen |
| F22.06 | Opening authorization | C | Independent opening, close, snapshot, lock and reopen |
| F22.14 | Daily review | D | Exercise the named control through its normal entry point. |
| F23.02 | Fee collections | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.03 | Other income | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.04 | Salary payments | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.05 | Vendor payments | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.06 | Direct expenditure | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.09 | Actual closing balance | C | Period aggregates, immutable documents and export |
| F23.10 | Reconciliation differences | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.12 | Approval status | C | Period aggregates, immutable documents and export |
| F23.14 | Transaction drill-down | D | Exercise the named control through its normal entry point. |
| F23.15 | Print | D | Exercise the named control through its normal entry point. |
| F23.16 | PDF export | B | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.17 | Excel export | B | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.18 | Month selector | D | Exercise the named control through its normal entry point. |
| F23.19 | Custom date range | D | Exercise the named control through its normal entry point. |
| F23.20 | Financial year | D | Exercise the named control through its normal entry point. |
| F23.32 | Financial comparison | D | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.33 | Report export | B | Verify period boundaries, schedules, class filters, PDF and workbook against the same snapshot. |
| F23.35 | Fee collection | D | Exercise the named control through its normal entry point. |
| F23.36 | Outstanding student fees | D | Exercise the named control through its normal entry point. |
| F23.37 | Class-wise fee analysis | D | Exercise the named control through its normal entry point. |
| F23.38 | Salary summary | D | Exercise the named control through its normal entry point. |
| F23.39 | Expenditure summary | D | Exercise the named control through its normal entry point. |
| F23.40 | Vendor liabilities | D | Exercise the named control through its normal entry point. |
| F23.41 | Cash and bank balances | D | Exercise the named control through its normal entry point. |
| F23.42 | Reconciliation status | D | Exercise the named control through its normal entry point. |
| F23.43 | Pending approvals | D | Exercise the named control through its normal entry point. |
| F24.01 | Staff directory | D | Exercise two schools, least privilege, revoked sessions and independent approval. |
| F24.03 | Role display | D | Exercise the named control through its normal entry point. |
| F24.09 | MFA status | C | Membership, grants, revocation and privileged decisions |
| F24.11 | Audit history | D | Exercise two schools, least privilege, revoked sessions and independent approval. |
| F25.05 | Academic year transition events | D | Verify against the proposed contracts and independent QA scenarios. |
| F25.06 | Bank reconciliation events | D | Verify against the proposed contracts and independent QA scenarios. |
| F25.09 | Financial effective date | D | Test tenant-scoped read and export, redaction, event linkage and durable immutability. |
| F25.12 | Search | D | Exercise the named control through its normal entry point. |
| F25.14 | Pagination | D | Exercise the named control through its normal entry point. |
| F25.15 | Audit detail drawer | D | Exercise the named control through its normal entry point. |
| F26.01 | School Profile | D | Exercise the named control through its normal entry point. |
| F26.02 | Academic Configuration | D | Verify each setting's save, discard, version conflict and effect on existing documents. |
| F26.03 | Financial Configuration | D | Exercise the named control through its normal entry point. |
| F26.04 | Cash & Bank Accounts | D | Exercise the named control through its normal entry point. |
| F26.05 | Receipts & Documents | D | Exercise the named control through its normal entry point. |
| F26.06 | Notifications | D | Exercise the named control through its normal entry point. |
| F26.07 | Management Contacts | D | Exercise the named control through its normal entry point. |
| F26.08 | Approval Policies | C | Versioned school configuration and preferences |
| F26.09 | My Preferences | D | Exercise the named control through its normal entry point. |
| F26.10 | School branding | D | Exercise the named control through its normal entry point. |
| F26.11 | Academic year creation | D | Exercise the named control through its normal entry point. |
| F26.12 | Class and section configuration | D | Exercise the named control through its normal entry point. |
| F26.13 | Financial year configuration | D | Exercise the named control through its normal entry point. |
| F26.14 | Fee categories | D | Exercise the named control through its normal entry point. |
| F26.15 | Expense categories | D | Exercise the named control through its normal entry point. |
| F26.16 | Income categories | D | Exercise the named control through its normal entry point. |
| F26.17 | Payment methods | D | Exercise the named control through its normal entry point. |
| F26.18 | Receipt configuration | D | Exercise the named control through its normal entry point. |
| F26.21 | Unsaved change handling | D | Exercise the named control through its normal entry point. |
| F26.22 | Save and discard behavior | D | Exercise the named control through its normal entry point. |
| F26.23 | Historical configuration preservation | C | Versioned school configuration and preferences |
| F26.24 | Global appearance settings | D | Exercise the named control through its normal entry point. |
| F27.15 | Transition progress | C | Transition dry run, authorization, enrollment mapping and resumable run |
| F28.05 | WhatsApp number where applicable | D | Test allowed recipients, duplicate suppression, ambiguous outcomes and recipient snapshots. |
| F28.06 | Verification status | C | Verified destinations, delivery outbox and notifications |
| F28.07 | Active status | D | Test allowed recipients, duplicate suppression, ambiguous outcomes and recipient snapshots. |
| F28.08 | Last updated timestamp | D | Test allowed recipients, duplicate suppression, ambiguous outcomes and recipient snapshots. |
| F28.13 | Management report sharing | C | Verified destinations, delivery outbox and notifications |
| F28.14 | Important discrepancy alerts | C | Verified destinations, delivery outbox and notifications |
| F28.18 | Delivery status | C | Verified destinations, delivery outbox and notifications |
| F29.02 | Mobile-friendly interface | D | Keep the verified invariant in API contract tests. |
| F29.06 | Financial impact | D | Run expiry, replay, stale values, rejection and post-approval application tests on server contracts. |
| F29.08 | Supporting evidence references | D | Run expiry, replay, stale values, rejection and post-approval application tests on server contracts. |
| F29.13 | Resend state | C | Validated grant, challenge, decision and independent application |
| F29.14 | Attempt limit feedback | C | Validated grant, challenge, decision and independent application |
| F29.17 | Superseded request state | C | Validated grant, challenge, decision and independent application |
