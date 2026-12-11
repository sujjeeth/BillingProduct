# Financial regression plan

All cases are PLANNED. The [business rules](../architecture/business-rules.md) supply the accounting expectations. The disposable SQL probes exercise a model and cannot establish that these workflows exist. For manual bank observations use the [updated verification plan](manual-bank-verification-tests.md).

Use synthetic schools A and B with separate AAL2 accountants, independent correspondents, open periods and amounts in INR. Reset data between rows. Record the opening and ending balances, source keys, audit references and summed debits and credits per school. Require equal debits and credits for every posted event. A rejected command must leave no partial allocation, journal, receipt, success audit or notification. Retain only redacted identifiers.

ID | Feature | Preconditions | Test inputs | Expected result | Related rule | Actual | Status | Evidence to collect | Defect
---|---|---|---|---|---|---|---|---|---
F01 | Fee collection | A owes 100 | Collect 100 cash | Due 0, debit cash and credit student receivable 100, one receipt | BR-01 | Unexecuted | PLANNED | Allocation and journal | —
F02 | Partial payment | A owes 100 | Collect 35.25 | Due 64.75, receipt only for 35.25 | BR-01, BR-03 | Unexecuted | PLANNED | Receivable before/after | —
F03 | Prior-year arrears | Old 40 and new 100 due | Collect 30 against old installment | Old due 10 on original year, new due 100, no duplicate debt | BR-01, BR-05 | Unexecuted | PLANNED | Year-specific aging | —
F04 | Concession | Frozen eligible basis of 100 | Apply approved 20 twice | One award, due 80, no cash entry | BR-02, BR-12 | Unexecuted | PLANNED | Decision and award lines | —
F05 | Overcollection race | 100 collectible | Simultaneous distinct payments of 70 | Only one commits, due 30 | BR-03 | Unexecuted | PLANNED | Both outcomes and allocations | —
F06 | Payroll accrual | One employee and period | Accrue 1000 gross with 100 withheld twice | One expense 1000, payable 900, deductions 100 | BR-07 | Unexecuted | PLANNED | Accrual lines | —
F07 | Salary settlement | Payable 900 | Pay 400 then attempt 501 | Outstanding 500, no second expense or excess payout | BR-07 | Unexecuted | PLANNED | Payable and cash movement | —
F08 | Direct expenditure | Approved expense and open day | Pay 80 cash, retry same source | One expense and one cash credit of 80 | BR-20, BR-04 | Unexecuted | PLANNED | Source and postings | —
F09 | Vendor settlement | Approved vendor invoice for 250 | Record invoice, settle 90, resubmit invoice | Expense 250 once, payable 160, reject duplicate recognition | BR-08 | Unexecuted | PLANNED | Invoice and AP movement | —
F10 | Internal transfer | Cash 500, bank book 100 | Confirm cash deposit 75, replay | Cash 425, bank 175, no income or expense | BR-09 | Unexecuted | PLANNED | Paired entries and total | —
F11 | Bank to bank | Two A book accounts | Mark transfer 50 pending, then settled | Only settlement moves 50 once, combined total unchanged | BR-09 | Unexecuted | PLANNED | Account balances by state | —
F12 | Refund | Eligible amount 60 | Request 61 then authorized 20 | Reject 61, original preserved, one linked refund for 20 | BR-19, BR-12 | Unexecuted | PLANNED | Decision and offset lines | —
F13 | Reversal | Posted eligible event | Authorize reversal, retry same intent | Single compensating event, original readable, net effect zero | BR-19, BR-04 | Unexecuted | PLANNED | Original and reversal link | —
F14 | Daily closing | Reconciled open day | Close, try late posting and unauthorized reopen | Freeze cutoff once, no close journal, reject both writes | BR-11 | Unexecuted | PLANNED | Snapshot and denial audit | —
F15 | Duplicate intent | Payment committed, response lost | Retry same key then change amount | Return original result first, reject changed intent | BR-04 | Unexecuted | PLANNED | Receipt ID and event count | —
F16 | Receipt generation | One settled payment | Regenerate private copy and request as B | Same original number, no new payment, B denied | BR-01, BR-13, BR-14 | Unexecuted | PLANNED | Receipt reference and access decision | —
F17 | Year transition | Pupil with prior debt | Preview then apply approved next year | Preview writes no journal, one new enrollment and assessment, old debt remains | BR-05, BR-17 | Unexecuted | PLANNED | Manifest and installment IDs | —
F18 | Interrupted promotion | One pupil committed, one interrupted | Resume same run twice | Complete only missing effects, no duplicate obligations | BR-06 | Unexecuted | PLANNED | Per-pupil outcomes | —
F19 | Financial isolation | A and B have distinct invoices | A reads B invoice and tries to pay it from A | No B data or posting, both schools unchanged | BR-14, BR-08 | Unexecuted | PLANNED | Redacted denial and both balances | —
F20 | Closed day race | Posting and close share day | Release both together | Snapshot includes committed posting or posting is denied, never silently omitted | BR-11 | Unexecuted | PLANNED | Commit order and snapshot | —

## Execution record

When a module becomes available, link its approved API and fixture, then replace the pending result with the observed amounts and references. For races, repeat with reversed request order. A result that violates a rule needs a [defect record](README.md#defects) and review by Sujjeeth.
