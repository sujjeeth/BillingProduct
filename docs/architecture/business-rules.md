# Master business rules registry

**30 operations and invariants.** BR-01 to BR-15 retain the original acceptance numbering. S2.1 replaces the provider rules in BR-10 and BR-24. The [manual verification defaults](../operations/manual-bank-verification/README.md#recommended-defaults-for-school-and-product-owner-review), including the proposed BR-11 close conditions, await owner review. The rules apply to the proposed design. The [audit evidence](foundation-audit.md) distinguishes current V1 tests, disposable model checks and implementation tests still due.

## Conditions inherited by every rule

Every row requires a verified school, scoped identity/permission, validated inputs and tenant-aware FKs. Interactive accountants require AAL2. An approval requires an independent verified correspondent. Every command uses its own transaction, checks current authority, validates version/source state, and writes immutable audit evidence (actor or worker, school, operation, target/version, outcome, timestamp and correlation). Record protected access, decisions, transitions, redrives and failed attempts without OTPs, credentials or raw personal data. Reads audit protected exports and sensitive access. A failed transaction leaves source, books, allocations, receipt, audit-of-success and outbox unchanged. Separately record a redacted denial or failure where required. A retry never silently changes intent. External status never certifies a financial commit.

All financial writes inherit [the posting protocol](posting.md): explicit school/period/day locking, durable business identity, canonical request fingerprint, balanced immutable journal, source-level integrity, audit and outbox in one transaction. Reread balances after locking; rollback all partial results. All lists, previews and reports use explicit scope and cutoff. Preconditions, extra authorization, affected records/modules, Dr/Cr effects, transactional boundaries, additional constraints, replay/concurrency behavior and expected tests below extend these common rules.

### BR-01 · Settle fee collection

- **Before execution** — Accountant/collect; open day; selected active receiving account, same student's eligible installments.
- **Records and owners** — fee_payments, payment_allocations, receipts; fee, accounting, cashbank, audit.
- **Commit and accounting** — Dr receiving cash/bank, Cr student AR. Atomically allocate exact amount and issue one original receipt.
- **Integrity, retries and conflict handling** — Source key + intent; lock original installments oldest first and receipt counter last; reject any excess or mismatched class/year grouping.
- **Test oracle** — Assert partial/full and previous-year scopes, correct account, student/class/school rollups and unchanged unrelated account.

### BR-02 · Apply individual or group concession

- **Before execution** — Requester and independent correspondent; current approved award and eligible open principal.
- **Records and owners** — approval_versions, concession_awards, fee_concessions; fee, approvalnotification, accounting.
- **Commit and accounting** — Dr contra fee income/deferred income, Cr student AR; one event and all approved detail lines commit together.
- **Integrity, retries and conflict handling** — One decision per award, one line per installment. Lock recipients/installments in order and recheck frozen bases; stale group fails as a whole.
- **Test oracle** — Test fixed/percent, group remainder, fully settled or changed basis, no cash movement, retry.

### BR-03 · Protect collectible principal

- **Before execution** — Every collection/concession/refund command; same school, active authorization.
- **Records and owners** — fee_installments, allocations, awards, adjustments; fee, accounting.
- **Commit and accounting** — Existing command posting only; atomic compare/lock and recompute availability.
- **Integrity, retries and conflict handling** — Acquire school serialization and original item locks before fresh read; competing request sees winning allocation or retries; no negative due.
- **Test oracle** — Race two ₹80 requests against ₹100 and payment versus concession.

### BR-04 · Replay financial intent and receipt

- **Before execution** — Accountant reauthorized; same operation, stable business key and hash.
- **Records and owners** — idempotency_requests, financial_events, document_sequences, receipts; accounting, fee, document.
- **Commit and accounting** — Replay returns original result; original transaction owns receipt and journal.
- **Integrity, retries and conflict handling** — Unique intent plus durable business reference; changed payload conflicts; unresolved commit queried before retry.
- **Test oracle** — Check one journal/receipt across same-key retries and business-key retries; changed amount denied.

### BR-05 · Preview and apply academic year transition

- **Before execution** — Settings permission; authorized preview digest, school mapping, eligible roster, approved target schedule.
- **Records and owners** — academic_transitions/items, promotion_mappings, student_enrollments, fee_assignments; settings, student, fee, accounting.
- **Commit and accounting** — Preview has no journal. New assessment Dr AR, Cr fee income; old debt stays on original installment.
- **Integrity, retries and conflict handling** — Year-pair lock; freeze and recheck each manifest row. Stale material facts pause affected items; crash rolls back entire pupil.
- **Test oracle** — Check ₹10k + ₹60k, prior allocation identity, exit/repeat and failure without partial debt.

### BR-06 · Resume/retry promotion

- **Before execution** — Active run authorization or scoped worker claim, matching manifest.
- **Records and owners** — transition items, enrollments, assignments; settings, student, fee.
- **Commit and accounting** — Committed pupil effects replay without new postings; unfinished child gets its own atomic transaction.
- **Integrity, retries and conflict handling** — Run intent + unique pupil item + target interval + natural obligation key; fence stale run; preserve applied results.
- **Test oracle** — Retry after commit/timeout and under two concurrent runs, including alternate request key.

### BR-07 · Accrue and settle payroll

- **Before execution** — Payroll accountant; effective employee structure and open period, approved components.
- **Records and owners** — salary_records/components/payments/allocations, payroll_periods; salary, cashbank, accounting.
- **Commit and accounting** — Accrual Dr salary expense, Cr employee payable and deductions; payment Dr payable, Cr paying account.
- **Integrity, retries and conflict handling** — Unique period/employee accrual; lock employee obligation; cap aggregate settlements, reject unapproved adjustments.
- **Test oracle** — Partial ₹2k against ₹5k leaves ₹3k; check full settlement, duplicate and excess.

### BR-08 · Record supplier invoice and settlement

- **Before execution** — Accountant/AP; active vendor, supported expense classification and evidence.
- **Records and owners** — purchase_sources, vendor_invoices/payments/allocations; expenditure, cashbank, accounting.
- **Commit and accounting** — Invoice Dr expense, Cr AP. Settlement Dr AP, Cr paying account.
- **Integrity, retries and conflict handling** — Unique vendor invoice/business identity; lock eligible invoice and credit applications. Direct-expense/invoice recognition mutually exclusive.
- **Test oracle** — Partial/full, excess, duplicate evidence, expense recognized once.

### BR-09 · Record settled internal transfer

- **Before execution** — Accountant; two distinct active school-owned accounts and evidence.
- **Records and owners** — internal_transfers, financial_accounts, journal_lines; cashbank, accounting.
- **Commit and accounting** — Dr destination, Cr source in one event. Neither income nor expense.
- **Integrity, retries and conflict handling** — One transfer key. Lock accounts ordered by ID; pending evidence does not move balances.
- **Test oracle** — Check each account and combined funds, reject same account or cross-school.

### BR-10 · Record and compare manual bank observations

- **Before execution** — Scoped AAL2 accountant, applied authorization for the exact school, active account, business day and routine slot. Proposed late policy requires reason and independent authorization.
- **Records and owners** — Daily operations owns slots, revisions, reviews and discrepancies. Cashbank supplies school account identity. Accounting supplies the book watermark and posted balance.
- **Commit and accounting** — Submission, revision, outbox and protected audit commit together. Observation, discrepancy, verification and correction have zero journal effect.
- **Integrity, retries and conflict handling** — Two slots per applicable day/account, exact INR, scoped intent key, immutable evidence and one effective application. A missing observation has no amount.
- **Test oracle** — Check missing, unavailable and zero separately, preserve the old verified value until application, compare journals and posting watermark on every path.

### BR-11 · Open, close or exceptionally reopen financial day

- **Before execution** — Independent authorization on version, eligible year/day, comparable observations and reconciled differences. S2.1 recommends complete applicable evening verification for ordinary final close. An exceptional close requires separate independent authority bound to the coverage gaps, discrepancies, cutoff and explanation. Until ratified, hold a close with incomplete evidence.
- **Records and owners** — financial_days, day_statements, balance_snapshots, reconciliation_records; dailyoperations, accounting.
- **Commit and accounting** — Ordinary open/close snapshots have no posting; independently approved opening trial balance is separate.
- **Integrity, retries and conflict handling** — School/year/day locks shared with all postings; freeze cutoff; reject stale close, unauthorized reopen or dependent successor.
- **Test oracle** — Race post vs close, block backdate and downstream reopen, preserve earlier revision.

### BR-12 · Decide and apply a protected request

- **Before execution** — Verified independent signatory, current recipient, request/version/action, unexpired session/challenge.
- **Records and owners** — approval_versions/tokens/sessions/challenges/decisions/applications; approvalnotification and target domain.
- **Commit and accounting** — Decision has no money effect. Revalidate before target posting; application and effect commit together.
- **Integrity, retries and conflict handling** — Lock request then recipient/session/challenge, consume once, count failed guesses durably; unique application and target version.
- **Test oracle** — Race verify, reject modified terms and replay, changed recipient or self-approval.

### BR-13 · Generate private artifact and notify authorized recipients

- **Before execution** — Scoped worker, committed outbox, valid report recipient/guardian consent.
- **Records and owners** — outbox_events, workflow_submissions, effect_receipts, documents, notification_requests/delivery_attempts/provider_events; document, report, approvalnotification.
- **Commit and accounting** — Later generation or message failure changes only job state; retry by durable effect identity.
- **Integrity, retries and conflict handling** — Fenced lease and deterministic object checksum; ambiguous send requires reconciliation; authorize Principal/Correspondent individually.
- **Test oracle** — Fail PDF/send after settlement; preserve receipt, cash and ledger; suppress duplicate confirmations.

### BR-14 · Resolve tenant and reject foreign objects

- **Before execution** — Signed AAL2 token, active user/school/membership; least-privilege SQL role.
- **Records and owners** — app_users, schools, school_memberships, permissions; auth, tenant and each owning module.
- **Commit and accounting** — Read/write transaction binds verified school on same connection before business SQL; no posting for denial.
- **Integrity, retries and conflict handling** — Composite FKs, forced RLS, per-route object and field permissions. Reject nested switch; reset on commit/rollback.
- **Test oracle** — Real HTTP and SQL negative cases, pool reuse, read-only context, FK rejection.

### BR-15 · Read dashboard, ageing and finalized reports

- **Before execution** — Authorized accountant or purpose-limited recipient; approved filters and school.
- **Records and owners** — report_runs/snapshots, source allocations, journal_lines and cutoff; report and all money modules.
- **Commit and accounting** — No financial write. Reconcile accrued, collected, payable and cash measures independently.
- **Integrity, retries and conflict handling** — School watermark and frozen metadata; unique artifact revision; mismatched control blocks finalization, keeps signed prior report.
- **Test oracle** — Tie student/class/school to AR, cash to book, supplier/payroll to AP; rerun at prior cutoff.

### BR-16 · Configure school, calendars, mappings and fee schedules

- **Before execution** — Authorized Settings accountant; draft version and compatible school/class/year.
- **Records and owners** — school_settings, academic_years, financial_years, classes, sections, fee_structures/items/installment_templates; settings, fee.
- **Commit and accounting** — No posting on configuration. Activate immutable version only after installment sum and component validation.
- **Integrity, retries and conflict handling** — CAS configuration; natural keys and nonoverlap. Preserve old versions. Concurrent edit conflicts.
- **Test oracle** — Reject overlapping years, omitted mandatory component and foreign section; optional excluded until explicitly selected.

### BR-17 · Enroll student, import roster and assign obligations

- **Before execution** — Student/fee permission, permanent identity, effective enrollment and approved component choices.
- **Records and owners** — students, guardians, enrollment history, import_batches/rows, fee_assignments/installments; student, fee, document.
- **Commit and accounting** — Enrollment/import has no money effect until issuance. Dr AR, Cr approved fee/deferred income once per assessment.
- **Integrity, retries and conflict handling** — Import digest, row identity, enrollment exclusion, durable obligation key and lineage. Lock student then issue under prescribed financial ordering for combined command.
- **Test oracle** — Duplicate import, section move, optional inclusion/exclusion, schedule sum, adjustment version.

### BR-18 · Receive/clear/reject cheque

- **Before execution** — Collection permission, pending cheque and original instrument evidence.
- **Records and owners** — cheques, fee_payments, allocations, receipts; fee, cashbank, accounting.
- **Commit and accounting** — Pending/rejected has no settled effect; clear via BR-01. Dishonour requires linked compensating journal.
- **Integrity, retries and conflict handling** — Lock instrument/payment once; disallow two final dispositions. Audit rejection without settlement receipt.
- **Test oracle** — Delayed clearance, repeated callback, rejected cheque and post-clear dishonour.

### BR-19 · Refund, reverse or adjust a posted charge

- **Before execution** — Approved decision, available refundable original allocations, current open day.
- **Records and owners** — refunds/refund_allocations, journal_reversals, fee_adjustments, subledger_corrections; fee, accounting, cashbank.
- **Commit and accounting** — Payout Dr AR, Cr cash/bank; a charge cancellation posts separate contra-income/AR. A reversal mirrors original legs once.
- **Integrity, retries and conflict handling** — Lock originals, cap refunds + unwinds across requests, require matching typed effects. Never edit original receipt.
- **Test oracle** — Partial refund, over-refund, repeated reversal after partial refund, prior-cutoff history.

### BR-20 · Post direct expenditure or other income

- **Before execution** — Accountant, active mapping and settlement account, original evidence.
- **Records and owners** — expenses or income_records, categories, purchase_sources, financial_events; expenditure/income, cashbank, accounting.
- **Commit and accounting** — Direct expense Dr expense, Cr cash/bank; other income Dr cash/bank, Cr income.
- **Integrity, retries and conflict handling** — One durable business identity; reject already invoiced purchase; keep attachments in private scope.
- **Test oracle** — Compare AR/AP-independent cash movement, reject duplicate invoice/direct capture.

### BR-21 · Credit supplier or adjust payroll

- **Before execution** — Authorized adjustment with evidence; eligible original invoice or employee obligation.
- **Records and owners** — vendor_credits or salary_adjustments and corresponding journals; expenditure, salary, accounting.
- **Commit and accounting** — Vendor credit Dr AP, Cr expense; payroll supplemental entries reflect signed component delta, never rewrite accrual.
- **Integrity, retries and conflict handling** — Lock original and applications; cap credit and preserve signed reason and approval where required.
- **Test oracle** — Credit after part-payment, over-credit, duplicate payroll correction, reconciled net due.

### BR-22 · Maintain accounts, opening balances and period controls

- **Before execution** — Trusted accountant plus independent approval for opening or period changes; reconciled trial balance.
- **Records and owners** — chart_of_accounts, financial_accounts, financial_years, day_statements; accounting, settings, dailyoperations.
- **Commit and accounting** — Opening legs from signed trial balance; no invented balancing amount. Account setup/archiving no journal.
- **Integrity, retries and conflict handling** — Unique codes and ledger mapping; no account cycles or history reclassification. Apply opening once; reject incomplete control breakdown.
- **Test oracle** — Compare opening ledger to detailed AR/AP, reject account change after posting and period-close race.

### BR-23 · Administer invitations, membership, contact and recovery

- **Before execution** — Trusted onboarding operator; independent verifier for contact authority changes.
- **Records and owners** — invitations, actor_identities, memberships/events, management_contacts/destinations/contact_changes; tenant, auth, approvalnotification.
- **Commit and accounting** — No journal. Revoke old credentials and stale approvals in bounded atomic scope.
- **Integrity, retries and conflict handling** — Unique active authority; dual control, prior version check, expiry/recovery evidence. Failed validation leaves old authority intact.
- **Test oracle** — Inactive or same-person signatory, rotated destination, expired invitation, attempted self-elevation.

### BR-24 · Authorize manual verification and corrections

- **Before execution** — Independent current correspondent verifies exact immutable terms. Recheck recorder/requester separation, account scope, contact generation, challenge, expiry and historical authority where applicable.
- **Records and owners** — Approval owns requests, decisions and applications. Daily operations owns both slots, reservations and correction results. Reporting owns frozen dependencies and amendments.
- **Commit and accounting** — Approve first. Apply both sides of a move and its non-posting result atomically. A successful approval can still have a pending, stale or failed application.
- **Integrity, retries and conflict handling** — For a move, reject an occupied destination. Reject a stale baseline for every correction. Lock all affected slots and close/report contexts. No banking credentials, external bank events or posting authority.
- **Test oracle** — Exercise cross-account/slot races, rejected and stale decisions, amendment idempotency, historical isolation and equal journal/book results.

### BR-25 · Configure communications and export/download

- **Before execution** — Authorized purpose and verified recipient; check artifact school/version and expiry.
- **Records and owners** — communication_policies, document_access_grants, documents, report_runs; approvalnotification, document, report.
- **Commit and accounting** — No journal. Export frozen cutoff; recheck consent before generation/send and on protected download.
- **Integrity, retries and conflict handling** — Unique artifact/effect key, short-lived grant, audited download; revoked grant denied.
- **Test oracle** — Principal receives authorized report only; correspondent report access does not confer posting or decision authority.

### BR-26 · Archive records and recover a school

- **Before execution** — Separate dual-controlled records/restore operators; legal holds and verified backup manifest.
- **Records and owners** — retention_holds, audit_logs, documents, validated school export; tenant, audit, document and affected modules.
- **Commit and accounting** — No synthetic financial posting from restore; reconcile balances and effects before controlled cutover.
- **Integrity, retries and conflict handling** — Scoped recovery run and evidence IDs; disable egress, check watermarks/holds/deletions and external effects before resuming.
- **Test oracle** — Restore checksum mismatch, hold conflict, no cross-school changes or duplicate payouts/sends.

### BR-27 · Maintain vendor/employee master and payment methods

- **Before execution** — Authorized accountant, minimal data and valid version.
- **Records and owners** — vendors, employees, salary_structures/items, payment_methods and categories; expenditure, salary, settings.
- **Commit and accounting** — Configuration only; activate dated versions and freeze mapping used by existing events.
- **Integrity, retries and conflict handling** — School-scoped unique codes and effective versions, parent lock and CAS; archive referenced rows.
- **Test oracle** — Attempt duplicate active version or retroactive pay change; historical posting unchanged.

### BR-28 · Review discrepancies and post a corrective resolution

- **Before execution** — Accountant investigates; independent decision for exception or journal adjustment.
- **Records and owners** — balance_snapshots, reconciliation_records, approval_decisions, financial_events; dailyoperations, cashbank, accounting.
- **Commit and accounting** — Observation, investigation and exception have zero journal effect. Only a separate authorized accounting correction may post, using documented evidence and approved Dr/Cr mapping. Never derive a posting automatically from the difference.
- **Integrity, retries and conflict handling** — One open case per account/evidence/cutoff comparison, revalidate cutoff and decision, link event and case atomically.
- **Test oracle** — Book/observed mismatch, stale evidence, unsuccessful correction and rejected closure.

### BR-29 · Dispatch jobs, accept provider evidence and redrive

- **Before execution** — Scoped dispatcher/worker or verified messaging-provider callback, active school and expected generation.
- **Records and owners** — outbox_events, workflow_submissions, effect_receipts, provider_events; approvalnotification, document and report.
- **Commit and accounting** — No independent financial posting. Claim, external call and fenced acknowledgement have distinct boundaries.
- **Integrity, retries and conflict handling** — Receiver and effect idempotency, lease/fence, purpose-specific permission. Unknown outcome quarantined; audited redrive only.
- **Test oracle** — Crash between remote success and local ack, duplicate webhook, wrong school and expiry.

### BR-30 · Finalize or supersede institutional reports

- **Before execution** — Authorized reporter, balanced cutoff, frozen operational inputs and valid school recipients.
- **Records and owners** — report_runs/snapshots, documents, day_statements and communications; report, document, dailyoperations.
- **Commit and accounting** — No journal. Preserve approved original and publish linked immutable revision with cutoff/approval evidence.
- **Integrity, retries and conflict handling** — Lock finalization revision; reuse artifact key, reject changed inputs on retry; later correction generates new revision.
- **Test oracle** — Rebuild same cutoff and hash, revised close preserves old report, notification retry leaves books unchanged.

## Fee concessions and amount precision

Define an award as a frozen recipient/installment manifest. For an individual or group fixed concession the fixed amount is **the total for the award**. A per-student fixed amount must explicitly identify each student's amount in the approval, using separate individual awards or a group with their summed fixed total and a frozen explicit split. Default group distribution divides proportionally by positive eligible open principal. Allocate whole paise by largest remainder with stable installment ID for ties. For a percentage award use integer basis points, calculate the target once on the sum of approved eligible bases, round half-up to the nearest paise, then distribute to lines using largest remainder. Cap each line at eligible principal. A fixed request above total eligible balance, an empty recipient list, a rate outside 1–10,000 bps or changed recipients/bases gives a validation or stale conflict. No silent cap or re-expansion on apply. Reject post-settlement concessions unless a separately approved refund/correction workflow establishes the required eligibility. Group criteria select the preview cohort only. Its signed detail is the authority to write.

## Financial synchronization matrix

| Module | Authoritative inputs / effects | Dependent reads and reconciliation |
|---|---|---|
| auth | Verified subject, MFA, restricted correspondent session | Grants no balance changes |
| tenant | School membership, permission, operator lifecycle | Every command, list, cache and export scoped to school |
| settings | Year/class/section, versioned fee parameters and transition mappings | Configuration influences new assessments; old events keep original version |
| student | Permanent ID and dated enrollment | Sum open installments by original enrollment/class/year or explicitly labeled present placement |
| fee | Assessments, applications, concessions, refunds and signed adjustments | Net open installments across years = student AR control; only settled collections affect receiving account |
| income | Posted other-income source | Income and settlement legs agree on event and date |
| expenditure | Direct paid purchases, vendor invoices/credits and settlements | Vendor open items = AP control. Settlement does not recognize expense again |
| salary | Frozen payroll accrual, components, adjustments and allocations | Employee net due = payroll payable control; withholding liabilities tracked separately |
| cashbank | Posted cash/bank legs; school-owned cash/bank account identities | Opening plus signed movements = book balance. Transfers net to zero across owned funds |
| accounting | Immutable journal lines and per-school committed watermark | Debits = credits per journal and across trial balance; source and control reconciled |
| dailyoperations | Authorized opening/closing revisions and observed balances | Compare cutoff-specific expected balance to observation; discrepancy is an exception, never an automatic posting |
| report | Frozen cutoff, selected dimensions and private artifact | Dashboard and reports show as-of watermark, scoped class rollups sum to school |
| approvalnotification | Decision, application, outbox, delivery effect | Pending or approved-but-unapplied changes, failed jobs and delivery receipts have zero financial effect |
| audit | Immutable actor/target/correlation evidence | Reconcile one posting audit and intended outbox identity per financial event |
| document | Frozen receipt/report snapshots, object keys and hashes | Reprint/regeneration returns same financial identity, independent of delivery status |

**Read model contract.** Initial dashboards query authoritative records in one repeatable-read snapshot at the school watermark. No editable student, class, school, cash, salary or vendor balance field. If measured load justifies a projection, store its school, grouping, source watermark, schema version and generation. Apply each committed event once by (school,event,projection version), atomically advancing the cursor with its delta. Expose lag and as-of cutoff. For a read requiring read-your-write freshness, fall back to the source at the requested cutoff until caught up. Rebuild a shadow generation by replaying authoritative immutable events plus their effective enrollment dimensions, compare AR/AP/payroll controls, bank/cash and trial balance, then atomically swap generations. Quarantine differences and rerun from source; never fix a mismatch by editing a total.
