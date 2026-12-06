import assert from "node:assert/strict";
import test from "node:test";
import { years, type Student } from "../src/lib/finance";
import { records } from "../src/services/workspace";
import {
  defaults,
  feePosition,
  monthlyFeeReceipts,
  projectFees,
  report,
  reportingCutoff,
  summarizeFees,
} from "../src/services/reports";
const year = years[0];
const fee: Student = {
  ...records(year)[0],
  assignedOn: "2026-07-01",
  assigned: 6_000_000,
  due: "2026-08-10",
  feeSchedule: undefined,
  activity: [],
  adjustments: [],
  concession: 500_000,
  concessionRecord: {
    ref: "CON-1",
    date: "2026-08-12",
    approvedBy: "Reviewer",
    requestedBy: "Accountant",
    reason: "Scholarship",
  },
  payments: [{ ref: "P-1", date: "2026-09-03", amount: 2_000_000 }],
};
function asOf(date: string, s = fee) {
  return summarizeFees(projectFees([s], date));
}
test("School reporting cutoffs cover past, current, future, leap month and custom end date", () => {
  const day = "2026-10-17";
  assert.deepEqual(reportingCutoff("2026-09", day), {
    cutoff: "2026-09-30",
    future: false,
  });
  assert.deepEqual(reportingCutoff("2026-10", day), {
    cutoff: day,
    future: false,
  });
  assert.deepEqual(reportingCutoff("2026-12", day), {
    cutoff: day,
    future: true,
  });
  assert.equal(reportingCutoff("2024-02", day).cutoff, "2024-02-29");
  assert.equal(
    reportingCutoff("2026-09", day, "2026-09-12").cutoff,
    "2026-09-12",
  );
});
test("Historical obligations use dated assignments, strict due dates, concessions and later payments", () => {
  assert.equal(asOf("2026-06-30").gross, 0);
  assert.equal(asOf("2026-08-10").overdue, 0);
  assert.equal(asOf("2026-08-11").overdue, 6_000_000);
  assert.equal(asOf("2026-08-12").overdue, 5_500_000);
  assert.equal(asOf("2026-09-02").collected, 0);
  assert.deepEqual(asOf("2026-09-03"), {
    gross: 6_000_000,
    adjustment: 0,
    concession: 500_000,
    payable: 5_500_000,
    collected: 2_000_000,
    outstanding: 3_500_000,
    overdue: 3_500_000,
    rate: "36.4%",
  });
  assert.equal(asOf("2026-06-30").rate, "N/A");
});
test("Settled allocations, dated reversals and approved adjustments reconcile to overdue", () => {
  const operation = {
    ref: "ADJ",
    date: "2026-10-05",
    amount: 100_000,
    reason: "Correction",
    approvedBy: "Reviewer",
    requestedBy: "Accountant",
    installment: "inst-0",
  };
  const s: Student = {
    ...fee,
    adjustments: [operation],
    payments: [
      {
        ...fee.payments[0],
        corrections: [{ ...operation, type: "Payment Reversal" }],
      },
    ],
  };
  assert.equal(asOf("2026-10-04", s).overdue, 3_500_000);
  assert.equal(asOf("2026-10-05", s).overdue, 3_700_000);
  const cleared = {
    ...fee,
    payments: [{ ...fee.payments[0], amount: 5_500_000 }],
  };
  assert.equal(asOf("2026-09-03", cleared).overdue, 0);
  const pending = {
    ...fee,
    payments: [
      {
        ...fee.payments[0],
        importedReceipt: {
          ...records(year)
            .flatMap((s) => s.payments)
            .find((p) => p.importedReceipt)!.importedReceipt!,
          status: "Awaiting clearance" as const,
        },
      },
    ],
  };
  assert.equal(asOf("2026-09-03", pending).collected, 0);
  assert.equal(asOf("2026-09-03", pending).overdue, 5_500_000);
});
test("Class, academic year and report totals use the same cutoff, with each prior obligation counted once", () => {
  const end = "2026-09-30",
    pos = feePosition(year, end);
  const full = report({ ...defaults, from: "2026-09-01", to: end });
  assert.deepEqual(full.position, pos);
  const classes = [...new Set(pos.current.map((r) => r.grade))].map((g) =>
    summarizeFees(pos.current.filter((r) => r.grade === g)),
  );
  assert.equal(
    classes.reduce((sum, g) => sum + g.gross, 0),
    pos.totals.gross,
  );
  assert.equal(
    full.classes.reduce((sum, g) => sum + g.outstanding, 0),
    pos.totals.outstanding,
  );
  const previous = feePosition(years[1], end);
  assert.equal(previous.arrears, 0);
  assert.equal(
    pos.combined,
    pos.totals.outstanding + previous.totals.outstanding,
  );
  assert.equal(pos.overdue, pos.totals.overdue + previous.overdue);
  assert.equal(monthlyFeeReceipts("2026-11", "2026-10-31"), 0);
});
