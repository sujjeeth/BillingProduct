import { brandFor, schoolConfig, checkMethod } from "@/config/settings";
import { paymentAudit } from "./audit-adapters";
import { vendorOutflow } from "./vendor-store";
import { expenseOutflow } from "./expense-store";
import { employeeSnapshot, salaryPayments } from "./employees";
import { captureMessage, demoTime } from "@/lib/messaging";
import {
  postingAllowed,
  treasurySnapshot,
  treasuryDelta,
} from "./treasury-store";
import {
  prepareDocument,
  mask,
  receiptDetail,
  requestDelivery,
  deliveryVersion,
} from "./receipt-documents";
import {
  balance,
  corrected,
  years,
  type Payment,
  type Student,
  type Year,
} from "@/lib/finance";
import { access, actorId, permitted } from "./staff-access";
import { records, schoolId, updateStudentRecords } from "./workspace";
import {
  newestReceipt,
  canDeliver,
  checkEntry,
  financialVersion,
  obligations,
  parseAmount,
  receiptFor,
  settled,
  type CollectionRequest,
  type Day,
  type Receipt,
} from "@/features/collections/model";
export class CollectionError extends Error {
  constructor(
    readonly code: "INVALID" | "STALE" | "DUPLICATE" | "AMBIGUOUS",
    message: string,
    readonly previous?: Receipt,
  ) {
    super(message);
  }
}
export const collectionKey = (year: Year, id: string) =>
  [schoolId, "collection-student", year, id] as const;
