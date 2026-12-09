# School Finance — Backend engineering baseline
Version 1.0 | 2026-12-01 | Design baseline, not implemented or production-certified

## Scope and authority
Five confirmed schools, design target 20 schools subject to load tests. Accountant-first, INR, invitation-only. Correspondent approves sensitive operations through a restricted approval workflow. Internal platform operator onboards schools without ordinary access to school financial data. No parent/student/teacher portals, budget management, direct bank integration or mandatory online payment gateway. Preserve agreed navigation; pending approvals on Dashboard; management report within Monthly / Custom Report. Frontend maintained separately by the other developer.

Routine engineering decisions are delegated to the technical lead. Financial, contractual, privacy and regulatory decisions cannot be certified by engineering alone. Record these in the decision log without delaying unrelated development.

## 1. Architecture decisions
- Java 21 + supported compatible Spring Boot release, Maven wrapper, Spring Security OAuth2 resource server, Spring Data JPA/Hibernate, PostgreSQL JDBC, Flyway, Actuator, OpenAPI. Pin verified versions in the build; avoid preview releases. Use Java BigDecimal and PostgreSQL NUMERIC(19,2) for posted INR amounts, with explicit rounding policy and rejection of unsupported fractional paise at input; intermediate arithmetic may use higher precision. UUID keys. No floats for money.
- One modular monolith; 15 approved domain modules: auth, tenant, settings, student, fee, income, expenditure, salary, cashbank, accounting, dailyoperations, report, approvalnotification, audit, document. Each module exposes a public application interface; private implementation packages api/application/domain/infrastructure. Shared code limited to cross-cutting infrastructure and genuinely shared value types. No cross-module repositories, dependency cycles or external calls in financial transactions. Architecture tests enforce boundaries.
- Supabase Auth (asymmetric signed access tokens), PostgreSQL and private Storage; Spring Boot owns business logic. Frontend only uses Supabase for auth, never direct business table access. Single database per environment; development local Docker, independent staging and production projects; production region and commercial plans verified before deployment. Deploy Spring Boot as long-running container; prefer direct database connection where supported, otherwise Supabase session pooler, with verified TLS and small Hikari pool. Production migrations run separately with migration role; runtime never uses migration credentials. Hibernate validate; no schema auto-update. No microservices, Redis or Kafka initially.
- Versioned REST /api/v1, RFC 9457-style problem responses (type, title, status, detail, instance, stable application code, correlation ID, safe field errors). Server pagination with deterministic sort and bounded page size, dates ISO 8601, money as decimal strings, UTC instants and Asia/Kolkata financial dates. Document via OpenAPI; generate/check contracts for frontend. CORS explicit allowlist, no wildcard credentials. Use bearer access tokens for API; if cookies used later, design CSRF protection. Avoid storing tokens in logs or URLs.

