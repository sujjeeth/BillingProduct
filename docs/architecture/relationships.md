# Relationships

The master view follows the financial path from identity to settlement, authorization and delivery. Domain views below detail the table groups. The domain views draw each of the 237 named column references once, grouped by child table. Common school ownership is implicit. The master view repeats selected relationships for orientation. The [dictionary](dictionary.md) specifies all columns and composite foreign keys. A connection indicates the FK direction and permitted existence, including rows under construction. Optionality reflects the target design. For example, the future audit actor union permits an absent membership only after the V1 backfill and actor checks.

## Master ER diagram

```mermaid
erDiagram
  schools ||--o{ school_memberships : authorizes
  app_users ||--o{ school_memberships : joins
  schools ||--o{ students : owns
  students ||--o{ student_enrollments : attends
  student_enrollments ||--o{ fee_assignments : incurs
  fee_assignments ||--o{ fee_installments : schedules
  fee_installments ||--o{ payment_allocations : receives
  fee_payments ||--o{ payment_allocations : settles
  fee_payments ||--o| receipts : issues
  financial_events ||--o{ journal_entries : posts
  journal_entries ||--o{ journal_lines : contains
  chart_of_accounts ||--o{ journal_lines : classifies
  financial_days ||--o{ financial_events : dates
  financial_events |o--o{ fee_payments : settles
  financial_events ||--o| vendor_invoices : recognizes
  financial_events ||--o| salary_records : accrues
  financial_events |o--o{ outbox_events : emits
  outbox_events ||--o{ workflow_submissions : dispatches
  approval_requests ||--o{ approval_versions : versions
  approval_versions ||--o| approval_decisions : decides
  approval_decisions ||--o| approval_applications : permits
  financial_accounts ||--o{ bank_observation_slots : scopes
  bank_observation_slots ||--o{ bank_observation_revisions : records
  approval_versions ||--o| bank_observation_reviews : binds
  bank_observation_changes ||--o{ bank_change_reports : affects
  report_runs ||--o| report_snapshots : freezes
```

## Identity and school administration

```mermaid
erDiagram
  schools
  app_users
  school_memberships
  app_users ||--o{ school_memberships : user_id
  membership_events
  school_memberships ||--o{ membership_events : membership_id
  platform_operators ||--o{ membership_events : by_operator_id
  platform_operators
  app_users ||--o{ platform_operators : user_id
  membership_permissions
  school_memberships ||--o{ membership_permissions : membership_id
  platform_operators ||--o{ membership_permissions : granted_by
  invitations
  platform_operators ||--o{ invitations : issued_by
  school_settings
  academic_years
  financial_years
  classes
  sections
  classes ||--o{ sections : class_id
  actor_identities
  app_users ||--o| actor_identities : user_id
  platform_operators ||--o{ actor_identities : reviewed_by
```

## People and fee schedules

```mermaid
erDiagram
  students
  guardians
  students ||--o{ guardians : student_id
  student_enrollments
  students ||--o{ student_enrollments : student_id
  academic_years ||--o{ student_enrollments : year_id
  classes ||--o{ student_enrollments : class_id
  sections |o--o{ student_enrollments : section_id
  import_batches
  documents ||--o{ import_batches : document_id
  school_memberships ||--o{ import_batches : requested_by
  import_rows
  import_batches ||--o{ import_rows : batch_id
  students |o--o{ import_rows : student_id
  categories
  chart_of_accounts ||--o{ categories : ledger_account_id
  payment_methods
  fee_structures
  academic_years ||--o{ fee_structures : year_id
  classes ||--o{ fee_structures : class_id
  fee_structure_items
  fee_structures ||--o{ fee_structure_items : structure_id
  categories ||--o{ fee_structure_items : category_id
  fee_installment_templates
  fee_structure_items ||--o{ fee_installment_templates : item_id
  fee_assignments
  student_enrollments ||--o{ fee_assignments : enrollment_id
  fee_structure_items ||--o{ fee_assignments : item_id
  fee_assignments |o--o| fee_assignments : supersedes_id
  financial_events ||--o{ fee_assignments : event_id
  fee_installments
  fee_assignments ||--o{ fee_installments : assignment_id
```

## Collections and corrections

