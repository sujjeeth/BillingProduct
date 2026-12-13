# Table-level data dictionary

Target physical design for PostgreSQL 17. The nine V1 tables, [four V4 identity tables](shared-identity.md) and [V5 membership permissions](shared-authorization.md) are implemented. Proposed restrictions on their state transitions, commands and indexes take effect in later migrations. The checked-in migrations and release contract are authoritative for current grants and constraints.

## Reading a table entry

Unless specified otherwise, every table has `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` and `created_at timestamptz NOT NULL DEFAULT now()`. The implemented membership_permissions.created_at uses statement_timestamp() for grant timing. Every table except schools, app_users, actor_identities and platform_operators also has `school_id uuid NOT NULL REFERENCES schools(id)`, `UNIQUE(school_id,id)`, forced RLS and no cascading deletes. Those common columns are part of each entry. All unmarked columns are NOT NULL with no default. A trailing ? means NULL is permitted, default NULL. An equals sign gives the only other default. A field written `column→table` is a uuid FK using (school_id,column) to (school_id,id) for tenant targets and (column) to (id) for global targets. Repeated references to immutable historical rows survive retirement. FK actions default to NO ACTION. Parent pointers use the same tenant rule.

`money2` denotes PostgreSQL numeric(19,2) with a finite-value constraint. The input interface takes an unscaled numeric or decimal string and checks exact paise **before** assignment to typmod, which would otherwise round. Reject NaN and out-of-range values. Manual observations require INR. Negative observations require the scoped authorized overdraft policy for that date. Amounts described as positive must be greater than zero. BigDecimal computations use exact decimal arithmetic.

U and I denote UNIQUE and B-tree indexes prefixed with school_id. G-U and G-I omit the prefix. U() means UNIQUE(school_id). “WHERE present” means IS NOT NULL on the indicated field. Create a referencing-side index for each FK if an existing index lacks that leading column sequence. For the global school FK a tenant-prefixed unique index suffices. Identity bootstrap must also support subject-first lookup. Case-normalized uniqueness or prefix search uses an explicitly chosen deterministic collation and normalization policy, fixed before import. Use qualified schema names for functions/operators in migrations.

The lifecycle column defines allowed transitions and the state enum for stored state labels. Implement allowed-value CHECKs, guarded transitions and the cross-row command/trigger rules in the companion specifications. “Derived” statuses are query results. No UPDATE or DELETE is allowed on immutable evidence through a normal role. Defaults such as active remain explicit in individual rows. State, digest, reason and payload schemas are validated at write. Digests for integrity use SHA-256 or versioned keyed digests where secrecy is required. Bytea ciphertext carries a versioned AEAD envelope.

Each entry names its access policy family (I, O, T, L, Q, B, W, D, A) and retention class (C, F, P, A, S, B). Their exact permissions, deletion gates and hold behavior are defined in [Security](security.md) and [Privacy and recovery](recovery.md). Module ownership is code ownership. SQL write grants follow command roles.

## Identity and school administration

### schools

Tenant registry (V1, global). Module **tenant**. Access **I**, retention **C**.

- **Columns** `code varchar(40), name varchar(160), timezone text='Asia/Kolkata', status text`.
- **Keys, indexes and rules** G-U(code); lookup PK.
- **Lifecycle** ACTIVE ↔ INACTIVE; deactivate blocks new access.

### app_users

Local pseudonymous mapping to verified issuer subject (V1, global). Module **auth**. Access **I**, retention **P**.

- **Columns** `auth_subject uuid, status text`.
- **Keys, indexes and rules** G-U(auth_subject); one configured issuer per environment.
- **Lifecycle** ACTIVE ↔ INACTIVE; suspend before new membership resolution.

### school_memberships

Accountant assignment (V1). Module **tenant**. Access **I**, retention **C**.

- **Columns** `user_id→app_users, role text, status text`.
- **Keys, indexes and rules** U(user_id); G-I(user_id); CHECK role='ACCOUNTANT'.
- **Lifecycle** ACTIVE ↔ INACTIVE; retain referenced actors.

### membership_events

Assignment history (V4). V5 records PERMISSION_GRANTED and PERMISSION_REVOKED. Module **tenant**. Access **O**, retention **A**.

- **Columns** `membership_id→school_memberships, by_operator_id→platform_operators, change_code text, before_digest bytea?, after_digest bytea`.
- **Keys, indexes and rules** I(membership_id,created_at); bounded change-code list.
- **Lifecycle** Append on each trusted change.

### platform_operators

Trusted onboarding authority (V4, global). Module **tenant**. Access **O**, retention **A**.

- **Columns** `user_id→app_users, capability text, status text`.
- **Keys, indexes and rules** G-U(user_id,capability); capability ∈ ONBOARD,VERIFY_CONTACT.
- **Lifecycle** ACTIVE → REVOKED; no implicit school membership.

### membership_permissions

Operation grants within fixed accountant role (V5). Module **tenant**. Access **O**, retention **C**.

- **Columns** `membership_id→school_memberships, permission text, granted_by→platform_operators, revoked_at timestamptz?`.
- **Keys, indexes and rules** U(membership_id,permission) WHERE revoked_at IS NULL; permission from versioned server allowlist excluding decision authority.
- **Lifecycle** GRANTED → REVOKED; historical row retained.

### invitations

Trusted one-time invitation tracking. Module **auth**. Access **O**, retention **S**.

- **Columns** `subject_ref uuid?, destination_hmac bytea, expires_at timestamptz, accepted_at timestamptz?, issued_by→platform_operators, provider_ref text?, status text`.
- **Keys, indexes and rules** U(provider_ref) WHERE present; expires_at>created_at; verify provider subject before linking.
- **Lifecycle** ISSUED → ACCEPTED/REVOKED/EXPIRED.

### school_settings

School configuration (V1). Module **settings**. Access **T**, retention **C**.

- **Columns** `display_name varchar(120), currency varchar(3)='INR', timezone varchar(64)='Asia/Kolkata', version bigint=0, updated_at timestamptz=now()`.
- **Keys, indexes and rules** U() one per school; nonblank label, fixed currency and zone; CAS version.
- **Lifecycle** Update increments version with correlated audit.

### academic_years

Academic calendar (V1). Module **settings**. Access **T**, retention **C**.

- **Columns** `name varchar(80), starts_on date, ends_on date, status text`.
- **Keys, indexes and rules** U(name); CHECK ends_on≥starts_on; EXCLUDE overlapping inclusive school date ranges.
- **Lifecycle** PLANNED → ACTIVE → CLOSED; referenced history retained.

### financial_years

Accounting year (V1) and proposed period gate. Module **settings**. Access **T**, retention **F**.

- **Columns** `label varchar(80), starts_on date, ends_on date, status text`.
- **Keys, indexes and rules** U(label); same date exclusion as academic_years; closure takes exclusive parent lock.
- **Lifecycle** PLANNED → ACTIVE → CLOSED; reopen only by approved revision.

