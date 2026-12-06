# Routes and navigation

The production server received unauthenticated GET requests on loopback. Chrome exercised the development UI with synthetic credentials. A production HTTP 200 on a protected URL only verifies its shell. The production adapter does not issue an accountant session.

| Path | Production HTTP | Chrome heading or observation | Active navigation |
|---|---|---|---|
| / | 200 | Entry point assessed by HTTP | — |
| /login | 200 | Welcome back. | — |
| /forgot-password | 200 | Forgot your password? | — |
| /reset-password | 200 | Recovery link unavailable. | — |
| /accept-invitation | 200 | Invitation unavailable. | — |
| /verify | 200 | Verification unavailable. | — |
| /authorize/invalid | 200 | Request unavailable | — |
| /dashboard | 200 | Good morning, Arun | Dashboard |
| /students | 200 | Students | Students |
| /fee-structure | 200 | Fee Structure | Fee Structure |
| /collect-fees | 200 | Collect Fees | Collect Fees |
| /fee-ledger | 200 | Fee Ledger | Fee Ledger |
| /receipts | 200 | Receipts | Receipts |
| /whatsapp-logs | 200 | WhatsApp Logs | WhatsApp Logs |
| /employees | 200 | Employee Register | Employee Register |
| /salary-ledger | 200 | Salary Ledger | Salary Ledger |
| /expenditure | 200 | Expenditure Register | Expenditure Register |
| /vendors | 200 | Vendors & Payables | Vendors & Payables |
| /cash-bank | 200 | Cash & Bank Balances | Cash & Bank Balances |
| /daily-closing | 200 | Daily Closing | Daily Closing |
| /daily-closing/simulator | 200 | Email provider simulator | Daily Closing |
| /reports | 200 | Daily Report | Reports, Daily Report |
| /reports/daily | 200 | Daily Report | Reports, Daily Report |
| /reports/monthly | 200 | Monthly / Custom Report | Reports, Monthly / Custom Report |
| /staff-access | 200 | Staff & Access | Staff & Access |
| /audit-logs | 200 | Audit Logs | Audit Logs |
| /settings | 200 | Settings | Settings, School Profile |
| /unknown-front-end-route | 200 | No heading in captured state | — |

The sidebar exposed the approved 17 module links and two report children. Reports navigated to the daily report. Management contacts and academic configuration sit inside Settings. Meeting reports live inside Monthly / Custom Report, other income inside Cash & Bank, and pending approvals inside Dashboard. The future bank connection and matching screens are absent.

Direct guest Dashboard access redirected to Login. Chrome observed the collapsed sidebar control and the mobile drawer navigated to Students. The desktop back/forward probe timed out locating the visible Students navigation link on a return to desktop width. A reliable desktop round trip remains unverified. The unknown route returned HTTP 200 and the browser did not produce a verified recovery page. Check the interaction between the client auth boundary, catch-all segment and notFound before adding a branded 404. The simulator at /daily-closing/simulator showed its email-provider demo. 

Settings → Management Contacts produced a transient JavaScript parse error on the first navigation. A fresh visit rendered the cards and passed the focus probe. Retain this as an intermittent development finding until a stable build can reproduce it. No root cause was established. [HTTP evidence](evidence/production-routes.json) · [Browser routes](evidence/browser.json) · [Rechecks](evidence/recheck.json)
