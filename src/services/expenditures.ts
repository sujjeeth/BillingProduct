import { checkMethod, brandFor } from "@/config/settings";
import { permitted } from "./staff-access";
import { vendorSnapshot } from "./vendor-store";
import { treasurySnapshot } from "./treasury-store";
import { years, money } from "@/lib/finance";
import { dateSchema } from "@/features/employees/model";
import {
  fields,
  amountOf,
  hasVoucher,
  pending,
  type Expense,
  type Input,
  type Bill,
  type Event,
  type Authorization,
} from "@/features/expenses/model";
import { expenseSnapshot, changeExpenses } from "./expense-store";
import { financialDay, accountBook } from "./collections";
import { records, schoolId } from "./workspace";
import { employeeSession } from "./employees";
export const expenseDay = () => financialDay(years[0]);
export const vendorNames = () =>
  vendorSnapshot()
    .vendors.filter((v) => v.active)
    .map((v) => v.name);
export const expensePolicy = { fileLimit: 5 * 1024 * 1024 };
function access(grant: "read" | "bank" | "export" | "documents" = "read") {
  if (
    employeeSession.school !== schoolId ||
    !employeeSession.grants.has("read") ||
    !employeeSession.grants.has(grant)
  )
    throw Error("Expense workspace access is restricted.");
}
export function loadRegister() {
  access();
  return expenseSnapshot();
}
export function expenseByRef(ref: string) {
  const e = loadRegister().rows.find((x) => x.ref === ref);
  if (!e) throw Error("Expense record unavailable.");
  return e;
}
export const accountName = (id: string) =>
  treasurySnapshot().accounts.find((a) => a.id === id)?.name ?? "Unspecified";
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const event = (label: string, note?: string): Event => ({
  label,
  by: employeeSession.operator,
  date: expenseDay().date,
  note,
});
const identifier = (prefix: string) =>
  prefix + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
