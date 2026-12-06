import test from "node:test";
import assert from "node:assert/strict";
import {
  cash,
  daily,
  defaults,
  feeRows,
  report,
  sum,
  rate,
  validate,
} from "../src/services/reports";
import { getDay } from "../src/services/daily-closing";
import { day } from "../src/services/treasury-store";
import { history, preview, post } from "../src/services/treasury";
import { feeTotals, years } from "../src/lib/finance";
import { records } from "../src/services/workspace";
import {
  makeDocument,
  choices,
  accountStatement,
} from "../src/features/reports/schedules";
import {
  generateMonth,
  finalize,
  listMonth,
} from "../src/services/salary-ledger";
test("Reporting cutoffs, closing versions, obligation scopes and exact account flows", () => {
  const r = report(defaults);
  assert.equal(r.book.closing, 2124860000);
  assert.equal(r.book.opening, null);
  assert.equal(r.book.approved, 1);
  assert.equal(r.book.days, 31);
  const old = daily("2026-10-30");
  assert.equal(old.s, getDay("2026-10-30").versions[0].snapshot);
  assert.equal(old.state, "Approved & Closed");
  assert.equal(daily(day).state, "Open — Provisional");
  assert.equal(daily("2026-11-01").state, "Not Opened");
  assert.throws(() => validate({ from: day, to: "2026-10-01" }));
  assert.equal(rate(0, 0), "Not applicable");
  const fee = feeTotals(records(years[0]));
  assert.equal(
    sum(r.fees, (s) => s.net),
    fee.assigned,
  );
  assert.equal(
    sum(r.classes, (c) => c.paid),
    fee.collected,
  );
  assert.equal(
    sum(r.classes, (c) => c.outstanding),
    fee.outstanding,
  );
  assert.ok(sum(r.fees, (s) => s.overdue) < fee.outstanding);
  assert.equal(feeRows({ ...defaults, to: "2026-06-01" }).length, 0);
  const alt = report({ ...defaults, year: years[1], grade: "VIII" });
  assert.deepEqual(alt.book, r.book);
  assert.ok(alt.fees.length < r.fees.length);
  const early = report({ ...defaults, to: "2026-10-11" });
  assert.equal(
    sum(early.vendors, (v) => v.invoiced),
    0,
  );
  assert.ok(sum(r.vendors, (v) => v.invoiced) > 0);
  assert.equal(
    sum(r.expenses, (e) => e.m.amount),
    sum(
      r.book.moves.filter(
        (m) => m.source === "Operating Expense" && m.status === "Settled",
      ),
      (m) => m.amount,
    ),
  );
  const range = { from: "2026-10-10", to: day },
    book = cash(range);
  assert.equal(book.opening! + book.net, book.closing);
  const data = {
    date: day,
    account: "cash",
    destination: "federal",
    amount: "10.25",
    reference: "REPORT-TRANSFER",
    status: "Settled",
    method: "Cash",
  };
  post(data, true, preview(data, true).version);
  const after = cash(range);
  assert.equal(after.received, book.received);
  assert.equal(after.spent, book.spent);
  assert.equal(after.closing, book.closing);
  assert.equal(cash(range, "cash").transferNet, -1025);
  assert.equal(cash(range, "federal").transferNet, 1025);
  const limited = report({ ...defaults, ...range, account: "cash" }),
    statement = accountStatement(limited, "cash");
  assert.equal(statement.rows.at(-1)?.at(-1), limited.book.closing);
  assert.equal(statement.rows.at(-2)?.at(-1), limited.book.closing);
  const employee = listMonth("2026-09").find(
    (e) => e.period.included && e.period.config && !e.period.review,
  )!;
  generateMonth("2026-09", [employee.id]);
  const draft = listMonth("2026-09").find((e) => e.id === employee.id)!;
  finalize("2026-09", [{ id: employee.id, version: draft.e.version }]);
  assert.ok(report(defaults).salaryDue! > 0);
  assert.equal(report(defaults).salary.length, 0);
  assert.equal(report({ ...defaults, to: "2026-10-30" }).salaryDue, 0);
  const document = makeDocument(limited, {
    title: "Board summary",
    remarks: "Reviewed by accountant",
    sections: [choices[0], choices[9]],
    type: "Management Report",
    detailed: false,
  });
  assert.deepEqual(
    document.sections.map((s) => s.title),
    [choices[0], choices[9]],
  );
  assert.equal(document.sections[1].rows[0][0], "Reviewed by accountant");
  assert.ok(
    !JSON.stringify(document.sections).includes(records(years[0])[0].name),
  );
  assert.ok(history().some((m) => m.reference === "REPORT-TRANSFER"));
});
