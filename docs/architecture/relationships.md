# Relationships

The master view follows the financial path from identity to settlement, authorization and delivery. Domain views below detail the table groups. School ownership, routine actor references and some external parents are omitted from the drawings to preserve readability. The [dictionary](dictionary.md) specifies all columns and composite foreign keys. A connection indicates the FK direction and permitted existence, including rows under construction.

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
  bank_connections ||--o{ bank_imports : observes
  bank_imports ||--o{ bank_matches : reconciles
  journal_lines ||--o{ bank_matches : matches
  report_runs ||--o| report_snapshots : freezes
```

## Identity and school administration

```mermaid
erDiagram
  schools
  app_users
  school_memberships
  app_users ||--o| school_memberships : user_id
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
  payment_allocations
  fee_payments ||--o{ payment_allocations : payment_id
  fee_installments ||--o{ payment_allocations : installment_id
  cheques
  fee_payments ||--o| cheques : payment_id
  fee_concessions
  fee_installments ||--o{ fee_concessions : installment_id
  approval_decisions ||--o| concession_awards : decision_id
  concession_awards ||--o{ fee_concessions : award_id
  refunds
  fee_payments ||--o{ refunds : payment_id
  financial_accounts ||--o{ refunds : account_id
  approval_decisions ||--o| refunds : decision_id
  refund_allocations
  refunds ||--o{ refund_allocations : refund_id
  payment_allocations ||--o{ refund_allocations : allocation_id
  document_sequences
  financial_years ||--o{ document_sequences : year_id
  receipts
  fee_payments ||--o| receipts : payment_id
  document_sequences ||--o{ receipts : sequence_id
  fee_adjustments
  fee_installments ||--o{ fee_adjustments : installment_id
  payment_allocations |o--o{ fee_adjustments : allocation_id
  approval_decisions ||--o{ fee_adjustments : decision_id
```

## Ledger and day control

```mermaid
erDiagram
  chart_of_accounts
  financial_accounts
  chart_of_accounts ||--o| financial_accounts : ledger_account_id
  financial_days
  financial_years ||--o{ financial_days : year_id
  financial_events
  financial_days ||--o{ financial_events : day_id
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
  financial_events |o--o{ idempotency_requests : event_id
  internal_transfers
  financial_accounts ||--o{ internal_transfers : from_id
  financial_accounts ||--o{ internal_transfers : to_id
  financial_events ||--o| internal_transfers : event_id
  day_statements
  financial_days ||--o{ day_statements : day_id
  approval_requests ||--o| day_statements : request_id
  balance_snapshots
  day_statements ||--o{ balance_snapshots : statement_id
  financial_accounts ||--o{ balance_snapshots : account_id
  reconciliation_records
  balance_snapshots ||--o{ reconciliation_records : snapshot_id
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
  vendors
  expenses
  categories ||--o{ expenses : category_id
  vendors |o--o{ expenses : vendor_id
  financial_accounts ||--o{ expenses : account_id
  vendor_invoices
  vendors ||--o{ vendor_invoices : vendor_id
  categories ||--o{ vendor_invoices : category_id
  vendor_credits
  vendor_invoices ||--o{ vendor_credits : invoice_id
  vendor_payments
  vendors ||--o{ vendor_payments : vendor_id
  financial_accounts ||--o{ vendor_payments : account_id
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
  salary_components
  salary_records ||--o{ salary_components : record_id
  chart_of_accounts ||--o{ salary_components : account_id
  salary_adjustments
  salary_records ||--o{ salary_adjustments : record_id
  approval_decisions ||--o| salary_adjustments : decision_id
  salary_payments
  employees ||--o{ salary_payments : employee_id
  financial_accounts ||--o{ salary_payments : account_id
  salary_allocations
  salary_payments ||--o{ salary_allocations : payment_id
  salary_records ||--o{ salary_allocations : record_id
```

## Management authorization

```mermaid
erDiagram
  management_contacts
  contact_destinations
  management_contacts ||--o{ contact_destinations : contact_id
  contact_changes
  management_contacts |o--o{ contact_changes : old_id
  management_contacts ||--o| contact_changes : proposed_id
  approval_decisions |o--o{ contact_changes : old_authority_decision
  communication_policies
  contact_destinations ||--o{ communication_policies : destination_id
  approval_requests
  approval_versions
  approval_requests ||--o{ approval_versions : request_id
  management_contacts ||--o{ approval_versions : contact_id
  contact_destinations ||--o{ approval_versions : destination_id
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
```

## Bank evidence and matching

```mermaid
erDiagram
  bank_connections
  financial_accounts ||--o{ bank_connections : account_id
  bank_consents
  bank_connections ||--o{ bank_consents : connection_id
  bank_sync_runs
  bank_connections ||--o{ bank_sync_runs : connection_id
  bank_consents ||--o{ bank_sync_runs : consent_id
  bank_imports
  bank_connections ||--o{ bank_imports : connection_id
  bank_sync_runs ||--o{ bank_imports : run_id
  bank_balances
  bank_connections ||--o{ bank_balances : connection_id
  bank_sync_runs ||--o{ bank_balances : run_id
  bank_matches
  bank_imports ||--o{ bank_matches : import_id
  journal_lines ||--o{ bank_matches : line_id
  bank_import_exceptions
  bank_sync_runs ||--o{ bank_import_exceptions : run_id
  bank_imports |o--o{ bank_import_exceptions : resolved_import_id
```

## Documents, reports and reliable delivery

```mermaid
erDiagram
  documents
  report_runs
  documents |o--o| report_runs : document_id
  report_snapshots
  report_runs ||--o| report_snapshots : run_id
  outbox_events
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
  retention_holds
  effect_receipts
  workflow_submissions ||--o{ effect_receipts : submission_id
```

## Cross-domain controls

```mermaid
erDiagram
  expenses |o--o| purchase_sources : expense_id
  vendor_invoices |o--o| purchase_sources : invoice_id
  journal_reversals ||--o{ subledger_corrections : reversal_id
  vendor_payment_allocations |o--o{ subledger_corrections : vendor_allocation_id
  salary_allocations |o--o{ subledger_corrections : salary_allocation_id
  documents ||--o{ document_access_grants : document_id
  contact_destinations ||--o{ document_access_grants : destination_id
  communication_policies ||--o{ document_access_grants : policy_id
  academic_years ||--o{ academic_transitions : target_year_id
  classes ||--o{ promotion_mappings : source_class_id
  academic_transitions ||--o{ academic_transition_items : run_id
  promotion_mappings |o--o{ academic_transition_items : mapping_id
  student_enrollments ||--o{ academic_transition_items : source_enrollment_id
  fee_structures |o--o{ academic_transition_items : structure_id
```
