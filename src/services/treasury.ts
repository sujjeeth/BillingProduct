import { checkMethod, configuredYears } from "@/config/settings";
import {
  requireOpen,
  treasurySnapshot,
  commit,
  leg,
  newId,
  day,
  type Movement,
  type Account,
  type Observation,
  type Request,
} from "./treasury-store";
import { expenseSnapshot } from "./expense-store";
import { vendorSnapshot } from "./vendor-store";
import { salaryPayments, employeeSnapshot } from "./employees";
import { records } from "./workspace";
import { accounts, otherIncome } from "@/mocks/workspace";
import { paise, dateSchema } from "@/features/employees/model";
import type { Bill } from "@/features/expenses/model";
const check = (ok: unknown, msg: string) => {
  if (!ok) throw Error(msg);
};
export function history(): Movement[] {
  const list: Movement[] = [];
  const add = (
    m: Pick<
      Movement,
      "id" | "date" | "account" | "amount" | "description" | "source" | "href"
    > &
      Partial<Movement>,
  ) =>
    list.push({
      reference: m.id,
      time: "",
      method: "",
      operator: "Opening register",
      type: "External Outflow",
      status: "Settled",
      ...m,
    });
  for (const s of configuredYears().flatMap((year) => records(year)))
    for (const p of s.payments) {
      const r = p.posting?.receipt ?? p.importedReceipt,
        account =
          p.posting?.accountId ??
          accounts.find((a) => a.name === r?.account)?.id;
      if (!account || !r) continue;
      const href =
        "/receipts?ref=" + encodeURIComponent(p.ref) + "&student=" + s.id;
      add({
        id: p.ref,
        date: p.date,
        operator: r.accountant,
        time: p.recordedAt?.slice(11, 16) || "",
        account,
        amount: p.amount,
        type: "External Inflow",
        source: "Fee Collection",
        description: "Fees · " + s.name,
        reference: r.reference || p.ref,
        method: r.method,
        status:
          r.status === "Awaiting clearance" ? "Awaiting clearance" : "Settled",
        included: !p.posting,
        href,
      });
      for (const c of p.corrections ?? [])
        add({
          id: c.ref,
          date: c.date,
          account,
          amount: c.amount,
          type: "Authorized Correction",
          description: c.reason,
          source: c.type,
          href,
          included: !p.posting,
          operator: c.approvedBy,
        });
    }
  for (const e of expenseSnapshot().rows)
    for (const m of e.movements)
      add({
        id: e.ref,
        date: m.date,
        account: m.account,
        amount: m.amount,
        description: e.description,
        source: "Operating Expense",
        reference: e.reference || e.ref,
        method: e.method,
        operator: e.operator,
        bill: e.bill,
        href: "/expenditure?ref=" + e.ref,
        included: m.opening,
      });
  for (const p of vendorSnapshot().payments)
    add({
      id: p.id,
      date: p.settled || p.date,
      account: p.account,
      amount: p.amount,
      description: p.name,
      source: "Vendor Payment",
      method: p.method,
      reference: p.reference,
      operator: p.operator,
      status: p.settlement,
      href: "/vendors?payment=" + p.id,
      included: p.opening,
    });
  for (const p of salaryPayments(employeeSnapshot()))
    if (p.accountId)
      add({
        id: p.ref,
        date: p.date,
        account: p.accountId,
        amount: p.amount,
        description: p.employeeName,
        source: "Salary Payment",
        method: p.method,
        status: p.status === "Paid" ? "Settled" : p.status,
        reference: p.transaction || p.ref,
        href: "/salary-ledger?employee=" + p.employeeId + "&month=" + p.month,
      });
  otherIncome.forEach((p, i) =>
    add({
      ...p,
      id: "INC-OPEN-" + (i + 1),
      source: "Other Income",
      account: "federal",
      type: "External Inflow",
      href: "",
      included: true,
      method: "Bank transfer",
    }),
  );
  return [...list, ...treasurySnapshot().movements].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.time || "").localeCompare(b.time || ""),
  );
}
export function position(a: Account, date: string, rows: Movement[]) {
  const initial =
    a.amount - rows.reduce((s, m) => s + (m.included ? leg(m, a.id) : 0), 0);
  let running = initial;
  const lines = rows
    .filter(
      (m) => m.date <= date && (m.account === a.id || m.destination === a.id),
    )
    .map((m) => ({
      m,
      delta: leg(m, a.id),
      running: (running += leg(m, a.id)),
    }));
  const daily = lines.filter((l) => l.m.date === date);
  const opening = running - daily.reduce((n, l) => n + l.delta, 0);
  const version = lines
    .filter((l) => l.delta && !l.m.included)
    .map((l) => l.m.id + "/" + l.delta)
    .join("|");
  return { running, opening, initial, lines, daily, version };
}
export function eligible(id: string, date = day) {
  requireOpen();
  check(date === day, "This financial day is read-only.");
  const a = treasurySnapshot().accounts.find(
    (a) => a.id === id && a.active && a.configured,
  );
  if (!a)
    throw Error("Choose an active account with an approved opening balance.");
  return a;
}
export function transferMethod(from?: string, to?: string) {
  return from === "cash"
    ? to === "cash"
      ? "Cash handover"
      : "Cash deposit"
    : to === "cash"
      ? "Bank withdrawal"
      : "Bank transfer";
}
export type FormDataMap = Record<string, string>;
export function preview(f: FormDataMap, transfer: boolean) {
  if (!transfer) checkMethod(f.method);
  const s = treasurySnapshot(),
    a = eligible(f.account, f.date),
    b = transfer ? eligible(f.destination, f.date) : undefined,
    amount = paise(f.amount),
    rows = history(),
    source = position(a, day, rows);
  check(
    !b || b.id !== a.id,
    "Source and destination accounts must be different.",
  );
  if (transfer)
    check(
      ["Settled", "Awaiting settlement"].includes(f.status),
      "Choose a valid settlement state.",
    );
  else
    check(
      (a.kind === "cash") === (f.method === "Cash"),
      "Choose a receiving account matching the payment method.",
    );
  check(amount > 0, "Enter an amount greater than zero.");
  check(
    !b || source.running >= amount,
    "Insufficient eligible account balance.",
  );
  check(f.reference?.trim(), "Enter a transaction reference.");
  check(
    !rows.some(
      (m) => m.reference.toLowerCase() === f.reference.trim().toLowerCase(),
    ),
    "This transaction reference already exists.",
  );
  if (!transfer)
    check(
      f.payer?.trim() && f.description?.trim(),
      "Enter the payer and income description.",
    );
  const dest = b ? position(b, day, rows) : undefined;
  return {
    a,
    b,
    amount,
    source: source.running,
    destination: dest?.running,
    version: JSON.stringify([
      source.version,
      dest?.version,
      s.movements.length,
    ]),
  };
}
export function post(
  f: FormDataMap,
  transfer: boolean,
  version: string,
  bill?: Bill,
) {
  const p = preview(f, transfer);
  check(p.version === version, "Financial data has changed. Review again.");
  const m: Movement = {
    id: newId(transfer ? "TRF" : "INC"),
    time: stamp().slice(11),
    date: day,
    description: transfer
      ? p.a.name + " → " + p.b!.name
      : f.category + " · " + f.payer + " · " + f.description,
    reference: f.reference.trim(),
    amount: p.amount,
    account: p.a.id,
    destination: p.b?.id,
    type: transfer ? "Internal Transfer" : "External Inflow",
    source: transfer ? "Internal Transfer" : "Other Income",
    method: p.b ? transferMethod(p.a.kind, p.b.kind) : f.method,
    status: transfer ? f.status : "Settled",
    operator: "Arun S",
    href: "",
    notes: f.notes,
    bill,
  };
  commit(
    { movements: [...treasurySnapshot().movements, m] },
    "Recorded " + m.source,
    m.id,
  );
  return m;
}
const sessionStart = Date.now();
export function stamp() {
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(
    new Date(
      Math.min(
        Date.parse(day + "T23:59:00+05:30"),
        Date.parse(day + "T10:00:00+05:30") + Date.now() - sessionStart,
      ),
    ),
  );
  return day + "T" + clock;
}
export function verify(entries: Omit<Observation, "id">[]) {
  check(entries.length, "Select an account.");
  const rows = history();
  for (const e of entries) {
    const p = position(eligible(e.account), day, rows);
    check(
      p.version === e.version && p.running === e.expected,
      "Financial data has changed. Refresh the cutoff and review again.",
    );
    check(
      e.at.startsWith(day + "T") && e.at <= stamp(),
      "Use an observation at the current financial cutoff.",
    );
    check(
      Number.isSafeInteger(e.actual) && e.actual >= 0,
      "Enter an observed balance.",
    );
    check(
      e.actual === e.expected || e.reason.trim(),
      "Explain each balance difference.",
    );
  }
  commit(
    {
      checks: [
        ...treasurySnapshot().checks,
        ...entries.map((e) => ({ ...e, id: newId("VER") })),
      ],
    },
    "Balance verification",
    entries.map((e) => e.account).join(", "),
  );
}
export function approval(input: Omit<Request, "id">) {
  if (input.kind !== "Daily opening") requireOpen();
  const s = treasurySnapshot();
  check(
    input.reason.trim() && input.reference.trim() && input.proposal.trim(),
    "Provide a reason, proposed change and supporting reference.",
  );
  check(
    !s.requests.some(
      (r) =>
        r.kind === input.kind &&
        r.target === input.target &&
        r.account === input.account,
    ),
    "A request is already pending for this record.",
  );
  commit(
    {
      requests: [
        ...s.requests,
        { ...input, created: new Date().toISOString(), id: newId("AP") },
      ],
    },
    "Requested " + input.kind,
    input.target,
    input.date,
  );
}
export function saveAccount(f: FormDataMap, id?: string) {
  requireOpen();
  const s = treasurySnapshot(),
    old = s.accounts.find((a) => a.id === id);
  check(f.name.trim(), "Enter an account name.");
  check(
    !s.accounts.some(
      (a) =>
        a.id !== id && a.name.toLowerCase() === f.name.trim().toLowerCase(),
    ),
    "This account name already exists.",
  );
  if (f.kind === "bank")
    check(
      f.bank.trim() && f.holder.trim() && /^\d{4}$/.test(f.last4),
      "Enter the bank, account holder and last four digits.",
    );
  const a: Account = {
    id: id || newId("ACC"),
    amount: 0,
    active: true,
    configured: false,
    created: day,
    ...old,
    name: f.name.trim(),
    kind: f.kind === "bank" ? "bank" : "cash",
    type:
      f.kind === "bank"
        ? f.accountType + " · " + f.last4
        : f.internal || "Physical cash",
    bank: f.bank || "",
    holder: f.holder || "",
    branch: f.branch || "",
    description: f.description || "",
  };
  commit(
    {
      accounts: old
        ? s.accounts.map((x) => (x.id === id ? a : x))
        : [...s.accounts, a],
    },
    "Saved account details",
    a.id,
  );
}
export function changeActive(a: Account, reason: string, requestOnly = false) {
  requireOpen();
  const s = treasurySnapshot(),
    p = position(a, day, history()),
    v = s.checks.filter((x) => x.account === a.id).at(-1);
  check(reason.trim(), "Enter a reason.");
  if (a.active)
    check(
      !p.running &&
        !p.lines.some((l) => l.m.status !== "Settled") &&
        (!v || v.actual === v.expected) &&
        !s.requests.some((r) => r.account === a.id),
      "Resolve the remaining balance, pending operations and discrepancies first.",
    );
  if (a.active && requestOnly) {
    approval({
      date: day,
      kind: "Account deactivation",
      account: a.id,
      target: a.id,
      reason,
      proposal: "Deactivate " + a.name,
      reference: a.id,
    });
    return;
  }
  commit(
    {
      accounts: s.accounts.map((x) =>
        x.id === a.id ? { ...x, active: !a.active } : x,
      ),
    },
    (a.active ? "Deactivated" : "Reactivated") + " · " + reason,
    a.id,
  );
}
export function validDate(s: string) {
  return dateSchema.safeParse(s).success;
}
