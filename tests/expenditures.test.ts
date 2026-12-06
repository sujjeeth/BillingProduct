import test from "node:test";
import assert from "node:assert/strict";
import {
  loadRegister,
  exportExpenses,
  attachExpenseBill,
  saveExpense,
  saveCategory,
  verifyInput,
  expenseByRef,
  duplicateOf,
  readBill,
  reviewCheque,
  requestExpenseCorrection,
  approvalRows,
} from "../src/services/expenditures";
import { accountBook } from "../src/services/collections";
import { records } from "../src/services/workspace";
import { expenseOutflow } from "../src/services/expense-store";
import { employeeSession } from "../src/services/employees";
import {
  summarize,
  rangeFor,
  matches,
  matchesPeriod,
  emptyFilters,
  hasVoucher,
  type Input,
} from "../src/features/expenses/model";
const date = "2026-10-31",
  month = { from: "2026-10-01", to: date };
const totals = () => summarize(loadRegister().rows, month);
const balance = (id: string) =>
  accountBook(records("2026–27")).find((a) => a.id === id)!.expected;
const key = () => crypto.randomUUID();
const base = (description: string): Input => ({
  description,
  category: "cat-3",
  date,
  vendor: "Test payee",
  invoice: "",
  amount: "150.09",
  method: "Cash",
  account: "cash",
  reference: "",
  chequeDate: "",
  notes: "",
  intent: "Payment made",
});
test("Opening amounts, period ranges, category reconciliation and financial book opening agree", () => {
  const s = totals();
  assert.equal(s.total, 7450000);
  assert.equal(s.cash, 1850000);
  assert.equal(s.total, s.bank + s.cash);
  assert.equal(
    s.total,
    s.groups.reduce((n, v) => n + v.amount, 0),
  );
  assert.equal(s.approvals, 2);
  assert.equal(expenseOutflow("cash"), 0);
  assert.deepEqual(rangeFor("Last 7 Days", "2026-01-03", month), {
    from: "2025-12-28",
    to: "2026-01-03",
  });
  assert.deepEqual(rangeFor("Previous Month", "2024-03-03", month), {
    from: "2024-02-01",
    to: "2024-02-29",
  });
  assert.equal(
    loadRegister().rows.filter((e) =>
      matches(
        e,
        { ...emptyFilters, document: "Required bill missing" },
        "Recorded",
        month,
      ),
    ).length,
    1,
  );
});
test("Draft, valid partial paise, unique references and retries create one cash movement", () => {
  const start = balance("cash"),
    raw = base("Courier stamps"),
    draft = saveExpense(raw, { key: key(), draft: true });
  assert.equal(draft.state, "Draft");
  assert.equal(balance("cash"), start);
  assert.equal(hasVoucher(draft), false);
  const opts = {
    key: key(),
    previous: { ref: draft.ref, version: draft.version },
  };
  const e = saveExpense(raw, opts);
  assert.equal(saveExpense(raw, opts).ref, e.ref);
  assert.throws(
    () => saveExpense({ ...raw, amount: "201" }, opts),
    /another expense/,
  );
  assert.equal(balance("cash"), start - 15009);
  assert.equal(e.ref, draft.ref);
  assert.equal(e.events.at(-1)?.label, "Payment settlement recorded");
  assert.throws(() => saveExpense(raw, { ...opts, key: key() }), /changed/);
  assert.equal(duplicateOf(raw)?.exact, false);
  assert.throws(() => saveExpense(raw, { key: key() }), /duplicate/);
  assert.doesNotThrow(() =>
    saveExpense(raw, { key: key(), allowSimilar: true }),
  );
  assert.equal(
    duplicateOf({ ...raw, description: "Different cash purpose" }),
    null,
  );
  for (const amount of ["-5", "0", "1.005", "NaN"])
    assert.throws(() => verifyInput({ ...raw, amount }));
  assert.throws(
    () => saveExpense({ ...raw, date: "2026-10-28" }, { key: key() }),
    /financial day/,
  );
});
test("Bank, UPI, proposed and reported external records use distinct posting paths", () => {
  for (const method of ["UPI", "Bank Transfer"] as const) {
    const raw = {
      ...base("Tools " + method),
      method,
      account: "federal",
      reference: "QA-" + method,
      invoice: "INV-" + method,
    };
    const b = balance("federal");
    saveExpense(raw, { key: key() });
    assert.equal(balance("federal"), b - 15009);
    assert.throws(
      () =>
        saveExpense(
          { ...raw, description: "Second invoice", reference: "different" },
          { key: key(), allowSimilar: true },
        ),
      /duplicate/,
    );
    assert.throws(
      () =>
        saveExpense(
          { ...raw, invoice: "", vendor: "someone else" },
          { key: key(), allowSimilar: true },
        ),
      /duplicate/,
    );
    assert.throws(() => verifyInput({ ...raw, reference: "" }), /reference/);
    assert.throws(() => verifyInput({ ...raw, account: "cash" }), /account/);
  }
  for (const intent of [
    "Prior authorization",
    "Payment reported for review",
  ] as const) {
    const b = balance("cash"),
      e = saveExpense(
        { ...base("Proposal " + intent), intent },
        { key: key() },
      );
    assert.equal(hasVoucher(e), false);
    assert.equal(
      e.settlement,
      intent === "Prior authorization" ? "Not Paid" : "Reported externally",
    );
    assert.equal(e.movements.length, 0);
    assert.equal(balance("cash"), b);
    assert.ok(approvalRows(loadRegister().rows).some((r) => r.ref === e.ref));
  }
});
test("Cheque issue, explicit clearance or rejection and correction requests preserve historical records", () => {
  const b = balance("federal"),
    c = saveExpense(
      {
        ...base("New cheque"),
        method: "Cheque",
        account: "federal",
        chequeDate: date,
        reference: "123456",
      },
      { key: key() },
    );
  assert.equal(c.settlement, "Pending Clearance");
  assert.equal(balance("federal"), b);
  const settled = reviewCheque(
    c.ref,
    c.version,
    "Cleared",
    "Statement line 52",
  );
  assert.equal(settled.movements.length, 1);
  assert.equal(balance("federal"), b - 15009);
  assert.throws(
    () => reviewCheque(c.ref, c.version, "Cleared", "Repeat"),
    /changed/,
  );
  const corr = requestExpenseCorrection(
    c.ref,
    settled.version,
    "Coding",
    "Move to utilities",
    "Review the service invoice.",
  );
  assert.equal(corr.movements.length, 1);
  assert.equal(balance("federal"), b - 15009);
  assert.equal(corr.approvals.at(-1)?.status, "Pending");
  assert.throws(
    () =>
      requestExpenseCorrection(c.ref, corr.version, "Again", "Again", "Again"),
    /another/,
  );
  const opening = expenseByRef("EXP-1026-03");
  const rejected = reviewCheque(
    opening.ref,
    opening.version,
    "Rejected",
    "Bank confirmation 12",
  );
  assert.equal(rejected.settlement, "Rejected");
  assert.equal(rejected.movements.length, 0);
  const historic = { ...settled, date: "2026-09-18" };
  assert.equal(matchesPeriod(historic, month), true);
  assert.equal(summarize([historic], month).total, 15009);
});
test("File validation, category history and tenant guard", async () => {
  const file = new File(["%PDF-1.7\n%%EOF"], "supplier.pdf", {
      type: "application/pdf",
    }),
    bill = await readBill(file);
  assert.equal(bill.size, file.size);
  await assert.rejects(
    () =>
      readBill(new File(["wrong"], "bill.pdf", { type: "application/pdf" })),
    /valid PDF/,
  );
  const old = expenseByRef("EXP-1026-02"),
    book = balance(old.account);
  const attached = attachExpenseBill(old.ref, old.version, bill);
  assert.equal(attached.bill?.name, file.name);
  assert.equal(balance(old.account), book);
  assert.throws(
    () => attachExpenseBill(old.ref, old.version, bill),
    /history changed/,
  );
  const f = { ...base("Insurance premium"), category: "cat-8" };
  assert.throws(() => verifyInput(f), /required supporting/);
  assert.doesNotThrow(() => verifyInput(f, bill));
  assert.doesNotThrow(() =>
    verifyInput({ ...f, intent: "Payment reported for review" }),
  );
  const c = saveCategory("Music supplies");
  assert.throws(() => saveCategory(" music SUPPLIES "), /already exists/);
  const e = saveExpense(
    { ...base("Sheet music"), category: c.id },
    { key: key() },
  );
  saveCategory("Music department", c.id, false);
  assert.equal(expenseByRef(e.ref).categoryName, "Music supplies");
  assert.throws(
    () => verifyInput({ ...base("New expense"), category: c.id }),
    /active/,
  );
  employeeSession.grants.delete("bank");
  try {
    assert.throws(
      () => saveExpense(base("Restricted"), { key: key() }),
      /restricted/,
    );
  } finally {
    employeeSession.grants.add("bank");
  }
  employeeSession.grants.delete("export");
  try {
    assert.throws(() => exportExpenses([e.ref]), /restricted/);
  } finally {
    employeeSession.grants.add("export");
  }
  const school = employeeSession.school;
  try {
    employeeSession.school = "another";
    assert.throws(() => expenseByRef(e.ref), /restricted/);
  } finally {
    employeeSession.school = school;
  }
});
