# Repository assessment

Reviewed on 4 December 2026 in the supplied Windows workspace. The application has 197 source assets, including 107 feature files and 22 service files. App Router route components mostly compose feature screens. The root layout installs Inter, the theme and the authentication boundary. The signed-in workspace loads the shell and React Query provider on the client. Settings uses the dynamic [module] segment. Reports has its own nested layout.

| Area | Finding |
|---|---|
| src/app | Routes, static icon, print and responsive CSS. No custom loading.tsx, error.tsx or not-found.tsx found. Screens supply their own loading and error components. |
| src/components | Shared shell, navigation search, primitives, theme and query providers. |
| src/features | Business screens, forms, models and document renderers. Management carries a store alongside its components. Most other stores live in services. |
| src/services and src/mocks | Memory stores, mutation functions, synthetic data and projections. Reads mix synchronous selectors with asynchronous query functions. |
| src/config and src/lib | Navigation and school settings, currency formatting, shared operations and an HTTP helper. |
| tests | 19 TypeScript test files run through tsx and Node’s built-in test runner. |
| Root configuration | npm lockfile v3, strict TypeScript, ESLint flat config, Tailwind v4 PostCSS plugin, components.json. No custom Next config, env example, deployment manifest or .github workflow found. |
| Assets and docs | Local font package and app/icon.svg. README covers setup and several modules. Historical specifications were supplied externally. |

## Installed stack

@fontsource-variable/inter 5.3.0 · @hookform/resolvers 5.9.2 · @radix-ui/react-dialog 1.3.1 · @radix-ui/react-dropdown-menu 2.2.1 · @tanstack/react-query 5.108.4 · @tanstack/react-table 8.21.3 · class-variance-authority 0.7.1 · clsx 2.1.1 · jspdf 4.2.1 · jspdf-autotable 5.0.9 · lucide-react 0.552.0 · motion 12.43.0 · next 16.4.6 · next-themes 0.4.6 · papaparse 5.7.1 · react 19.3.1 · react-dom 19.3.1 · react-hook-form 7.92.0 · read-excel-file 9.3.20 · recharts 3.11.3 · sonner 2.0.8 · tailwind-merge 3.7.2 · write-excel-file 4.1.1 · zod 4.6.7 · @tailwindcss/postcss 4.3.5 · @types/node 22.20.7 · @types/papaparse 5.5.2 · @types/react 19.3.3 · @types/react-dom 19.3.0 · eslint 9.39.5 · eslint-config-next 16.4.6 · tailwindcss 4.3.5 · tsx 4.23.15 · typescript 5.9.3

All declared runtime dependencies occur in source by name. This check cannot establish that every import or subpath remains necessary. Two optional packages appeared as extraneous in the existing installation. The isolated lockfile install is reported in [testing](testing-audit.md).

## Maintenance findings

The import scan identified reciprocal paths between collections/model and lib/finance, and between management/ui and reports/document. The first mixes generic financial helpers with installment derivation. The second couples report rendering with its sharing UI. Extract pure math or document rendering at those boundaries and test both import orders. The scanner follows explicit local imports, so type-only subimports and dynamic edges still warrant manual review. No byte-identical source files were found. The old module placeholder in src/features/modules/module-view.tsx has no identified entry-point import. Confirm reachability before removing it.

The largest component is payables/forms.tsx at 1,013 lines. Substantial styling is included at the root even on the login route. Split by workflow only after capturing regression coverage. See [static inventory and locked versions](evidence/static.json).
