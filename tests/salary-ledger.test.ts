import test from "node:test";
import assert from "node:assert/strict";
import {
  amounts,
  blankFilters,
  eligibility,
  register,
  salaryRow,
  type Row,
} from "../src/features/salary/model";
import {
  effective,
  paise,
  type Employee,
} from "../src/features/employees/model";
import { accountBook } from "../src/services/collections";
import { records } from "../src/services/workspace";
import {
  employeeById,
  employeeList,
  employeeSession,
  postedSalaryExpenses,
  saveSalary,
  changeEmployment,
} from "../src/services/employees";
import {
  generateMonth,
  listMonth,
  getRow,
  saveDraft,
  finalize,
  recordPayments,
  findSubmission,
  recoverPayment,
  exportMonth,
  pendingCorrections,
  requestCorrection,
  reviewPayment,
  postingDay,
  type PaymentRequest,
} from "../src/services/salary-ledger";
const target = (r: Row) => ({ id: r.id, version: r.e.version });
const moneyRequest = (
  r: Row,
  amount: number,
  key = crypto.randomUUID(),
): PaymentRequest => ({
  month: r.month,
  key,
  items: [{ ...target(r), amount, transaction: "BANK-" + key }],
  date: postingDay().date,
  account: "federal",
  method: "Bank Transfer",
  notes: "External settlement",
});
const account = () =>
  accountBook(records("2026–27")).find((x) => x.id === "federal")!.expected;
