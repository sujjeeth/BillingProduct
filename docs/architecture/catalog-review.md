# Final schema necessity review

## S2.1 catalog reconciliation

The current [dictionary](dictionary.md) and [ER diagrams](relationships.md) are the proposed target. At baseline `0780303`, V1 defines nine finance tables and ten physical FK constraints. V2 adds a migration-attestation view and hardens privileges. The Flyway metadata table and view are outside the business catalog. The working design totals **104 tables**, including those nine. At that point **95** were planned. V4 and V5 subsequently added five. The [S3.5 inventory](shared-database-acceptance.md#physical-inventory) checks 14 implemented and 90 remaining on disposable PostgreSQL.

The baseline count of **208 named foreign-key references** counts each explicit column arrow inside a dictionary entry’s columns or target additions. The revised count is **237** on the same basis. Composite tenant predicates do not count as separate arrows. The common school FK adds one per tenant table (95 previously, 100 now), giving 303 and 337 respectively under the dictionary convention. Physical implementation may add stronger composite constraints and must be recounted from migrations. JSON material terms, unique indexes and polymorphic targets are outside this count.

| Disposition | Tables | Old named references | Revised named references |
|---|---:|---:|---:|
| Retained without an S2 definition change | 82 | 165 | 165 |
| Modified | 10 | 26 | 36 |
| Removed from the target | 7 | 17 | 0 |
| New in S2.1 | 12 | 0 | 36 |

**Retained without an S2 definition change**

`academic_transition_items`, `academic_transitions`, `academic_years`, `actor_identities`, `app_users`, `approval_challenges`, `approval_sessions`, `approval_tokens`, `audit_logs`, `categories`, `chart_of_accounts`, `cheques`, `classes`, `communication_policies`, `concession_awards`, `contact_changes`, `contact_destinations`, `delivery_attempts`, `document_access_grants`, `document_sequences`, `documents`, `effect_receipts`, `employees`, `expenses`, `fee_adjustments`, `fee_assignments`, `fee_concessions`, `fee_installment_templates`, `fee_installments`, `fee_payments`, `fee_structure_items`, `fee_structures`, `financial_accounts`, `financial_days`, `financial_events`, `financial_years`, `guardians`, `import_batches`, `import_rows`, `income_records`, `internal_transfers`, `invitations`, `journal_entries`, `journal_lines`, `journal_reversals`, `management_contacts`, `membership_events`, `membership_permissions`, `notification_requests`, `outbox_events`, `payment_allocations`, `payment_methods`, `payroll_periods`, `platform_operators`, `posting_counters`, `promotion_mappings`, `purchase_sources`, `receipts`, `refund_allocations`, `refunds`, `report_snapshots`, `retention_holds`, `salary_adjustments`, `salary_allocations`, `salary_components`, `salary_payments`, `salary_records`, `salary_structure_items`, `salary_structures`, `school_memberships`, `school_settings`, `schools`, `sections`, `student_enrollments`, `students`, `subledger_corrections`, `vendor_credits`, `vendor_invoices`, `vendor_payment_allocations`, `vendor_payments`, `vendors`, `workflow_submissions`.

**Modified**

`approval_applications`, `approval_decisions`, `approval_requests`, `approval_versions`, `balance_snapshots`, `day_statements`, `idempotency_requests`, `provider_events`, `reconciliation_records`, `report_runs`.

**Removed from the target**

`bank_balances`, `bank_connections`, `bank_consents`, `bank_import_exceptions`, `bank_imports`, `bank_matches`, `bank_sync_runs`.

**New in S2.1**

`bank_account_permissions`, `bank_change_closings`, `bank_change_reports`, `bank_observation_changes`, `bank_observation_drafts`, `bank_observation_policies`, `bank_observation_reservations`, `bank_observation_reviews`, `bank_observation_revisions`, `bank_observation_slots`, `bank_observation_unavailability`, `report_observation_inputs`.

The seven removed definitions described remote connection, consent, fetch progress, imported transactions, bank-supplied balances, ledger-line matching and import exceptions. Their proposed replacements collect independently verified manual evidence. Slot grants and policies establish authority. Slots, drafts, unavailability and immutable submissions record observations. Changes, reservations and approval bindings govern corrections. Closing/report references and frozen report inputs govern amendments. Internal bank books, transfers, cheques, settlements, student imports, messaging consent, outbox delivery and notification callbacks keep their distinct purposes.

## Historical Phase 1.3 review

**Historical Phase 1.3 baseline at `0780303`: 99 target tables, nine V1 and 90 proposed.** Reviewed the original 96-entry dictionary and its 191 named FK references against the module diagrams, lifecycle, atomic posting, authorization, recovery and reporting rules. A named FK here counts each explicitly marked reference once; inherited school ownership and extra composite predicates are additional requirements. Existence of an FK target alone cannot establish same-student, same-account, same-year or same-purpose consistency.

## Disposition of the original catalog

Every original table is named below. Retain means there is a concrete invariant, actor boundary or historical question that would otherwise lose its source of truth. Conditional tables belong to their gated implementation slices.

| Original tables | Disposition and reason |
|---|---|
| schools, app_users, school_memberships, school_settings, academic_years, financial_years, classes, sections, audit_logs | Retain all nine V1 tables. Membership binds two principals; settings carry versioned configuration. Fiscal and academic dates have different locking semantics. Sections and audit entries have typed school-aware parents. V1 audit supports accountants only. |
| platform_operators, actor_identities, membership_permissions, membership_events, invitations | Retain for trusted onboarding, verified real-person separation, current permission, grant history and one-time invitation respectively. The history table records who changed permission; current grants avoid replaying history for every request. |
| subscriptions | Defer outside the financial product catalog. The blueprint reserves commercial plan management. No approved school billing operation depends on SaaS subscription terms, plan charges or entitlement time ranges. School activation and membership suffice for the foundation. Restore the design only when commercial onboarding needs those terms. |
| students, guardians, student_enrollments, import_batches, import_rows | Retain permanent identity, consent-bearing contacts and dated placement. Import header identifies the file/actor; row outcome supports partial validation, safe resume and short retention. Keep raw uploads private and time-limited. |
| categories, payment_methods, fee_structures, fee_structure_items, fee_installment_templates | Retain classifications and settlement methods separately from class/year/version schedules. Item is a selectable mandatory/optional component. Templates are due-date subdivisions used on issue. |
| fee_assignments, fee_installments, fee_payments, payment_allocations, cheques | Retain frozen assessed amount, original dated debt, settlement, many-to-many applications and pending instrument evidence. These answer distinct questions across promotions and installments. |
| fee_concessions, fee_adjustments, refunds, refund_allocations, receipts, document_sequences | Retain applied award lines, signed corrections, cash payout and reverse trace to original allocations. Number reservation and immutable original receipt have independent lifecycles. No separate balance or carry-forward table. |
| chart_of_accounts, financial_accounts, financial_events, posting_counters, journal_entries, journal_lines, journal_reversals, idempotency_requests | Retain chart taxonomy, bank/cash books, event/source identity, committed watermark/serialization, journal envelope, legs, independent reversing authority and HTTP replay outcome. Removed the duplicate reversal pointer from journal_entries. |
| financial_days, day_statements, balance_snapshots, reconciliation_records, internal_transfers | Retain day lock, versioned declaration, per-account observed/expected evidence, discrepancy disposition and two-sided movement. An approved exception must not overwrite the observation. |
| income_records, vendors, expenses, vendor_invoices, vendor_credits, vendor_payments, vendor_payment_allocations, purchase_sources | Retain other income, payee identity, immediate paid purchases, invoiced procurement, reductions, settlement and individual applications. purchase_sources prevents the same procurement being recognized on both expense paths. |
| employees, salary_structures, salary_structure_items, payroll_periods, salary_records, salary_components, salary_adjustments, salary_payments, salary_allocations | Retain employee identity, configurable rates, period gate, frozen obligations and actual calculated components, corrections and settlement history. Scheduled rates alone cannot reproduce historical pay after overrides. |
| management_contacts, contact_destinations, contact_changes, communication_policies | Retain authority version, verified channel, dual-controlled recovery history and purpose-specific delivery entitlement. Principal report receipt gives no correspondent decision power. |
| approval_requests, approval_versions, approval_tokens, approval_sessions, approval_challenges, approval_decisions, approval_applications | Retain lineage, frozen proposal, one-use exchange, constrained session, rate-limited proof, immutable decision and business execution result. Merging them obscures replay windows or the difference between approved and applied. |
| bank_connections, bank_consents, bank_sync_runs, bank_imports, bank_balances, bank_matches, bank_import_exceptions | Previously conditional. S2.1 removes all seven from the target. The historical proposal is retained in the baseline revision. |
| documents, document_access_grants, report_runs, report_snapshots, retention_holds | Retain object provenance, revocable recipient access, requested report cutoff, frozen operational data and privileged disposal restrictions. A signed URL alone cannot express these lifecycles. |
| outbox_events, notification_requests, delivery_attempts, provider_events | Retain committed business intent, per-recipient authorization, send attempts and independently deduplicated callback evidence. No channel-specific duplicate tables. |
| workflow_submissions, effect_receipts | Retain conditionally for receiver-side submission identity and external-effect identity. A workflow can perform multiple effects, and a lost acknowledgement needs reconciliation. Formal DF-01–DF-12 reconciliation is outstanding. |
| subledger_corrections | Retain the typed operational counterpart of journal reversal for AP and payroll; a balanced journal alone cannot indicate which open item becomes collectible/payable again. |

## Net additions and constraint corrections

Add **promotion_mappings**, **academic_transitions** and **academic_transition_items** for reusable mapping revisions, the independently approved preview and durable per-pupil effects. A mutable bulk job payload cannot safely identify which pupils completed. Add **concession_awards** to own one authorization and one balanced event; keep individual installment effects in fee_concessions. Arithmetic is 96 − 1 deferred + 4 new = 99. No Flyway version changes in this review.

- The original unique concession decision and event on every installment blocked group awards. Move both unique references to the award, require U(award,installment), freeze recipients and verify line sums at commit. A decision for 30 recipients cannot silently become 31.
- Uniqueness on an enrollment and schedule item alone allowed double billing after class moves or schedule reissue. Normalize the school/student/year/family/component business identity, derive it server-side and reject a second issuance of the same version. In physical DDL use typed natural-key columns or an unambiguous collision-checked canonical encoding, plus immediate-predecessor and immutable history validation.
- Enrollment uniqueness covers the pupil, year and effective interval. Preserve legitimate midyear moves while forbidding two current placements. Enforce school, class, section, schedule-year consistency through qualified FKs or deferred typed constraints. Reject duplicate source/target transitions even with a new client key.
- Apply a common purchase key plus one typed source and a deferred reverse check to both expenses and invoices. Require one root per procurement and one associated domain record. U(expense_id) and U(invoice_id) where present prevent reusing one source record for multiple purchase roots.
- Use journal_reversals as the sole reversing relationship and keep the reason and decision there. Verify exact negation of original legs and matching subledger effects once. Preserve the original and reversing journal for historical cutoffs.
- Require U(run_id,student_id), immutable input digest, unique active year-pair and a durable successful item receipt to protect promotion retries. Scope every candidate key by school. Require frozen component choices at assignment; an unselected optional component creates no receivable.
- A group/bulk approval can cover several detail lines or bounded child transactions. Use one authorized envelope and child identities. A single-financial-event application remains required for an ordinary award, refund or reversal. Never mark a partial academic run fully applied.
- FK indexes must support referencing-side checks without duplicating an existing tenant-first left prefix. Stage 2 validates the one mapped JPA entity; future JDBC-only tables require catalog assertions, shape/constraint tests and actual migrations before release.