### classes

Class catalog (V1). Module **settings**. Access **T**, retention **C**.

- **Columns** `name varchar(80), display_order int=0, active boolean=true`.
- **Keys, indexes and rules** U(name); archived reference stays valid.
- **Lifecycle** Active → archived.

### sections

Class sections (V1). Module **settings**. Access **T**, retention **C**.

- **Columns** `class_id→classes, name varchar(80), active boolean=true`.
- **Keys, indexes and rules** U(class_id,name); add U(class_id,id) for enrollment FK.
- **Lifecycle** Active → archived.

### actor_identities

Verified person linkage for separation of duties (V4, global). Module **auth**. Access **O**, retention **P**.

- **Columns** `user_id→app_users, identity_hmac bytea, assurance text, verified_at timestamptz, reviewed_by→platform_operators`.
- **Keys, indexes and rules** G-U(user_id); G-I(identity_hmac); keyed stable identity from trusted registration; restrict lookup to equality inside verifier.
- **Lifecycle** Immutable in V4–V6. A future supersession procedure requires trusted review and an approved migration.

## People and fee schedules

### students

Minimal student billing identity. Module **student**. Access **T**, retention **P**.

- **Columns** `admission_no text, name text, admission_date date, status text`.
- **Keys, indexes and rules** U(admission_no); I(lower(name) text_pattern_ops,id); exact admission or prefix search.
- **Lifecycle** ACTIVE → LEFT/ARCHIVED.

### guardians

Verified guardian communication consent. Module **student**. Access **T**, retention **P**.

- **Columns** `student_id→students, label text, destination_cipher bytea, channel text, consent_at timestamptz?, revoked_at timestamptz?, evidence_ref text?`.
- **Keys, indexes and rules** I(student_id,channel); verified consent covers purpose and channel before send.
- **Lifecycle** PENDING → VERIFIED → REVOKED.

### student_enrollments

Dated placement history. Module **student**. Access **T**, retention **P**.

- **Columns** `student_id→students, year_id→academic_years, class_id→classes, section_id→sections?, starts_on date, ends_on date?`.
- **Keys, indexes and rules** U(student_id,year_id,starts_on); at most one open interval per student/year; FK(school_id,class_id,section_id) to sections(school_id,class_id,id); EXCLUDE overlapping inclusive ranges per student/year; within calendar.
- **Lifecycle** New interval on move; end previous interval under student lock.

### import_batches

Synthetic or approved roster import provenance. Module **student**. Access **T**, retention **P**.

- **Columns** `document_id→documents, requested_by→school_memberships, input_digest bytea, purpose text, status text`.
- **Keys, indexes and rules** U(purpose,input_digest); bound file size and parsed row count.
- **Lifecycle** STAGED → VALIDATED → APPLIED/FAILED.

### import_rows

Short-lived validated import outcome. Module **student**. Access **T**, retention **P**.

- **Columns** `batch_id→import_batches, row_no int, error_code text?, student_id→students?`.
- **Keys, indexes and rules** U(batch_id,row_no); row_no>0; no raw spreadsheet cell dump.
- **Lifecycle** Recorded → purged after reconciliation.

### categories

Fee, other income and expense classifications. Module **settings**. Access **T**, retention **C**.

- **Columns** `kind text, code text, name text, ledger_account_id→chart_of_accounts, active boolean=true`.
- **Keys, indexes and rules** U(kind,code); kind ∈ FEE,INCOME,EXPENSE; enforce account type in command.
- **Lifecycle** Active → archived; freeze mapping used by each posting.

### payment_methods

Allowed settlement methods. Module **settings**. Access **T**, retention **C**.

- **Columns** `code text, enabled boolean=true`.
- **Keys, indexes and rules** U(code); code ∈ CASH,UPI,BANK_TRANSFER,CHEQUE.
- **Lifecycle** Enable/disable for new settlements.

### fee_structures

Versioned class fee schedule. Module **fee**. Access **T**, retention **F**.

- **Columns** `year_id→academic_years, class_id→classes, family_code text, version_no int, effective_on date, status text`.
- **Keys, indexes and rules** U(year_id,class_id,family_code,version_no); version_no>0. Enforce one ACTIVE revision per year/class/family with a partial unique index. Activation and supersession share the family lock. Future-dated proposals stay draft until effective. Existing assignments keep their issued version.
- **Lifecycle** DRAFT → ACTIVE → SUPERSEDED; freeze activated version and children.

### fee_structure_items

Components of a schedule. Module **fee**. Access **T**, retention **F**.

- **Columns** `structure_id→fee_structures, category_id→categories, component_code text, amount money2, mandatory boolean=true`.
- **Keys, indexes and rules** U(structure_id,component_code); stable component code across schedule revisions; positive; category.kind=FEE.
- **Lifecycle** Editable only while parent draft.

### fee_installment_templates

Schedule subdivisions. Module **fee**. Access **T**, retention **F**.

- **Columns** `item_id→fee_structure_items, seq int, amount money2, due_on date`.
- **Keys, indexes and rules** U(item_id,seq); seq>0; positive; deferred sum=parent amount at activation.
- **Lifecycle** Freeze with parent.

### fee_assignments

Versioned assessed obligation per enrollment/component. Module **fee**. Access **L**, retention **F**.

- **Columns** `enrollment_id→student_enrollments, item_id→fee_structure_items, lineage uuid, obligation_key text, selection_basis text, approval_evidence_ref text?, version_no int, supersedes_id→fee_assignments?, assessed money2, event_id→financial_events, replaces_amount money2=0`.
- **Keys, indexes and rules** U(lineage,version_no); U(supersedes_id) WHERE present; U(enrollment_id,item_id,version_no); positive; U(obligation_key,version_no), with deterministic key from student UUID, academic year, fee family and stable component code. Supersession must reference the immediately preceding version in the same lineage; issuing transaction verifies class/year, activated schedule and optional selection.
- **Lifecycle** Issue v1; append linked adjustment version and post delta; retain old obligations.

### fee_installments

Collectible installment and due date. Module **fee**. Access **L**, retention **F**.

- **Columns** `assignment_id→fee_assignments, seq int, due_on date, amount money2`.
- **Keys, indexes and rules** U(assignment_id,seq); I(due_on,id); positive; reconcile schedule to assignment.
- **Lifecycle** Issued → outstanding/partial/settled derived from allocations and corrections.

## Collections and corrections

### fee_payments

Student collection intent and settlement. Module **fee**. Access **L**, retention **F**.

- **Columns** `student_id→students, account_id→financial_accounts, method_id→payment_methods, amount money2, financial_date date, collection_ref uuid, bank_ref text?, event_id→financial_events?, status text, received_on date`.
- **Keys, indexes and rules** U(collection_ref); U(event_id) WHERE present; I(student_id,financial_date,id); positive; settlement event required when SETTLED.
- **Lifecycle** PENDING → SETTLED/REJECTED; immutable after settlement.