## 2. Tenant boundary and identity
- Business tables in non-API-exposed application schema (e.g. finance); deny grants to anon/authenticated and PUBLIC. Restrict Data API exposure; audit views/functions/storage separately. Every school-owned row has school_id NOT NULL, FK to schools, UUID id PK and UNIQUE(school_id,id). Every school-owned reference uses composite FK (school_id, referenced_id) -> (school_id,id), including receipt/payment, journal/account, documents and job references wherever typed. School-scoped natural keys. Restrict deletes, no cascading deletion of financial history.
- Separate non-login schema owner/migration privileges, restricted runtime LOGIN role (NOSUPERUSER NOBYPASSRLS, not owner, no inheritance/escalation to elevated roles), separately restricted job/administrative capabilities if needed. Migration secrets available only to deployment job. ENABLE and FORCE RLS on all tenant business tables. Define USING and WITH CHECK policies; missing/invalid tenant context is deny. Runtime cannot change policies, grants or schema. RLS mitigates accidental unscoped queries, not compromise of the backend or arbitrary SQL execution under its runtime identity.
- Validate JWT issuer, signature, algorithm allowlist, audience, exp/nbf, subject and required AAL; validate server-side active membership and school status on each protected request. Do not trust school_id or role from request/JWT metadata. Auth identity subject maps to app_users; one active membership per school and user. Tenant selection is a request input, never authority. Auth MFA required for accountant operations. Disable public signup; invitations through narrowly privileged administrative integration, no service-role key in browser or general request handling.
- Bootstrap membership using a narrowly scoped database lookup that can resolve only the verified subject and requested school, with explicit grants, audited bounded results, fixed search_path and no dynamic SQL if using SECURITY DEFINER. Do not grant a broad all-tenant read role. Resolve authorization before business SQL; in every business transaction use parameterized SELECT set_config('app.school_id', :verifiedSchoolId, true) on the same transaction-bound connection before any tenant query, including read-only transactions. Policy obtains NULLIF(current_setting('app.school_id', true),'')::uuid; malformed input denied/error. Do not use session SET, per-request thread-local alone or OSIV. Ensure transaction lifecycle wrappers cover exports, async jobs and nested transactions. Tenant context must be re-established for REQUIRES_NEW; reject cross-tenant switches. Disable Open Session in View. Application repository queries also filter school_id. Test reused pooled connections, missing context, forged identifiers and cross-tenant references using actual runtime role.
- Internal admin has separate endpoint and capability; no unrestricted finance table access. Background job dispatcher can enumerate enabled tenant IDs through a narrowly scoped control-plane capability, then process each tenant in a separate verified tenant transaction. No generic BYPASSRLS worker. Document access via backend authorization + private object paths school UUID/document UUID, short-lived signed URLs, MIME/size validation and quarantine when required. Storage service credential isolated to adapter; signed URL is bearer access until expiry. Never authorize storage access solely by client path.

## 3. Logical database catalog
This is the complete target logical catalog, not a migration to deploy all at once. Columns below are business fields, not exhaustive SQL. Every tenant-owned row inherits id, school_id, created_at; mutable rows add updated_at/version where required, actor fields where meaningful. UUID references use tenant-aware composite FK unless explicitly global. All money is NUMERIC(19,2), currency INR. Dates are DATE; event timestamps TIMESTAMPTZ. Status values explicitly constrained. Sensitive columns minimized. `U(...)` means a unique constraint within school unless described as global. Index all referencing FK paths and high-use tenant/date queries.

