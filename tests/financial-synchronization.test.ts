import test from "node:test";
import assert from "node:assert/strict";
import { years, balance, paid } from "../src/lib/finance";
import { activeFor, obligation } from "../src/services/fees";
import {
  records,
  saveStudents,
  updateStudentRecords,
} from "../src/services/workspace";
import {
  recordPayment,
  financialDay,
  accountBook,
} from "../src/services/collections";
import {
  allocate,
  obligations,
  financialVersion,
} from "../src/features/collections/model";
import {
  cash,
  daily,
  defaults,
  feePosition,
  report,
  monthlyFeeReceipts,
} from "../src/services/reports";
import { saveExpense } from "../src/services/expenditures";
import { auditSchool, readAudit } from "../src/services/audit-store";
import { preview, post } from "../src/services/treasury";

test("Settled bank fee, cash expense and internal transfer reconcile across the dashboard, books, receipts and reports", async () => {
  const year = years[0],
    date = financialDay(year).date,
    range = { from: date, to: date };
  const id = "PH3-QA",
    grade = "UKG",
    structure = activeFor(year, grade)!;
  const s = {
    ...records(year)[0],
    ...obligation(structure, []),
    id,
    grade,
    admission: id,
    payments: [],
    activity: [],
    concession: 0,
  };
  await saveStudents(year, [s]);
  const student = () => records(year).find((r) => r.id === id)!;
  async function pay(amount: number) {
    const row = student(),
      installments = obligations(row).filter((i) => i.available > 0);
    return recordPayment({
      key: crypto.randomUUID(),
      year,
      date,
      studentId: id,
      version: financialVersion(row),
      selected: installments.map((i) => i.id),
      allocations: allocate(installments, amount),
      entry: {
        method: "Bank Transfer",
        amount: String(amount / 100),
        account: "federal",
        reference: "PH3-" + amount,
        bank: "",
        chequeDate: "",
        notes: "",
        whatsapp: false,
      },
    });
  }
  function snapshot() {
    const accounts = accountBook(records(year)),
      book = cash(range);
    return {
      cash: accounts.find((a) => a.id === "cash")!.expected,
      bank: accounts.find((a) => a.id === "federal")!.expected,
      received: book.received,
      spent: book.spent,
      dayPaid: daily(date).s.paid,
      receipts: monthlyFeeReceipts(date.slice(0, 7), date),
      school: feePosition(year, date).combined,
      grade: feePosition(year, date, grade).combined,
      report: report(defaults).position.totals.outstanding,
      student: balance(student()),
      paid: paid(student()),
    };
  }
  await pay(2_000_000);
  const beforeConcession = snapshot();
  const original = student();
  const concession = {
    ...original,
    concession: 500_000,
    concessionRecord: {
      ref: "PH3-CON",
      date,
      reason: "Approved scholarship fixture",
      requestedBy: "Accountant",
      approvedBy: "Correspondent",
    },
  };
  // Replay an approved non-cash financial event in this isolated fixture.
  updateStudentRecords(
    year,
    records(year).map((row) => (row.id === id ? concession : row)),
  );
  const changed = snapshot();
  const projected = feePosition(year, date).current.find(
    (row) => row.id === id,
  )!;
  assert.deepEqual(
    [projected.gross, projected.net, projected.paid, projected.outstanding],
    [6_000_000, 5_500_000, 2_000_000, 3_500_000],
  );
  for (const key of ["cash", "bank", "receipts", "paid", "received"] as const)
    assert.equal(changed[key], beforeConcession[key], key);
  updateStudentRecords(
    year,
    records(year).map((row) => (row.id === id ? original : row)),
  );
  const before = snapshot(),
    receipt = await pay(1_000_000),
    after = snapshot();
  assert.equal(before.student, 4_000_000);
  for (const k of ["paid", "receipts", "bank", "received"] as const)
    assert.equal(after[k] - before[k], 1_000_000, k);
  for (const k of ["student", "school", "grade", "report"] as const)
    assert.equal(after[k] - before[k], -1_000_000, k);
  assert.ok(student().payments.some((p) => p.ref === receipt.ref));
  assert.ok(
    readAudit(
      auditSchool,
      (e) => e.ref === receipt.ref && e.module === "collect-fees",
    ).length,
  );
  saveExpense(
    {
      description: "School stationery",
      category: "cat-3",
      date,
      vendor: "QA Supplier",
      invoice: "",
      amount: "8000",
      method: "Cash",
      account: "cash",
      reference: "",
      chequeDate: "",
      notes: "",
      intent: "Payment made",
    },
    { key: crypto.randomUUID() },
  );
  const expense = snapshot();
  assert.equal(expense.cash - after.cash, -800_000);
  assert.equal(expense.spent - after.spent, 800_000);
  assert.equal(expense.dayPaid - after.dayPaid, 800_000);
  const deposit = {
    date,
    account: "cash",
    destination: "",
    amount: "33000",
    category: "Donations",
    payer: "QA",
    description: "Synthetic deposit",
    source: "Fixture",
    reason: "Fund test transfer",
    reference: "PH3-TOP",
    status: "Settled",
    method: "Cash",
  };
  post(deposit, false, preview(deposit, false).version);
  const initial = snapshot(),
    transfer = {
      date,
      account: "cash",
      destination: "federal",
      amount: "20000",
      reference: "PH3-TRANSFER",
      status: "Settled",
      method: "Cash",
    };
  post(transfer, true, preview(transfer, true).version);
  const final = snapshot();
  assert.equal(final.cash - initial.cash, -2_000_000);
  assert.equal(final.bank - initial.bank, 2_000_000);
  assert.equal(final.cash + final.bank, initial.cash + initial.bank);
  assert.equal(final.received, initial.received);
  assert.equal(final.spent, initial.spent);
});
