import {
  balance,
  net,
  paid,
  overdueAmount,
  years,
  monthEnd,
  type Student,
  type Year,
} from "@/lib/finance";
import { configuredYears, schoolConfig } from "@/config/settings";
import { obligations, settled } from "@/features/collections/model";
import { eligibility, amounts } from "@/features/salary/model";
import { invoiceRow, daysAfter } from "@/features/payables/model";
import { records } from "./workspace";
import { history } from "./treasury";
import { day, leg, balanceArchiveStart, type Movement } from "./treasury-store";
import { snapshot, getDay, allDates } from "./daily-closing";
import { expenseSnapshot } from "./expense-store";
import { vendorSnapshot } from "./vendor-store";
import { allowed, employeeSnapshot } from "./employees";
import { category, verification } from "@/features/closing/model";
import { dateSchema } from "@/features/employees/model";
export type Range = { from: string; to: string };
export type Filters = Range & {
  account: string;
  year: Year;
  grade: string;
  staff: string;
};
export const defaults: Filters = {
  from: day.slice(0, 7) + "-01",
  to: day,
  account: "",
  year: years[0],
  grade: "",
  staff: "",
};
export function validate(r: Range) {
  if (
    !dateSchema.safeParse(r.from).success ||
    !dateSchema.safeParse(r.to).success ||
    r.from > r.to
  )
    throw Error("Choose valid dates with the start on or before the end.");
  if (r.to > day)
    throw Error(
      "The demonstration register is available through 31 October 2026.",
    );
}
export function daily(date: string, id = "") {
  const d = getDay(date),
    latest = d.versions.at(-1),
    closed = id
      ? d.versions.find((v) => v.id === id)
      : ["Closed", "Reopening Approval Pending"].includes(d.state)
        ? latest
        : undefined;
  if (id && !closed) throw Error("Closing version unavailable.");
  const s = closed?.snapshot ?? snapshot(date);
  const state = closed
    ? closed.id !== latest?.id ||
      !["Closed", "Reopening Approval Pending"].includes(d.state)
      ? "Superseded Closing Version"
      : "Approved & Closed"
    : d.state === "Closing Approval Pending"
      ? "Awaiting Closing Approval"
      : date > day
        ? "Not Opened"
        : date < day
          ? "Historical · approval unavailable"
          : "Open — Provisional";
  return { s, closed, state, versions: d.versions };
}
export const sum = <T>(rows: T[], fn: (r: T) => number) =>
  rows.reduce((n, x) => n + fn(x), 0);