### payment_allocations

Apply a settlement to installments. Module **fee**. Access **L**, retention **F**.

- **Columns** `payment_id→fee_payments, installment_id→fee_installments, amount money2`.
- **Keys, indexes and rules** U(payment_id,installment_id); positive; same student; locked deferred payment total and receivable cap.
- **Lifecycle** Immutable settlement detail.

### cheques

Pending cheque identification and clearance. Module **fee**. Access **L**, retention **F**.

- **Columns** `payment_id→fee_payments, instrument_cipher bytea, received_on date, resolved_on date?, status text`.
- **Keys, indexes and rules** U(payment_id); method=CHEQUE; valid resolution dates.
- **Lifecycle** PENDING → CLEARED/REJECTED; later dishonour is a new linked correction.

### fee_concessions

Approved reduction against eligible installment. Module **fee**. Access **L**, retention **F**.

- **Columns** `award_id→concession_awards, installment_id→fee_installments, eligible_basis money2, amount money2, reason_code text`.
- **Keys, indexes and rules** U(award_id,installment_id); positive and ≤ frozen eligible_basis and current open principal. One immutable effect per approved installment. Reconcile sum to award event.
- **Lifecycle** Committed on application; corrections append a separate event.

### refunds

Actual payout of previously settled fees. Module **fee**. Access **L**, retention **F**.

- **Columns** `payment_id→fee_payments, account_id→financial_accounts, amount money2, decision_id→approval_decisions, event_id→financial_events`.
- **Keys, indexes and rules** U(decision_id); U(event_id); positive; refundable original collections cap.
- **Lifecycle** Posted once on confirmed payout; otherwise retain unexecuted request.

### refund_allocations

Trace repayment to original applications. Module **fee**. Access **L**, retention **F**.

- **Columns** `refund_id→refunds, allocation_id→payment_allocations, amount money2`.
- **Keys, indexes and rules** U(refund_id,allocation_id); positive; same payment; cumulative refunds≤original allocation.
- **Lifecycle** Immutable with refund.

### document_sequences

Transactional fiscal numbering for receipts and other numbered documents. Module **document**. Access **L**, retention **F**.

- **Columns** `year_id→financial_years, kind text, series text, next_no bigint=1`.
- **Keys, indexes and rules** U(year_id,kind,series); next_no>0; lock counter before issue.
- **Lifecycle** Increment inside issuing transaction; preserve voided numbers.

### receipts

Immutable original receipt snapshot. Module **fee**. Access **L**, retention **F**.

- **Columns** `payment_id→fee_payments, sequence_id→document_sequences, serial bigint, snapshot jsonb, issued_at timestamptz=now(), document_id→documents?`.
- **Keys, indexes and rules** U(payment_id); U(sequence_id,serial); positive serial; schema-versioned minimised snapshot.
- **Lifecycle** Issued once at settlement; renderer links immutable artifact, reprint has no posting.

### fee_adjustments

Signed change of installment principal or settlement application. Module **fee**. Access **L**, retention **F**.

- **Columns** `installment_id→fee_installments, allocation_id→payment_allocations?, event_id→financial_events, seq int, kind text, signed_delta money2, decision_id→approval_decisions`.
- **Keys, indexes and rules** U(event_id,seq); nonzero; PRINCIPAL_DELTA or COLLECTION_UNWIND; latter must identify original allocation; recheck unrefunded remainder.
- **Lifecycle** Append with accounting correction; never amend posted allocations.

## Ledger and day control

### chart_of_accounts

School chart and hierarchy. Module **accounting**. Access **T**, retention **F**.

- **Columns** `code text, name text, kind text, parent_id→chart_of_accounts?, normal_side char(1), postable boolean, active boolean=true, mapping_version int=1`.
- **Keys, indexes and rules** U(code); kind ∈ ASSET,LIABILITY,EQUITY,INCOME,EXPENSE; side D/C; reject parent cycle under chart lock.
- **Lifecycle** Activate → archive; prohibit reclassification once posted.

### financial_accounts

School cash box or bank book. Module **cashbank**. Access **T**, retention **F**.

- **Columns** `ledger_account_id→chart_of_accounts, kind text, name text, masked_identifier text?, active boolean=true`.
- **Keys, indexes and rules** U(ledger_account_id); U(name); kind CASH/BANK; require active postable asset.
- **Lifecycle** Activate → archive after reconciliation.

### financial_days

Posting and closing fence within a fiscal year. Module **dailyoperations**. Access **L**, retention **F**.

- **Columns** `year_id→financial_years, financial_date date, state text, revision int=1`.
- **Keys, indexes and rules** U(financial_date); date within year; revision>0; period then day lock on every post.
- **Lifecycle** AWAITING_OPEN → OPEN → CLOSING → CLOSED; controlled reopen increments revision.

### financial_events

Durable business posting identity. Module **accounting**. Access **L**, retention **F**.

- **Columns** `kind text, source_key uuid, financial_date date, day_id→financial_days, actor_id→school_memberships, posted_seq bigint`.
- **Keys, indexes and rules** U(kind,source_key); U(posted_seq); increasing sequence allocated under school posting counter lock; validate typed source at commit.
- **Lifecycle** Built and finalized in single transaction; immutable.

### posting_counters

School-wide committed report watermark. Module **accounting**. Access **L**, retention **F**.

- **Columns** `last_seq bigint=0`.
- **Keys, indexes and rules** U(); last_seq≥0; update only inside posting command.
- **Lifecycle** Monotonic on commit; rollbacks restore prior value.

### journal_entries

Journal header and reversal relationship. Module **accounting**. Access **L**, retention **F**.

- **Columns** `event_id→financial_events, posting_kind text, state text, posted_at timestamptz?, mapping_version int`.
- **Keys, indexes and rules** U(event_id,posting_kind); journal_reversals is the sole typed reversal link; both headers must be posted in the same school.
- **Lifecycle** DRAFT → POSTED within one transaction; posted frozen.

### journal_lines

Exact debits and credits. Module **accounting**. Access **L**, retention **F**.

- **Columns** `journal_id→journal_entries, account_id→chart_of_accounts, line_no int, debit money2=0, credit money2=0`.
- **Keys, indexes and rules** U(journal_id,line_no); I(account_id,journal_id); line_no>0; exactly one positive side, other zero.
- **Lifecycle** Mutable only on draft header; final-state deferred validation.

### journal_reversals

Authorized correcting operation. Module **accounting**. Access **L**, retention **F**.

- **Columns** `original_id→journal_entries, reversal_id→journal_entries, decision_id→approval_decisions, reason_code text`.
- **Keys, indexes and rules** U(original_id); U(reversal_id); U(decision_id); original_id differs from reversal_id; prohibit reversal chains; exact negated original legs must agree.
- **Lifecycle** Append on application; original and reversal both survive.

