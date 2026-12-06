import { z } from "zod";
import type { Payment, Student, Year } from "@/lib/finance";
import { corrected } from "@/lib/finance";
export const methods = ["Cash", "UPI", "Bank Transfer", "Cheque"] as const;
export type Method = (typeof methods)[number];
export interface Allocation {
  id: string;
  amount: number;
}
export interface Receipt {
  branding?: import("@/config/settings").Branding;
  currentStatus?: "Partially Refunded" | "Refunded" | "Reversed";
  sequence?: number;
  ref: string;
  date: string;
  year: Year;
  studentId: string;
  name: string;
  admission: string;
  grade: string;
  section: string;
  method: Method | "Opening record";
  account: string;
  reference: string;
  chequeDate?: string;
  bank?: string;
  amount: number;
  remaining?: number;
  status: "Settled" | "Awaiting clearance";
  lines: { name: string; amount: number }[];
  accountant: string;
}
export interface Posting {
  key: string;
  payload: string;
  receipt: Receipt;
  allocations: Allocation[];
  accountId: string;
  notes: string;
  delivery: "Not requested" | "Queued" | "Waiting for Document";
  journal: { account: string; debit: number; credit: number }[];
}
export interface Obligation {
  id: string;
  name: string;
  due: string;
  assigned: number;
  concession: number;
  paid: number;
  reserved: number;
  outstanding: number;
  available: number;
  categories: string[];
}
export const settled = (p: Payment) =>
  (p.posting?.receipt ?? p.importedReceipt)?.status !== "Awaiting clearance";
export function obligations(s: Student): Obligation[] {
  if (!s.assigned) return [];
  const schedule = s.feeSchedule?.length
    ? s.feeSchedule
    : [{ name: "Annual fee", due: s.due, amount: s.assigned }];
  const items = s.feeItems ?? [],
    mandatoryNames = items.filter((f) => !f.optional).map((f) => f.name);
  const rows = schedule
    .map((r, i) => ({
      id: "inst-" + i,
      name: r.name,
      due: r.due,
      assigned:
        r.amount +
        (s.adjustments ?? [])
          .filter((a) => a.installment === "inst-" + i)
          .reduce((n, a) => n + a.amount, 0),
      concession: 0,
      paid: 0,
      reserved: 0,
      outstanding: 0,
      available: 0,
      categories: items.some((f) => f.optional && f.name === r.name)
        ? [r.name]
        : mandatoryNames,
    }))
    .sort((a, b) => a.due.localeCompare(b.due));
  let concession = s.concession,
    opening = s.payments
      .filter((p) => !p.posting && settled(p))
      .reduce((n, p) => n + p.amount - corrected(p), 0);
  for (const r of rows) {
    r.concession = Math.min(concession, r.assigned);
    concession -= r.concession;
    r.paid = Math.min(opening, r.assigned - r.concession);
    opening -= r.paid;
  }
  for (const p of s.payments) {
    if (!p.posting) continue;
    for (const a of p.posting.allocations) {
      const row = rows.find((r) => r.id === a.id);
      if (row) {
        if (settled(p))
          row.paid +=
            a.amount -
            (p.corrections ?? [])
              .filter((c) => c.installment === a.id)
              .reduce((n, c) => n + c.amount, 0);
        else row.reserved += a.amount;
      }
    }
  }
  return rows.map((r) => ({
    ...r,
    outstanding: r.assigned - r.concession - r.paid,
    available: r.assigned - r.concession - r.paid - r.reserved,
  }));
}
export function rowStatus(r: Obligation, date: string) {
  if (!r.outstanding) return "Paid";
  if (r.reserved) return "Payment pending";
  if (r.due < date) return "Overdue";
  if (r.due === date) return "Due today";
  return r.paid ? "Partially paid" : "Upcoming";
}
export const sumAmount = (rows: { amount: number }[]) =>
  rows.reduce((n, r) => n + r.amount, 0);