```mermaid
erDiagram
  fee_payments
  students ||--o{ fee_payments : student_id
  financial_accounts ||--o{ fee_payments : account_id
  payment_methods ||--o{ fee_payments : method_id
  financial_events |o--o| fee_payments : event_id
  payment_allocations
  fee_payments ||--o{ payment_allocations : payment_id
  fee_installments ||--o{ payment_allocations : installment_id
  cheques
  fee_payments ||--o| cheques : payment_id
  fee_concessions
  concession_awards ||--o{ fee_concessions : award_id
  fee_installments ||--o{ fee_concessions : installment_id
  refunds
  fee_payments ||--o{ refunds : payment_id
  financial_accounts ||--o{ refunds : account_id
  approval_decisions ||--o| refunds : decision_id
  financial_events ||--o| refunds : event_id
  refund_allocations
  refunds ||--o{ refund_allocations : refund_id
  payment_allocations ||--o{ refund_allocations : allocation_id
  document_sequences
  financial_years ||--o{ document_sequences : year_id
  receipts
  fee_payments ||--o| receipts : payment_id
  document_sequences ||--o{ receipts : sequence_id
  documents |o--o{ receipts : document_id
  fee_adjustments
  fee_installments ||--o{ fee_adjustments : installment_id
  payment_allocations |o--o{ fee_adjustments : allocation_id
  financial_events ||--o{ fee_adjustments : event_id
  approval_decisions ||--o{ fee_adjustments : decision_id
```

## Ledger and day control

```mermaid
erDiagram
  chart_of_accounts
  chart_of_accounts |o--o{ chart_of_accounts : parent_id
  financial_accounts
  chart_of_accounts ||--o| financial_accounts : ledger_account_id
  financial_days
  financial_years ||--o{ financial_days : year_id
  financial_events
  financial_days ||--o{ financial_events : day_id
  school_memberships ||--o{ financial_events : actor_id
  posting_counters
  journal_entries
  financial_events ||--o{ journal_entries : event_id
  journal_lines
  journal_entries ||--o{ journal_lines : journal_id
  chart_of_accounts ||--o{ journal_lines : account_id
  journal_reversals
  journal_entries ||--o| journal_reversals : original_id
  journal_entries ||--o| journal_reversals : reversal_id
  approval_decisions ||--o| journal_reversals : decision_id
  idempotency_requests
  school_memberships |o--o{ idempotency_requests : actor_id
  management_contacts |o--o{ idempotency_requests : contact_id
  financial_events |o--o{ idempotency_requests : event_id
  internal_transfers
  financial_accounts ||--o{ internal_transfers : from_id
  financial_accounts ||--o{ internal_transfers : to_id
  financial_events ||--o| internal_transfers : event_id
  day_statements
  financial_days ||--o{ day_statements : day_id
  day_statements |o--o{ day_statements : predecessor_id
  school_memberships ||--o{ day_statements : submitted_by
  approval_requests ||--o| day_statements : request_id
  approval_decisions |o--o{ day_statements : exception_decision_id
  financial_events |o--o{ day_statements : opening_event_id
  balance_snapshots
  day_statements ||--o{ balance_snapshots : statement_id
  financial_accounts ||--o{ balance_snapshots : account_id
  bank_observation_slots |o--o{ balance_snapshots : slot_id
  bank_observation_revisions |o--o{ balance_snapshots : observed_revision_id
  reconciliation_records
  balance_snapshots |o--o{ reconciliation_records : snapshot_id
  bank_observation_revisions |o--o{ reconciliation_records : observed_revision_id
  school_memberships ||--o{ reconciliation_records : opened_by
  approval_decisions |o--o{ reconciliation_records : decision_id
  financial_events |o--o{ reconciliation_records : adjustment_id
```

## Income, payables and payroll

```mermaid
erDiagram
  income_records
  categories ||--o{ income_records : category_id
  financial_accounts ||--o{ income_records : account_id
  payment_methods ||--o{ income_records : method_id
  financial_events ||--o| income_records : event_id
  documents |o--o{ income_records : document_id
  vendors
  expenses
  categories ||--o{ expenses : category_id
  vendors |o--o{ expenses : vendor_id
  financial_accounts ||--o{ expenses : account_id
  documents |o--o{ expenses : document_id
  financial_events ||--o| expenses : event_id
  vendor_invoices
  vendors ||--o{ vendor_invoices : vendor_id
  categories ||--o{ vendor_invoices : category_id
  financial_events ||--o| vendor_invoices : event_id
  documents |o--o{ vendor_invoices : document_id
  vendor_credits
  vendor_invoices ||--o{ vendor_credits : invoice_id
  financial_events ||--o| vendor_credits : event_id
  vendor_payments
  vendors ||--o{ vendor_payments : vendor_id
  financial_accounts ||--o{ vendor_payments : account_id
  financial_events ||--o| vendor_payments : event_id
  vendor_payment_allocations
  vendor_payments ||--o{ vendor_payment_allocations : payment_id
  vendor_invoices ||--o{ vendor_payment_allocations : invoice_id
  employees
  salary_structures
  employees ||--o{ salary_structures : employee_id
  salary_structure_items
  salary_structures ||--o{ salary_structure_items : structure_id
  chart_of_accounts ||--o{ salary_structure_items : account_id
  payroll_periods
  salary_records
  payroll_periods ||--o{ salary_records : period_id
  employees ||--o{ salary_records : employee_id
  salary_structures ||--o{ salary_records : structure_id
  financial_events ||--o| salary_records : event_id
  salary_components
  salary_records ||--o{ salary_components : record_id
  chart_of_accounts ||--o{ salary_components : account_id
  salary_adjustments
  salary_records ||--o{ salary_adjustments : record_id
  approval_decisions ||--o| salary_adjustments : decision_id
  financial_events ||--o| salary_adjustments : event_id
  salary_payments
  employees ||--o{ salary_payments : employee_id
  financial_accounts ||--o{ salary_payments : account_id
  financial_events ||--o| salary_payments : event_id
  salary_allocations
  salary_payments ||--o{ salary_allocations : payment_id
  salary_records ||--o{ salary_allocations : record_id
```

