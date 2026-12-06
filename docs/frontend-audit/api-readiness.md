# API integration readiness

The [Phase 3 completion report](phase-3-frontend-completion.md) supersedes earlier findings on transitions, concessions, banking and corrections. See the [proposed contracts](../frontend-integration/remaining-feature-contracts.md) for production dependencies.

The fee revision, independent decision, application, cutoff, fee summary and error contracts are described in the [financial API dependency document](phase-3-financial-api.md). See the [Phase 3 acceptance report](phase-3-1-3-2-acceptance.md).

No verified Spring API specification, staging URL or request/response trace was supplied. The table describes **proposed operations**. Each feature ID in [the inventory](feature-inventory.json) has a module, route and backend dependency. The ID ranges below cover all 450 module requirements. Existing behavior uses local services unless indicated.

| Features | Proposed read operations | Proposed writes or jobs | Required boundary |
|---|---|---|---|
| F8 | Current accountant, session, challenge state | Accept invitation, sign in, recover, verify, revoke | Invitation-only identity, tenant binding, generic public responses |
| F9 | Dated school and class summaries, attention items | None on dashboard read | As-of date, academic scope, gross/concession/net and freshness |
| F10, F27 | Student, dated enrollment, obligations and transition preview | Save student, validate import, approve/execute/retry promotion | Permanent student ID, versioned mapping, per-student completion |
| F11 | Catalog, schedules, concession policies, assignment preview | Draft, request revision, approve, assign, concede | Immutable original versions, allocation and rounding |
| F12, F13 | Eligible obligations, student statement, posting status | Submit payment, request and apply refund/reversal | Idempotency key, payload fingerprint, day lock, conflict body |
| F14, F15 | Receipt metadata, original, document job and delivery attempts | Generate/retry PDF, queue/reconcile notification | Job and posting state independent, consent and private document access |
| F16, F17 | Employee, effective salary, payroll preview and outstanding | Revise salary, generate, finalize, settle, request correction | Effective dates, restricted bank data, obligation vs payment |
| F18, F19 | Expense register, supplier ledger, invoice allocation preview | Post expense/invoice, settle, allocate credit/refund | One movement per settlement, versioned evidence |
| F20, F21 | Ledger history, balances, bank consent, imported statement lines | Record internal book transfer/income, synchronize, match/unmatch | Read-only provider consent. Imported observations do not create postings |
| F22 | Opening/closing readiness, frozen financial slip, versions | Request opening, finalize close, reopen, notify | Serializable lock and atomic version, notification failure isolated |
| F23.01–17 | Approved daily slip and provisional daily projection | Generate PDF/workbook | Authorized as-of snapshot and redacted fields |
| F23.18–44 | Period statements and configured meeting schedules | Prepare, share and expire report access | Stable source version, authorised sections and recipient snapshot |
| F24, F25 | Staff capabilities, sessions, audit query by tenant | Invite/revoke, approve privileged changes, audited export | Least privilege and immutable append-only events |
| F26, F28 | Versioned settings, contact snapshots, notification rules | Propose replacement, verify, change preferences, retry delivery | Independent verification before activation and mandatory correspondent routing |
| F29 | Validated, request-specific grant and financial impact | Issue challenge, decide, separately apply, recover status | Expiry, actor separation, attempts, stale values and replay protection |

## Existing adapter

`src/lib/api.ts` accepts a base URL from public configuration, uses fetch with included credentials and no-store, and decodes the successful JSON via a caller-supplied decoder. Init may pass an AbortSignal. The wrapper translates 401 and 403, but network/cancellation errors share one outcome. It has no default timeout, structured validation error model, 409 conflict payload, retry-after handling, empty-response decoder or agreed error correlation ID. The scan found its definition and no business call sites. TanStack Query tenant/year keys exist for some domains. Memory mutations and external-store subscribers use different invalidation paths.

## Contract acceptance

Sujjeeth and Devanishanth should agree on tenant resolution, decimal strings or bounded integer minor units, currency and effective financial date, UTC event timestamps, pagination/cursors, filter enums, and stable error codes. For each command, specify who may request it, expected version, idempotency scope, replay response and which states count as applied. Include malformed input, 401, 403, stale/version conflict, closed day, uncertain submission and recoverable delivery failure fixtures. Keep secrets and provider connections server-side. Financial authorization and posting belong in Spring transactions. A transactional outbox can schedule document and notification work after commit.
