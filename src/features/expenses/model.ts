import { z } from "zod";
import { paise, dateSchema } from "@/features/employees/model";
import { monthEnd } from "@/lib/finance";

export const methods = ["Cash", "UPI", "Bank Transfer", "Cheque"] as const;
export const intents = [
  "Payment made",
  "Prior authorization",
  "Payment reported for review",
] as const;
export type Intent = (typeof intents)[number];
export type Method = (typeof methods)[number];
export type Category = {
  id: string;
  name: string;
  active: boolean;
  billRequired: boolean;
};
export type Bill = {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
};
export type Event = { label: string; date: string; by: string; note?: string };
export type Authorization = {
  id: string;
  kind: "Expense authorization" | "Expense correction";
  date: string;
  reason: string;
  proposal: string;
  explanation: string;
  evidence?: Bill;
  status: "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled";
};
export type Movement = {
  date: string;
  amount: number;
  account: string;
  opening?: boolean;
};
export type Expense = {
  branding?: import("@/config/settings").Branding;
  ref: string;
  version: number;
  date: string;
  description: string;
  category: string;
  categoryName: string;
  vendor: string;
  invoice: string;
  amount: number | null;
  method: Method;
  account: string;
  reference: string;
  chequeDate: string;
  notes: string;
  intent: Intent;
  bill?: Bill;
  billRequired: boolean;
  operator: string;
  state: "Draft" | "Pending Authorization" | "Recorded" | "Reversed";
  settlement:
    | "Not Paid"
    | "Pending Clearance"
    | "Settled"
    | "Rejected"
    | "Reported externally";
  approval: "Not Required" | "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled";
  approvals: Authorization[];
  events: Event[];
  movements: Movement[];
};
export const fields = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Enter an expense description.")
    .max(180),
  category: z.string().min(1, "Choose a category."),
  date: dateSchema,
  vendor: z.string().trim().max(120),
  invoice: z.string().trim().max(80),
  amount: z.string(),
  method: z.enum(methods),
  account: z.string().min(1, "Choose a paying account."),
  reference: z.string().trim().max(100),
  chequeDate: z.string(),
  notes: z.string().trim().max(1000),
  intent: z.enum(intents),
});
export type Input = z.infer<typeof fields>;
export function amountOf(text: string) {
  const n = paise(text);
  if (!n) throw Error("Enter an expense amount greater than zero.");
  return n;
}
export const ranges = [
  "This Month",
  "Today",
  "Last 7 Days",
  "Previous Month",
  "Custom Range",
] as const;
export function rangeFor(
  range: string,
  day: string,
  custom: { from: string; to: string },
) {
  if (range === "Custom Range") return custom;
  const first = day.slice(0, 7) + "-01";
  const offset = (d: string, n: number) =>
    new Date(Date.parse(d + "T12:00:00Z") + n * 86400000)
      .toISOString()
      .slice(0, 10);
  if (range === "Previous Month") {
    const to = offset(first, -1);
    return { from: to.slice(0, 7) + "-01", to };
  }
  return {
    from:
      range === "Today"
        ? day
        : range === "Last 7 Days"
          ? offset(day, -6)
          : first,
    to: range === "This Month" ? monthEnd(day.slice(0, 7)) : day,
  };
}
export type Range = ReturnType<typeof rangeFor>;
export const within = (date: string, r: Range) =>
  date >= r.from && date <= r.to;
export const pending = (e: Expense) =>
  e.approvals.filter((a) => a.status === "Pending");
export const billMissing = (e: Expense) =>
  e.state !== "Draft" && e.billRequired && !e.bill;
export const statusOf = (e: Expense) =>
  e.state === "Pending Authorization"
    ? "Pending Approval"
    : e.state === "Recorded" && e.settlement !== "Settled"
      ? e.settlement
      : e.state;
export const hasVoucher = (e: Expense) =>
  e.state === "Recorded" || e.state === "Reversed";
export const matchesPeriod = (e: Expense, r: Range) =>
  within(e.date, r) ||
  e.movements.some((m) => within(m.date, r)) ||
  e.approvals.some((a) => within(a.date, r));
export function summarize(rows: Expense[], r: Range) {
  let cash = 0,
    bank = 0,
    approvals = 0;
  const categories = new Map<string, number>();
  for (const e of rows) {
    approvals += pending(e).filter((a) => within(a.date, r)).length;
    for (const m of e.movements.filter((m) => within(m.date, r))) {
      if (m.account === "cash") cash += m.amount;
      else bank += m.amount;
      categories.set(e.category, (categories.get(e.category) ?? 0) + m.amount);
    }
  }
  const groups = Array.from(categories, ([id, amount]) => ({
    id,
    amount,
  })).sort((a, b) => b.amount - a.amount);
  return { cash, bank, total: cash + bank, approvals, groups };
}
export const emptyFilters = {
  search: "",
  category: "",
  method: "",
  state: "",
  settlement: "",
  approval: "",
  account: "",
  document: "",
  attention: "",
};
export const tabs = [
  "All Expenses",
  "Recorded",
  "Pending Approval",
  "Reversed",
];
export function matches(
  e: Expense,
  f: typeof emptyFilters,
  tab: string,
  r: Range,
  other: string[] = [],
) {
  const text = [e.ref, e.description, e.vendor, e.invoice, e.reference]
    .join(" ")
    .toLowerCase();
  const waiting = pending(e).filter((a) => within(a.date, r));
  return (
    matchesPeriod(e, r) &&
    text.includes(f.search.trim().toLowerCase()) &&
    (!f.category ||
      (f.category === "other-group"
        ? other.includes(e.category)
        : e.category === f.category)) &&
    (!f.method || f.method === e.method) &&
    (!f.state || f.state === e.state) &&
    (!f.settlement || f.settlement === e.settlement) &&
    (!f.approval ||
      f.approval === e.approval ||
      e.approvals.some((a) => a.status === f.approval)) &&
    (!f.account || f.account === e.account) &&
    (!f.document ||
      (f.document === "Attached"
        ? !!e.bill
        : f.document === "Required bill missing"
          ? billMissing(e)
          : !e.bill)) &&
    (!f.attention ||
      (f.attention === "Pending approvals"
        ? !!waiting.length
        : f.attention === "Missing required bills"
          ? billMissing(e)
          : f.attention === "Uncleared cheques"
            ? e.settlement === "Pending Clearance"
            : waiting.some((a) => a.kind === "Expense correction"))) &&
    (tab === "All Expenses" ||
      (tab === "Pending Approval" ? waiting.length > 0 : e.state === tab))
  );
}
