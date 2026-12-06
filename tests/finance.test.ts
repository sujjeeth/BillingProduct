import test from "node:test";
import assert from "node:assert/strict";
import { seedStudents, accounts } from "../src/mocks/workspace";
import {
  classes,
  years,
  feeTotals,
  balance,
  money,
  status,
  net,
  paid,
} from "../src/lib/finance";
import { records, saveStudents } from "../src/services/workspace";
test("Class ledgers reconcile in integer paise for both years", () => {
  for (const year of years) {
    const students = seedStudents(year),
      summary = feeTotals(students);
    assert.equal(
      students.length,
      new Set(students.map((s) => s.admission)).size,
    );
    for (const s of students) {
      assert.ok(balance(s) >= 0 && paid(s) >= 0);
      assert.equal(net(s), paid(s) + balance(s));
      assert.ok(Number.isSafeInteger(s.assigned));
    }
    const grouped = classes.map((g) =>
      feeTotals(students.filter((s) => s.grade === g)),
    );
    for (const key of ["assigned", "collected", "outstanding"] as const)
      assert.equal(
        summary[key],
        grouped.reduce((n, g) => n + g[key], 0),
      );
    if (year === years[0]) {
      assert.equal(summary.assigned, 1864000000);
      assert.equal(summary.outstanding, 426000000);
      assert.equal(summary.collected, 1438000000);
      assert.equal(summary.rate.toFixed(1), "77.1");
      assert.equal(
        students
          .flatMap((s) => s.payments)
          .filter((p) => p.date.startsWith("2026-10"))
          .reduce((n, p) => n + p.amount, 0),
        18450000,
      );
    }
  }
});
test("Indian currency formatting and recorded cash balances", () => {
  assert.equal(money(2500000), "₹25,000");
  assert.equal(
    money(accounts.reduce((n, a) => n + a.amount, 0)),
    "₹2,12,48,600",
  );
});
test("Overdue requires an unpaid amount after its due date", () => {
  const student = seedStudents(years[0])[0];
  assert.equal(status(student, student.due), "Outstanding");
  assert.equal(status(student, "2027-03-31"), "Overdue");
});
test("A duplicate inside an import rejects the entire batch", async () => {
  const before = records(years[0]),
    s = { ...before[0], admission: "NEW-001" };
  await assert.rejects(saveStudents(years[0], [s, s]));
  assert.deepEqual(records(years[0]), before);
});
