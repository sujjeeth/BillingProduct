import { balance, type Student, type Payment } from "@/lib/finance";
import { queue } from "@/features/management/store";
import { appendStaffAudit as appendAudit } from "./audit-store";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { financialVersion, parseAmount } from "@/features/collections/model";
import {
  eligible,
  hasTab,
  history,
  ledgerTabs,
  summary,
  type Filters,
  type View,
} from "@/features/ledger/model";
import { corrected, type Year } from "@/lib/finance";
import { financialDay, readStudent } from "./collections";
import { records, schoolId } from "./workspace";

export interface RegisterQuery {
  year: Year;
  view: View;
  filters: Filters;
  order: string;
  descending: boolean;
  page: number;
  size: number;
}
export const registerKey = (q: RegisterQuery) =>
  [schoolId, "fee-ledger", q] as const;
export const approvalsKey = (y: Year) =>
  [schoolId, "fee-approvals", y] as const;
export const ledgerDetailKey = (y: Year, id: string) =>
  [schoolId, "ledger-detail", y, id] as const;
export const reasons = [
  "Duplicate payment recorded",
  "Incorrect student selected",
  "Incorrect amount recorded",
  "Incorrect payment details",
  "Other",
] as const;
export const refundReasons = [
  "Return of payment",
  "Duplicate remittance",
  "Service cancellation",
  "Other",
] as const;
export const refundMethods = ["Bank transfer", "Cash", "Cheque"] as const;
export type CorrectionKind = "Refund" | "Payment Reversal";
const requestSchema = z.object({
  type: z.enum(["Refund", "Payment Reversal"]),
  reason: z.string().trim().min(1),
  notes: z.string().trim().max(500),
  evidence: z.string().trim().max(180).optional(),
  account: z.string().optional(),
  amount: z.number().int().positive(),
  method: z.string(),
  policy: z.enum(["Reopen balance", "Review cancellation or concession"]),
  version: z.string(),
  key: z.string().min(1),
  studentId: z.string(),
  ref: z.string(),
});
export type RequestInput = z.infer<typeof requestSchema>;
export interface Approval extends RequestInput {
  id: string;
  name: string;
  year: Year;
  date: string;
  requestedBy: string;
  status:
    "Pending approval" | "Approved" | "Rejected" | "Expired" | "Cancelled";
}
const approvals: Approval[] = [];
export const feeRequest = (id: string) => approvals.find((a) => a.id === id);
export function approvedFeeDecision(
  a: Approval,
  status: "Approved" | "Rejected" | "Expired" | "Cancelled",
) {
  const student = records(a.year).find((s) => s.id === a.studentId);
  if (
    !student ||
    a.status !== "Pending approval" ||
    (status === "Approved" && financialVersion(student) !== a.version)
  )
    throw Error("Payment details changed. Fresh review required.");
  a.status = status;
}
export const listApprovals = (year: Year) =>
  approvals.filter((a) => a.year === year && a.status === "Pending approval");
export function reopeningPreview(
  student: Student,
  payment: Payment,
  amount: number,
) {
  if (
    process.env.NODE_ENV !== "development" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > eligible(payment).remaining
  )
    return null;
  return balance(student) + amount;
}