### idempotency_requests

Canonical intent and replayable result. Module **accounting**. Access **L**, retention **F**.

- **Columns** `actor_id→school_memberships?, contact_id→management_contacts?, session_binding bytea?, operation text, key uuid, request_hash bytea, event_id→financial_events?, response jsonb?, status text`.
- **Keys, indexes and rules** Require exactly one principal. U(actor_id,operation,key) for accountants. U(contact_id,session_binding,operation,key) for restricted attempts. Require session_binding when contact_id is present and forbid it on accountant receipts. Use protected version/session binding and fresh authority for receipt recovery. Enforce digest length 32 and a typed result when DONE.
- **Lifecycle** Within write transaction CLAIMED → DONE; rollback removes claim.

### internal_transfers

Movement between two school accounts. Module **cashbank**. Access **L**, retention **F**.

- **Columns** `from_id→financial_accounts, to_id→financial_accounts, amount money2, event_id→financial_events`.
- **Keys, indexes and rules** U(event_id); from_id≠to_id; positive; both active.
- **Lifecycle** Posted → correction via reversal.

### day_statements

Versioned opening or closing statement. Module **dailyoperations**. Access **L**, retention **F**.

- **Columns** `day_id→financial_days, kind text, revision int, predecessor_id→day_statements?, cutoff bigint, submitted_by→school_memberships, request_id→approval_requests, state text, coverage_digest bytea, exception_decision_id→approval_decisions?, exception_reason text?, opening_event_id→financial_events?`.
- **Keys, indexes and rules** U(day_id,kind,revision); U(request_id); OPENING/CLOSING; preceding accepted closing required for opening except approved bootstrap. A closing exception must bind exact day, statement revision, cutoff, coverage and discrepancy set, reason and independent decision.
- **Lifecycle** SUBMITTED → APPROVED/REJECTED; new immutable revision per resubmission.

### balance_snapshots

Per-account expected and independently observed balance. Module **dailyoperations**. Access **L**, retention **F**.

- **Columns** `statement_id→day_statements, account_id→financial_accounts, expected money2, observed money2?, observation_at timestamptz?, slot_id→bank_observation_slots?, observed_revision_id→bank_observation_revisions?, coverage text, digest bytea, reason text?`.
- **Keys, indexes and rules** U(statement_id,account_id); signed amounts; discrepancy derived as observed−expected; reason required if different. For a bank account freeze the closing/opening slot, effective revision or explicit gap and approval/coverage evidence at cutoff. For a cash count retain its independent source. No amount for a missing or unavailable observation.
- **Lifecycle** Freeze with statement.

### reconciliation_records

Investigated discrepancy. Module **dailyoperations**. Access **L**, retention **F**.

- **Columns** `snapshot_id→balance_snapshots?, observed_revision_id→bank_observation_revisions?, book_cutoff bigint, opened_by→school_memberships, disposition text?, decision_id→approval_decisions?, adjustment_id→financial_events?, status text`.
- **Keys, indexes and rules** I(status,id); require snapshot or revision, validate any pair against the same account. One open case per comparison of account, evidence and cutoff; adjustment event matches approved correction.
- **Lifecycle** OPEN → INVESTIGATING → RESOLVED/APPROVED_EXCEPTION.

## Income, payables and payroll

### income_records

Other income received. Module **income**. Access **L**, retention **F**.

- **Columns** `category_id→categories, account_id→financial_accounts, method_id→payment_methods, amount money2, event_id→financial_events, document_id→documents?`.
- **Keys, indexes and rules** U(event_id); positive; category.kind=INCOME.
- **Lifecycle** Posted; append correction.

### vendors

Vendor billing identity. Module **expenditure**. Access **T**, retention **P**.

- **Columns** `code text, name text, contact_cipher bytea?, active boolean=true`.
- **Keys, indexes and rules** U(code); I(lower(name) text_pattern_ops,id); minimise tax details.
- **Lifecycle** Active → archived.

### expenses

Immediate direct paid expense. Module **expenditure**. Access **L**, retention **F**.

- **Columns** `category_id→categories, vendor_id→vendors?, account_id→financial_accounts, amount money2, document_id→documents?, event_id→financial_events, purchase_key uuid`.
- **Keys, indexes and rules** U(event_id); positive; category.kind=EXPENSE; mutually exclusive with invoice recognition of same purchase.
- **Lifecycle** Posted once; append correction.

### vendor_invoices

Accrued payable. Module **expenditure**. Access **L**, retention **F**.

- **Columns** `vendor_id→vendors, invoice_no text, invoice_on date, due_on date, category_id→categories, amount money2, event_id→financial_events, document_id→documents?, purchase_key uuid`.
- **Keys, indexes and rules** U(vendor_id,invoice_no); U(event_id); I(vendor_id,due_on,id); positive; due_on≥invoice_on.
- **Lifecycle** Posted; open/partial/paid derived.

### vendor_credits

Vendor credit against an invoice. Module **expenditure**. Access **L**, retention **F**.

- **Columns** `invoice_id→vendor_invoices, credit_no text, amount money2, event_id→financial_events`.
- **Keys, indexes and rules** U(invoice_id,credit_no); U(event_id); positive; lock invoice before applying.
- **Lifecycle** Posted with source evidence.

### vendor_payments

Settlement of one vendor's invoices. Module **expenditure**. Access **L**, retention **F**.

- **Columns** `vendor_id→vendors, account_id→financial_accounts, amount money2, event_id→financial_events`.
- **Keys, indexes and rules** U(event_id); positive; durable settlement source key.
- **Lifecycle** Posted after allocations validated.

### vendor_payment_allocations

Vendor settlement applications. Module **expenditure**. Access **L**, retention **F**.

- **Columns** `payment_id→vendor_payments, invoice_id→vendor_invoices, amount money2`.
- **Keys, indexes and rules** U(payment_id,invoice_id); positive; same vendor; sum and open-invoice cap.
- **Lifecycle** Immutable after post.

### employees

Payroll subject. Module **salary**. Access **T**, retention **P**.

- **Columns** `code text, name text, designation text?, joined_on date, active boolean=true`.
- **Keys, indexes and rules** U(code); I(lower(name) text_pattern_ops,id); omit unrestricted bank details.
- **Lifecycle** Active → left → archived.

### salary_structures

Versioned pay configuration. Module **salary**. Access **T**, retention **P**.

- **Columns** `employee_id→employees, version_no int, effective_from date, status text`.
- **Keys, indexes and rules** U(employee_id,version_no); U(employee_id,effective_from); select latest eligible version; validate components at activation.
- **Lifecycle** DRAFT → ACTIVE → SUPERSEDED.

### salary_structure_items

Versioned scheduled earning or deduction. Module **salary**. Access **T**, retention **P**.