| Area | Table | Principal fields and invariants |
|---|---|---|
| Platform | schools | global id, code global unique, name, timezone, status, onboarding timestamps |
| Platform | app_users | global id, auth_subject global unique, status; no password storage |
| Platform | school_memberships | school_id, user_id global FK, role ACCOUNTANT, status; U(user_id); no self-escalation |
| Platform | platform_operators | global user_id, explicit permissions, status; no implicit membership |
| Platform | subscriptions | plan_code, status, starts_on, ends_on; no automatic payments |
| Platform | correspondent_contacts | verified mobile/email, status, verification timestamps, version; one active approver initially, changing authority requires trusted onboarding procedure |
| Settings | school_settings | unique school_id, contact/branding, currency, timezone, configuration version |
| Settings | academic_years | name, starts_on, ends_on, status; valid dates, U(name), nonoverlap as policy |
| Settings | financial_years | label, starts_on, ends_on, status; nonoverlap, valid dates |
| Settings | classes | name, display_order, active; U(name) |
| Settings | sections | class_id, name, active; U(class_id,name) |
| Settings | fee_categories | code, name, active; U(code), mapping to revenue account |
| Settings | expense_categories | code, name, active; U(code), mapping to expense account |
| Settings | income_categories | code, name, active; U(code), mapping to income account |
| Settings | payment_methods | code, enabled; CASH/UPI/BANK_TRANSFER/CHEQUE initially |
| Students | students | admission_no, name, admission_date, status, financial_notes; U(admission_no); archive not delete |
| Students | guardians | student_id, name, mobile, WhatsApp mobile, relationship, consent status/time; minimize PII |
| Students | student_enrollments | student_id, academic_year_id, class_id, section_id, status, effective dates; enforce section belongs to class; one current enrollment per student/year, preserve history |
| Students | import_batches | purpose, source_document_id, status, counts, initiated_by, idempotency reference |
| Students | import_rows | batch_id, row_no, validation state, errors, resulting record reference; limit retention of raw PII |
| Fees | fee_structures | academic_year_id, class_id, label, version_no, status, effective date; U(year,class,label,version_no); activated versions immutable |
| Fees | fee_structure_items | structure_id, category_id, amount, mandatory, due schedule |
| Fees | fee_installment_templates | item_id, installment_no, amount, due_date; U(item_id,installment_no); totals equal item |
| Fees | fee_assignments | enrollment_id, source_item_id, category_id, assigned_amount, status, posting_ref; preserve original amount; avoid duplicate assignment |
| Fees | fee_installments | assignment_id, installment_no, due_date, amount; U(assignment_id,installment_no); sum matches obligation |
| Fees | fee_concessions | assignment_id, amount, reason, approval_id if required, journal_id, effective_date; posted corrections append-only |
| Fees | fee_payments | student_id, account_id, method, amount, financial_date, external_reference, status, journal_id; settled positive, cheque pending distinct |
| Fees | payment_allocations | payment_id, installment_id, amount; positive; sum equals allocated payment; validate same student; prevent over-allocation |
| Fees | cheques | payment_id, cheque_no, bank_label, received_date, status, cleared/rejected date, clearing journal reference; pending excluded from settled cash/bank |
| Fees | receipts | payment_id, receipt_number, numbering_scope, issued_at, immutable receipt snapshot, document_id, status; U(numbering_scope,receipt_number); one original receipt per settled payment |
| Fees | receipt_sequences | scope, next_number; U(scope), transactional row locking |
| Fees | refunds | original_payment_id, amount, account_id, reason, approval_id, refund journal_id, financial_date; cumulative refunds <= refundable amount |
| Fees | refund_allocations | refund_id, original_allocation_id, amount; preserve original allocation; prevent excess |
| Accounting | chart_of_accounts | code, name, account_type, parent_id, normal_side, postable, status; U(code); prevent hierarchy cycles |
| Accounting | financial_accounts | ledger_account_id, kind CASH/BANK, name, masked_identifier, bank_name, status; U(ledger_account_id); no bank login credentials |
| Accounting | journal_entries | financial_year_id, financial_day_id, financial_date, source_type, source_id, posting_kind, status, memo, reversed_entry_id, posted_at; U(source_type,source_id,posting_kind); immutable after posting |
| Accounting | journal_lines | journal_id, account_id, line_no, debit, credit, optional typed student/vendor/employee references; exactly one positive side, other zero; U(journal_id,line_no) |
| Accounting | idempotency_requests | actor_id, operation, key, request_hash, response_reference/status, timestamps; U(actor_id,operation,key); same key/different body rejected |
| Income | income_records | category_id, source, amount, account_id, method, financial_date, external_reference, journal_id, document_id, notes |
| Expenditure | vendors | code, name, contact, tax details only if needed, status; U(code) |
| Expenditure | expenses | category_id, vendor_id optional, amount, description, financial_date, payment state, journal_id, document_id; explicit paid vs accrued path |
| Expenditure | vendor_invoices | vendor_id, invoice_no, invoice_date, due_date, amount, journal_id, document_id; U(vendor_id,invoice_no); avoid duplicate expense recording |
| Expenditure | vendor_payments | vendor_id, account_id, amount, financial_date, method, reference, journal_id |
| Expenditure | vendor_payment_allocations | payment_id, invoice_id, amount; enforce same vendor, no excess |
| Salary | employees | employee_code, name, designation, department, joining_date, status, minimum payment details; U(employee_code) |
| Salary | salary_structures | employee_id, effective_from, version, configured components; version history |
| Salary | salary_records | employee_id, payroll_month, gross, deductions, net, status, accrual_journal_id; U(employee_id,payroll_month); immutable posted version, adjustments separate |
| Salary | salary_components | salary_record_id, type, label, amount; consistent with recorded net; advances separately accounted under agreed policy |
| Salary | salary_payments | salary_record_id, account_id, amount, method, financial_date, journal_id; no overpayment |
| Cash/bank | internal_transfers | from_account_id, to_account_id, amount, financial_date, journal_id; different accounts, no income/expense |
| Daily | financial_days | financial_date, financial_year_id, state, revision, opened_at, closed_at; U(financial_date); row lock coordinates posting/closing |
| Daily | daily_opening_records | day_id, revision, previous_approved_closing_id, status, approval_id, submitted_at; preserve versions |
| Daily | daily_closing_records | day_id, revision, ledger cutoff, status, approval_id, submitted_at; preserve versions |
| Daily | balance_snapshots | day_id, opening_id or closing_id (exactly one), account_id, expected_amount, observed_amount, discrepancy, reason; one per account/version; expected derived from ledger |
| Daily | reconciliation_records | snapshot_id, reason, resolution_status, adjustment_journal_id, approval_id; discrepancy never overwrites ledger |
| Approvals | approval_requests | request_type, canonical proposed payload, original revision/hash, requester_id, approver_contact_id/version, reason, status, expires_at, idempotency key; typed target reference where feasible |
| Approvals | approval_tokens | request_id, token_digest, expires_at, consumed_at, status; global token digest unique; no raw token |
| Approvals | approval_challenges | request_id, challenge_digest or provider reference, attempt_count, expires_at, verified_at; no plaintext OTP |
| Approvals | approval_events | request_id, actor type/id, action, timestamp, result, reason; append-only |
| Notifications | notification_outbox | event_type, aggregate reference, payload minimized, dedupe_key, state, attempts, next_attempt_at, lease_until, lease_token, last_error_code; U(dedupe_key); no raw OTP in general outbox |
| Notifications | notification_logs | outbox_id, channel, provider_message_id, status, attempts, timestamp, redacted error; unique provider webhook event deduplication |
| Notifications | whatsapp_logs | notification_id, receipt_id, recipient masked in views, delivery status and attempts; verified consent/template |
| Notifications | email_logs | notification_id, recipient, event_type, status, timestamps; redact provider errors |
| Documents | documents | storage_key, purpose, mime, size_bytes, checksum, status, created_by; U(storage_key); private tenant path, immutable finalized artifacts |
| Documents | document_links | document_id, typed target relation or separate link tables, purpose; validate parent school, deny unsupported target types |
| Audit | audit_logs | actor_id/type, action, entity_type/id, before/after redacted metadata, reason, approval_id, correlation_id, occurred_at; append-only, no UPDATE/DELETE/TRUNCATE grants |
| Reports | report_runs | report_type, period/filter, ledger cutoff/version, status, document_id, generated_by; finalized reports reproducible; draft preview distinguished |