export function allocate(rows: Obligation[], amount: number): Allocation[] {
  let left = amount;
  return [...rows]
    .sort((a, b) => a.due.localeCompare(b.due))
    .flatMap((r) => {
      const used = Math.min(left, r.available);
      left -= used;
      return used > 0 ? [{ id: r.id, amount: used }] : [];
    });
}
export function parseAmount(value: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value.trim())) return NaN;
  const [rs, ps = ""] = value.trim().split(".");
  return Number(rs) * 100 + Number(ps.padEnd(2, "0"));
}
export const entrySchema = z.object({
  amount: z.string(),
  method: z.enum(methods),
  account: z.string(),
  reference: z.string().trim().max(80),
  bank: z.string().trim().max(100),
  chequeDate: z.string(),
  notes: z.string().trim().max(500, "Use at most 500 characters for notes."),
  whatsapp: z.boolean(),
});
export type Entry = z.infer<typeof entrySchema>;
export interface Account {
  id: string;
  name: string;
  kind: "cash" | "bank";
  hint: string;
}
export interface Day {
  date: string;
  open: boolean;
  accounts: Account[];
}
export interface CollectionRequest {
  key: string;
  year: Year;
  studentId: string;
  version: string;
  date: string;
  entry: Entry;
  selected: string[];
  allocations: Allocation[];
  acceptedDuplicate?: string;
}
export function canDeliver(s: Student) {
  return !!s.receiptConsent && /^\+?[\d ()-]{10,18}$/.test(s.whatsapp);
}
export function checkEntry(
  s: Student,
  day: Day,
  req: Pick<CollectionRequest, "entry" | "selected" | "allocations" | "date">,
) {
  const result = entrySchema.safeParse(req.entry);
  if (!result.success) return result.error.issues[0].message;
  const e = result.data,
    amount = parseAmount(e.amount);
  if (!day.open || req.date !== day.date)
    return "Collection is unavailable for this financial day.";
  if (s.enrollment !== "Active")
    return "Collection requires an active student record.";
  if (!s.assigned)
    return "Assign fees to this student before collecting a payment.";
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return "Enter a positive amount with up to two decimal places.";
  const rows = obligations(s),
    selected = rows.filter((r) => req.selected.includes(r.id));
  if (
    !selected.length ||
    selected.length !== req.selected.length ||
    selected.some((r) => r.available <= 0)
  )
    return "Select collectible installments.";
  if (amount > selected.reduce((n, r) => n + r.available, 0))
    return "Amount exceeds the selected collectible balance.";
  if (
    new Set(req.allocations.map((a) => a.id)).size !== req.allocations.length ||
    req.allocations.some(
      (a) =>
        !Number.isSafeInteger(a.amount) ||
        a.amount <= 0 ||
        !selected.some((r) => r.id === a.id && a.amount <= r.available),
    ) ||
    sumAmount(req.allocations) !== amount
  )
    return "Allocate the full payment within the selected installment balances.";
  if (
    !day.accounts.some(
      (a) =>
        a.id === e.account &&
        a.kind === (e.method === "Cash" ? "cash" : "bank"),
    )
  )
    return "Choose an authorized receiving account for this payment method.";
  if (
    (e.method === "UPI" || e.method === "Bank Transfer") &&
    !/^[\w/-]{4,80}$/.test(e.reference)
  )
    return "Enter a transaction reference of 4–80 letters, digits, slashes or dashes.";
  if (e.method === "Cheque") {
    if (!/^\d{6}$/.test(e.reference))
      return "Enter the six-digit cheque number.";
    if (
      !z.iso.date().safeParse(e.chequeDate).success ||
      e.chequeDate > day.date
    )
      return "Choose a valid cheque date on or before the financial day.";
    if (e.bank.length < 2) return "Enter the issuing bank name.";
  }
  if (e.whatsapp && (e.method === "Cheque" || !canDeliver(s)))
    return "WhatsApp receipt delivery is unavailable for this payment.";
  return "";
}
export function financialVersion(s: Student) {
  return JSON.stringify([
    s.enrollment,
    s.assigned,
    s.concession,
    s.feeVersion,
    s.due,
    s.feeSchedule,
    s.adjustments,
    s.payments.map((p) => [p.ref, p.corrections]),
  ]);
}
export function receiptFor(s: Student, p: Payment): Receipt {
  const original: Receipt = p.posting?.receipt ??
    p.importedReceipt ?? {
      ref: p.ref,
      date: p.date,
      year: s.year,
      studentId: s.id,
      name: s.name,
      admission: s.admission,
      grade: s.grade,
      section: s.section,
      method: "Opening record",
      account: "Opening ledger",
      reference: "",
      amount: p.amount,
      status: "Settled",
      lines: [{ name: "Opening ledger payment", amount: p.amount }],
      accountant: "Opening ledger import",
    };
  if (!p.corrections?.length) return original;
  const currentStatus = p.corrections.some((c) => c.type === "Payment Reversal")
    ? "Reversed"
    : corrected(p) === p.amount
      ? "Refunded"
      : "Partially Refunded";
  return { ...original, currentStatus };
}

export function newestReceipt(a: Receipt, b: Receipt) {
  return (
    b.date.localeCompare(a.date) ||
    (b.sequence ?? 0) - (a.sequence ?? 0) ||
    b.ref.localeCompare(a.ref)
  );
}