- **Columns** `structure_id→salary_structures, code text, kind text, amount money2, account_id→chart_of_accounts`.
- **Keys, indexes and rules** U(structure_id,code); positive; kind EARNING/DEDUCTION; freeze on activation.
- **Lifecycle** Parent lifecycle.

### payroll_periods

School monthly run. Module **salary**. Access **L**, retention **F**.

- **Columns** `month_start date, status text`.
- **Keys, indexes and rules** U(month_start); month_start is first of month.
- **Lifecycle** OPEN → CALCULATED → FINALIZED; later correction entries.

### salary_records

Accrued employee obligation. Module **salary**. Access **L**, retention **F**.

- **Columns** `period_id→payroll_periods, employee_id→employees, structure_id→salary_structures, gross money2, deductions money2, net money2, event_id→financial_events`.
- **Keys, indexes and rules** U(period_id,employee_id); U(event_id); gross−deductions=net≥0; validate component totals.
- **Lifecycle** Posted accrual; balance derived from settlement and adjustments.

### salary_components

Frozen actual pay components. Module **salary**. Access **L**, retention **P**.

- **Columns** `record_id→salary_records, code text, kind text, amount money2, account_id→chart_of_accounts`.
- **Keys, indexes and rules** U(record_id,code); positive; match record totals at commit.
- **Lifecycle** Immutable with accrual.

### salary_adjustments

Authorized payroll correction. Module **salary**. Access **L**, retention **F**.

- **Columns** `record_id→salary_records, net_delta money2, reason_code text, decision_id→approval_decisions, event_id→financial_events`.
- **Keys, indexes and rules** U(decision_id); U(event_id); nonzero; source supports exact component breakdown via journal.
- **Lifecycle** Append supplemental posting.

### salary_payments

One employee settlement. Module **salary**. Access **L**, retention **F**.

- **Columns** `employee_id→employees, account_id→financial_accounts, amount money2, event_id→financial_events`.
- **Keys, indexes and rules** U(event_id); positive.
- **Lifecycle** Posted once.

### salary_allocations

Apply payroll settlement to obligation. Module **salary**. Access **L**, retention **F**.

- **Columns** `payment_id→salary_payments, record_id→salary_records, amount money2`.
- **Keys, indexes and rules** U(payment_id,record_id); positive; same employee; locked sum ≤ adjusted net due.
- **Lifecycle** Immutable with payment.

## Management authorization

### management_contacts

Versioned signatory or report recipient principal (V4). Module **approvalnotification**. Access **Q**, retention **P**.

- **Columns** `person_key uuid, kind text, version_no int, identity_hmac bytea, status text, verified_by→platform_operators?, verified_at timestamptz?`.
- **Keys, indexes and rules** U(person_key,version_no); U(kind) WHERE kind=CORRESPONDENT and status=ACTIVE. U(person_key) WHERE status=ACTIVE. An independent verifier must check distinct identity against the exact requester before approval.
- **Lifecycle** PENDING → ACTIVE → SUPERSEDED/REVOKED; retain old versions.

### contact_destinations

Verified contact-specific channel. Module **approvalnotification**. Access **Q**, retention **P**.

- **Columns** `contact_id→management_contacts, channel text, address_cipher bytea, address_hmac bytea, verified_at timestamptz?, revoked_at timestamptz?`.
- **Keys, indexes and rules** U(contact_id,channel,address_hmac); authenticated encryption using tenant-specific key context.
- **Lifecycle** Pending → independently verified → revoked; changes create new row.

### contact_changes

Out-of-band contact recovery evidence. Module **approvalnotification**. Access **Q**, retention **A**.

- **Columns** `old_id→management_contacts?, proposed_id→management_contacts, initiated_by→platform_operators, verified_by→platform_operators?, evidence_id→documents, old_authority_decision→approval_decisions?, status text`.
- **Keys, indexes and rules** U(proposed_id); verifier≠initiator; any recovery override needs independently verified signatory evidence and second operator.
- **Lifecycle** REQUESTED → VERIFIED → ACTIVATED/DENIED; invalidate outstanding challenges.

### communication_policies

Purpose and permitted recipient. Module **approvalnotification**. Access **Q**, retention **C**.

- **Columns** `purpose text, destination_id→contact_destinations, valid_from timestamptz, valid_to timestamptz?, enabled boolean=true`.
- **Keys, indexes and rules** U(purpose,destination_id,valid_from); valid_to>valid_from; no approval delegation through report subscriptions.
- **Lifecycle** Enable → revoke/end.

### approval_requests

Request lineage and current decision candidate. Module **approvalnotification**. Access **Q**, retention **A**.

- **Columns** `kind text, requested_by→school_memberships, current_version int, status text, cancellation_reason_cipher bytea?, closed_at timestamptz?`.
- **Keys, indexes and rules** I(status,created_at,id); current_version>0; current version must exist at commit. Require a protected reason on cancellation by the authorized requester and a closing instant on terminal states.
- **Lifecycle** PENDING → APPROVED/REJECTED/EXPIRED/CANCELLED; revision invalidates old token.

### approval_versions

Immutable details displayed and signed. Module **approvalnotification**. Access **Q**, retention **A**.

- **Columns** `request_id→approval_requests, version_no int, requested_by→school_memberships, target_kind text, target_id uuid, target_revision bigint, contact_id→management_contacts, destination_id→contact_destinations, terms_schema text, requester_person_id→actor_identities, contact_generation bigint, decision_payload jsonb, impact money2?, digest bytea, expires_at timestamptz`.
- **Keys, indexes and rules** U(request_id,version_no); digest length 32; validate typed target, actor, destination ownership and financial impact; expires_at>created_at. Bank proposals carry null accounting impact. Require the exact versioned bank envelope and requester/contact proof binding.
- **Lifecycle** Append immutable version before challenge; supersede by new version.

### approval_tokens

Opaque request link exchange. Module **approvalnotification**. Access **Q**, retention **S**.

- **Columns** `version_id→approval_versions, token_digest bytea, expires_at timestamptz, consumed_at timestamptz?`.
- **Keys, indexes and rules** G-U(token_digest); no raw token; expiry bounded by version.
- **Lifecycle** ISSUED → EXCHANGED/EXPIRED; one scoped session.

### approval_sessions

Short-lived restricted correspondent session. Module **approvalnotification**. Access **Q**, retention **S**.

- **Columns** `version_id→approval_versions, token_id→approval_tokens, session_digest bytea, expires_at timestamptz, revoked_at timestamptz?, recipient_verified_at timestamptz?, assurance_method text?`.
- **Keys, indexes and rules** U(token_id); G-U(session_digest); expiry bounded by token/version.
- **Lifecycle** Create on exchange; revoke on decision, supersession or logout.

### approval_challenges

Decision-bound OTP verifier. Module **approvalnotification**. Access **Q**, retention **S**.

