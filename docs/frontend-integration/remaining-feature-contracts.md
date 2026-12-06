# Proposed financial workflow contracts

Devanishanth owns the frontend. Sujjeeth must confirm schemas, permissions, endpoint names and retention with the Spring Boot team. These are proposed capabilities. No live endpoint or provider handshake was verified. The adapters return synthetic development data. Replace their transport through the existing client.

## Common contract for every row

Bind school and operator to the authenticated session. Validate active membership, capability, ownership of every referenced record, year, accounting day and revision on the server. R means authorized read, W means authorized request and A additionally requires a separate correspondent decision bound to an immutable server preview. Review access must be checked before returning confidential fields. Use decimal strings for INR minor units, decimal strings for percentages, ISO dates for school days and UTC timestamps for events. Fixture payloads and formatted facts are local presentation data. Never accept them as authoritative quotes.

Reads show loading, empty, error and retry states. Mutations disable resubmission while pending. Preserve form input on failure. On 401 clear session data, on 403 hide restricted details, on 409 or expired preview reload and reconfirm, on 422 show field errors, on 503 show unavailable. A timeout requires status lookup before retry. Reads are repeatable. Every write requires an idempotency key scoped to tenant, operator and operation, a version and a payload digest. Return the original reference on replay and reject changed content. Use the same operation reference for recovery.

## Operations

| ID and entry | Adapter and capability | Proposed input → response | Access / refresh |
|---|---|---|---|
| F27 Settings, Academic Configuration | transitionConfiguration, targetFees | Source/target → dated years, readiness, classes, section rules, outcomes, roster, approved structures and components | R / academic |
| F27 wizard | transitionPreview | Years, mappings, exceptions, assignment choice, optional IDs → quote ID, expiry, counts, arrears, warnings and blockers | R / academic |
| F27 confirmation | submitWorkflow | Quote ID, revision, reason → request reference and independent approval state | A / requests |
| F27 history | operationHistory, retryTransition | Years, cursor or original job ID → approval, execution, processed/failed counts, exceptions, timestamps and retryability | R or W for resume / academic |
| F10, F12, F13 profile, collection, ledger | enrollments, arrears | Stable student ID, year, cutoff → enrollment outcomes and year-wise gross, settled, prior, current and combined balances | R / fees |
| F11 structure, student, ledger | concessionOptions, concessionPreview | Year, scope, IDs, category, components, value, mode, effective date, reason and evidence ID → eligibility, exclusions, credit review and before/after quote | R / fees |
| F11 award | submitWorkflow, operationHistory | Quote ID and reason or beneficiary/year → reference, decision, application and adjustment links | A or R / fees |
| F21 treasury and settings | connections, providers | Account scope → masked metadata, provider choices, consent, observed and ledger amounts with cutoffs | R / bank |
| F21 connect | prepareConnection | School account, provider, read-only consent → short-lived server session or unavailable | W / bank |
| F21 sync | synchronize | Connection revision → job ID, status, last successful observation and failure reason | W / bank |
| F21 register | statementLines, candidates | Account, date range, direction, status, cursor or statement ID → imported rows and compatible existing references | R / bank |
| F21 review | reconcile | Line/version, action, candidate and notes → association or pending review, new version and audit ID | W / bank |
| F21 disconnect | disconnectionPreview, submitWorkflow | Connection/version, reason → effects, approval reference and eventual revocation status | A / bank |
| F13 fee refund and reversal | eligible, reopeningPreview, requestCorrection | Payment ID, scope, amount, policy, account, reason and evidence → eligible ceiling, impact quote and linked request | A / fees |
| F13, F19 ledger and vendor invoice | correctionSource, correctionPreview, submitWorkflow | Source, amount, obligation, account, evidence and reason → impact and linked credit/refund request | A / fees or payables |
| Shared review | readReview, verifiedFeeDecision, operationHistory | Request ID/version and independent verification → decision, expiry, separate application state, audit and compensating record references | R or independent reviewer / requests |

## Refresh and execution

Request creation refreshes requests, history and audit. Query keys for new resources include school and operator. Cancel outstanding reads and clear scoped caches on logout or tenant change. The development adapter supports broad school refetch through refreshSchool. On confirmed application refetch students, academic settings, assignments, arrears, ledger, dashboard and reports. Settlements and corrections additionally refresh collection, receipts, payables, treasury and closing. Bank events refresh observations, statements and alerts. Preserve prior observations on sync failures and original journals on corrections. Never optimistically post funds.

Production requires durable jobs, atomic reconciliation uniqueness, provider consent revocation, server-validated return destinations, immutable audit and approval/application separation. Bank preparation currently stops at unavailable. Resume only acknowledges the sample reference. Finalized graduation, per-student allocations, authorization across sessions and physical postings require server responses.