export function financialDay(year: Year): Day {
  return {
    date: year.slice(0, 4) + "-10-31",
    open: year === years[0] && postingAllowed(),
    accounts: treasurySnapshot()
      .accounts.filter((a) => a.active && a.configured)
      .map((a) => ({
        id: a.id,
        kind: a.kind,
        name: a.name,
        hint: a.type,
      })),
  };
}
export async function searchStudents(
  year: Year,
  term: string,
  grade: string,
  section: string,
) {
  const q = term.trim().toLowerCase(),
    phone = q.replace(/[ +()-]/g, "");
  return records(year)
    .filter(
      (s) =>
        (!grade || s.grade === grade) &&
        (!section || s.section === section) &&
        (!q ||
          (s.name + " " + s.admission).toLowerCase().includes(q) ||
          (/^\d{4,}$/.test(phone) &&
            s.phone.replace(/\D/g, "").includes(phone))),
    )
    .slice(0, 8)
    .map((s) => ({
      id: s.id,
      name: s.name,
      admission: s.admission,
      grade: s.grade,
      section: s.section,
      enrollment: s.enrollment,
      due: balance(s),
    }));
}
export async function readStudent(year: Year, id: string) {
  const row = records(year).find((s) => s.id === id);
  if (!row)
    throw new CollectionError(
      "INVALID",
      "Student not found in the selected academic year.",
    );
  return row;
}
function posted(year: Year) {
  return records(year).flatMap((s) =>
    s.payments.flatMap((p) => (p.posting ? [p.posting] : [])),
  );
}
export function submissionStatus(year: Year, key: string) {
  return posted(year).find((t) => t.key === key)?.receipt;
}
export function recentReceipts(year: Year) {
  return records(year)
    .flatMap((s) => s.payments.map((p) => receiptFor(s, p)))
    .sort(newestReceipt)
    .slice(0, 8);
}
export function similarPayment(req: CollectionRequest) {
  const e = req.entry,
    ref = e.reference.trim().toUpperCase();
  const tx = records(req.year)
    .flatMap((s) =>
      s.payments
        .filter((p) => p.posting || p.importedReceipt)
        .map((p) => receiptFor(s, p)),
    )
    .sort(newestReceipt);
  const exact =
    e.method !== "Cash" &&
    tx.find(
      (p) =>
        p.reference.toUpperCase() === ref &&
        (e.method === "Cheque"
          ? p.method === "Cheque" &&
            p.bank?.toLowerCase() === e.bank.trim().toLowerCase()
          : p.method === "UPI" || p.method === "Bank Transfer"),
    );
  if (exact) return { exact: true, receipt: exact };
  const match = tx.find(
    (p) =>
      p.studentId === req.studentId &&
      p.method === e.method &&
      p.date === req.date &&
      p.amount === parseAmount(e.amount),
  );
  return match ? { exact: false, receipt: match } : undefined;
}
export async function recordPayment(req: CollectionRequest) {
  const data = structuredClone(req);
  await new Promise((resolve) => setTimeout(resolve, 120));
  if (!permitted("fees.record"))
    throw Error("Payment recording is restricted.");
  const payload = JSON.stringify(data),
    prior = posted(data.year).find((p) => p.key === data.key);
  if (prior) {
    if (prior.payload !== payload)
      throw new CollectionError(
        "DUPLICATE",
        "This submission key already belongs to a recorded payment.",
        prior.receipt,
      );
    return prior.receipt;
  }
  const current = records(data.year),
    s = current.find((r) => r.id === data.studentId),
    day = financialDay(data.year);
  if (!s || financialVersion(s) !== data.version)
    throw new CollectionError(
      "STALE",
      "The balance changed. Review the refreshed installments before recording.",
    );
  checkMethod(data.entry.method);
  const issue = checkEntry(s, day, data);
  if (issue || !data.key.trim())
    throw new CollectionError(
      "INVALID",
      issue || "A submission key is required.",
    );
  const duplicate = similarPayment(data);
  if (
    duplicate &&
    (duplicate.exact || duplicate.receipt.ref !== data.acceptedDuplicate)
  )
    throw new CollectionError(
      "DUPLICATE",
      duplicate.exact
        ? "This transaction reference has already been recorded."
        : "Review the similar payment before continuing.",
      duplicate.receipt,
    );
  const e = data.entry,
    amount = parseAmount(e.amount),
    pending = e.method === "Cheque",
    ob = obligations(s);
  const ref =
    (pending ? "CQ" : schoolConfig().prefix) +
    "-" +
    data.year.slice(0, 4) +
    "-" +
    String(50001 + posted(data.year).length);
  const receipt: Receipt = {
    branding: brandFor("Fee receipt"),
    sequence: Number(ref.split("-").at(-1)),
    ref,
    date: day.date,
    year: s.year,
    studentId: s.id,
    name: s.name,
    admission: s.admission,
    grade: s.grade,
    section: s.section,
    method: e.method,
    account: day.accounts.find((a) => a.id === e.account)!.name,
    reference: e.method === "Cash" ? "" : e.reference.trim(),
    ...(pending ? { chequeDate: e.chequeDate, bank: e.bank.trim() } : {}),
    amount,
    remaining: balance(s) - (pending ? 0 : amount),
    status: pending ? "Awaiting clearance" : "Settled",
    lines: data.allocations.map((a) => ({
      name: ob.find((r) => r.id === a.id)!.name,
      amount: a.amount,
    })),
    accountant: access.member(actorId)!.name,
  };
  const p: Payment = {
    ...(e.whatsapp && schoolConfig().notifications.receipt
      ? {
          deliveryHistory: [
            {
              status: "Waiting for Document" as const,
              at: demoTime(data.year),
              messageId: "WA-" + ref,
              snapshot: captureMessage(
                s,
                { ref, amount },
                "WA-" + ref,
                "Automatic",
                "Collect Fees",
              ),
              attempt: 1,
              recipient: mask(s.whatsapp),
            },
          ],
        }
      : {}),
    recordedAt: new Date().toISOString(),
    ref,
    date: day.date,
    amount,
    posting: {
      key: data.key,
      payload,
      receipt,
      allocations: data.allocations,
      accountId: e.account,
      notes: e.notes.trim(),
      delivery:
        e.whatsapp && schoolConfig().notifications.receipt
          ? "Waiting for Document"
          : "Not requested",
      journal: pending
        ? []
        : [
            { account: e.account, debit: amount, credit: 0 },
            { account: "Student fees receivable", debit: 0, credit: amount },
          ],
    },
  };
  const updated = {
    ...s,
    payments: [...s.payments, p],
    activity: [
      ...s.activity,
      {
        date: day.date,
        label:
          (pending ? "Cheque acknowledged · " : "Payment recorded · ") + ref,
      },
    ],
  };
  updateStudentRecords(
    data.year,
    current.map((r) => (r.id === s.id ? updated : r)),
  );
  paymentAudit(updated, p);
  await prepareDocument(updated, p);
  return receipt;
}
export function accountBook(rows: Student[]) {
  const salaryOutflows = salaryPayments(employeeSnapshot()).filter(
    (p) => p.status === "Paid",
  );
  return treasurySnapshot()
    .accounts.filter((a) => a.configured)
    .map((a) => ({
      ...a,
      expected:
        a.amount +
        treasuryDelta(a.id) -
        expenseOutflow(a.id) -
        vendorOutflow(a.id) -
        salaryOutflows
          .filter((p) => p.accountId === a.id)
          .reduce((n, p) => n + p.amount, 0) +
        rows
          .flatMap((s) => s.payments)
          .reduce(
            (sum, p) =>
              sum +
              (settled(p) && p.posting?.accountId === a.id
                ? p.amount - corrected(p)
                : 0),
            0,
          ),
    }));
}
export function queueReceipt(year: Year, studentId: string, ref: string) {
  const current = records(year),
    s = current.find((r) => r.id === studentId),
    p = s?.payments.find((p) => p.ref === ref);
  if (!s || !p?.posting || !settled(p) || !canDeliver(s))
    throw new CollectionError(
      "INVALID",
      "Delivery is unavailable for this document.",
    );
  if (p.posting.delivery === "Queued") return;
  const d = receiptDetail(year, ref),
    attempts = d.events.filter((e) => e.status === "Queued").length;
  requestDelivery(
    year,
    ref,
    attempts,
    d.events.length > 0,
    deliveryVersion(year, ref),
  );
}