- **Columns** `session_id→approval_sessions, version_id→approval_versions, destination_id→contact_destinations, decision text, digest bytea, key_version int, expires_at timestamptz, tries int=0, generation int, state text`.
- **Keys, indexes and rules** U(session_id,generation); one LIVE per session; APPROVE/REJECT; 0≤tries≤5; cumulative resend budget per request/recipient.
- **Lifecycle** LIVE → USED/LOCKED/SUPERSEDED/EXPIRED.

### approval_decisions

Independent decision evidence. Module **approvalnotification**. Access **Q**, retention **A**.

- **Columns** `version_id→approval_versions, contact_id→management_contacts, challenge_id→approval_challenges, decision text, decided_at timestamptz=now(), evidence_hash bytea, rejection_reason_cipher bytea?, correlation_id uuid`.
- **Keys, indexes and rules** U(version_id); U(challenge_id); reconstruct version, recipient, action and actor separation under lock. Require a protected nonblank reason for rejected observation verification. Forbid a rejection reason on approval.
- **Lifecycle** Append on verified decision; final.

### approval_applications

Execution record independent of decision. Module **approvalnotification**. Access **L**, retention **A**.

- **Columns** `decision_id→approval_decisions, state text, event_id→financial_events?, bank_slot_id→bank_observation_slots?, bank_review_id→bank_observation_reviews?, applied_at timestamptz?, result_code text?`.
- **Keys, indexes and rules** U(decision_id). U(event_id) WHERE present. U(bank_review_id) WHERE present. Only approved decisions are eligible. For bank APPLIED require exactly the authorized typed slot or review result and null event_id. Require one effective consumption per approved target transition across lineages. For a single financial award APPLIED requires its event. For a bulk academic transition the approved run is the unique typed target and its item receipts bind each bounded child effect. APPLIED requires all authorized items resolved. Partial progress remains visible through the run.
- **Lifecycle** PENDING → APPLIED/STALE/FAILED; controlled retry on transient error.

## Manual observations and corrections

### bank_account_permissions

Tenant-account scope for the existing membership operation grant. Module **tenant**. Access **O**, retention **A**.

- **Columns** `permission_id→membership_permissions, account_id→financial_accounts, valid_from timestamptz, revoked_at timestamptz?`.
- **Keys, indexes and rules** U(permission_id,account_id) while live. Match the membership grant to this school, capability and BANK account at every read, write, replay and application.
- **Lifecycle** Grant then revoke. Keep the original grant and issuer through its permission reference.

### bank_observation_policies

Effective-dated applicability, recording windows and overdraft authority per account. Module **dailyoperations**. Access **B**, retention **A**.

- **Columns** `account_id→financial_accounts, revision int, effective_from date, effective_to date?, school_timezone text, calendar_version text, windows jsonb, overdraft_allowed boolean, close_profile jsonb, reminder_bounds jsonb, policy_digest bytea, authority_ref text`.
- **Keys, indexes and rules** U(account_id,revision). Disallow overlapping effective periods. Require a reviewed mandate, two distinct ordered windows, local calendar and explicit permitted late/close/reminder profile.
- **Lifecycle** Publish immutable policy terms. A successor applies prospectively. Preserve the historical mandate.

### bank_observation_slots

Two expected slots per applicable school bank account/day. Module **dailyoperations**. Access **B**, retention **B**.

- **Columns** `day_id→financial_days, account_id→financial_accounts, policy_id→bank_observation_policies, slot text, aggregate_version bigint, effective_revision_id→bank_observation_revisions?`.
- **Keys, indexes and rules** U(day_id,account_id,slot). U(effective_revision_id) WHERE present. Accept MORNING or EVENING. Freeze roster and create the pair in the day transaction. Match policy account/date. Composite pointer must reference a revision of this slot.
- **Lifecycle** Create as missing. Advance version on changes under lock. Only successful application may change the effective pointer.

### bank_observation_drafts

Editable pre-submission working copy. Module **dailyoperations**. Access **B**, retention **B**.

- **Columns** `slot_id→bank_observation_slots, editor_id→school_memberships, edit_version bigint, updated_at timestamptz=now(), amount money2?, observed_at timestamptz?, sealed_at timestamptz?`.
- **Keys, indexes and rules** One unsealed draft per slot. Compare expected versions, check account authority and validate exact input scale before assignment.
- **Lifecycle** Edit in place until sealed. Submit, seal and append revision in one transaction.

### bank_observation_revisions

Immutable submitted INR observation including corrected candidates. Module **dailyoperations**. Access **B**, retention **B**.

- **Columns** `slot_id→bank_observation_slots, revision_no bigint, predecessor_id→bank_observation_revisions?, recorder_id→school_memberships, slot_authority_id→approval_applications, amount money2, observed_at timestamptz, submitted_at timestamptz, reason text?, correlation_id uuid`.
- **Keys, indexes and rules** U(slot_id,revision_no). Exact authorized account/day/slot via immutable slot. Require APPLIED slot authorization and applicable late authorization where relevant. Same-slot predecessor only. Cross-slot source is linked by the change record. New proposals never overwrite earlier amounts.
- **Lifecycle** Append once. Derive verified, rejected and superseded history from review, application and change evidence.

### bank_observation_unavailability

Dated evidence that the recorder could not obtain a balance. Module **dailyoperations**. Access **B**, retention **B**.

- **Columns** `slot_id→bank_observation_slots, recorder_id→school_memberships, attempted_at timestamptz, reason text, correlation_id uuid`.
- **Keys, indexes and rules** No amount column. Verify scoped authority. Multiple genuine attempts retain distinct command identities.
- **Lifecycle** Append only. A later submitted balance preserves earlier evidence.

### bank_observation_changes

One typed correction proposal and its frozen source/destination baselines. Module **dailyoperations**. Access **B**, retention **B**.

- **Columns** `source_slot_id→bank_observation_slots, destination_slot_id→bank_observation_slots, source_revision_id→bank_observation_revisions?, candidate_id→bank_observation_revisions, source_effective_id→bank_observation_revisions?, destination_effective_id→bank_observation_revisions?, requested_by→school_memberships, source_version bigint, destination_version bigint, reason text, historical boolean, correlation_id uuid`.
- **Keys, indexes and rules** U(candidate_id). For an in-place change both slots agree. For a move require both scopes, exact baselines, vacant destination and destination authority. Candidate belongs to destination. Absent source revision only for authorized first historical entry. Store immutable terms and bind them to the review digest.
- **Lifecycle** Append proposal. Derive outcome from review/application. Retain a successful move as evidence of the source disposition.

### bank_observation_reservations

Excludes competing pending corrections at either slot. Module **dailyoperations**. Access **B**, retention **B**.

- **Columns** `slot_id→bank_observation_slots, change_id→bank_observation_changes, released_at timestamptz?`.
- **Keys, indexes and rules** U(slot_id) WHERE released_at IS NULL. One live reservation for same-slot change, two for a move. Slot must be a named side of change. Release only under the proposal lock.
- **Lifecycle** Reserve atomically at proposal. Release on terminal disposition or successful application. Preserve receipts on retry.