Additional typed correction tables or allocation tables may be introduced during implementation only when an invariant requires them. Do not persist mutable duplicate totals as authoritative values; derive balances from obligations, settlement allocations and posted ledger. Optional projections are rebuildable and reconciled. Generic source/target IDs cannot carry a polymorphic FK; use typed links for integrity-sensitive associations and enforce existence/tenant consistency in posting workflow with tests.

## 4. ER diagrams (Mermaid)
### Identity and fees
```mermaid
erDiagram
  SCHOOLS ||--o{ SCHOOL_MEMBERSHIPS : contains
  APP_USERS ||--o{ SCHOOL_MEMBERSHIPS : belongs
  SCHOOLS ||--o{ STUDENTS : owns
  STUDENTS ||--o{ STUDENT_ENROLLMENTS : enrolls
  STUDENTS ||--o{ GUARDIANS : contacts
  ACADEMIC_YEARS ||--o{ STUDENT_ENROLLMENTS : year
  CLASSES ||--o{ SECTIONS : contains
  CLASSES ||--o{ FEE_STRUCTURES : configures
  FEE_STRUCTURES ||--o{ FEE_STRUCTURE_ITEMS : defines
  FEE_STRUCTURE_ITEMS ||--o{ FEE_ASSIGNMENTS : assigns
  STUDENT_ENROLLMENTS ||--o{ FEE_ASSIGNMENTS : owes
  FEE_ASSIGNMENTS ||--o{ FEE_INSTALLMENTS : schedules
  FEE_ASSIGNMENTS ||--o{ FEE_CONCESSIONS : adjusts
  STUDENTS ||--o{ FEE_PAYMENTS : pays
  FEE_PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
  FEE_INSTALLMENTS ||--o{ PAYMENT_ALLOCATIONS : settles
  FEE_PAYMENTS ||--o| RECEIPTS : issues
  FEE_PAYMENTS ||--o| CHEQUES : tracks
  FEE_PAYMENTS ||--o{ REFUNDS : reverses
  REFUNDS ||--o{ REFUND_ALLOCATIONS : allocates
```
### Accounting and operations
```mermaid
erDiagram
  FINANCIAL_YEARS ||--o{ FINANCIAL_DAYS : includes
  FINANCIAL_DAYS ||--o{ JOURNAL_ENTRIES : posts
  JOURNAL_ENTRIES ||--|{ JOURNAL_LINES : contains
  CHART_OF_ACCOUNTS ||--o{ JOURNAL_LINES : receives
  CHART_OF_ACCOUNTS ||--o| FINANCIAL_ACCOUNTS : represents
  FINANCIAL_ACCOUNTS ||--o{ FEE_PAYMENTS : receives
  FEE_PAYMENTS ||--o| JOURNAL_ENTRIES : settles
  INCOME_RECORDS ||--|| JOURNAL_ENTRIES : posts
  VENDORS ||--o{ VENDOR_INVOICES : bills
  VENDORS ||--o{ VENDOR_PAYMENTS : receives
  VENDOR_INVOICES ||--o{ VENDOR_PAYMENT_ALLOCATIONS : settles
  VENDOR_PAYMENTS ||--o{ VENDOR_PAYMENT_ALLOCATIONS : allocates
  EMPLOYEES ||--o{ SALARY_RECORDS : earns
  SALARY_RECORDS ||--o{ SALARY_PAYMENTS : settles
  FINANCIAL_DAYS ||--o{ DAILY_OPENING_RECORDS : opens
  FINANCIAL_DAYS ||--o{ DAILY_CLOSING_RECORDS : closes
  DAILY_OPENING_RECORDS ||--o{ BALANCE_SNAPSHOTS : observes
  DAILY_CLOSING_RECORDS ||--o{ BALANCE_SNAPSHOTS : observes
  FINANCIAL_ACCOUNTS ||--o{ BALANCE_SNAPSHOTS : reconciles
  APPROVAL_REQUESTS ||--o{ APPROVAL_EVENTS : records
  APPROVAL_REQUESTS ||--o{ APPROVAL_TOKENS : authorizes
  NOTIFICATION_OUTBOX ||--o{ NOTIFICATION_LOGS : delivers
  DOCUMENTS ||--o{ DOCUMENT_LINKS : attaches
```
Both views omit school_id on edges for legibility; tenant-aware FKs are mandatory. A journal source may generate separate journals for accrual, settlement and reversal; diagram shows the typical settlement link, not a prohibition on those later events.

