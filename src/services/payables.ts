import { checkMethod, brandFor } from "@/config/settings";
import { z } from "zod";
import { dateSchema } from "@/features/employees/model";
import { methods } from "@/features/expenses/model";
import {
  invoiceRow,
  type VendorProfile,
  type InvoiceInput,
  type PaymentInput,
  type Invoice,
  type Book,
  type Request,
} from "@/features/payables/model";
import { vendorSnapshot, publish } from "./vendor-store";
import { expenseSnapshot } from "./expense-store";
import { expenseDay } from "./expenditures";
import { employeeSession } from "./employees";
import { accountBook } from "./collections";
import { schoolId, records } from "./workspace";
import { years } from "@/lib/finance";
export const today = () => expenseDay().date;
const norm = (v: string) => v.trim().toLowerCase(),
  id = (prefix: string) =>
    prefix + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
export function readBook(
  grant: "read" | "bank" | "export" | "documents" = "read",
) {
  if (
    employeeSession.school !== schoolId ||
    !employeeSession.grants.has(grant) ||
    !employeeSession.grants.has("read")
  )
    throw Error("Supplier access is restricted.");
  return vendorSnapshot();
}
function authorized() {
  const b = readBook("bank");
  if (!expenseDay().open) throw Error("Financial day closed.");
  return b;
}
function commit(b: Book, target: string, vendor: string, label: string) {
  publish({
    ...b,
    events: [
      ...b.events,
      {
        target,
        vendor,
        label,
        date: today(),
        operator: employeeSession.operator,
      },
    ],
  });
}
const positive = (v: number) => Number.isSafeInteger(v) && v > 0;
export function saveVendor(
  profile: VendorProfile,
  original?: { id: string; version: number },
) {
  const b = authorized(),
    v = b.vendors.find((v) => v.id === original?.id);
  if (original && v?.version !== original.version)
    throw Error("Vendor details changed. Reopen the record.");
  if (
    !profile.name.trim() ||
    !profile.category ||
    !(/^\d{1,3}$/.test(profile.terms) || profile.terms === "")
  )
    throw Error("Enter a name, category and valid payment terms.");
  if (
    (profile.phone && !/^\+?[\d ()-]{7,18}$/.test(profile.phone)) ||
    (profile.email && !z.email().safeParse(profile.email).success) ||
    (profile.gst && !/^[0-9A-Z]{15}$/.test(profile.gst))
  )
    throw Error("Check the contact information or GSTIN.");
  if (
    b.vendors.some((x) => x.id !== v?.id && norm(x.name) === norm(profile.name))
  )
    throw Error("A vendor with this name already exists.");
  const next = {
    ...v,
    ...profile,
    name: profile.name.trim(),
    id: v?.id ?? id("VEN"),
    active: v?.active ?? true,
    version: (v?.version ?? 0) + 1,
  };
  commit(
    { ...b, vendors: [next, ...b.vendors.filter((x) => x.id !== next.id)] },
    next.id,
    next.id,
    v ? "Vendor updated" : "Vendor registered",
  );
  return next;
}
export function vendorStatus(vendor: string, version: number, reason: string) {
  const b = authorized(),
    v = b.vendors.find((v) => v.id === vendor);
  if (!v || version !== v.version || !reason.trim())
    throw Error("Enter a reason and review the latest vendor.");
  commit(
    {
      ...b,
      vendors: b.vendors.map((x) =>
        x.id === vendor ? { ...v, active: !v.active, version: version + 1 } : x,
      ),
    },
    vendor,
    vendor,
    (v.active ? "Deactivated" : "Reactivated") + " · " + reason,
  );
}
const bankVault = new Map<
  string,
  { holder: string; bank: string; account: string; ifsc: string }