## Management authorization

```mermaid
erDiagram
  management_contacts
  platform_operators |o--o{ management_contacts : verified_by
  contact_destinations
  management_contacts ||--o{ contact_destinations : contact_id
  contact_changes
  management_contacts |o--o{ contact_changes : old_id
  management_contacts ||--o| contact_changes : proposed_id
  platform_operators ||--o{ contact_changes : initiated_by
  platform_operators |o--o{ contact_changes : verified_by
  documents ||--o{ contact_changes : evidence_id
  approval_decisions |o--o{ contact_changes : old_authority_decision
  communication_policies
  contact_destinations ||--o{ communication_policies : destination_id
  approval_requests
  school_memberships ||--o{ approval_requests : requested_by
  approval_versions
  approval_requests ||--o{ approval_versions : request_id
  school_memberships ||--o{ approval_versions : requested_by
  management_contacts ||--o{ approval_versions : contact_id
  contact_destinations ||--o{ approval_versions : destination_id
  actor_identities ||--o{ approval_versions : requester_person_id
  approval_tokens
  approval_versions ||--o{ approval_tokens : version_id
  approval_sessions
  approval_versions ||--o{ approval_sessions : version_id
  approval_tokens ||--o| approval_sessions : token_id
  approval_challenges
  approval_sessions ||--o{ approval_challenges : session_id
  approval_versions ||--o{ approval_challenges : version_id
  contact_destinations ||--o{ approval_challenges : destination_id
  approval_decisions
  approval_versions ||--o| approval_decisions : version_id
  management_contacts ||--o{ approval_decisions : contact_id
  approval_challenges ||--o| approval_decisions : challenge_id
  approval_applications
  approval_decisions ||--o| approval_applications : decision_id
  financial_events |o--o| approval_applications : event_id
  bank_observation_slots |o--o{ approval_applications : bank_slot_id
  bank_observation_reviews |o--o| approval_applications : bank_review_id
```

## Manual observations and corrections

```mermaid
erDiagram
  bank_account_permissions
  membership_permissions ||--o{ bank_account_permissions : permission_id
  financial_accounts ||--o{ bank_account_permissions : account_id
  bank_observation_policies
  financial_accounts ||--o{ bank_observation_policies : account_id
  bank_observation_slots
  financial_days ||--o{ bank_observation_slots : day_id
  financial_accounts ||--o{ bank_observation_slots : account_id
  bank_observation_policies ||--o{ bank_observation_slots : policy_id
  bank_observation_revisions |o--o| bank_observation_slots : effective_revision_id
  bank_observation_drafts
  bank_observation_slots ||--o{ bank_observation_drafts : slot_id
  school_memberships ||--o{ bank_observation_drafts : editor_id
  bank_observation_revisions
  bank_observation_slots ||--o{ bank_observation_revisions : slot_id
  bank_observation_revisions |o--o{ bank_observation_revisions : predecessor_id
  school_memberships ||--o{ bank_observation_revisions : recorder_id
  approval_applications ||--o{ bank_observation_revisions : slot_authority_id
  bank_observation_unavailability
  bank_observation_slots ||--o{ bank_observation_unavailability : slot_id
  school_memberships ||--o{ bank_observation_unavailability : recorder_id
  bank_observation_changes
  bank_observation_slots ||--o{ bank_observation_changes : source_slot_id
  bank_observation_slots ||--o{ bank_observation_changes : destination_slot_id
  bank_observation_revisions |o--o{ bank_observation_changes : source_revision_id
  bank_observation_revisions ||--o| bank_observation_changes : candidate_id
  bank_observation_revisions |o--o{ bank_observation_changes : source_effective_id
  bank_observation_revisions |o--o{ bank_observation_changes : destination_effective_id
  school_memberships ||--o{ bank_observation_changes : requested_by
  bank_observation_reservations
  bank_observation_slots ||--o{ bank_observation_reservations : slot_id
  bank_observation_changes ||--o{ bank_observation_reservations : change_id
  bank_observation_reviews
  bank_observation_revisions ||--o{ bank_observation_reviews : revision_id
  bank_observation_changes |o--o{ bank_observation_reviews : change_id
  approval_versions ||--o| bank_observation_reviews : version_id
  bank_change_closings
  bank_observation_changes ||--o{ bank_change_closings : change_id
  day_statements ||--o{ bank_change_closings : statement_id
  balance_snapshots ||--o{ bank_change_closings : snapshot_id
  bank_change_reports
  bank_observation_changes ||--o{ bank_change_reports : change_id
  report_snapshots ||--o{ bank_change_reports : snapshot_id
```

