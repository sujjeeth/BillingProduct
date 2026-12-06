import { brandFor, type Branding } from "@/config/settings";
import { money } from "@/lib/finance";
import { sum, flow, groups, rate, type Report } from "@/services/reports";
import type { Movement } from "@/services/treasury-store";
import { allowed } from "@/services/employees";
export type Cell = string | number | null;
export type Schedule = {
  title: string;
  columns: string[];
  rows: Cell[][];
  currency: number[];
  links?: string[];
};
export const label = (s: Schedule, row: Cell[], i: number) =>
  row[i] === null
    ? "Unavailable"
    : s.currency.includes(i)
      ? money(Number(row[i]))
      : String(row[i]);
export function movements(
  rows: Movement[],
  title = "Account movements",
): Schedule {
  return {
    title,
    columns: [
      "Date",
      "Reference",
      "Description",
      "Movement",
      "Account",
      "Amount",
      "Status",
    ],
    rows: rows.map((m) => [
      m.date,
      m.id,
      m.description,
      m.type,
      m.account + (m.destination ? " → " + m.destination : ""),
      m.amount,
      m.status,
    ]),
    links: rows.map((m) => m.href),
    currency: [5],
  };
}
export function schedules(r: Report) {
  const { book: b, fees, classes, salary, vendors, expenses } = r;
  const table = (
    title: string,
    columns: string[],
    rows: Cell[][],
    currency: number[],
    links?: string[],
  ): Schedule => ({ title, columns, rows, currency, links });
  const metrics = (title: string, rows: Cell[][]) =>
    table(title, ["Financial measure", "Amount"], rows, [1]);
  const overview = metrics("Executive financial summary", [
    ["Opening balance", b.opening],
    ["Money received", b.received],
    ["Money paid", b.spent],
    ["Net cash movement", b.net],
    ["Closing balance", b.closing],
    ["Outstanding student fees", sum(fees, (s) => s.outstanding)],
    ["Pending salary", r.salaryDue],
    ["Supplier payables", sum(vendors, (v) => v.outstanding)],
  ]);
  const fee = metrics("Student fee position", [
    ["Gross fees assigned", sum(fees, (s) => s.gross)],
    ["Approved concessions", sum(fees, (s) => s.concession)],
    ["Approved adjustments", sum(fees, (s) => s.adjustment)],
    ["Net assigned", sum(fees, (s) => s.net)],
    ["Collected after corrections", sum(fees, (s) => s.paid)],
    ["Outstanding", sum(fees, (s) => s.outstanding)],
    ["Overdue", sum(fees, (s) => s.overdue)],
    ["Due today or later", sum(fees, (s) => s.outstanding - s.overdue)],
  ]);
  const grades = table(
    "Class-wise outstanding fees",
    [
      "Class",
      "Students",
      "Net assigned",
      "Collected",
      "Outstanding",
      "Overdue",
      "Collection rate",
    ],
    classes.map((c) => [
      c.name,
      c.students.length,
      c.total,
      c.paid,
      c.outstanding,
      c.overdue,
      rate(c.paid, c.total),
    ]),
    [2, 3, 4, 5],
  );
  const students = table(
    "Student outstanding records",
    [
      "Admission",
      "Student",
      "Class",
      "Section",
      "Net assigned",
      "Paid",
      "Outstanding",
      "Overdue",
      "Next due",
    ],
    fees
      .filter((s) => s.outstanding > 0)
      .map((s) => [
        s.admission,
        s.name,
        s.grade,
        s.section,
        s.net,
        s.paid,
        s.outstanding,
        s.overdue,
        s.due,
      ]),
    [4, 5, 6, 7],
    fees
      .filter((s) => s.outstanding > 0)
      .map(
        (s) =>
          "/fee-ledger?student=" + s.id + "&ay=" + encodeURIComponent(r.f.year),
      ),
  );
  const salaryTable = (salary: Report["salary"]) =>
    table(
      "Salary register",
      [
        "Employee",
        "Department",
        "Salary month",
        "Gross",
        "Deductions",
        "Net payable",
        "Paid",
        "Outstanding",
        "Status",
      ],
      salary.map((s) => [
        s.name,
        s.department,
        s.month,
        s.gross,
        s.deductions,
        s.net,
        s.paid,
        s.outstanding,
        s.status,
      ]),
      [3, 4, 5, 6, 7],
      salary.map(
        (s) => "/salary-ledger?employee=" + s.id + "&month=" + s.month,
      ),
    );
  const payroll = salaryTable(salary),
    pendingPayroll = {
      ...salaryTable(r.outstandingSalaries),
      title: "Outstanding salary records",
    };
  const salarySummary = metrics(
    "Salary summary",
    ["gross", "deductions", "net", "paid", "outstanding"].map((k, i) => [
      [
        "Gross salary obligations",
        "Authorized deductions",
        "Net payable",
        "Settled against obligations",
        "Outstanding for salary months",
      ][i],
      r.salaryAccess ? sum(salary, (s) => s[k as "gross"]) : null,
    ]),
  );
  const expense = table(
    "Direct expense register",
    [
      "Voucher",
      "Financial date",
      "Category",
      "Description",
      "Payee",
      "Amount",
      "Method",
      "Status",
    ],
    expenses.map(({ m, category, payee }) => [
      m.id,
      m.date,
      category,
      m.description,
      payee,
      m.amount,
      m.method,
      m.status,
    ]),
    [5],
    expenses.map((e) => e.m.href),
  );
  const expenseGroups = table(
    "Expenditure breakdown",
    ["Category", "Payments", "Amount"],
    [...new Set(expenses.map((e) => e.category))].map((c) => {
      const rows = expenses.filter((e) => e.category === c);
      return [c, rows.length, sum(rows, (e) => e.m.amount)];
    }),
    [2],
  );
  const suppliers = table(
    "Vendor payables",
    [
      "Vendor",
      "Invoiced in period",
      "Settled in period",
      "Outstanding",
      "Overdue",
      "Approved credits",
      "Earliest due",
    ],
    vendors.map((v) => [
      v.name,
      v.invoiced,
      v.paid,
      v.outstanding,
      v.overdue,
      v.credits,
      v.due,
    ]),
    [1, 2, 3, 4, 5],
    vendors.map((v) => "/vendors?vendor=" + v.id),
  );
  const accounts = table(
    "Cash and bank balances",
    [
      "Account",
      "Opening",
      "Account inflows",
      "Account outflows",
      "Closing",
      "Observed",
      "Difference",
      "Verification",
    ],
    b.lines.map((a) => [
      a.name,
      a.opening,
      a.inflow,
      a.outflow,
      a.expected,
      a.observation?.actual ?? null,
      a.observation ? a.observation.actual - a.observation.expected : null,
      a.status,
    ]),
    [1, 2, 3, 4, 5, 6],
  );
  const recon = table(
    "Reconciliation and closing status",
    ["Account", "Verification", "Source", "Observation cutoff"],
    b.lines.map((a) => [
      a.name,
      a.status,
      a.observation?.source || "—",
      a.observation?.at || "—",
    ]),
    [],
  );
  const attention = table(
    "Financial matters requiring attention",
    ["Matter", "Scope"],
    [
      ...(r.unallocated.count
        ? [
            [
              "Imported receipts without an account",
              r.unallocated.count + " receipts · " + money(r.unallocated.total),
            ],
          ]
        : []),
      ...b.lines
        .filter((a) => a.status !== "Matched")
        .map((a) => [a.status, a.name]),
      ...(b.approved < b.days
        ? [
            [
              "Incomplete closing coverage",
              b.approved +
                " of " +
                b.days +
                " calendar dates have approved snapshots",
            ],
          ]
        : []),
    ],
    [],
  );
  const activity = table(
    "Financial overview",
    ["Movement category", "Transactions", "Amount"],
    [...groups(b.moves, "in"), ...groups(b.moves, "out")].map((g) => [
      g.name,
      g.items.length,
      g.total,
    ]),
    [2],
  );
  const transfers = movements(
    b.moves.filter((m) => flow(m) === "transfer"),
    "Internal transfers",
  );
  return {
    overview,
    fee,
    grades,
    students,
    payroll,
    pendingPayroll,
    salarySummary,
    expense,
    expenseGroups,
    suppliers,
    accounts,
    recon,
    attention,
    activity,
    transfers,
    movements: movements(b.moves),
  };
}
export const choices = [
  "Executive financial summary",
  "Student fee position",
  "Class-wise outstanding fees",
  "Salary summary",
  "Expenditure breakdown",
  "Vendor payables",
  "Cash and bank balances",
  "Reconciliation and closing status",
  "Financial matters requiring attention",
  "Accountant observations",
] as const;
export type Config = {
  title: string;
  sections: string[];
  detailed: boolean;
  remarks: string;
  type: string;
};
// Content fingerprint identifies the exact demo inputs retained with a generated report.
export function dataVersion(filters: Report["f"], sections: Schedule[]) {
  let hash = 2166136261;
  for (const c of JSON.stringify([filters, sections]))
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, "0");
}
export function makeDocument(r: Report, c: Config) {
  if (!allowed("export") || !allowed("read"))
    throw Error("Report export access is restricted.");
  const x = schedules(r),
    sections = [
      x.overview,
      x.fee,
      x.grades,
      x.salarySummary,
      x.expenseGroups,
      x.suppliers,
      x.accounts,
      x.recon,
      x.attention,
      {
        title: choices[9],
        columns: ["Manually entered accountant remarks"],
        rows: [[c.remarks || "No remarks entered."]],
        currency: [],
      },
    ].filter((s) => c.sections.includes(s.title));
  if (!sections.length) throw Error("Select at least one section.");
  if (c.detailed) {
    if (c.sections.includes(choices[1]) || c.sections.includes(choices[2]))
      sections.push(
        movements(
          r.book.moves.filter((m) => m.source === "Fee Collection"),
          "Period fee receipts",
        ),
      );
    if (c.sections.includes(choices[2])) sections.push(x.students);
    if (c.sections.includes(choices[5]))
      sections.push({
        title: "Supplier invoice schedule",
        columns: [
          "Supplier",
          "Invoice",
          "Posted",
          "Due",
          "Value",
          "Settled",
          "Credits",
          "Outstanding",
        ],
        rows: r.vendors.flatMap((v) =>
          v.invoices.map((i) => [
            v.name,
            i.number,
            i.posted,
            i.due || "—",
            i.total,
            i.paid,
            i.credits,
            i.balance,
          ]),
        ),
        currency: [4, 5, 6, 7],
      });
    if (c.sections.includes(choices[3]) && r.salaryAccess)
      sections.push(x.payroll);
    if (c.sections.includes(choices[4])) sections.push(x.expense);
    if (c.sections.includes(choices[6])) {
      sections.push(x.movements);
      for (const a of r.book.lines) sections.push(accountStatement(r, a.id));
    }
  }
  return {
    branding: brandFor(
      c.type.toLowerCase().includes("meeting")
        ? "Management meeting report"
        : "Monthly financial report",
    ),
    id: "RPT-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
    at: new Date().toISOString(),
    title: c.title.trim() || c.type,
    type: c.type,
    filters: { ...r.f },
    status: r.book.status,
    coverage: r.book.approved + " of " + r.book.days + " dates approved",
    sections: structuredClone(sections),
    dataVersion: dataVersion(r.f, sections),
    remarks: c.remarks,
    level: c.detailed ? "Detailed" : "Summary",
  };
}
export function invoiceSchedule(
  r: Report,
  kind: "overdue" | "upcoming",
): Schedule {
  const rows = r.vendors.flatMap((v) =>
    v.invoices.filter(
      (i) =>
        i.balance > 0 &&
        i.due &&
        (kind === "overdue" ? i.due < r.f.to : i.due >= r.f.to),
    ),
  );
  return {
    title:
      kind === "overdue"
        ? "Overdue supplier invoices"
        : "Upcoming supplier payments",
    columns: ["Invoice", "Vendor", "Due date", "Outstanding"],
    currency: [3],
    rows: rows.map((i) => [i.number, i.name, i.due, i.balance]),
    links: rows.map((i) => "/vendors?invoice=" + i.id),
  };
}
export function accountStatement(r: Report, id: string): Schedule {
  const a = r.book.lines.find((a) => a.id === id)!;
  return {
    title: a.name + " statement",
    columns: [
      "Date",
      "Reference",
      "Description",
      "Inflow",
      "Outflow",
      "Running balance",
    ],
    rows: [
      [r.f.from, "", "Brought forward", null, null, a.opening],
      ...a.entries.map(({ m, delta, running }) => [
        m.date,
        m.id,
        m.description,
        Math.max(0, delta),
        Math.max(0, -delta),
        running,
      ]),
      [r.f.to, "", "Closing expected", null, null, a.expected],
    ],
    currency: [3, 4, 5],
    links: ["", ...a.entries.map((e) => e.m.href), ""],
  };
}
export type Document = Omit<ReturnType<typeof makeDocument>, "branding"> & {
  branding?: Branding;
};