### bank_observation_reviews

Typed binding from one immutable approval version to one observation. Module **dailyoperations**. Access **B**, retention **A**.

- **Columns** `revision_id→bank_observation_revisions, change_id→bank_observation_changes?, version_id→approval_versions, correlation_id uuid`.
- **Keys, indexes and rules** U(version_id). Enforce target kind, revision, school and material digest. Change candidate must equal revision. One current review per candidate, enforced with request/version fencing.
- **Lifecycle** Append on initial review, supersession or renewal. Decision/verifier/time and application come from approval records.

### bank_change_closings

Closed statements a historical correction would affect. Module **dailyoperations**. Access **B**, retention **F**.

- **Columns** `change_id→bank_observation_changes, statement_id→day_statements, snapshot_id→balance_snapshots, statement_revision int, cutoff bigint, snapshot_digest bytea`.
- **Keys, indexes and rules** U(change_id,snapshot_id). Validate exact finalized statement, account snapshot, revision, cutoff and digest. Freeze the complete sorted set, including source and destination where distinct.
- **Lifecycle** Append immutable references before requesting approval.

### bank_change_reports

Exact finalized report revisions affected by a correction. Module **report**. Access **D**, retention **F**.

- **Columns** `change_id→bank_observation_changes, snapshot_id→report_snapshots, report_revision int, document_digest bytea`.
- **Keys, indexes and rules** U(change_id,snapshot_id). Resolve report run/revision and immutable document checksum. Recompute complete affected set before apply.
- **Lifecycle** Append before review. Generate amendments only from approved, applied changes.

## Documents, reports and reliable delivery

### documents

Private immutable object version metadata. Module **document**. Access **D**, retention **P**.

- **Columns** `object_key text, purpose text, mime text, size_bytes bigint, checksum bytea, storage_version text?, uploader_id→school_memberships?, state text`.
- **Keys, indexes and rules** U(object_key); size_bytes≥0; school/id/version path; allowlisted purpose and MIME; content checksum required for READY.
- **Lifecycle** STAGED → QUARANTINED/READY → ARCHIVED/PURGED under hold policy.

### report_runs

Authorized report and reproducible cutoff. Module **report**. Access **D**, retention **F**.

- **Columns** `kind text, from_on date, to_on date, filters jsonb, cutoff_seq bigint, revision int, requested_by→school_memberships, document_id→documents?, predecessor_run_id→report_runs?, correction_id→bank_observation_changes?, state text, filter_digest bytea`.
- **Keys, indexes and rules** I(kind,to_on,id); U(document_id) WHERE present; to_on≥from_on; bounded filters; repeated requests may reference same authorized snapshot. A correction amendment references the exact predecessor and applied change, increments the report revision and preserves the immutable original. U(predecessor_run_id,correction_id) where present. Serialize report successors per lineage.
- **Lifecycle** QUEUED → RUNNING → READY/FAILED; finalized revisions immutable.

### report_snapshots

Frozen non-ledger inputs and template version. Module **report**. Access **D**, retention **F**.

- **Columns** `run_id→report_runs, template_version text, snapshot jsonb, digest bytea`.
- **Keys, indexes and rules** U(run_id); digest length 32; minimized input captured at same cutoff.
- **Lifecycle** Append once; restore regenerates same report.

### report_observation_inputs

Frozen report dependencies used to find affected revisions, including reported gaps. Module **report**. Access **D**, retention **F**.

- **Columns** `snapshot_id→report_snapshots, slot_id→bank_observation_slots, revision_id→bank_observation_revisions?, closing_snapshot_id→balance_snapshots?, coverage text, book_cutoff bigint`.
- **Keys, indexes and rules** U(snapshot_id,slot_id). Covered revision must belong to that slot. Index (slot_id,snapshot_id). Capture missing or unavailable evidence explicitly. Any closing snapshot must match the day/account. Include only inputs actually used by the report.
- **Lifecycle** Freeze with report snapshot in the report publication transaction under the same day/slot fence used by historical changes.

### outbox_events

Committed domain event plus dispatch lease. Module **approvalnotification**. Access **W**, retention **A**.

- **Columns** `event_type text, schema_version int, business_key uuid, financial_event_id→financial_events?, payload jsonb, state text, lease_token uuid?, generation bigint=0, lease_until timestamptz?, available_at timestamptz=now(), attempts int=0`.
- **Keys, indexes and rules** U(event_type,business_key,schema_version); I(available_at,id) WHERE state IN (READY,RETRY); I(lease_until,id) WHERE LEASED; nonnegative attempts.
- **Lifecycle** READY → LEASED → SUBMITTED/RETRY/DEAD/UNKNOWN; preserve logical identity.

### workflow_submissions

Application-owned bridge submission receipt. Module **approvalnotification**. Access **W**, retention **A**.

- **Columns** `outbox_id→outbox_events, workflow_type text, definition_version int, submission_key uuid, engine_run_ref text?, state text`.
- **Keys, indexes and rules** U(outbox_id,workflow_type,definition_version); U(submission_key); minimal references only.
- **Lifecycle** PENDING → ACCEPTED/UNKNOWN/RECONCILED/FAILED; engine internals deferred.

### notification_requests

Purpose-authorized delivery request. Module **approvalnotification**. Access **W**, retention **P**.

- **Columns** `outbox_id→outbox_events, destination_id→contact_destinations?, guardian_id→guardians?, channel text, template_version text, document_id→documents?, state text`.
- **Keys, indexes and rules** U(outbox_id,channel,destination_id) WHERE present; equivalent U for guardian; exactly one recipient; recheck consent before send.
- **Lifecycle** QUEUED → ACCEPTED → DELIVERED/FAILED/UNKNOWN; delivery independent of books.

### delivery_attempts

One fenced provider attempt. Module **approvalnotification**. Access **W**, retention **A**.

- **Columns** `request_id→notification_requests, seq int, provider_code text, effect_key uuid, provider_message_ref text?, result text, observed_at timestamptz`.
- **Keys, indexes and rules** U(request_id,seq); I(provider_code,provider_message_ref); reuse stable effect key per logical send; sanitize errors.
- **Lifecycle** Append each attempt/result observation.

### provider_events

Authenticated notification-provider webhook inbox for delivery status only. Banking callbacks have no registration or handler. Module **approvalnotification**. Access **W**, retention **A**.

- **Columns** `provider_code text, registration_key text, external_event_id text, payload_hash bytea, received_at timestamptz=now(), request_id→notification_requests?, state text`.
- **Keys, indexes and rules** U(provider_code,registration_key,external_event_id); verify signature, timestamp and tenant mapping before accept.
- **Lifecycle** RECEIVED → APPLIED/QUARANTINED; duplicate acknowledged safely.

### audit_logs

Accountant audit trail (V1); prospective multi-actor extension. Module **audit**. Access **A**, retention **A**.

