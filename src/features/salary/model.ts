import {
  effective,
  employment,
  total,
  type Employee,
  type Salary,
  type SalaryRecord,
} from "@/features/employees/model";
import { monthEnd } from "@/lib/finance";
export const adjustmentTypes = [
  "Additional earning",
  "Monthly deduction",
] as const;
export type Adjustment = {
  type: (typeof adjustmentTypes)[number];
  name: string;
  amount: number;
  reason: string;
  reference: string;
  month: string;
  operator: string;
  at: string;
};
export type Correction = {
  id: string;
  payment: string;
  amount: number;
  reason: string;
  explanation: string;
  operator: string;
  date: string;
  status: "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled";
};
export type Entry = { account: string; debit: number; credit: number };
export type Slip = {
  branding?: import("@/config/settings").Branding;
  id: string;
  month: string;
  employee: string;
  name: string;
  designation: string;
  department: string;
  category: string;
  config: Salary;
  state: "Draft" | "Finalized";
  version: number;
  adjustments: Adjustment[];
  corrections: Correction[];
  created: string;
  finalized?: string;
  postingDate?: string;
  journal?: Entry[];
};
export function checkMonth(m: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))
    throw Error("Select a valid salary month.");
  return m;
}
export function eligibility(e: Employee, month: string) {
  const start = checkMonth(month) + "-01",
    end = monthEnd(month);
  const change = e.employment.some((c) => c.date >= start && c.date <= end);
  const included =
    e.joined <= end &&
    (employment(e, start) === "Active" ||
      employment(e, end) === "Active" ||
      change ||
      e.joined >= start);
  const config = effective(e, start),
    later = e.salaries.some((s) => s.effective > start && s.effective <= end);
  const review = included && (e.joined > start || change || later);
  return { included, config, review, missing: included && !effective(e, end) };
}
export function amounts(s: Slip) {
  const add = (type: Adjustment["type"]) =>
    total(s.adjustments.filter((a) => a.type === type));
  const gross = total(s.config.earnings) + add("Additional earning"),
    deductions = total(s.config.deductions) + add("Monthly deduction");
  return { gross, deductions, net: gross - deductions };
}
export function paymentsFor(e: Employee, m: string) {
  return e.payments.filter((p) => p.month === m);
}
export function settledAmount(payments: SalaryRecord[]) {
  return payments.reduce((n, p) => n + (p.status === "Paid" ? p.amount : 0), 0);
}
export function salaryRow(e: Employee, m: string) {
  const slip = e.monthlySalaries?.find((s) => s.month === m),
    period = eligibility(e, m),
    values = slip ? amounts(slip) : null,
    payments = paymentsFor(e, m),
    paid = settledAmount(payments);
  const finalized = slip?.state === "Finalized",
    balance = finalized ? values!.net - paid : null;
  const payment = finalized
    ? balance === 0
      ? "Paid"
      : paid
        ? "Partially Paid"
        : "Unpaid"
    : "Not applicable";
  const state = slip?.state ?? "Not Generated",
    setup = slip || !period.missing ? "Configured" : "Setup Pending";
  const status = finalized
    ? payment === "Unpaid"
      ? "Pending"
      : payment === "Partially Paid"
        ? "Partial"
        : "Paid"
    : slip
      ? "Draft"
      : period.review
        ? "Review required"
        : period.missing
          ? "Setup Pending"
          : "Not Generated";
  return {
    id: e.id,
    e,
    slip,
    month: m,
    name: slip?.name ?? e.name,
    designation: slip?.designation ?? e.designation,
    department: slip?.department ?? e.department,
    category: slip?.category ?? e.category,
    period,
    values,
    gross: values?.gross ?? null,
    deductions: values?.deductions ?? null,
    net: values?.net ?? null,
    paid: slip ? paid : null,
    balance,
    payments,
    payment,
    state,
    setup,
    status,
  };
}
export type Row = ReturnType<typeof salaryRow>;
export function monthRows(list: Employee[], m: string) {
  checkMonth(m);
  return list
    .map((e) => salaryRow(e, m))
    .filter((r) => r.period.included || r.slip);
}
export const tabs = [
  "All Employees",
  "Paid",
  "Pending",
  "Partial",
  "Draft",
  "Setup Pending",
] as const;
export const blankFilters = {
  search: "",
  department: "",
  category: "",
  state: "",
  payment: "",
};
export type Filters = typeof blankFilters;
export function register(
  rows: Row[],
  f: Filters,
  tab: string,
  order: string,
  desc: boolean,
) {
  const filtered = rows.filter(
    (r) =>
      (r.name + " " + r.id)
        .toLowerCase()
        .includes(f.search.trim().toLowerCase()) &&
      (!f.department || r.department === f.department) &&
      (!f.category || r.category === f.category) &&
      (!f.state || r.state === f.state) &&
      (!f.payment || r.payment === f.payment),
  );
  const matches = (r: Row, t: string) =>
    t === "All Employees" ||
    r.status === t ||
    (t === "Setup Pending" && r.setup === t);
  const sorted = filtered
    .filter((r) => matches(r, tab))
    .sort((a, b) => {
      const key = (
          [
            "id",
            "name",
            "gross",
            "deductions",
            "net",
            "paid",
            "balance",
            "status",
          ].includes(order)
            ? order
            : "id"
        ) as
          | "id"
          | "name"
          | "gross"
          | "deductions"
          | "net"
          | "paid"
          | "balance"
          | "status",
        x = a[key],
        y = b[key];
      if (x === null || y === null)
        return Number(x === null) - Number(y === null);
      return (
        ((typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y), "en", { numeric: true })) ||
          a.id.localeCompare(b.id)) * (desc ? -1 : 1)
      );
    });
  const final = rows.filter((r) => r.state === "Finalized"),
    net = final.reduce((n, r) => n + r.net!, 0),
    paid = final.reduce((n, r) => n + r.paid!, 0);
  return {
    rows: sorted,
    counts: tabs.map((t) => filtered.filter((r) => matches(r, t)).length),
    stats: {
      net,
      paid,
      balance: net - paid,
      final: final.length,
      fully: final.filter((r) => r.balance === 0).length,
      pending: final.filter((r) => r.balance! > 0).length,
      drafts: rows.filter((r) => r.state === "Draft").length,
      missing: rows.filter((r) => r.setup === "Setup Pending").length,
      incomplete: rows.length - final.length,
    },
  };
}
