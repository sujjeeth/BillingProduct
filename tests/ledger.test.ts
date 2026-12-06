import test from "node:test";
import assert from "node:assert/strict";
import { emptyFilters, history, statement } from "../src/features/ledger/model";
import {
  financialVersion,
  obligations,
  receiptFor,
} from "../src/features/collections/model";
import { balance, feeTotals, years } from "../src/lib/finance";
import { records } from "../src/services/workspace";
import {
  listApprovals,
  loadLedgerDetail,
  registerData,
  requestCorrection,
  type RequestInput,
  type RegisterQuery,
} from "../src/services/ledger";
import { report } from "../src/features/ledger/exports";

const year = years[0],
  q: RegisterQuery = {
    year,
    view: "students",
    filters: emptyFilters,
    page: 0,
    size: 8,
    order: "",
    descending: false,
  };
test("Statements, installments, statuses and annual summaries reconcile for both academic years", () => {
  for (const year of years) {
    const students = records(year),
      data = registerData({ ...q, year });
    const totals = feeTotals(students);
    assert.equal(data.totals.balance, totals.outstanding);
    assert.ok(data.totals.overdue <= data.totals.balance);
    assert.equal(
      data.counts["Fully Paid"] +
        data.counts.Outstanding +
        data.counts["Fee Setup Pending"],
      students.length,
    );
    for (const s of students) {
      assert.equal(statement(s).lines.at(-1)?.running ?? 0, balance(s));
      assert.equal(
        obligations(s).reduce((n, r) => n + r.outstanding, 0),
        balance(s),
      );
      const filtered = statement(s, year.slice(0, 4) + "-10-01");
      assert.equal(
        filtered.opening + filtered.lines.reduce((n, e) => n + e.movement, 0),
        balance(s),
      );
    }
  }
});
test("Financial date and payment filters constrain transaction records independently of obligation totals", () => {
  const t = registerData({
    ...q,
    view: "transactions",
    filters: {
      ...emptyFilters,
      kind: "Fee Payment",
      method: "UPI",
      from: "2026-10-01",
      until: "2026-10-31",
    },
  });
  assert.ok(t.count > 0);
  assert.ok(
    t.transactions.every(
      (e) => e.date.startsWith("2026-10") && e.method === "UPI",
    ),
  );
  assert.deepEqual(t.totals, registerData(q).totals);
  const first = registerData({ ...q, order: "balance", descending: true }),
    next = registerData({ ...q, order: "balance", descending: true, page: 1 });
  assert.ok(first.students[0].balance >= next.students[0].balance);
  assert.ok(
    first.students.every((r) => !next.students.some((n) => n.id === r.id)),
  );
});
test("Correction requests validate eligibility and stale state, deduplicate retries, and leave books unchanged", async () => {
  const student = records(year)[0],
    p = student.payments[0],
    before = structuredClone(student);
  const input: RequestInput = {
    studentId: student.id,
    ref: p.ref,
    version: financialVersion(student),
    type: "Refund",
    amount: 12525,
    reason: "Return of payment",
    policy: "Reopen balance",
    key: "request-test",
    method: "Cash",
    notes: "",
  };
  await assert.rejects(
    requestCorrection(year, { ...input, amount: p.amount + 1 }),
    /eligible/,
  );
  await assert.rejects(
    requestCorrection(year, { ...input, version: "old" }),
    /changed/,
  );
  await assert.rejects(
    requestCorrection(year, { ...input, reason: "Other" }),
    /Explain/,
  );
  const [a, b] = await Promise.all([
    requestCorrection(year, input),
    requestCorrection(year, input),
  ]);
  assert.equal(a.id, b.id);
  await assert.rejects(
    requestCorrection(year, { ...input, key: "other" }),
    /already pending/,
  );
  await assert.rejects(
    requestCorrection(year, { ...input, amount: 100 }),
    /submission key/,
  );
  assert.deepEqual(student, before);
  assert.equal(listApprovals(year).filter((a) => a.ref === p.ref).length, 1);
  assert.equal(
    (await loadLedgerDetail(year, student.id)).requests[0].status,
    "Pending approval",
  );
  const p2 = student.payments[1],
    rev: RequestInput = {
      ...input,
      type: "Payment Reversal",
      key: "reverse-test",
      ref: p2.ref,
      amount: p2.amount - 1,
      reason: "Incorrect payment details",
    };
  await assert.rejects(requestCorrection(year, rev), /in full/);
  await requestCorrection(year, { ...rev, amount: p2.amount });
  assert.deepEqual(student, before);
});
test("Historical refunds and reversals retain the original receipt and appear as separate statement movements", () => {
  const all = records(year);
  for (const [i, status] of [
    "Partially Refunded",
    "Refunded",
    "Reversed",
  ].entries()) {
    const s = all[42 + i],
      p = s.payments.find((p) => p.corrections?.length)!;
    const receipt = receiptFor(s, p);
    assert.equal(receipt.amount, p.amount);
    assert.equal(receipt.currentStatus, status);
    assert.equal(receipt.status, "Settled");
    assert.ok(history(s).some((t) => t.sourceRef === p.ref && t.movement > 0));
  }
  const s = all[45];
  assert.ok(history(s).some((t) => t.type === "Concession"));
  assert.ok(history(s).some((t) => t.type === "Fee Adjustment"));
});
test("Export scopes include all matching pages and omit contact details", () => {
  const all = records(year),
    selected = all.slice(0, 2).map((s) => s.id);
  assert.equal(report(q, "all", []).count, all.length);
  assert.equal(report(q, "selected", selected).count, 2);
  const data = report(
    { ...q, filters: { ...emptyFilters, search: all[0].admission } },
    "filtered",
    [],
  );
  assert.equal(data.count, 1);
  const single = report(q, "individual", [], all[0]);
  assert.equal(single.sections.length, 3);
  assert.ok(!JSON.stringify(single).includes(all[0].phone));
});
