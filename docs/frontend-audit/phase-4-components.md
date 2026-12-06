# Phase 4 component inventory

The path index covers all 127 TSX source files. Colocated render helpers are listed under their containing file.

| Candidate and consumers | Behavior and reuse | Risk / decision |
|---|---|---|
| Students/detail facts, operations/shared values, 18 financial detail and form consumers | Identical semantic label/value markup, two established CSS classes | Low. Consolidated in components/ui/facts.tsx and kept old export compatible. |
| components/ui/primitives Modal, operations/shared Drawer, management/request-dialog | Shared portal, escape, focus restoration. Approval binds version and request identity | High. Reuse primitive, retain independent approval confirmation. |
| ledger/table Pager, students/directory, operations/shared Table, reports/shared Table | Static previews, selectable paged records and report totals have different row semantics | High. Keep pagination and row actions local. |
| fees/shared Field, settings/shared Field, operations/shared Choice | Labeled inputs differ in help text, validation and controlled option handling | Medium. Reuse existing feature fields. |
| access/shared Status, receipts/detail Status, salary/detail Status | Colors depend on settlement, employment or approval vocabulary | High. Keep mappings local and share presentation primitives. |
| primitives Stat, dashboard cards, operations/shared Values | Trend indicators, chart affordances and financial breakdowns differ | Medium. Share labels and formatters, retain specialized cards. |
| operations/shared Load, primitives State/Loading | Query retry and development-unavailable handling differ from table skeletons | Medium. Keep query error handling at the service consumer. |
| receipts/detail, salary/detail, reports/shared, components/document-brand | Receipts, salary slips and reports have different correction, export and access semantics | High. Preserve branded document components. |
| operations/transition and services/school-operations | Previously two definitions of graduation and repeat outcome | High. Consolidated in tested transitionRows selector. |
| operations/banking, corrections and concessions | Separate workflows share history, confirmation, query access, summary and status primitives | High. Keep validation at original service boundaries. |

## Source index

- src/app/(auth)/accept-invitation — page.tsx
- src/app/(auth)/forgot-password — page.tsx
- src/app/(auth) — layout.tsx
- src/app/(auth)/login — page.tsx
- src/app/(auth)/reset-password — page.tsx
- src/app/(auth)/verify — page.tsx
- src/app/[module] — page.tsx
- src/app/audit-logs — page.tsx
- src/app/authorize/[requestReference] — page.tsx
- src/app/cash-bank — page.tsx
- src/app/collect-fees — page.tsx
- src/app/daily-closing — layout.tsx, page.tsx
- src/app/daily-closing/simulator — page.tsx
- src/app/dashboard — page.tsx
- src/app/employees — page.tsx
- src/app/expenditure — page.tsx
- src/app/fee-ledger — page.tsx
- src/app/fee-structure — page.tsx
- src/app — layout.tsx, page.tsx
- src/app/receipts — page.tsx
- src/app/reports/daily — page.tsx
- src/app/reports — layout.tsx, page.tsx
- src/app/reports/monthly — page.tsx
- src/app/salary-ledger — page.tsx
- src/app/staff-access — page.tsx
- src/app/students — page.tsx
- src/app/vendors — page.tsx
- src/app/whatsapp-logs — page.tsx
- src/components — document-brand.tsx, providers.tsx, theme.tsx
- src/components/layout — search.tsx, shell.tsx
- src/components/ui — facts.tsx, primitives.tsx, skeleton.tsx
- src/features/access — dialogs.tsx, directory.tsx, limited.tsx, page.tsx, shared.tsx
- src/features/audit — details.tsx, register.tsx
- src/features/auth — boundary.tsx, forms.tsx, layout.tsx, workspace.tsx
- src/features/closing — dialogs.tsx, page.tsx, simulator.tsx, slip.tsx
- src/features/collections — dialogs.tsx, page.tsx, receipt.tsx, search.tsx, student.tsx, workspace.tsx
- src/features/dashboard — charts.tsx, dashboard.tsx
- src/features/employees — details.tsx, dialog-shell.tsx, directory.tsx, forms.tsx, transfers.tsx
- src/features/expenses — dialogs.tsx, documents.tsx, form.tsx, register.tsx
- src/features/fees — assignment.tsx, editor.tsx, management.tsx, page.tsx, shared.tsx
- src/features/ledger — details.tsx, dialogs.tsx, filters.tsx, page.tsx, table.tsx
- src/features/management — approval-info.tsx, authorize.tsx, request-dialog.tsx, ui.tsx
- src/features/messaging — details.tsx, page.tsx, register.tsx
- src/features/modules — module-view.tsx
- src/features/operations — banking.tsx, concessions.tsx, corrections.tsx, shared.tsx, transition.tsx
- src/features/payables — details.tsx, forms.tsx, page.tsx
- src/features/receipts — detail.tsx, dialogs.tsx, page.tsx, paper.tsx, register.tsx
- src/features/reports — daily.tsx, document.tsx, monthly.tsx, period.tsx, shared.tsx, workspace.tsx
- src/features/salary — detail.tsx, documents.tsx, forms.tsx, page.tsx, payment.tsx
- src/features/settings — controls.tsx, directories.tsx, page.tsx, profile.tsx, shared.tsx
- src/features/students — detail.tsx, directory.tsx, forms.tsx
- src/features/treasury — details.tsx, forms.tsx, page.tsx, register.tsx, statement.tsx, verify.tsx
