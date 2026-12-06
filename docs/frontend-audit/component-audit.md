# Component architecture

| Shared element | Current implementation | Action |
|---|---|---|
| Button, badge, stat, state, loading, modal | src/components/ui/primitives.tsx centralizes presentation and the Radix dialog wrapper. | Preserve the primitives. Repair accessible search names and chart semantics at their callers. |
| Field, row and form footer | features/settings/shared.tsx, features/fees/shared.tsx and multiple finance forms compose their own fields. | Extract field semantics first. Preserve validation, error association and focus restoration. Do not combine divergent money-entry workflows. |
| Drawers, dialogs and actions | Radix supplies document focus handling. Several modules add form drawers, approval review and nested document views. | Use a shared focus-return contract. Test nested Share and recipient dialogs, Escape and narrow viewport footers. |
| Tables, filters, pagination | Student, employee, receipt, audit and payable directories have separate filter state. Some use TanStack Table. | Share accessible controls and empty-state semantics. Keep business filtering and as-of dates domain-specific. |
| Dates, account selectors, confirmation | Module-specific selects and period controls encode different date rules. | Extract a period value object and display labels. Keep posting eligibility and historical cutoffs explicit. |
| Documents | Receipts, salary slips, daily financial slips and period reports have separate bodies and shared branding. Sharing imports the report renderer, which also imports sharing. | Move the read-only report paper below the toolbar layer to remove the cycle while preserving frozen snapshots. |
| Charts and status | The dashboard uses a collection ring and Recharts class series. Other surfaces use status text, badges and semantic color tokens. | Supply numeric alternatives, fix invalid ARIA and ensure legends and contrast hold across themes. |
| Navigation and page skeleton | Shell owns search, sidebar, mobile nav, topbar and permissions. Several pages supply their own loading skeleton and retry state. | Retain the shell and add per-route error recovery. Verify loading announcements and persistence of unsaved financial forms. |

Static scan found two reciprocal import groups, zero identical source files, and a legacy placeholder with no identified import. The 1,013-line payable forms and 965-line expenditure register are candidates for workflow-local extraction after regression coverage. No dependency removal is justified by the name-based import scan. [Module graph and file sizes](evidence/static.json)
