import {
  balance,
  classes,
  corrected,
  net,
  paid,
  status,
  type Student,
  type Payment,
} from "@/lib/finance";
import { obligations, receiptFor, settled } from "@/features/collections/model";

export const ledgerTabs = [
  "All Students",
  "Outstanding",
  "Overdue",
  "Fully Paid",
  "Fee Setup Pending",
] as const;
export const transactionTypes = [
  "Fee Assignment",
  "Fee Payment",
  "Concession",
  "Fee Adjustment",
  "Refund",
  "Payment Reversal",
] as const;
export type TransactionType = (typeof transactionTypes)[number];
export type View = "students" | "transactions";
export interface Filters {
  search: string;
  grade: string;
  section: string;
  tab: string;
  minimum: string;
  maximum: string;
  enrollment: string;
  category: string;
  from: string;
  until: string;
  kind: string;
  method: string;
  state: string;
  reference: string;
}
export const emptyFilters: Filters = {
  search: "",
  grade: "",
  section: "",
  tab: ledgerTabs[0],
  minimum: "",
  maximum: "",
  enrollment: "",
  category: "",
  from: "",
  until: "",
  kind: "",
  method: "",
  state: "",
  reference: "",
};
export interface Entry {
  ref: string;
  date: string;
  type: TransactionType;
  amount: number;
  movement: number;
  state: string;
  studentId: string;
  name: string;
  grade: string;
  section: string;
  admission: string;
  classRank: number;
  method?: string;
  sourceRef?: string;
  recordedAt?: string;
  recordedBy?: string;
  notes?: string;
  approvedBy?: string;
}
export function summary(s: Student, date: string) {
  const rows = obligations(s);
  return {
    id: s.id,
    name: s.name,
    admission: s.admission,
    grade: s.grade,
    section: s.section,
    classRank: classes.indexOf(s.grade) * 3 + s.section.charCodeAt(0),
    gross: s.assigned,
    assigned: net(s),
    paid: paid(s),
    balance: balance(s),
    overdue: rows
      .filter((r) => r.due < date)
      .reduce((n, r) => n + r.outstanding, 0),
    collectible: s.enrollment === "Active" && rows.some((r) => r.available > 0),
    status: status(s, date),
    enrollment: s.enrollment,
    categories: s.feeItems?.map((f) => f.name) ?? [],
  };
}
export type StudentRow = ReturnType<typeof summary>;
export function history(s: Student): Entry[] {
  const owner = {
    studentId: s.id,
    name: s.name,
    admission: s.admission,
    grade: s.grade,
    section: s.section,
    classRank: classes.indexOf(s.grade) * 3 + s.section.charCodeAt(0),
  };
  const base = s.year.slice(0, 4) + "-" + s.id;
  const date =
    s.activity.find((a) => /assigned/i.test(a.label))?.date ?? s.joining;
  const entries: Entry[] = [];
  if (s.assigned)
    entries.push({
      ...owner,
      date,
      ref: "FA-" + base,
      type: "Fee Assignment",
      state: "Posted",
      amount: s.assigned,
      movement: s.assigned,
    });
  if (s.concession)
    entries.push({
      ...owner,
      date,
      ref: "CON-" + base,
      type: "Concession",
      state: "Posted",
      amount: s.concession,
      movement: -s.concession,
      ...s.concessionRecord,
      recordedBy: s.concessionRecord?.requestedBy,
      notes:
        s.concessionRecord?.reason ??
        "Concession included in the assigned fee record.",
    });
  for (const a of s.adjustments ?? [])
    entries.push({
      ...owner,
      ...a,
      type: "Fee Adjustment",
      state: "Posted",
      movement: a.amount,
      notes: a.reason,
      recordedBy: a.requestedBy,
    });
  for (const p of s.payments) {
    const r = receiptFor(s, p);
    entries.push({
      ...owner,
      ref: p.ref,
      date: p.date,
      type: "Fee Payment",
      state: r.currentStatus ?? (settled(p) ? "Settled" : "Pending Clearance"),
      amount: p.amount,
      movement: settled(p) ? -p.amount : 0,
      method: r.method,
      sourceRef: r.reference,
      recordedAt: p.recordedAt,
      recordedBy: r.accountant,
      notes: p.posting?.notes,
    });
    for (const c of p.corrections ?? [])
      entries.push({
        ...owner,
        ...c,
        movement: c.amount,
        sourceRef: p.ref,
        state: "Posted",
        notes: c.reason,
        recordedBy: c.requestedBy,
      });
  }
  return entries.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.recordedAt ?? "").localeCompare(b.recordedAt ?? ""),
  );
}
export function statement(s: Student, from = "", until = "") {
  let running = 0,
    opening = 0;
  const lines = history(s).flatMap((e) => {
    running += e.movement;
    if (from && e.date < from) {
      opening = running;
      return [];
    }
    if (until && e.date > until) return [];
    return [{ ...e, running }];
  });
  return { opening, lines };
}
export function eligible(p: Payment) {
  const refunded = corrected(p);
  return {
    refunded,
    remaining: settled(p) ? p.amount - refunded : 0,
    reversal: settled(p) && refunded === 0,
  };
}
export const hasTab = (r: StudentRow, tab: string) =>
  tab === ledgerTabs[0] ||
  (tab === "Outstanding" ? r.balance > 0 : r.status === tab);
export const labelTone = (state: string) =>
  ({
    "Fully Paid": "green",
    Settled: "green",
    Posted: "blue",
    Outstanding: "amber",
    Overdue: "red",
    "Fee Setup Pending": "purple",
    "Pending Clearance": "amber",
    Refunded: "purple",
    "Partially Refunded": "purple",
    Reversed: "red",
  })[state] ?? "gray";