const submissions = new Map<string, { payload: string; ref: string }>();
export function saveCategory(name: string, id?: string, active = true) {
  if (!permitted("expense.change"))
    throw Error("Category management is restricted.");
  access("bank");
  const s = loadRegister(),
    label = name.trim();
  if (!label || label.length > 64)
    throw Error("Enter a category name of up to 64 characters.");
  if (s.categories.some((c) => c.id !== id && norm(c.name) === norm(label)))
    throw Error("Category name already exists.");
  const prev = id ? s.categories.find((x) => x.id === id) : undefined;
  if (id && !prev) throw Error("Category unavailable.");
  const c = {
    id: id ?? identifier("CAT"),
    name: label,
    active,
    billRequired: prev?.billRequired ?? false,
  };
  changeExpenses({
    ...s,
    categories: prev
      ? s.categories.map((x) => (x.id === id ? c : x))
      : [...s.categories, c],
  });
  return c;
}
export async function readBill(file: File): Promise<Bill> {
  access("documents");
  if (!file.size || file.size > expensePolicy.fileLimit)
    throw Error("Choose a file between 1 byte and 5 MB.");
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const type =
    String.fromCharCode(...b.slice(0, 5)) === "%PDF-"
      ? "application/pdf"
      : b.slice(0, 8).join() === "137,80,78,71,13,10,26,10"
        ? "image/png"
        : b[0] === 255 && b[1] === 216 && b[2] === 255
          ? "image/jpeg"
          : "";
  const patterns: Record<string, RegExp> = {
    "application/pdf": /\.pdf$/i,
    "image/png": /\.png$/i,
    "image/jpeg": /\.jpe?g$/i,
  };
  if (
    !type ||
    !patterns[type].test(file.name) ||
    (file.type && file.type !== type)
  )
    throw Error(
      "Choose a valid PDF, JPG or PNG with a matching file extension.",
    );
  return {
    id: identifier("BILL"),
    name: file.name,
    type,
    size: file.size,
    blob: file.slice(0, file.size, type),
  };
}
function checkDay(date: string) {
  const day = expenseDay();
  if (!day.open || date !== day.date)
    throw Error("Use the open financial day · " + day.date + ".");
}
export function verifyInput(raw: Input, bill?: Bill) {
  checkMethod(raw.method);
  const parsed = fields.safeParse(raw);
  if (!parsed.success) throw Error(parsed.error.issues[0].message);
  const f = parsed.data,
    s = loadRegister(),
    category = s.categories.find((c) => c.id === f.category && c.active);
  if (!category) throw Error("Choose an active expense category.");
  checkDay(f.date);
  const amount = amountOf(f.amount);
  if (
    !expenseDay().accounts.some(
      (a) =>
        a.id === f.account &&
        a.kind === (f.method === "Cash" ? "cash" : "bank"),
    )
  )
    throw Error("Choose an account matching the payment method.");
  if (
    category.billRequired &&
    !bill &&
    f.intent !== "Payment reported for review"
  )
    throw Error(
      "Attach the required supporting bill for " + category.name + ".",
    );
  if (f.invoice && !f.vendor)
    throw Error("Enter the vendor or payee for this invoice.");
  if (
    f.invoice &&
    vendorSnapshot().invoices.some(
      (i) =>
        norm(i.number) === norm(f.invoice) &&
        [
          i.name,
          vendorSnapshot().vendors.find((v) => v.id === i.vendor)?.name ?? "",
        ].some((n) => norm(n) === norm(f.vendor)),
    )
  )
    throw Error(
      "Supplier invoice already exists. Record the payment in Vendors & Payables.",
    );
  if (
    f.method !== "Cash" &&
    f.reference &&
    vendorSnapshot().payments.some(
      (p) => p.account === f.account && norm(p.reference) === norm(f.reference),
    )
  )
    throw Error("This payment reference already exists in Vendors & Payables.");
  const paid = f.intent !== "Prior authorization";
  if (paid && f.method !== "Cash" && !f.reference.trim())
    throw Error("Enter the payment reference.");
  if (
    f.method === "Cheque" &&
    paid &&
    (!/^\d{6}$/.test(f.reference) ||
      !dateSchema.safeParse(f.chequeDate).success)
  )
    throw Error("Enter a six-digit cheque number and valid cheque date.");
  return { f, amount, category };
}
export function duplicateOf(f: Input, id?: string) {
  const amount = amountOf(f.amount);
  const rows = loadRegister().rows.filter(
    (e) =>
      e.ref !== id &&
      e.state !== "Draft" &&
      e.state !== "Reversed" &&
      e.settlement !== "Rejected",
  );
  const same = rows.find(
    (e) =>
      (!!f.vendor &&
        !!f.invoice &&
        norm(e.vendor) === norm(f.vendor) &&
        norm(e.invoice) === norm(f.invoice)) ||
      (f.method !== "Cash" &&
        !!f.reference.trim() &&
        e.account === f.account &&
        norm(e.reference) === norm(f.reference)),
  );
  if (same) return { record: same, exact: true };
  const similar = rows.find(
    (e) =>
      e.date === f.date &&
      e.amount === amount &&
      norm(e.description) === norm(f.description),
  );
  return similar ? { record: similar, exact: false } : null;
}
function available(account: string, amount: number) {
  if (
    (accountBook(records(years[0])).find((a) => a.id === account)?.expected ??
      0) < amount
  )
    throw Error("Insufficient available book balance for this payment.");
}
function replace(e: Expense) {
  const s = expenseSnapshot();
  changeExpenses({ ...s, rows: [e, ...s.rows.filter((x) => x.ref !== e.ref)] });
  return e;
}
export function attachExpenseBill(ref: string, version: number, bill: Bill) {
  access("documents");
  const e = expenseByRef(ref);
  if (e.bill || e.version !== version)
    throw Error("Document history changed. Reopen the expense.");
  return replace({
    ...e,
    bill,
    version: version + 1,
    events: [...e.events, event("Supporting bill attached", bill.name)],
  });
}
export function saveExpense(
  raw: Input,
  opts: {
    key: string;
    draft?: boolean;
    bill?: Bill;
    previous?: { ref: string; version: number };
    allowSimilar?: boolean;
  },
) {
  if (
    !permitted("expense.record") ||
    (!permitted("expense.change") &&
      (opts.previous || raw.intent !== "Payment made"))
  )
    throw Error("Expense recording is restricted.");
  access("bank");
  const s = loadRegister(),
    old = opts.previous ? expenseByRef(opts.previous.ref) : undefined;
  if (!opts.key) throw Error("Missing submission key.");
  const payload = JSON.stringify([
    raw,
    opts.draft ?? false,
    opts.bill?.id,
    opts.previous,
  ]);
  const prior = submissions.get(opts.key);
  if (prior) {
    if (prior.payload !== payload)
      throw Error("Submission key belongs to another expense.");
    return expenseByRef(prior.ref);
  }
  if (old && (old.state !== "Draft" || old.version !== opts.previous!.version))
    throw Error("Draft changed. Reopen the latest record.");
  const draft = !!opts.draft,
    cat = s.categories.find((c) => c.id === raw.category);
  if (!dateSchema.safeParse(raw.date).success)
    throw Error("Choose a valid expense date.");
  if (!raw.description.trim()) throw Error("Enter an expense description.");
  const checked = draft ? null : verifyInput(raw, opts.bill),
    f = checked?.f ?? raw,
    amount = checked?.amount ?? (f.amount ? amountOf(f.amount) : null);
  if (!draft) {
    const duplicate = duplicateOf(f, old?.ref);
    if (duplicate && (duplicate.exact || !opts.allowSimilar))
      throw Error("Review the possible duplicate · " + duplicate.record.ref);
  }
  const proposed = !draft && f.intent !== "Payment made",
    settled = !draft && !proposed && f.method !== "Cheque";
  if (settled) available(f.account, amount!);
  const prefix = "EXP-" + f.date.slice(5, 7) + f.date.slice(2, 4) + "-";
  const sequence =
    s.rows.reduce((max, e) => {
      if (!e.ref.startsWith(prefix)) return max;
      const n = Number(e.ref.slice(prefix.length));
      return Number.isSafeInteger(n) ? Math.max(max, n) : max;
    }, 0) + 1;
  const ref = old?.ref ?? prefix + String(sequence).padStart(2, "0"),
    ev = [...(old?.events ?? [event("Expense created")])];
  const approval: Authorization[] = proposed
    ? [
        {
          id: identifier("AP"),
          kind: "Expense authorization",
          date: f.date,
          reason: f.description,
          proposal: f.intent,
          explanation: f.notes,
          status: "Pending",
        },
      ]
    : [];
  if (opts.bill && opts.bill.id !== old?.bill?.id)
    ev.push(event("Supporting bill attached", opts.bill.name));
  ev.push(
    event(
      draft
        ? "Draft saved"
        : proposed
          ? "Approval requested"
          : "Expense recorded",
    ),
  );
  if (settled) ev.push(event("Payment settlement recorded", money(amount!)));
  if (proposed && f.intent === "Payment reported for review")
    ev.push(event("External payment reported", "Reconciliation required"));
  const e: Expense = {
    branding: draft ? undefined : brandFor("Expense voucher"),
    ...f,
    description: f.description.trim(),
    ref,
    version: (old?.version ?? 0) + 1,
    categoryName: cat?.name ?? "Unassigned",
    amount,
    bill: opts.bill,
    billRequired: cat?.billRequired ?? false,
    reference: f.method === "Cash" ? "" : f.reference.trim(),
    chequeDate: f.method === "Cheque" ? f.chequeDate : "",
    operator: employeeSession.operator,
    state: draft ? "Draft" : proposed ? "Pending Authorization" : "Recorded",
    approval: proposed ? "Pending" : "Not Required",
    settlement: draft
      ? "Not Paid"
      : proposed
        ? f.intent === "Payment reported for review"
          ? "Reported externally"
          : "Not Paid"
        : settled
          ? "Settled"
          : "Pending Clearance",
    events: ev,
    approvals: approval,
    movements: settled
      ? [{ date: f.date, account: f.account, amount: amount! }]
      : [],
  };
  submissions.set(opts.key, { payload, ref });
  return replace(e);
}
export function reviewCheque(
  ref: string,
  version: number,
  outcome: "Cleared" | "Rejected",
  reason: string,
) {
  access("bank");
  const e = expenseByRef(ref);
  checkDay(expenseDay().date);
  if (
    e.version !== version ||
    e.settlement !== "Pending Clearance" ||
    e.state !== "Recorded"
  )
    throw Error("Cheque status changed. Reopen the record.");
  if (!reason.trim())
    throw Error("Enter the bank confirmation or rejection reference.");
  const cleared = outcome === "Cleared";
  if (cleared) {
    if (e.chequeDate > expenseDay().date)
      throw Error("The cheque date is after the open financial day.");
    available(e.account, e.amount!);
  }
  return replace({
    ...e,
    version: version + 1,
    settlement: cleared ? "Settled" : "Rejected",
    events: [
      ...e.events,
      event("Cheque " + outcome.toLowerCase(), reason.trim()),
    ],
    movements: cleared
      ? [
          ...e.movements,
          { date: expenseDay().date, amount: e.amount!, account: e.account },
        ]
      : e.movements,
  });
}
export function requestExpenseCorrection(
  ref: string,
  version: number,
  reason: string,
  proposal: string,
  explanation: string,
  evidence?: Bill,
) {
  access("bank");
  const e = expenseByRef(ref);
  if (
    !hasVoucher(e) ||
    e.version !== version ||
    pending(e).some((a) => a.kind === "Expense correction")
  )
    throw Error("This expense cannot accept another correction request.");
  if (![reason, proposal, explanation].every((v) => v.trim()))
    throw Error("Enter the reason, proposed change and explanation.");
  const a: Authorization = {
    id: identifier("EC"),
    kind: "Expense correction",
    date: expenseDay().date,
    reason: reason.trim(),
    proposal: proposal.trim(),
    explanation: explanation.trim(),
    evidence,
    status: "Pending",
  };
  return replace({
    ...e,
    version: version + 1,
    approvals: [...e.approvals, a],
    events: [
      ...e.events,
      event("Financial correction requested", a.id + " · " + a.proposal),
    ],
  });
}
export function exportExpenses(ids: string[]) {
  access("export");
  return ids.map((ref) => expenseByRef(ref));
}
export function approvalRows(rows: Expense[]) {
  return rows.flatMap((e) =>
    pending(e).map((a) => ({
      id: a.id,
      ref: e.ref,
      title:
        a.kind === "Expense correction"
          ? "Expense correction · " + e.description
          : e.description,
      vendor: e.vendor,
      date: a.date,
      amount: e.amount,
      kind: a.kind,
    })),
  );
}
