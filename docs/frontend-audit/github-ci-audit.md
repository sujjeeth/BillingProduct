# GitHub and CI

`git status -sb` exited 128 because this directory and its parents contain no Git repository. Branch, author, tracked lockfile, remotes, working-tree diff and hosted workflow history are unavailable. A package-lock.json exists on disk. No .github/workflows directory, deployment manifest or remote run evidence was supplied. Git identity and remote configuration were not changed.

npm scripts expose dev, build, start, typecheck, lint and test. Lint targets src only. Node’s test runner executes TypeScript suites through tsx. The Chrome checks used an existing machine-local Playwright installation rather than a repository-pinned browser suite. The ignore file excludes node_modules, .next, compiler cache, next-env.d.ts and local env overrides. Add documented handling for general .env files, local secrets and audit artifacts before publishing a repository.

## Proposed PR gate

1. Check out the reviewed revision with read-only contents permission. Pin trusted actions and the supported Node runtime. Protect the target branch and keep write permissions out of untrusted PR jobs.
2. Run npm ci with the existing lockfile. Cache the package manager download cache with a lockfile key.
3. Run typecheck, ESLint, the existing unit/domain tests, then a production build. Extend lint coverage to test files after configuring appropriate rules.
4. Run a pinned component/browser suite against isolated fixtures. Cover A–L (including backend-dependent contracts as explicitly pending), mobile navigation, dark and light themes, and axe.
5. Scan the lockfile and source/history for advisories and secrets. Upload sanitized test reports, screenshots and traces for a short retention period. Keep financial exports and authenticated session material out of artifacts.
6. Deploy only after integration, tenant and financial reconciliation gates pass. Sujjeeth owns deployment approval. Hosted execution remains unverified.

Frontend owner Devanishanth should work from a genuine checkout on the proposed feature/frontend-audit branch. The repository owner must supply the target repository, team handles and protected base branch. No local or remote Git actions were taken beyond inspection.
