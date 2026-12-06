# Financial synchronization

The [Phase 3 completion report](phase-3-frontend-completion.md) supersedes earlier findings on transitions, concessions, banking and corrections. See the [proposed contracts](../frontend-integration/remaining-feature-contracts.md) for production dependencies.

The dashboard now replays dated fees and allocations. The joint payment, expense and transfer regression checks downstream balances. See the definitions and fixture limits in the [Phase 3 acceptance report](phase-3-1-3-2-acceptance.md).

Amounts below are in rupees. The machine-readable observations store integer paise. Each probe ran against isolated synthetic state. The class, school and bank starting balances reflect the repository fixtures. The fee test explicitly set the student's assigned amount to ₹60,000 and prior payment to ₹20,000.

| Scenario | Result and boundary | Evidence |
|---|---|---|
| A · Bank fee collection | Passed for the mock posting and shared projections. A ₹10,000 payment moved paid fees to ₹30,000 and outstanding to ₹30,000. Class, school and report outstanding each fell ₹10,000. Bank, daily receipts, monthly and fee-year collections each rose ₹10,000. The receipt reference matched the payment. | scenarios.json A, collections.test.ts |
| B · Concession | Arithmetic passed. A ₹5,000 concession against ₹60,000 yielded ₹55,000 net with zero collections. No end-to-end approved concession entry was found. Cash neutrality of an actual concession command remains untested. | scenarios.json B, services/workspace.ts, features/fees/assignment.tsx |
| C · Salary | Existing tests passed for partial and full settlement, cross-month posting, account selection, cash safeguards and duplicate recovery. The exact ₹30,000/₹20,000 example and every rendered report were not exercised. | salary-ledger.test.ts |
| D · Direct expenditure | Passed. Recording ₹8,000 reduced cash by ₹8,000 and increased daily payments and report external outflows by ₹8,000. The dashboard's spending selector reads those movements. On-screen post-mutation refresh was not separately asserted. | scenarios.json D, expenditures.test.ts |
| E · Supplier settlement | Fixture passed. Posting an invoice left bank balance unchanged. Payment decreased liability and account balance, and the suite checks allocations and reserved cheques. The exact example opening amounts were not replayed. | payables.test.ts |
| F · Internal transfer | Passed. ₹20,000 moved from cash to bank, the combined change was zero, and external receipts and payments stayed flat. A setup inflow funded the isolated test cash account before the transfer. | scenarios.json F, treasury.test.ts, reports.test.ts |
| G · Year transition | Unavailable. Activation changes the configured academic year. No student-by-student promotion, ₹70,000 combined obligation, oldest-year allocation or resumable enrollment operation exists. | features/settings/directories.tsx, config/settings.ts, services/workspace.ts |
| H · Duplicate submission | Passed for tested fee, salary and vendor commands. The tests check one payment or matched result on repeat requests. Durable cross-device idempotency requires the backend. | collections.test.ts, salary-ledger.test.ts, payables.test.ts |
| I · Failed document generation | PDF retry and stable original receipt bytes passed. The document fixture covers a failed job. A live async worker failing after a committed payment remains pending. | receipts.test.ts, services/receipt-documents.ts |
| J · Failed authorization | Rejected, stale, expired and replayed mock decisions were exercised. Contact activation follows separate replacement verification. A failed finalization is distinct from an approved close. | management.test.ts, daily-closing.test.ts |
| K · Bank synchronization | Unavailable. Ledger balance verification exists. There is no imported statement dataset, sync cursor or matching operation against which to assert zero ledger impact. | services/treasury.ts, features/treasury/verify.tsx |
| L · Closed day | Mock close and ordinary posting guards passed. Tests include lock, reopen and historical versions. Backend rejection and concurrent writers from different clients require integration fixtures. | daily-closing.test.ts, collections.test.ts |

Two dashboard checks failed the reporting requirement. The overdue calculation always uses October 31 of the academic year. September 30 produced ₹0 against the same test rows, while October 31 produced ₹25,54,000. The tile also labels the sum of net obligations “Total fees assigned”, leaving gross assigned and concession values indistinguishable. An operator can read the wrong amount without a posting error. Use explicit gross, adjustment, concession, net and as-of fields.

The fixture test for fee revisions activates a new financial schedule immediately after local validation. Existing student assignments retain their previous version, but the replacement version can be used without the independently approved revision required in the audit baseline. This is a P0 policy gap **before live fee assignment**. No mutation of real obligations was observed.

[Scenario evidence](evidence/scenarios.json) · [Reproducible probe source](evidence/scenario-check.ts.txt) · [Test execution](evidence/tests.log)