export async function requestCorrection(year: Year, input: RequestInput) {
  if (process.env.NODE_ENV === "production")
    throw new ApiError(503, "Correction service unavailable.");
  const result = requestSchema.safeParse(input);
  if (!result.success)
    throw new ApiError(422, "Review the amount, reason and request details.");
  const q = result.data;
  const prior = approvals.find((a) => a.year === year && a.key === q.key);
  if (prior) {
    if (
      Object.keys(q).some(
        (k) => q[k as keyof RequestInput] !== prior[k as keyof RequestInput],
      )
    )
      throw new ApiError(
        409,
        "The submission key belongs to a different request.",
      );
    return prior;
  }
  const s = records(year).find((s) => s.id === q.studentId);
  const p = s?.payments.find((p) => p.ref === q.ref);
  if (!s || !p || q.version !== financialVersion(s))
    throw new ApiError(
      409,
      "Financial records have changed. Refresh and review the payment.",
    );
  if (!financialDay(year).open)
    throw new ApiError(
      403,
      "Corrections are unavailable in this closed academic year.",
    );
  if (
    approvals.some(
      (a) =>
        a.year === year &&
        a.studentId === s.id &&
        a.ref === p.ref &&
        a.status !== "Rejected",
    )
  )
    throw new ApiError(
      409,
      "An approval request is already pending for this payment.",
    );
  const limit = eligible(p);
  if (q.amount > limit.remaining)
    throw new ApiError(422, "Amount exceeds the eligible payment balance.");
  if (
    q.type === "Payment Reversal" &&
    (!limit.reversal || q.amount !== p.amount)
  )
    throw new ApiError(
      422,
      "Only an eligible original payment can be reversed in full.",
    );
  if (
    !(q.type === "Refund" ? refundReasons : reasons).some((r) => r === q.reason)
  )
    throw new ApiError(422, "Select a valid reason.");
  if (q.type === "Refund" && !refundMethods.some((m) => m === q.method))
    throw new ApiError(422, "Select the proposed refund method.");
  if (
    (q.reason === "Other" ||
      (q.type === "Refund" &&
        q.policy === "Review cancellation or concession")) &&
    q.notes.length < 8
  )
    throw new ApiError(
      422,
      "Explain the request in at least eight characters.",
    );
  const a: Approval = {
    ...q,
    id:
      "FAR-" +
      year.slice(0, 4) +
      "-" +
      String(1 + approvals.length).padStart(4, "0"),
    year,
    date: financialDay(year).date,
    name: s.name,
    requestedBy: "Arun S",
    status: "Pending approval",
  };
  approvals.unshift(a);
  queue(
    "Financial approval request",
    a.id,
    "Independent review requested",
    a.type + " · " + a.id,
  );
  appendAudit({
    module: "fee-ledger",
    category: "Approvals",
    type: "CORRECTION_REQUESTED",
    entity: "Receipt",
    ref: p.ref,
    title: q.type + " requested",
    actor: a.requestedBy,
    approval: a.id,
    reason: q.reason,
    financialDate: p.date,
    amount: q.amount,
    outcome: "Requested",
    correlation: "receipt/" + year + "/" + p.ref,
    href: "/receipts?student=" + s.id + "&ref=" + p.ref,
  });
  return a;
}
function sortRows<T>(rows: T[], order: string, descending: boolean) {
  if (!order) return rows;
  const value = (r: T) => r[order as keyof T] ?? "";
  return rows.sort((a, b) => {
    const x = value(a),
      y = value(b);
    const cmp =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "en", { numeric: true });
    return descending ? -cmp : cmp;
  });
}
export function registerData(q: RegisterQuery) {
  const { year, view, filters: f } = q,
    students = records(year),
    day = financialDay(year);
  const all = students.map((s) => summary(s, day.date));
  const totals = all.reduce(
    (a, r) => ({
      assigned: a.assigned + r.assigned,
      paid: a.paid + r.paid,
      balance: a.balance + r.balance,
      overdue: a.overdue + r.overdue,
    }),
    { assigned: 0, paid: 0, balance: 0, overdue: 0 },
  );
  const search = f.search.trim().toLowerCase();
  const matching = all.filter(
    (r) =>
      (!f.grade || f.grade === r.grade) &&
      (!f.section || f.section === r.section) &&
      (r.name + " " + r.admission).toLowerCase().includes(search),
  );
  const filtered = matching.filter(
    (r) =>
      (!f.enrollment || r.enrollment === f.enrollment) &&
      (!f.category || r.categories.includes(f.category)) &&
      (!f.minimum || r.balance >= parseAmount(f.minimum)) &&
      (!f.maximum || r.balance <= parseAmount(f.maximum)),
  );
  const counts = Object.fromEntries(
    ledgerTabs.map((tab) => [
      tab,
      filtered.filter((r) => hasTab(r, tab)).length,
    ]),
  );
  const ids = new Set(matching.map((r) => r.id));
  const periodEntries =
    view === "transactions"
      ? students
          .filter((s) => ids.has(s.id))
          .flatMap(history)
          .filter(
            (t) =>
              (!f.from || t.date >= f.from) && (!f.until || t.date <= f.until),
          )
      : [];
  const transactions = periodEntries
    .filter(
      (t) =>
        (!f.kind || f.kind === t.type) &&
        (!f.method || f.method === t.method) &&
        (!f.state || f.state === t.state) &&
        (t.ref + " " + (t.sourceRef ?? ""))
          .toLowerCase()
          .includes(f.reference.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.recordedAt ?? "").localeCompare(a.recordedAt ?? "") ||
        b.ref.localeCompare(a.ref),
    );
  const rows = filtered.filter((r) => hasTab(r, f.tab));
  const count = view === "students" ? rows.length : transactions.length;
  const page = Math.min(q.page, Math.max(0, Math.ceil(count / q.size) - 1));
  const period = periodEntries.reduce(
    (a, t) => {
      if (t.type === "Fee Payment") {
        a.payments++;
        if (t.state === "Pending Clearance") a.pending += t.amount;
        else a.net += t.amount;
      }
      if (t.type === "Refund" || t.type === "Payment Reversal") {
        a.returns += t.amount;
        a.net -= t.amount;
      }
      return a;
    },
    { payments: 0, net: 0, returns: 0, pending: 0 },
  );
  return {
    totals,
    counts,
    count,
    page,
    period,
    categories: [...new Set(all.flatMap((r) => r.categories))].sort(),
    students:
      view === "students"
        ? sortRows(rows, q.order, q.descending).slice(
            page * q.size,
            (page + 1) * q.size,
          )
        : [],
    transactions: sortRows(transactions, q.order, q.descending).slice(
      page * q.size,
      (page + 1) * q.size,
    ),
  };
}
export async function loadRegister(q: RegisterQuery) {
  return registerData(q);
}
export async function loadLedgerDetail(year: Year, id: string) {
  const student = await readStudent(year, id);
  return {
    student,
    requests: listApprovals(year).filter((a) => a.studentId === id),
  };
}
export function netCollectionForPeriod(year: Year, month: string) {
  return records(year)
    .flatMap((s) => s.payments)
    .reduce(
      (n, p) =>
        n +
        (p.date.startsWith(month) &&
        p.posting?.receipt.status !== "Awaiting clearance"
          ? p.amount
          : 0) -
        corrected({
          ...p,
          corrections: p.corrections?.filter((c) => c.date.startsWith(month)),
        }),
      0,
    );
}