## 5. Ledger and financial correctness
- A journal is constructed as DRAFT, then validated/posted atomically. At least two lines, positive debit/credit, equal total debit and credit, only active postable accounts, matching school and open financial day. Enforce via restricted posting interface and database constraint triggers/immutable guards (including insert of lines into posted journal, deletes, and header changes); ordinary runtime cannot bypass. Test final-state balance at transaction end, empty/one-line journal, concurrent modifications, rollback. Do not try to enforce cross-row balance with a simple CHECK constraint. A reversal is a new balanced journal referencing the original; full reversal uniqueness and partial refund rules enforced separately. No silent mutation of posted entries.
- Fee assignment accounting policy requires accountant sign-off: proposed receivable recognition at approved obligation, payment Dr cash/bank Cr receivable; discounts/reversals adjust the appropriate receivable/income accounts based on approved policy. Revenue recognition and collection reports are different metrics. Separate cash-flow reports from accrual income/expense; label clearly. Never count paying a vendor invoice or salary liability again as a newly incurred expense. Internal transfers net zero across school funds. No balancing plug or undocumented suspense entry. Opening migration balances require verified opening trial balance and fee/payable detail reconciliation; do not recreate historical income by importing prior balances.
- Settled fee payment, allocations, receipt number/snapshot, journal, audit and outbox in one transaction. Pending cheques produce acknowledgement only, not settled receipt, until clearance; clearing, rejection, and subsequent reversal distinct. Refund cannot exceed eligible original payment allocations. No unallocated overpayment in initial default; explicit advance/credit workflow would require policy review. No silent discounts. Use database row locks on obligations/sequence/day in a documented order; validate remaining amount after acquiring locks. Unique idempotency scope (tenant, actor, operation, key) plus request hash; repeated same payload returns same outcome; changed payload conflicts. Retain durable uniqueness for posted business reference independent of idempotency expiry. Reference numbers from banks are not necessarily globally unique. Use exact decimal validation and bounded inputs.
- Lock financial_day row in posting and closing transactions to prevent posting/closing races. Proposed safe initial policy: approved opening required before posting; closing submission blocks further postings until approval or rejection; rejection returns day to open after audited review; approved closure immutable; corrections through current-day adjustments or explicitly authorized reopening/versioned reports. Do not overwrite recorded actual balance with expected balance. Next day opening references approved closing; exception if absent requires explicitly authorized procedure. Policy must be checked with schools before launch because strict approval can interrupt school operations.
- Reports must use ledger and authoritative operational records at consistent snapshot/cutoff. Daily finalized reports immutable by revision, labels draft/unapproved/approved, adjusted versions preserve history. Receipt reprint never posts payment. Include cash movement, fee arrears, payable balances, discrepancies and management summary; do not conflate receivable collections with accrual revenue.

