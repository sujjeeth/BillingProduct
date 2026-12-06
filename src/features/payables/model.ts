import type { Bill, Method } from "@/features/expenses/model";
export type VendorProfile = {
  name: string;
  category: string;
  address: string;
  contact: string;
  phone: string;
  email: string;
  terms: string;
  gst: string;
  notes: string;
};
export type Vendor = VendorProfile & {
  id: string;
  active: boolean;
  version: number;
  last4?: string;
  preferred?: Method;
};
export type Item = {
  description: string;
  quantity: number;
  unit: number;
  discount: number;
  tax: number;
};
export type InvoiceInput = {
  vendor: string;
  number: string;
  date: string;
  due: string;
  description: string;
  category: string;
  total: number;
  reference: string;
  notes: string;
  items: Item[];
  bill?: Bill;
};
export type Invoice = InvoiceInput & {
  id: string;
  name: string;
  state: "Draft" | "Posted" | "Pending Approval" | "Cancelled";
  version: number;
  posted: string;
  requiresBill: boolean;
};
export type Allocation = { invoice: string; amount: number; version: number };
export type PaymentInput = {
  vendor: string;
  amount: number;
  date: string;
  method: Method;
  account: string;
  reference: string;
  chequeDate: string;
  notes: string;
  allocations: Allocation[];
  bill?: Bill;
};
export type Payment = PaymentInput & {
  branding?: import("@/config/settings").Branding;
  id: string;
  name: string;
  operator: string;
  settlement: "Settled" | "Pending Clearance" | "Rejected";
  settled: string;
  opening?: boolean;
};
export type Request = {
  id: string;
  target: string;
  vendor: string;
  kind:
    "Invoice authorization" | "Supplier credit note" | "Financial correction";
  date: string;
  amount: number;
  reference: string;
  reason: string;
  proposal: string;
  notes: string;
  bill?: Bill;
  status: "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled";
  posted?: string;
};
export type Activity = {
  date: string;
  target: string;
  vendor: string;
  label: string;
  operator: string;
};
export type Book = {
  vendors: Vendor[];
  invoices: Invoice[];
  payments: Payment[];
  requests: Request[];
  events: Activity[];
};
export const daysAfter = (date: string, n: number) =>
  new Date(Date.parse(date + "T12:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export const buckets = [
  "Overdue",
  "Within 7 days",
  "Due later",
  "No due date",
] as const;
export function invoiceRow(b: Book, i: Invoice, day: string) {
  const payments = b.payments.filter((p) =>
      p.allocations.some((a) => a.invoice === i.id),
    ),
    allocated = (p: Payment) =>
      p.allocations.find((a) => a.invoice === i.id)!.amount;
  const sum = (status: Payment["settlement"]) =>
    payments
      .filter((p) => p.settlement === status)
      .reduce((n, p) => n + allocated(p), 0);
  const paid = sum("Settled"),
    reserved = sum("Pending Clearance"),
    credits = b.requests
      .filter(
        (r) =>
          r.target === i.id &&
          r.kind === "Supplier credit note" &&
          r.status === "Approved" &&
          r.posted,
      )
      .reduce((n, r) => n + r.amount, 0);
  const balance = i.state === "Posted" ? i.total - paid - credits : 0,
    bucket = !balance
      ? ""
      : !i.due
        ? buckets[3]
        : i.due < day
          ? buckets[0]
          : i.due <= daysAfter(day, 7)
            ? buckets[1]
            : buckets[2];
  return {
    ...i,
    paid,
    reserved,
    credits,
    balance,
    available: balance - reserved,
    bucket,
    payStatus:
      i.state !== "Posted"
        ? "Not applicable"
        : balance === 0
          ? paid
            ? "Paid"
            : "No Payment Required"
          : paid
            ? "Partially Paid"
            : "Unpaid",
    payments,
  };
}
export type InvoiceRow = ReturnType<typeof invoiceRow>;
export function ledger(b: Book, v: string, from = "", to = "9999-12-31") {
  const lines = [
    ...b.invoices
      .filter((i) => i.vendor === v && i.state === "Posted")
      .map((i) => ({
        date: i.posted,
        id: i.id,
        label: "Invoice · " + i.number,
        plus: i.total,
        minus: 0,
      })),
    ...b.payments
      .filter((p) => p.vendor === v && p.settlement === "Settled")
      .map((p) => ({
        date: p.settled,
        id: p.id,
        label: "Payment · " + p.method,
        plus: 0,
        minus: p.amount,
      })),
    ...b.requests
      .filter(
        (r) =>
          r.vendor === v &&
          r.kind === "Supplier credit note" &&
          r.status === "Approved" &&
          r.posted,
      )
      .map((r) => ({
        date: r.posted!,
        id: r.id,
        label: "Supplier credit",
        plus: 0,
        minus: r.amount,
      })),
  ].sort(
    (a, c) =>
      a.date.localeCompare(c.date) ||
      Number(!a.plus) - Number(!c.plus) ||
      a.id.localeCompare(c.id),
  );
  const opening = lines
    .filter((l) => l.date < from)
    .reduce((n, l) => n + l.plus - l.minus, 0);
  let closing = opening;
  return {
    opening,
    lines: lines
      .filter((l) => l.date >= from && l.date <= to)
      .map((l) => ({ ...l, balance: (closing += l.plus - l.minus) })),
    closing,
  };
}