test("Generation uses effective period configuration and employment boundaries, separates missing setup and never duplicates drafts", () => {
  const m = "2026-09",
    e = employeeById("EMP-001"),
    base = effective(e)!;
  const changed: Employee = {
    ...e,
    salaries: [
      ...e.salaries,
      { ...base, id: "later", effective: "2026-09-15" },
    ],
  };
  assert.equal(eligibility(changed, m).review, true);
  assert.equal(eligibility(changed, "2026-08").config?.id, base.id);
  assert.equal(eligibility(changed, "2026-10").config?.id, "later");
  assert.equal(eligibility({ ...e, joined: "2026-09-06" }, m).review, true);
  assert.equal(eligibility({ ...e, joined: "2027-01-01" }, m).included, false);
  assert.equal(
    eligibility(
      {
        ...e,
        employment: [
          {
            date: "2026-09-12",
            active: false,
            reason: "Retirement",
            notes: "",
          },
        ],
      },
      m,
    ).review,
    true,
  );
  const result = generateMonth(m, [e.id, "EMP-005"]);
  assert.deepEqual(result, {
    generated: 1,
    existing: 0,
    missing: 1,
    review: 0,
  });
  assert.equal(generateMonth(m, [e.id]).existing, 1);
  const row = getRow(e.id, m);
  assert.equal(row.state, "Draft");
  assert.equal(row.balance, null);
  assert.equal(
    register(listMonth(m), blankFilters, "All Employees", "id", true).stats.net,
    0,
  );
  assert.equal(salaryRow(employeeById("EMP-005"), m).net, null);
  assert.throws(() => reviewPayment(moneyRequest(row, 100)), /ineligible/);
});
test("Finalization rechecks employment after draft generation", () => {
  const id = "EMP-015",
    month = "2026-09";
  generateMonth(month, [id]);
  const draft = getRow(id, month);
  changeEmployment(id, draft.e.version, false, "2026-08-31", "Retired", "");
  const updated = getRow(id, month);
  assert.equal(updated.period.included, false);
  assert.throws(() => finalize(month, [target(updated)]), /period review/);
  assert.equal(getRow(id, month).state, "Draft");
});
test("Draft calculations, adjustments and finalization are exact, atomic and preserve versions", () => {
  const m = "2026-08",
    ids = ["EMP-002", "EMP-003"];
  generateMonth(m, ids);
  const a = getRow(ids[0], m),
    b = getRow(ids[1], m),
    cfg = structuredClone(a.e.salaries),
    balance = account();
  const change = {
    type: "Additional earning" as const,
    name: "Additional allowance",
    amount: paise("1500.55"),
    reason: "Authorized duties",
    reference: "AUTH-1",
  };
  assert.throws(
    () =>
      saveDraft(m, target(a), [
        { ...change, type: "Monthly deduction", amount: 99999999 },
      ]),
    /exceed/,
  );
  saveDraft(m, target(a), [change]);
  const updated = getRow(a.id, m);
  assert.equal(updated.net, a.net! + 150055);
  assert.deepEqual(updated.e.salaries, cfg);
  assert.throws(() => finalize(m, [target(b), target(a)]), /changed/);
  assert.equal(getRow(b.id, m).state, "Draft");
  finalize(m, [target(updated), target(b)]);
  const final = getRow(a.id, m);
  assert.equal(final.balance, final.net);
  assert.equal(final.paid, 0);
  assert.equal(account(), balance);
  assert.equal(
    final.slip!.journal!.reduce((n, v) => n + v.debit - v.credit, 0),
    0,
  );
  assert.equal(final.e.finalizedThrough, "2026-08-31");
  assert.throws(
    () =>
      changeEmployment(
        a.id,
        final.e.version,
        false,
        "2026-08-15",
        "Retired",
        "",
      ),
    /finalized/,
  );
  assert.throws(() => saveDraft(m, target(final), []), /changed/);
  assert.throws(
    () =>
      saveSalary(a.id, final.e.version, {
        ...cfg[0],
        effective: "2026-08-15",
        reason: "Revision",
      }),
    /adjustment/,
  );
  assert.equal(amounts(final.slip!).gross, final.gross);
});
test("Partial and full settlement, idempotent response recovery, cross-month posting and pending corrections reconcile across books", () => {
  const m = "2026-07",
    id = "EMP-007";
  generateMonth(m, [id]);
  finalize(m, [target(getRow(id, m))]);
  const r = getRow(id, m),
    start = account(),
    before = postedSalaryExpenses(employeeList()).length,
    req = moneyRequest(r, 100025);
  assert.throws(() => reviewPayment({ ...req, date: "2026-10-30" }), /closed/);
  assert.throws(
    () => reviewPayment({ ...req, account: "cash" }),
    /paying account/,
  );
  assert.throws(
    () =>
      reviewPayment({
        ...req,
        items: [{ ...req.items[0], amount: r.net! + 1 }],
      }),
    /within/,
  );
  const [pay] = recordPayments(req);
  assert.equal(pay.month, m);
  assert.equal(pay.date, "2026-10-31");
  assert.equal(recordPayments(req)[0].ref, pay.ref);
  assert.equal(recoverPayment(req)[0].ref, pay.ref);
  assert.throws(
    () => recoverPayment({ ...req, notes: "Another payment" }),
    /different payment/,
  );
  assert.throws(
    () => recordPayments({ ...req, notes: "Changed" }),
    /different payment/,
  );
  const partial = getRow(id, m);
  assert.equal(partial.status, "Partial");
  assert.equal(partial.paid, 100025);
  assert.equal(account(), start - 100025);
  assert.equal(partial.balance, partial.net! - 100025);
  const c = requestCorrection(
    m,
    target(partial),
    pay.ref,
    25,
    "Incorrect recorded amount",
    "Original external evidence reviewed",
  );
  const pending = getRow(id, m);
  assert.equal(pending.balance, partial.balance);
  assert.equal(
    pendingCorrections(employeeList()).find((x) => x.id === c.id)?.status,
    "Pending",
  );
  assert.throws(
    () =>
      requestCorrection(
        m,
        target(pending),
        pay.ref,
        25,
        "Duplicate",
        "Duplicate",
      ),
    /pending/,
  );
  assert.throws(
    () =>
      recordPayments({
        ...moneyRequest(pending, 100),
        items: [
          {
            ...target(pending),
            amount: 100,
            transaction: req.items[0].transaction,
          },
        ],
      }),
    /unique/,
  );
  recordPayments(moneyRequest(pending, pending.balance!));
  const paid = getRow(id, m);
  assert.equal(paid.status, "Paid");
  assert.equal(paid.balance, 0);
  assert.equal(paid.payments.length, 2);
  assert.equal(postedSalaryExpenses(employeeList()).length, before + 2);
  assert.equal(account(), start - paid.net!);
  assert.equal(
    paid.payments[0].journal!.reduce((n, j) => n + j.debit - j.credit, 0),
    0,
  );
  assert.deepEqual(exportMonth(m, [id]).rows[0].slice(6, 9), [
    paid.net! / 100,
    paid.net! / 100,
    0,
  ]);
});
test("Cash settlement checks available cash and leaves the bank book unchanged", () => {
  const id = "EMP-010", month = "2026-09";
  const cashBalance = () =>
    accountBook(records("2026–27")).find((a) => a.id === "cash")!.expected;
  const openingCash = cashBalance(), openingBank = account();
  generateMonth(month, [id]);
  finalize(month, [target(getRow(id, month))]);
  const row = getRow(id, month);
  const p: PaymentRequest = {
    ...moneyRequest(row, row.balance!),
    method: "Cash",
    account: "cash",
    items: [{ ...target(row), amount: row.balance!, transaction: "" }],
  };
  assert.ok(row.balance! > openingCash);
  assert.throws(() => recordPayments(p), /insufficient/);
  assert.equal(cashBalance(), openingCash);
  p.items[0].amount = paise("1500.25");
  const [payment] = recordPayments(p);
  assert.equal(payment.transaction, "");
  assert.equal(cashBalance(), openingCash - payment.amount);
  assert.equal(account(), openingBank);
  assert.equal(getRow(id, month).balance, row.balance! - payment.amount);
});
test("A group posts once or fails together; tenant and payment permissions are checked", () => {
  const m = "2026-06",
    ids = ["EMP-008", "EMP-009"];
  generateMonth(m, ids);
  finalize(
    m,
    ids.map((id) => target(getRow(id, m))),
  );
  const rows = ids.map((id) => getRow(id, m)),
    p = moneyRequest(rows[0], 1000);
  p.items = rows.map((r, i) => ({
    ...target(r),
    amount: 1000,
    transaction: "GROUP-" + i,
  }));
  const invalid = {
    ...p,
    items: [p.items[0], { ...p.items[1], amount: 9999999999 }],
  };
  assert.throws(() => recordPayments(invalid), /within/);
  assert.equal(findSubmission(p.key).length, 0);
  employeeSession.grants.delete("bank");
  try {
    assert.throws(() => recordPayments(p), /restricted/);
    assert.throws(() => recoverPayment(p), /restricted/);
  } finally {
    employeeSession.grants.add("bank");
  }
  assert.equal(recordPayments(p).length, 2);
  assert.equal(recordPayments(p).length, 2);
  assert.ok(ids.every((id) => getRow(id, m).paid === 1000));
  const school = employeeSession.school;
  employeeSession.school = "other";
  try {
    assert.throws(() => listMonth(m), /restricted/);
  } finally {
    employeeSession.school = school;
  }
});