## 6. External integrations and approval security
- Outbox row committed in same transaction as financial action. Worker polls eligible tenant rows using bounded claim with SKIP LOCKED, leases and fencing tokens; commit claim before provider call, then record result in another tenant transaction. Exponential retry with max attempts, dead-letter state, operator redrive with audit. At-least-once execution; use provider idempotency where available, unique artifact keys and webhook event dedupe; uncertain outcomes reconcile instead of claiming exactly-once delivery. External failure cannot roll back finance. Bound retry volume and monitor oldest job. PDF renderer consumes immutable receipt snapshot.
- Correspondent token cryptographically random (>=128 bits), store digest only, expiry and single use. GET merely opens page; never approves. Exchange token for short-lived restricted session; remove token from URL, no third-party analytics, redact logs/referrers. OTP provider or keyed digest with rate limits, expiry, attempt limit, verified destination; OTP is not stored plaintext. If delivery needs token/OTP material, use narrowly scoped encrypted transient payload or provider-generated challenge; redact and delete promptly. Approve/reject POST validates identity, request version/hash, expiry, target current state, authorization and one-time consumption atomically with action and audit. Stale approvals fail; retries/resends audited and throttled. Contact changes verified via trusted process, not self-service bypass. Use signed provider webhooks, replay protection and dedupe. Secure approval pages no-store, safe error messages and no financial details before verification.
- Official WhatsApp Business API consent/templates; transactional email service; SMS/OTP provider chosen after pricing, delivery, Indian messaging requirements and security review. No provider credential in code. No live integrations until test/sandbox acceptance and consent procedure. Document generation and downloads private, tenant authorization on each request; backups include object data, not just database.