## Documents, reports and reliable delivery

```mermaid
erDiagram
  documents
  school_memberships |o--o{ documents : uploader_id
  report_runs
  school_memberships ||--o{ report_runs : requested_by
  documents |o--o| report_runs : document_id
  report_runs |o--o{ report_runs : predecessor_run_id
  bank_observation_changes |o--o{ report_runs : correction_id
  report_snapshots
  report_runs ||--o| report_snapshots : run_id
  report_observation_inputs
  report_snapshots ||--o{ report_observation_inputs : snapshot_id
  bank_observation_slots ||--o{ report_observation_inputs : slot_id
  bank_observation_revisions |o--o{ report_observation_inputs : revision_id
  balance_snapshots |o--o{ report_observation_inputs : closing_snapshot_id
  outbox_events
  financial_events |o--o{ outbox_events : financial_event_id
  workflow_submissions
  outbox_events ||--o{ workflow_submissions : outbox_id
  notification_requests
  outbox_events ||--o{ notification_requests : outbox_id
  contact_destinations |o--o{ notification_requests : destination_id
  guardians |o--o{ notification_requests : guardian_id
  documents |o--o{ notification_requests : document_id
  delivery_attempts
  notification_requests ||--o{ delivery_attempts : request_id
  provider_events
  notification_requests |o--o{ provider_events : request_id
  audit_logs
  school_memberships |o--o{ audit_logs : membership_id
  management_contacts |o--o{ audit_logs : contact_id
  platform_operators |o--o{ audit_logs : operator_id
  workflow_submissions |o--o{ audit_logs : job_id
  financial_events |o--o{ audit_logs : financial_event_id
  retention_holds
  platform_operators ||--o{ retention_holds : issued_by
  effect_receipts
  workflow_submissions ||--o{ effect_receipts : submission_id
```

## Cross-domain controls

```mermaid
erDiagram
  purchase_sources
  expenses |o--o| purchase_sources : expense_id
  vendor_invoices |o--o| purchase_sources : invoice_id
  subledger_corrections
  journal_reversals ||--o{ subledger_corrections : reversal_id
  vendor_payment_allocations |o--o{ subledger_corrections : vendor_allocation_id
  salary_allocations |o--o{ subledger_corrections : salary_allocation_id
  vendor_invoices |o--o{ subledger_corrections : invoice_id
  salary_records |o--o{ subledger_corrections : salary_record_id
  document_access_grants
  documents ||--o{ document_access_grants : document_id
  contact_destinations ||--o{ document_access_grants : destination_id
  communication_policies ||--o{ document_access_grants : policy_id
  promotion_mappings
  academic_years ||--o{ promotion_mappings : source_year_id
  academic_years ||--o{ promotion_mappings : target_year_id
  classes ||--o{ promotion_mappings : source_class_id
  classes |o--o{ promotion_mappings : target_class_id
  school_memberships ||--o{ promotion_mappings : approved_by
  academic_transitions
  academic_years ||--o{ academic_transitions : source_year_id
  academic_years ||--o{ academic_transitions : target_year_id
  school_memberships ||--o{ academic_transitions : requested_by
  approval_decisions |o--o| academic_transitions : decision_id
  academic_transition_items
  academic_transitions ||--o{ academic_transition_items : run_id
  student_enrollments ||--o{ academic_transition_items : source_enrollment_id
  students ||--o{ academic_transition_items : student_id
  promotion_mappings |o--o{ academic_transition_items : mapping_id
  classes |o--o{ academic_transition_items : target_class_id
  sections |o--o{ academic_transition_items : target_section_id
  fee_structures |o--o{ academic_transition_items : structure_id
  student_enrollments |o--o| academic_transition_items : applied_enrollment_id
  concession_awards
  approval_decisions ||--o| concession_awards : decision_id
  financial_events ||--o| concession_awards : event_id
```