- **Columns in V1** `membership_id→school_memberships, action varchar(80), entity_id uuid, correlation_id uuid, occurred_at timestamptz=now()`.
- **Target additions** `actor_kind text, contact_id→management_contacts?, operator_id→platform_operators?, job_id→workflow_submissions?, financial_event_id→financial_events?, entity_kind text, reason_code text?, before_hash bytea?, after_hash bytea?`. Backfill actor_kind=ACCOUNTANT and validated entity_kind before making membership_id nullable. Enforce exactly one actor FK matching the kind and partial U(financial_event_id,action) for the posting event. Actor from the verified command context. Log issuance, failed attempts, resends, rejected stale decisions, recovery, application and redrives as separate immutable audit events.
- **Keys, indexes and rules** I(occurred_at,id); I(membership_id); entity_id evidence pointer only; create validated actor union in future migration.
- **Lifecycle** Append-only; privileged retention path under dual control.

### retention_holds

Authorized restriction on disposal. Module **audit**. Access **O**, retention **A**.

- **Columns** `record_class text, subject_ref uuid?, starts_at timestamptz, ends_at timestamptz?, authority_ref text, issued_by→platform_operators`.
- **Keys, indexes and rules** I(record_class,starts_at,id); end after start; nullable subject applies to class across school.
- **Lifecycle** Active → released on independently documented instruction.

### effect_receipts

Stable logical effect identity across worker attempts. Module **approvalnotification**. Access **W**, retention **A**.

- **Columns** `submission_id→workflow_submissions, effect_kind text, business_key uuid, provider_key uuid, result_ref text?, state text`.
- **Keys, indexes and rules** U(effect_kind,business_key); U(provider_key); retries of same logical effect reuse key.
- **Lifecycle** RESERVED → CONFIRMED/UNKNOWN/FAILED; reconcile before retry.

## Cross-domain integrity and recipient grants

### purchase_sources

Common procurement identity across paid-expense and invoice paths. Module **expenditure**. Access **L**, retention **F**.

- **Columns** `purchase_key uuid, kind text, evidence_digest bytea?, expense_id→expenses?, invoice_id→vendor_invoices?`.
- **Keys, indexes and rules** U(purchase_key); U(expense_id) and U(invoice_id) where present. Exactly one typed target at commit; same purchase_key on target. Validate reverse linkage and retain source through correction.
- **Lifecycle** Append once per business purchase.

### subledger_corrections

Typed reversal effect on non-fee open items. Module **accounting**. Access **L**, retention **F**.

- **Columns** `reversal_id→journal_reversals, seq int, vendor_allocation_id→vendor_payment_allocations?, salary_allocation_id→salary_allocations?, invoice_id→vendor_invoices?, salary_record_id→salary_records?, signed_open_delta money2`.
- **Keys, indexes and rules** U(reversal_id,seq); exactly one typed target; match previously posted effect, cap against uncorrected amount.
- **Lifecycle** Append atomically with authorized reversal.

### document_access_grants

Request-specific private management report access. Module **document**. Access **D**, retention **S**.

- **Columns** `document_id→documents, destination_id→contact_destinations, policy_id→communication_policies, token_digest bytea, expires_at timestamptz, revoked_at timestamptz?, accessed_at timestamptz?`.
- **Keys, indexes and rules** G-U(token_digest); school and recipient purpose must match; no raw token; access audit on each fetch.
- **Lifecycle** Issued → accessed/expired/revoked; require verified recipient session.

## Settings transitions and fee awards

### promotion_mappings

Immutable versions of school-approved next-class mappings. Module **settings**. Access **T**, retention **C**.

- **Columns** `source_year_id→academic_years, target_year_id→academic_years, source_class_id→classes, target_class_id→classes?, outcome text, revision int, approved_by→school_memberships`.
- **Keys, indexes and rules** U(source_year_id,target_year_id,source_class_id,revision). Positive revision, distinct non-overlapping chronologically ordered years. PROMOTE requires a target class. GRADUATE has none. Overrides for individual pupils live in transition items.
- **Lifecycle** Append reviewed revision. A preview freezes its selected mapping revision.

### academic_transitions

Authorized school-level preview and execution. Module **settings**. Access **T**, retention **A**.

- **Columns** `source_year_id→academic_years, target_year_id→academic_years, requested_by→school_memberships, intent_key uuid, preview_digest bytea, decision_id→approval_decisions?, created_cutoff bigint, status text, version bigint=0`.
- **Keys, indexes and rules** U(intent_key), U(decision_id) where present. Partial U(source_year_id,target_year_id) for APPROVED/RUNNING/PAUSED. Distinct ordered years. Index (school_id,status,id). Only a current independent approval bound to the frozen manifest can start work.
- **Lifecycle** PREVIEW → APPROVED → RUNNING → COMPLETE or PAUSED/PARTIAL. Cancel an unstarted run. Amend unresolved rows in a new preview and preserve applied results.

### academic_transition_items

Frozen pupil outcome, fee choices and recoverable execution receipt. Module **student**. Access **T**, retention **P** with financial evidence retention for applied items.

- **Columns** `run_id→academic_transitions, source_enrollment_id→student_enrollments, student_id→students, mapping_id→promotion_mappings?, target_class_id→classes?, target_section_id→sections?, structure_id→fee_structures?, outcome text, fee_selection jsonb, expected_digest bytea, applied_enrollment_id→student_enrollments?, status text, attempt_count int=0, reason_code text?`.
- **Keys, indexes and rules** U(run_id,student_id), U(applied_enrollment_id) where present. Index (school_id,run_id,status,id). Match source enrollment/student/year, mapping/version, target section/class, structure/year/class. Validate whitelisted optional item IDs and mandatory components at preview and apply. Results must agree with outcome. For multiple schedules, freeze ordered additional structure/version/item UUIDs in the validated selection manifest and resolve their composite tenant references at write. The primary structure is a typed FK.
- **Lifecycle** READY → APPLIED/SKIPPED/STALE/FAILED. Transient failure retries same item. Terminal decisions retain their frozen inputs and outcome.

### concession_awards

Single authorized financial source for individual or group concession lines. Module **fee**. Access **L**, retention **F**.

- **Columns** `decision_id→approval_decisions, event_id→financial_events, scope text, method text, fixed_amount money2?, rate_bps int?, basis_digest bytea, reason_code text`.
- **Keys, indexes and rules** U(decision_id), U(event_id). Scope INDIVIDUAL/GROUP. FIXED requires positive fixed_amount and NULL rate; PERCENT requires rate_bps from 1 to 10000 and NULL fixed_amount. Scope, recipients, individual bases, result amounts, rounding and caps must match approved version. Deferred sum of fee_concessions equals posting. Individual scope has exactly one distinct student.
- **Lifecycle** Append at application with all detail lines, corresponding journal, audit and outbox. Subsequent corrections require a new authorized event.