## 7. Indexes, operational and release controls
- Index tenant-first filters and FK keys: students(school_id,admission_no), enrollments(school_id,academic_year_id,class_id,status), payments(school_id,financial_date,id), allocations(school_id,installment_id), journal entries(school_id,financial_date,id), lines(school_id,account_id,journal_id), receipts(school_id,numbering_scope,receipt_number), salary records(school_id,payroll_month,status), vendor invoices(school_id,vendor_id,due_date), approval requests(school_id,status,expires_at), outbox(school_id,state,next_attempt_at), audit(school_id,occurred_at,id). Add actual query-plan driven indexes; avoid redundant duplicates with unique constraints.
- Separate dev/staging/prod credentials and project IDs, no real student data in dev/staging. TLS verified, least privilege, rate limiting at app/edge, secret scanning, dependency review, non-root container, restricted actuator endpoints, PII redaction. Alert on 5xx, DB saturation, outbox backlog, backup failure, closing discrepancies. Avoid sending PII to error-monitoring services. Data retention and secure export agreed with schools. Plan production backup including independent encrypted copies, document recovery, tested restoration, PITR where suitable. Proposed recovery target RPO <= 15 minutes / RTO <= 4 hours subject to plan capability, operational tests and customer agreement; no guarantee until validated. Test restoring to separate environment with no live outbound notifications. Document tenant recovery/export strategy without overwriting other schools.
- Load-test against agreed workload: initial reference 20 schools * 1,000 students, 240,000 annual fee payments illustrative, concurrent receipts, reports and closing. Measure p95, DB connections, correctness under load. Proposed baseline p95 < 500ms for ordinary API reads and < 1s for settled payment save under a measured representative load, excluding external job delivery; no guarantee before measurements.
- Git CI: compile, unit tests, real PostgreSQL integration tests, security/architecture tests, migration tests, secret/dependency checks. Verify required suites executed; no skipped suite accepted. Build from clean checkout. Production deploy only with approved migrations, rollback/forward-fix plan, database backup, staging verification, secrets supplied securely and operational handover.

## 8. Build sequence and gates
1. Foundation: scaffold, dev PostgreSQL, Flyway roles/schema, tenant/user/membership/settings basics, JWT auth, RLS, API error handling, audit, CI and real PostgreSQL isolation tests. No financial UI or external messages yet.
2. Accounting core: chart, accounts, days, journal, posting rules, idempotency, transaction/outbox primitive; tests for balancing, immutability, race/rollback and financial-day locks. Finalize accounting policy before production use.
3. Students and fees: enrollment/import, versioned assignments, installments, concessions, receipts, partial payment, cheque/refund, reconciliation tests; integrate frontend contracts.
4. Other income, expenditure/vendor, salary, cash/bank: financial postings and liabilities, no double counting; validate with accountant scenarios.
5. Daily opening/closing and correspondent approvals: secure token and challenge, version binding, reconciliation, no posting after closure, reports and worker.
6. PDF/Excel, reports, notifications, storage, operational/admin UI and integration. Complete end-to-end pilot with synthetic datasets, then one controlled school pilot before remaining four.
7. Production review: independent security and accountant review, privacy/contracts, backup restore evidence, load test, support workflow, data import and opening balance reconciliation; no production-ready claims until gate passes.

## 9. Decisions delegated vs external blockers
Engineering baseline selected: shared DB and strict RLS, exact decimal money, UUIDs, versioned enrollment/fees, central ledger, append-only corrections, transaction outbox, session/direct JDBC, no direct business Data API, restricted runtime role and separated environments. No additional routine approval needed.
External release blockers: accountant validates recognition basis, chart, fee adjustments/refunds, advances, payroll/statutory handling, migration balances; schools validate approval delays, closed-day exceptions, receipt numbering and required reports; authorized professional reviews privacy/data protection obligations and retention; production host/pricing, SMS/WhatsApp consent and provider requirements, RPO/RTO, independent security review and real recovery tests. These are not marked confirmed merely because the architect selected defaults.

## 10. Technical references
- PostgreSQL RLS: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- PostgreSQL CREATE POLICY: https://www.postgresql.org/docs/current/sql-createpolicy.html
- PostgreSQL composite constraints: https://www.postgresql.org/docs/current/sql-createtable.html
- PostgreSQL constraint triggers: https://www.postgresql.org/docs/15/sql-createtrigger.html
- Supabase database connections: https://supabase.com/docs/guides/database/connecting-to-postgres
- Supabase Spring Boot integration: https://supabase.com/docs/guides/getting-started/quickstarts/spring-boot

This document is an engineering design, not executable SQL, verified implementation or legal/accounting certification. Physical migrations and test evidence will be reviewed incrementally.
