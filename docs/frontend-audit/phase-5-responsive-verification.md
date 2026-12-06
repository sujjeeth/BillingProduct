# Phase 5 responsive verification

Chrome 158.0.8127.108, Windows, local synthetic accountant. Each cell gives document overflow in CSS pixels, light/dark. The 1024px viewport was 540px high; the other widths were 900px high. The runner verified financial content had rendered, waited for fonts and finite animations to settle, and preserved independently scrollable tables.

| Route or state | 360 | 390 | 768 | 1024 | 1440 | 1920 |
|---|---:|---:|---:|---:|---:|---:|
| /login | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /dashboard | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /students | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /fee-structure | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /collect-fees | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /fee-ledger | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /receipts | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /whatsapp-logs | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /employees | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /salary-ledger | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /expenditure | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /vendors | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /cash-bank | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /daily-closing | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /reports | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /reports/daily | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /reports/monthly | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /staff-access | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /audit-logs | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /settings | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| /settings?section=notifications | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

All 252 route/theme/width combinations completed with zero page-level horizontal overflow. The light and dark sessions each recorded 15 aborted requests during navigation without a page exception. This measurement does not certify touch targets or every off-screen table column.

Earlier measurements caught a moving sidebar margin after resizing, overflow from a class chart and missing guidance on horizontally scrollable student records. Changes constrain chart overflow, remove sidebar layout interpolation at small widths, wrap form footer actions and explain horizontal scrolling. Native keyboard focus and existing row actions are preserved.

At 390 × 580 the transition drawer remained within the viewport and restored keyboard focus. The long monthly schedule was exercised at 390 × 620. Dashboard at 720 × 450, equivalent to the layout viewport of a 1440 × 900 display at 200% browser zoom, had zero overflow in both themes. Directly applying 200% CSS zoom to the root at the desktop breakpoint produced 586px overflow. Browser UI zoom and screen magnification still need manual verification.

[Light measurements](evidence/phase5-release-light.json) · [Dark measurements](evidence/phase5-release-dark.json) · [Mobile directory](evidence/phase5-release-light-students-390.png) · [Daily closing on mobile](evidence/phase5-release-light-daily-closing-390.png) · [Tablet report](evidence/phase5-release-light-reports-daily-768.png) · [Desktop dashboard](evidence/phase5-release-light-dashboard-1440.png) · [Dark dashboard](evidence/phase5-release-dark-dashboard-1440.png) · [Long monthly form](evidence/phase5-finance-monthly.png)

Five additional public routes (forgot password, reset password, invitation, verification and invalid approval link) passed six widths in both themes, adding 60 checks. Each route had zero document overflow, zero reported axe violations and zero browser exceptions. [Light public routes](evidence/phase5-public-light.json) · [Dark public routes](evidence/phase5-public-dark.json)
