# Responsive verification

Headless Chrome 158.0.8127.89 used a 900px-high viewport at 360, 390, 768, 1024, 1440 and 1920 CSS pixels. The checker measured document scroll width minus viewport width after each resize. A zero measures the page boundary only. It cannot establish usability of every clipped table, dialog footer or keyboard target.

| Route / state | 360 | 390 | 768 | 1024 | 1440 | 1920 |
|---|---|---|---|---|---|---|
| /login | 0 | 0 | 0 | 0 | 0 | 0 |
| /forgot-password | 0 | 0 | 0 | 0 | 0 | 0 |
| /reset-password | 0 | 0 | 0 | 0 | 0 | 0 |
| /accept-invitation | 0 | 0 | 0 | 0 | 0 | 0 |
| /verify | 0 | 0 | 0 | 0 | 0 | 0 |
| /authorize/invalid | 0 | 0 | 0 | 0 | 0 | 0 |
| /dashboard | 0 | 0 | 0 | 0 | 0 | 0 |
| /students | 0 | 0 | 0 | 0 | 0 | 0 |
| /fee-structure | 0 | 0 | 0 | 0 | 0 | 0 |
| /collect-fees | 0 | 0 | 0 | 0 | 0 | 0 |
| /fee-ledger | 0 | 0 | 0 | 0 | 0 | 0 |
| /receipts | 0 | 0 | 0 | 0 | 0 | 0 |
| /whatsapp-logs | 0 | 0 | 0 | 0 | 0 | 0 |
| /employees | 0 | 0 | 0 | 0 | 0 | 0 |
| /salary-ledger | 0 | 0 | 0 | 0 | 0 | 0 |
| /expenditure | 0 | 0 | 0 | 0 | 0 | 0 |
| /vendors | 0 | 0 | 0 | 0 | 0 | 0 |
| /cash-bank | 0 | 0 | 0 | 0 | 0 | 0 |
| /daily-closing | 0 | 0 | 0 | 0 | 0 | 0 |
| /reports | 0 | 0 | 0 | 0 | 0 | 0 |
| /reports/daily | 0 | 0 | 0 | 0 | 0 | 0 |
| /reports/monthly | 0 | 0 | 0 | 0 | 0 | 0 |
| /staff-access | 0 | 0 | 0 | 0 | 0 | 0 |
| /audit-logs | 0 | 0 | 0 | 0 | 0 | 0 |
| /settings | 0 | 0 | 0 | 0 | 0 | 0 |
| /settings?section=academic | 0 | 0 | 0 | 0 | 0 | 0 |
| /settings?section=management-contacts | — | — | — | — | — | — |
| /settings?section=notifications | 0 | 0 | 0 | 0 | 0 | 0 |
| /daily-closing/simulator | 0 | 0 | 0 | 0 | 0 | 0 |
| /unknown-front-end-route | — | — | — | — | — | — |

Dashes indicate an absent stable heading or an unavailable measurement. Management Contacts rendered on a second visit at 390px. It needs the full width sweep after its intermittent initial failure. A mobile drawer click reached Students. Re-expanding to desktop exposed an unresolved navigation timeout. Touchscreen hardware, magnification and software-keyboard occlusion require separate checks.

[Screenshots and browser observations](evidence/browser.json) · [Dashboard at 390px](evidence/dashboard-390.png) · [Contacts at 390px](evidence/settings-section-management-contacts-390.png) · [Cash and bank at 1440px](evidence/cash-bank-1440.png) · [Login at 390px](evidence/login-390.png)