export function flow(m: Movement) {
  if (m.status !== "Settled") return "pending";
  if (m.type === "External Inflow") return "in";
  if (
    m.type === "External Outflow" ||
    (m.type === "Authorized Correction" && m.source === "Refund")
  )
    return "out";
  return m.type === "Internal Transfer" ? "transfer" : "adjustment";
}
export function groups(rows: Movement[], kind: string) {
  const map = new Map<string, Movement[]>();
  for (const m of rows.filter((m) => flow(m) === kind)) {
    const k = category(m);
    map.set(k, [...(map.get(k) || []), m]);
  }
  return [...map].map(([name, items]) => ({
    name,
    items,
    total: sum(items, (m) => m.amount),
  }));
}
function approved(date: string) {
  const d = getDay(date);
  return ["Closed", "Reopening Approval Pending"].includes(d.state)
    ? d.versions.at(-1)
    : undefined;
}
export function cash(r: Range, account = "") {
  validate(r);
  const inside = (date: string) => date >= r.from && date <= r.to;
  const snapshots = allDates()
      .filter(inside)
      .map(approved)
      .filter((v) => !!v),
    locked = new Set(snapshots.map((v) => v.snapshot.date));
  const rows = [
    ...history().filter((m) => inside(m.date) && !locked.has(m.date)),
    ...snapshots.flatMap((v) => v.snapshot.movements),
  ].sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
  );
  const start = snapshot(r.from),
    end = snapshot(r.to),
    accounts = end.accounts.filter(
      (a) =>
        !account ||
        a.id === account ||
        (account === "physical" && a.kind === "cash"),
    );
  const ids = new Set(accounts.map((a) => a.id));
  const moves = rows.filter(
    (m) =>
      !account ||
      ids.has(m.account) ||
      (!!m.destination && ids.has(m.destination)),
  );
  const lines = accounts.map((a) => {
    const opening = start.accounts.find((x) => x.id === a.id)?.opening ?? null;
    let running = opening;
    const firstKnown =
      opening === null &&
      r.from < balanceArchiveStart &&
      r.to >= balanceArchiveStart
        ? (snapshot(balanceArchiveStart).accounts.find((x) => x.id === a.id)
            ?.opening ?? null)
        : null;
    const entries = moves
      .filter((m) => m.account === a.id || m.destination === a.id)
      .map((m) => {
        if (running === null && m.date >= balanceArchiveStart)
          running = firstKnown;
        const delta = leg(m, a.id);
        if (running !== null) running += delta;
        return { m, delta, running };
      });
    return {
      ...a,
      opening,
      entries,
      inflow: sum(entries, (x) => Math.max(0, x.delta)),
      outflow: sum(entries, (x) => Math.max(0, -x.delta)),
      status: verification(a),
    };
  });
  const total = (k: "opening" | "expected") =>
    lines.length && lines.every((a) => a[k] !== null)
      ? sum(lines, (a) => a[k]!)
      : null;
  const received = sum(
      moves.filter((m) => flow(m) === "in"),
      (m) => m.amount,
    ),
    spent = sum(
      moves.filter((m) => flow(m) === "out"),
      (m) => m.amount,
    ),
    transferNet = sum(
      moves.filter((m) => flow(m) === "transfer"),
      (m) => sum(lines, (a) => leg(m, a.id)),
    ),
    adjustments = sum(
      moves.filter((m) => flow(m) === "adjustment"),
      (m) => -m.amount,
    );
  const days =
    Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86400000) + 1;
  return {
    moves,
    lines,
    opening: total("opening"),
    closing: total("expected"),
    received,
    spent,
    transferNet,
    adjustments,
    net: received - spent + transferNet + adjustments,
    days,
    approved: locked.size,
    status:
      locked.size === days
        ? "Approved closing coverage"
        : "Provisional / incomplete closing coverage",
  };
}
export function feeRows(f: Filters) {
  return projectFees(records(f.year), f.to, f.grade);
}
export function projectFees(students: Student[], cutoff: string, grade = "") {
  return students
    .filter(
      (s) =>
        s.joining <= cutoff &&
        (!grade || s.grade === grade) &&
        s.assigned > 0 &&
        (s.assignedOn ||
          s.activity.find((a) => a.label.endsWith(" assigned"))?.date ||
          s.joining) <= cutoff,
    )
    .map((s) => {
      const asOf = {
        ...s,
        concession:
          s.concessionRecord && s.concessionRecord.date > cutoff
            ? 0
            : s.concession,
        adjustments: s.adjustments?.filter((a) => a.date <= cutoff),
        payments: s.payments
          .filter((p) => p.date <= cutoff)
          .map((p) => ({
            ...p,
            corrections: p.corrections?.filter((c) => c.date <= cutoff),
          })),
      };
      return {
        id: s.id,
        name: s.name,
        admission: s.admission,
        year: s.year,
        grade: s.grade,
        section: s.section,
        gross: s.assigned,
        concession: asOf.concession,
        adjustment: sum(asOf.adjustments || [], (a) => a.amount),
        net: net(asOf),
        paid: paid(asOf),
        outstanding: balance(asOf),
        overdue: overdueAmount(asOf, cutoff),
        due:
          obligations(asOf).find((x) => x.outstanding && x.due >= cutoff)
            ?.due || "—",
      };
    });
}
export type FeeRow = ReturnType<typeof projectFees>[number];
export function summarizeFees(rows: FeeRow[]) {
  const gross = sum(rows, (r) => r.gross),
    concession = sum(rows, (r) => r.concession),
    adjustment = sum(rows, (r) => r.adjustment),
    payable = sum(rows, (r) => r.net),
    collected = sum(rows, (r) => r.paid),
    outstanding = sum(rows, (r) => r.outstanding),
    overdue = sum(rows, (r) => r.overdue);
  return {
    gross,
    concession,
    adjustment,
    payable,
    collected,
    outstanding,
    overdue,
    rate: payable ? ((100 * collected) / payable).toFixed(1) + "%" : "N/A",
  };
}
// Inputs are school-local ISO financial dates. The demo treasury owns the effective day.
export function reportingCutoff(
  month: string,
  effective = day,
  selectedEnd?: string,
) {
  const end = selectedEnd || monthEnd(month);
  const future = (selectedEnd || month + "-01") > effective;
  return { cutoff: end < effective ? end : effective, future };
}
export function feePosition(year: Year, cutoff: string, grade = "") {
  const current = projectFees(records(year), cutoff, grade);
  const academic = schoolConfig().academic;
  const start =
    academic.find((y) => y.id === year)?.start ?? year.slice(0, 4) + "-04-01";
  const prior = academic
    .filter((y) => y.status !== "Draft" && y.end < start)
    .map((y) => y.id)
    .flatMap((y) => projectFees(records(y), cutoff, grade));
  const totals = summarizeFees(current),
    arrears = sum(prior, (r) => r.outstanding);
  const overdueRows = [...current, ...prior].filter((r) => r.overdue > 0);
  const overdueCount = new Set(overdueRows.map((r) => r.admission)).size;
  return {
    current,
    totals,
    arrears,
    combined: totals.outstanding + arrears,
    overdue: totals.overdue + sum(prior, (r) => r.overdue),
    overdueRows,
    overdueCount,
  };
}
export function monthlyFeeReceipts(month: string, cutoff: string) {
  return configuredYears()
    .flatMap((y) => records(y))
    .reduce(
      (total, s) =>
        total +
        sum(
          s.payments.filter(
            (p) => p.date.startsWith(month) && p.date <= cutoff && settled(p),
          ),
          (p) => p.amount,
        ),
      0,
    );
}
export function salaryRows(f: Filters) {
  return employeeSnapshot().flatMap((e) =>
    (e.monthlySalaries || [])
      .filter(
        (s) =>
          s.state === "Finalized" &&
          s.month <= f.to.slice(0, 7) &&
          (s.postingDate || s.finalized?.slice(0, 10) || "9999") <= f.to &&
          (!f.staff || s.category === f.staff),
      )
      .map((s) => {
        const v = amounts(s),
          paid = sum(
            e.payments.filter(
              (p) =>
                p.month === s.month && p.status === "Paid" && p.date <= f.to,
            ),
            (p) => p.amount,
          );
        return {
          id: e.id,
          name: s.name,
          department: s.department,
          month: s.month,
          ...v,
          paid,
          outstanding: v.net - paid,
          status:
            paid === v.net ? "Fully paid" : paid ? "Partially paid" : "Unpaid",
        };
      }),
  );
}
export function vendorRows(r: Range) {
  const b = vendorSnapshot(),
    book = {
      ...b,
      payments: b.payments.filter(
        (p) => p.settled && p.settled <= r.to && p.settlement === "Settled",
      ),
      requests: b.requests.filter((q) => q.posted && q.posted <= r.to),
    };
  return b.vendors
    .map((v) => {
      const invoices = b.invoices
        .filter(
          (i) =>
            i.vendor === v.id &&
            i.state === "Posted" &&
            i.posted &&
            i.posted <= r.to,
        )
        .map((i) => invoiceRow(book, i, r.to));
      return {
        id: v.id,
        name: v.name,
        invoices,
        invoiced: sum(
          invoices.filter((i) => i.posted >= r.from),
          (i) => i.total,
        ),
        paid: sum(
          book.payments.filter((p) => p.vendor === v.id && p.settled >= r.from),
          (p) => p.amount,
        ),
        outstanding: sum(invoices, (i) => i.balance),
        overdue: sum(
          invoices.filter((i) => i.due && i.due < r.to),
          (i) => i.balance,
        ),
        credits: sum(invoices, (i) => i.credits),
        due:
          invoices
            .filter((i) => i.balance > 0 && i.due)
            .map((i) => i.due)
            .sort()[0] || "—",
      };
    })
    .filter((v) => v.invoices.length || v.paid);
}
export function report(f: Filters) {
  if (!allowed("read")) throw Error("Report access is restricted.");
  const book = cash(f, f.account),
    position = feePosition(f.year, f.to, f.grade),
    fees = position.current,
    payroll = allowed("salary") ? salaryRows(f) : [],
    salary = payroll.filter((s) => s.month >= f.from.slice(0, 7)),
    vendors = vendorRows(f),
    expenses = book.moves
      .filter((m) => flow(m) === "out" && m.source === "Operating Expense")
      .map((m) => {
        const e = expenseSnapshot().rows.find((x) => x.ref === m.id);
        return {
          m,
          category: e?.categoryName || "Unclassified",
          payee: e?.vendor || "—",
        };
      }),
    classes = [...new Set(fees.map((s) => s.grade))].map((name) => {
      const students = fees.filter((s) => s.grade === name);
      return {
        name,
        students,
        total: sum(students, (s) => s.net),
        paid: sum(students, (s) => s.paid),
        outstanding: sum(students, (s) => s.outstanding),
        overdue: sum(students, (s) => s.overdue),
      };
    });
  const unallocated = configuredYears()
    .flatMap((year) => records(year))
    .flatMap((s) => s.payments)
    .filter(
      (p) =>
        p.date >= f.from &&
        p.date <= f.to &&
        p.importedReceipt?.account === "Opening ledger",
    );
  return {
    f,
    book,
    fees,
    classes,
    position,
    salary,
    outstandingSalaries: payroll.filter((s) => s.outstanding > 0),
    vendors,
    expenses,
    unallocated: {
      count: unallocated.length,
      total: sum(unallocated, (p) => p.amount),
    },
    salaryAccess: allowed("salary"),
    salaryDue: allowed("salary") ? sum(payroll, (s) => s.outstanding) : null,
    setup: employeeSnapshot().filter(
      (e) =>
        e.joined <= f.to &&
        (!f.staff || e.category === f.staff) &&
        eligibility(e, f.to.slice(0, 7)).missing,
    ).length,
  };
}
export type Report = ReturnType<typeof report>;
export const rate = (n: number, d: number) =>
  d ? ((n / d) * 100).toFixed(1) + "%" : "Not applicable";
export function buckets(r: Range, moves: Movement[]) {
  const duration = (Date.parse(r.to) - Date.parse(r.from)) / 86400000;
  const ranges: {
    name: string;
    from: string;
    to: string;
    received: number;
    paid: number;
  }[] = [];
  for (let from = r.from; from <= r.to;) {
    const end =
        duration < 12
          ? from
          : duration < 90
            ? daysAfter(from, 6)
            : monthEnd(from.slice(0, 7)),
      to = end < r.to ? end : r.to,
      rows = moves.filter((m) => m.date >= from && m.date <= to);
    ranges.push({
      name: from.slice(5) + (to === from ? "" : " – " + to.slice(5)),
      from,
      to,
      received: sum(
        rows.filter((m) => flow(m) === "in"),
        (m) => m.amount,
      ),
      paid: sum(
        rows.filter((m) => flow(m) === "out"),
        (m) => m.amount,
      ),
    });
    from = daysAfter(to, 1);
  }
  return ranges;
}
