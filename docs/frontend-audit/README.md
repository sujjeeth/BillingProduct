# Phase 2 frontend audit

[Phase 5 quality acceptance](phase-5-quality-acceptance.md) · [Reliability](phase-5-reliability-verification.md) · [Responsive layouts](phase-5-responsive-verification.md) · [Accessibility](phase-5-accessibility-verification.md)

P0 — Trace the malformed development script and router initialization race. P1 — Verify screen-reader output, document permissions, final graduation evidence, and multi-tenant sessions on staging. Monthly calendar configuration now has browser coverage.

[Phase 4 stability, component review and regression evidence](phase-4-stability-optimization.md)

The [Phase 3 completion report](phase-3-frontend-completion.md) supersedes earlier findings on transitions, concessions, banking and corrections. See the [proposed contracts](../frontend-integration/remaining-feature-contracts.md) for production dependencies.

The Phase 2 audit established the original 450-feature baseline. The current counts below incorporate the Phase 5 evidence. The protected revision service and historical dashboard calculations have local regression coverage. The live independent authorization handoff requires a shared backend. [Phase 3 acceptance and evidence](phase-3-1-3-2-acceptance.md)

| Status | Current count |
|---|---|
| COMPLETE | 246 |
| PARTIAL | 97 |
| UI ONLY | 1 |
| MISSING | 0 |
| BROKEN | 0 |
| BACKEND DEPENDENT | 9 |
| NOT VERIFIED | 97 |

## Audit documents

1. [Repository assessment](repository-assessment.md)
2. [Feature inventory](feature-inventory.md)
3. [Route verification](route-verification.md)
4. [Business logic audit](business-logic-audit.md)
5. [Mock data audit](mock-data-audit.md)
6. [Api readiness](api-readiness.md)
7. [Component audit](component-audit.md)
8. [Ui ux audit](ui-ux-audit.md)
9. [Responsive audit](responsive-audit.md)
10. [Accessibility audit](accessibility-audit.md)
11. [Security audit](security-audit.md)
12. [Performance audit](performance-audit.md)
13. [Testing audit](testing-audit.md)
14. [Github ci audit](github-ci-audit.md)
15. [Prioritized backlog](prioritized-backlog.md)
16. [Phase 2 acceptance](phase-2-acceptance.md)
17. [Specification coverage](specification-coverage.md)

## Source and evidence

[Machine-readable inventory](feature-inventory.json) · [Test run](evidence/tests.log) · [Production build](evidence/build.log) · [HTTP routes](evidence/production-routes.json) · [Browser run](evidence/browser.json) · [Rechecks](evidence/recheck.json) · [Financial deltas](evidence/scenarios.json) · [Static analysis](evidence/static.json)

The durable deliverables are under docs/frontend-audit. Audit-only harnesses and the isolated install live under node_modules/.cache/phase2. The isolated browser checkout and compiler output used .next. Product source, dependency manifests and lockfile were outside the edit scope. Git history and hosted CI could not be inspected from this workspace.

## Reproduce the local financial probe

Copy evidence/scenario-check.ts.txt to node_modules/.cache/phase2/scenarios.ts in this workspace and run node_modules/.bin/tsx.cmd node_modules/.cache/phase2/scenarios.ts from the root. Its relative imports resolve from that location. It uses disposable process memory and writes the observed deltas to evidence/scenarios.json. The standard project commands are npm test, npm run typecheck, npm run lint and npm run build.