>();
export function saveBank(
  vendor: string,
  version: number,
  method: PaymentInput["method"],
  bank: { holder: string; bank: string; account: string; ifsc: string },
) {
  const b = authorized(),
    v = b.vendors.find((x) => x.id === vendor);
  if (!v || v.version !== version) throw Error("Vendor changed.");
  if (
    method !== "Cash" &&
    (!bank.holder.trim() ||
      !bank.bank.trim() ||
      !/^\d{6,18}$/.test(bank.account) ||
      !/^\w{4}0[A-Z0-9]{6}$/.test(bank.ifsc))
  )
    throw Error("Check account holder, bank, account number and IFSC.");
  if (method === "Cash") bankVault.delete(vendor);
  else bankVault.set(vendor, { ...bank });
  commit(
    {
      ...b,
      vendors: b.vendors.map((x) =>
        x === v
          ? {
              ...v,
              preferred: method,
              last4: method === "Cash" ? "" : bank.account.slice(-4),
              version: version + 1,
            }
          : x,
      ),
    },
    vendor,
    vendor,
    "Payment details updated",
  );
}
export class Duplicate extends Error {
  constructor(
    public target: string,
    public exact: boolean,
  ) {
    super("Possible matching record · " + target);
  }
}
const submissions = new Map<string, { payload: string; ref: string }>();
function retry(key: string, payload: string) {
  if (!key) throw Error("Submission key missing.");
  const p = submissions.get(key);
  if (p && p.payload !== payload) throw Error("Submission key already used.");
  return p?.ref;
}
export function invoiceSave(
  input: InvoiceInput,
  state: Invoice["state"],
  key: string,
  original?: { id: string; version: number },
  similar = false,
) {
  const b = authorized(),
    payload = JSON.stringify([input, state, original]),
    prior = retry(key, payload);
  if (prior) return prior;
  const v = b.vendors.find((x) => x.id === input.vendor),
    old = b.invoices.find((x) => x.id === original?.id);
  if (!v?.active || !input.number.trim())
    throw Error(
      "Choose an active vendor and enter the supplier invoice number.",
    );
  if (
    original &&
    (!old || old.state !== "Draft" || old.version !== original.version)
  )
    throw Error("Draft has changed.");
  if (
    !dateSchema.safeParse(input.date).success ||
    input.date > today() ||
    (input.due &&
      (!dateSchema.safeParse(input.due).success || input.due < input.date))
  )
    throw Error("Check invoice and due dates.");
  if (
    state !== "Draft" &&
    (!positive(input.total) || !input.category || !input.description.trim())
  )
    throw Error("Enter the description, category and positive invoice total.");
  if (!Number.isSafeInteger(input.total) || input.total < 0)
    throw Error("Invalid amount.");
  if (
    input.items.length &&
    (input.items.some(
      (l) =>
        !l.description.trim() ||
        !Number.isSafeInteger(l.quantity) ||
        l.quantity < 1 ||
        ![l.unit, l.discount, l.tax].every(
          (x) => Number.isSafeInteger(x) && x >= 0,
        ) ||
        l.discount > l.quantity * l.unit,
    ) ||
      input.items.reduce(
        (s, l) => s + l.unit * l.quantity - l.discount + l.tax,
        0,
      ) !== input.total)
  )
    throw Error("Item amounts must reconcile to the invoice total.");
  const direct = expenseSnapshot().rows.find(
    (e) =>
      norm(e.vendor) === norm(v.name) && norm(e.invoice) === norm(input.number),
  );
  if (direct) throw new Duplicate(direct.ref, true);
  const others = b.invoices.filter(
      (x) => x.vendor === v.id && x.id !== old?.id,
    ),
    exact = others.find((x) => norm(x.number) === norm(input.number)),
    possible = others.find(
      (x) => x.total === input.total && x.date === input.date,
    );
  if (exact || (possible && !similar))
    throw new Duplicate((exact ?? possible)!.id, !!exact);
  const i: Invoice = {
    ...input,
    id: old?.id ?? id("SI"),
    name: v.name,
    state,
    posted: state === "Posted" ? today() : "",
    version: (old?.version ?? 0) + 1,
    requiresBill: expenseSnapshot().categories.some(
      (c) => c.name === input.category && c.billRequired,
    ),
  };
  const requests =
    state === "Pending Approval"
      ? [
          ...b.requests,
          makeRequest(
            v.id,
            i.id,
            "Invoice authorization",
            input.description,
            input.total,
          ),
        ]
      : b.requests;
  submissions.set(key, { payload, ref: i.id });
  commit(
    {
      ...b,
      invoices: [i, ...b.invoices.filter((x) => x.id !== i.id)],
      requests,
    },
    i.id,
    v.id,
    "Invoice " + state.toLowerCase(),
  );
  return i.id;
}
export function checkPayment(p: PaymentInput, similar = false) {
  checkMethod(p.method);
  const b = authorized();
  if (
    p.date !== today() ||
    !positive(p.amount) ||
    !methods.includes(p.method) ||
    !expenseDay().accounts.some(
      (a) =>
        a.id === p.account &&
        a.kind === (p.method === "Cash" ? "cash" : "bank"),
    )
  )
    throw Error("Check the open date, payment amount and school account.");
  if (
    (p.method !== "Cash" && !p.reference.trim()) ||
    (p.method === "Cheque" &&
      (!/^\d{6}$/.test(p.reference) ||
        !dateSchema.safeParse(p.chequeDate).success))
  )
    throw Error("Enter a valid payment reference and cheque details.");
  if (
    !p.allocations.length ||
    new Set(p.allocations.map((a) => a.invoice)).size !==
      p.allocations.length ||
    p.allocations.reduce((s, a) => s + a.amount, 0) !== p.amount
  )
    throw Error(
      "Allocate the full payment amount once across eligible invoices.",
    );
  for (const a of p.allocations) {
    const i = b.invoices.find((x) => x.id === a.invoice);
    if (
      !i ||
      i.vendor !== p.vendor ||
      i.version !== a.version ||
      !positive(a.amount) ||
      a.amount > invoiceRow(b, i, today()).available
    )
      throw Error(
        "Allocation exceeds the eligible balance or the invoice changed.",
      );
  }
  const direct = expenseSnapshot().rows.find(
    (e) =>
      p.method !== "Cash" &&
      e.account === p.account &&
      norm(e.reference) === norm(p.reference),
  );
  if (direct)
    throw Error(
      "Payment reference already belongs to direct expense " + direct.ref,
    );
  const existing = b.payments.find(
    (x) =>
      p.method !== "Cash" &&
      x.account === p.account &&
      norm(x.reference) === norm(p.reference),
  );
  if (existing) throw new Duplicate(existing.id, true);
  const possible = b.payments.find(
    (x) => x.vendor === p.vendor && x.amount === p.amount && x.date === p.date,
  );
  if (possible && !similar) throw new Duplicate(possible.id, false);
  if (
    p.method !== "Cheque" &&
    p.amount >
      (accountBook(records(years[0])).find((a) => a.id === p.account)
        ?.expected ?? 0)
  )
    throw Error("Insufficient school account balance.");
}
export function recordPayment(p: PaymentInput, key: string, similar = false) {
  const b = authorized(),
    payload = JSON.stringify(p),
    prior = retry(key, payload);
  if (prior) return prior;
  checkPayment(p, similar);
  const payment = {
    branding: brandFor("Vendor payment voucher"),
    ...p,
    id: id("VP"),
    name: b.vendors.find((v) => v.id === p.vendor)!.name,
    operator: employeeSession.operator,
    settlement:
      p.method === "Cheque"
        ? ("Pending Clearance" as const)
        : ("Settled" as const),
    settled: p.method === "Cheque" ? "" : p.date,
  };
  submissions.set(key, { payload, ref: payment.id });
  commit(
    {
      ...b,
      payments: [...b.payments, payment],
      invoices: b.invoices.map((i) =>
        p.allocations.some((a) => a.invoice === i.id)
          ? { ...i, version: i.version + 1 }
          : i,
      ),
    },
    payment.id,
    p.vendor,
    "Supplier payment · " + payment.settlement,
  );
  return payment.id;
}
function makeRequest(
  vendor: string,
  target: string,
  kind: Request["kind"],
  reason: string,
  amount: number,
): Request {
  return {
    id: id("VA"),
    target,
    vendor,
    kind,
    date: today(),
    amount,
    reference: "",
    reason,
    proposal: "",
    notes: "",
    status: "Pending",
  };
}
export function requestChange(
  target: string,
  kind: "Supplier credit note" | "Financial correction",
  amount: number,
  reference: string,
  date: string,
  reason: string,
  proposal: string,
  notes: string,
  bill?: Request["bill"],
) {
  const b = authorized(),
    i = b.invoices.find((i) => i.id === target),
    p = b.payments.find((p) => p.id === target);
  if (
    (!i && !p) ||
    (i && i.state !== "Posted") ||
    !reason.trim() ||
    !dateSchema.safeParse(date).success ||
    date > today() ||
    b.requests.some(
      (r) => r.target === target && r.kind === kind && r.status === "Pending",
    )
  )
    throw Error("Check the reason, date and existing pending requests.");
  if (
    kind === "Supplier credit note" &&
    (!i ||
      !reference.trim() ||
      !positive(amount) ||
      amount > invoiceRow(b, i, today()).available ||
      b.requests.some(
        (r) => r.vendor === i.vendor && norm(r.reference) === norm(reference),
      ))
  )
    throw Error("Check the credit reference and available invoice balance.");
  if (kind === "Financial correction" && (!proposal.trim() || !notes.trim()))
    throw Error("Describe the change and supporting explanation.");
  const r = {
    ...makeRequest((i ?? p)!.vendor, target, kind, reason, amount),
    date,
    reference,
    proposal,
    notes,
    bill,
  };
  commit(
    { ...b, requests: [...b.requests, r] },
    target,
    r.vendor,
    kind + " requested",
  );
  return r;
}
