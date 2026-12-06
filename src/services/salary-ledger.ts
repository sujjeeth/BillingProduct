import { queue } from "@/features/management/store";
import { checkMethod, brandFor } from "@/config/settings";
import { z } from "zod";
import {
  allowed,
  employeeById,
  employeeList,
  employeeSession,
  commitPayroll,
  salaryPayments,
} from "./employees";
import { accountBook, financialDay } from "./collections";
import { records } from "./workspace";
import { years, monthEnd, money } from "@/lib/finance";
import { ApiError } from "@/lib/api";
import {
  paise,
  type Employee,
  type SalaryRecord,
} from "@/features/employees/model";
import {
  salaryRow,
  monthRows,
  amounts,
  adjustmentTypes,
  type Row,
  type Adjustment,
  type Slip,
  type Correction,
} from "@/features/salary/model";

const ref = (prefix: string) =>
  prefix + "-" + crypto.randomUUID().slice(0, 12).toUpperCase();
function access(grant: "salary" | "bank" | "export" = "salary") {
  if (!allowed("read") || !allowed("salary") || !allowed(grant))
    throw new ApiError(403, "Salary access is restricted for this school.");
}
export const postingDay = () => financialDay(years[0]);
export function listMonth(m: string) {
  access();
  return monthRows(employeeList(), m);
}
export function getRow(id: string, m: string) {
  access();
  const r = salaryRow(employeeById(id), m);
  if (!r.period.included && !r.slip)
    throw Error("Employee has no salary record for this period.");
  return r;
}
function replaceSlip(e: Employee, s: Slip) {
  return [...(e.monthlySalaries ?? []).filter((v) => v.month !== s.month), s];
}
export function generationPlan(rows: Row[]) {
  return {
    existing: rows.filter((r) => r.slip),
    review: rows.filter((r) => !r.slip && r.period.review),
    missing: rows.filter(
      (r) => !r.slip && !r.period.review && r.period.missing,
    ),
    ready: rows.filter(
      (r) =>
        !r.slip && !r.period.review && !r.period.missing && r.period.config,
    ),
  };
}
export function generateMonth(
  m: string,
  ids: string[],
  expected?: Record<string, number>,
) {
  access();
  const all = listMonth(m),
    chosen = all.filter((r) => ids.includes(r.id));
  if (chosen.length !== new Set(ids).size)
    throw Error("Employee eligibility changed. Review the scope again.");
  const plan = generationPlan(chosen);
  const changes = plan.ready.map((r) => {
    if (expected && r.e.version !== expected[r.id])
      throw Error("Salary configuration changed. Review generation again.");
    const s: Slip = {
      id: ref("SAL"),
      employee: r.id,
      month: m,
      name: r.name,
      designation: r.designation,
      department: r.department,
      category: r.category,
      config: structuredClone(r.period.config!),
      state: "Draft",
      adjustments: [],
      version: 1,
      created: new Date().toISOString(),
      corrections: [],
    };
    return {
      previous: r.e,
      patch: { monthlySalaries: replaceSlip(r.e, s) },
      ref: s.id,
      label: "Monthly salary draft generated",
    };
  });
  commitPayroll(changes, "salary");
  return {
    generated: changes.length,
    existing: plan.existing.length,
    missing: plan.missing.length,
    review: plan.review.length,
  };
}
export type Target = { id: string; version: number };
function currentDraft(t: Target, m: string) {
  const r = getRow(t.id, m);
  if (!r.slip || r.state !== "Draft" || r.e.version !== t.version)
    throw Error("Salary data changed. Reopen the draft to review again.");
  if (
    !r.period.included ||
    r.period.review ||
    r.period.missing ||
    !r.period.config
  )
    throw Error("Employment or salary changes require period review.");
  return { ...r, slip: r.slip };
}
export type ChangeInput = Pick<
  Adjustment,
  "name" | "type" | "reason" | "amount" | "reference"
>;
function checkedChanges(lines: ChangeInput[], s: Slip) {
  if (lines.length > 100) throw Error("Too many adjustments.");
  const now = new Date().toISOString();
  const items = lines.map((a, i) => {
    if (
      !adjustmentTypes.includes(a.type) ||
      !a.reason.trim() ||
      !a.name.trim() ||
      !Number.isSafeInteger(a.amount) ||
      a.amount <= 0 ||
      a.amount > 99999999999
    )
      throw Error(
        "Enter a description, reason and positive amount for each adjustment.",
      );
    const old = s.adjustments[i];
    return old &&
      (["type", "name", "reason", "amount", "reference"] as const).every(
        (k) => old[k] === a[k],
      )
      ? old
      : {
          type: a.type,
          name: a.name.trim(),
          amount: a.amount,
          reason: a.reason.trim(),
          reference: a.reference.trim(),
          operator: employeeSession.operator,
          at: now,
          month: s.month,
        };
  });
  if (amounts({ ...s, adjustments: items }).net < 0)
    throw Error("Deductions exceed gross earnings.");
  return items;
}
export function saveDraft(m: string, t: Target, lines: ChangeInput[]) {
  access();
  const r = currentDraft(t, m),
    s = {
      ...r.slip,
      config: structuredClone(r.period.config!),
      version: r.slip.version + 1,
    };
  s.adjustments = checkedChanges(lines, s);
  commitPayroll(
    [
      {
        previous: r.e,
        patch: { monthlySalaries: replaceSlip(r.e, s) },
        label: "Salary draft reviewed",
        ref: s.id,
      },
    ],
    "salary",
  );
}
export function finalize(m: string, targets: Target[]) {
  if (!postingDay().open) throw Error("Financial day locked.");
  access();
  if (!targets.length) throw Error("Select at least one draft.");
  const updates = targets.map((t) => {
    const r = currentDraft(t, m);
    if (r.slip.config.id !== r.period.config!.id)
      throw Error(
        "The effective configuration changed. Review and save the draft first.",
      );
    checkedChanges(r.slip.adjustments, r.slip);
    const a = amounts(r.slip);
    const s: Slip = {
      ...r.slip,
      branding: brandFor("Salary statement"),
      state: "Finalized",
      version: r.slip.version + 1,
      finalized: new Date().toISOString(),
      postingDate: postingDay().date,
      journal: [
        { account: "Salary expense", debit: a.gross, credit: 0 },
        {
          account: "Recurring and authorized deductions payable",
          debit: 0,
          credit: a.deductions,
        },
        { account: "Salary payable", debit: 0, credit: a.net },
      ].filter((j) => j.debit || j.credit),
    };
    return {
      previous: r.e,
      patch: {
        monthlySalaries: replaceSlip(r.e, s),
        finalizedThrough: [monthEnd(m), r.e.finalizedThrough ?? ""]
          .sort()
          .at(-1),
      },
      label: "Monthly salary finalized",
      ref: s.id,
    };
  });
  commitPayroll(updates, "salary");
}
export const paymentFields = z.object({
  date: z.string().min(1),
  method: z.enum(["Cash", "Bank Transfer"]),
  account: z.string().min(1),
  notes: z.string().trim().max(500),
});
export type PaymentFields = z.infer<typeof paymentFields>;
export type Allocation = Target & { amount: number; transaction: string };
export type PaymentRequest = PaymentFields & {
  month: string;
  key: string;
  items: Allocation[];
};
export function findSubmission(key: string) {
  access("bank");
  return salaryPayments().filter((p) => p.key === key);
}
function prepare(p: PaymentRequest) {
  checkMethod(p.method);
  access("bank");
  paymentFields.parse(p);
  const day = postingDay();
  if (!day.open || p.date !== day.date)
    throw Error(
      "The financial day is closed. Use the authorized open date " +
        day.date +
        ".",
    );
  if (p.month > p.date.slice(0, 7))
    throw Error(
      "Future salary periods cannot be settled as ordinary salary payments.",
    );
  const account = day.accounts.find(
    (a) =>
      a.id === p.account && a.kind === (p.method === "Cash" ? "cash" : "bank"),
  );
  if (!account)
    throw Error("Choose a school paying account matching the method.");
  if (
    !p.key ||
    !p.items.length ||
    new Set(p.items.map((v) => v.id)).size !== p.items.length
  )
    throw Error("Select each eligible employee once.");
  const seen = new Set(
    salaryPayments()
      .filter((v) => v.accountId === p.account && v.transaction)
      .map((v) => v.transaction!.trim().toUpperCase()),
  );
  const rows = p.items.map((i) => {
    const r = getRow(i.id, p.month);
    if (
      r.e.version !== i.version ||
      r.state !== "Finalized" ||
      r.balance === null ||
      r.balance <= 0
    )
      throw Error(
        r.name + " · Balance changed or salary is ineligible. Review again.",
      );
    if (
      !Number.isSafeInteger(i.amount) ||
      i.amount <= 0 ||
      i.amount > r.balance
    )
      throw Error(
        r.name + " · Enter an amount within the outstanding balance.",
      );
    const tx = i.transaction.trim().toUpperCase();
    if (p.method === "Bank Transfer") {
      if (!tx || seen.has(tx))
        throw Error(
          r.name +
            " · Enter a unique transaction reference for this bank payment.",
        );
      seen.add(tx);
    }
    return { r, i, account };
  });
  const total = rows.reduce((n, x) => n + x.i.amount, 0);
  const funds = accountBook(records(years[0])).find(
    (a) => a.id === p.account,
  )!.expected;
  if (total > funds)
    throw Error(
      "The selected school account has insufficient book balance (" +
        money(funds) +
        ").",
    );
  return rows;
}
export function reviewPayment(p: PaymentRequest) {
  prepare(p);
}
function paymentPayload(p: PaymentRequest) {
  return JSON.stringify([
    p.month,
    p.date,
    p.method,
    p.account,
    p.notes.trim(),
    p.items.map((i) => [i.id, i.amount, i.transaction.trim(), i.version]),
  ]);
}
export function recoverPayment(p: PaymentRequest) {
  const existing = findSubmission(p.key);
  if (existing.some((x) => x.payload !== paymentPayload(p)))
    throw Error("This submission key belongs to a different payment.");
  return existing;
}
export function recordPayments(p: PaymentRequest) {
  const existing = recoverPayment(p);
  if (existing.length) return existing;
  const payload = paymentPayload(p);
  const updates = prepare(p).map(({ r, i, account }) => {
    const pay: SalaryRecord = {
      branding: brandFor("Salary acknowledgement"),
      ref: ref("SP"),
      employeeName: r.name,
      month: p.month,
      date: p.date,
      amount: i.amount,
      method: p.method,
      accountId: account.id,
      accountName: account.name,
      transaction: p.method === "Cash" ? "" : i.transaction.trim(),
      notes: p.notes.trim(),
      operator: employeeSession.operator,
      status: "Paid",
      finalizedThrough: monthEnd(p.month),
      key: p.key,
      payload,
      journal: [
        { account: "Salary payable", debit: i.amount, credit: 0 },
        { account: account.id, debit: 0, credit: i.amount },
      ],
    };
    return {
      previous: r.e,
      patch: { payments: [...r.e.payments, pay] },
      label: "Salary payment recorded",
      ref: pay.ref,
    };
  });
  commitPayroll(updates, "bank");
  return findSubmission(p.key);
}
export async function submitPayment(p: PaymentRequest) {
  // The mock resolves only after the same atomic posting used by batch submissions.
  await new Promise((resolve) => setTimeout(resolve, 100));
  return recordPayments(p);
}
export function requestCorrection(
  m: string,
  t: Target,
  payment: string,
  amount: number,
  reason: string,
  explanation: string,
) {
  access("bank");
  const r = getRow(t.id, m),
    p = r.payments.find((v) => v.ref === payment),
    s = r.slip;
  if (!s || !p || r.e.version !== t.version)
    throw Error("Payment details changed. Open the payment again.");
  if (
    s.corrections.some((c) => c.payment === payment && c.status === "Pending")
  )
    throw Error("A correction request is already pending.");
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > p.amount ||
    !reason.trim() ||
    !explanation.trim()
  )
    throw Error(
      "Enter a valid proposed reduction, reason and supporting explanation.",
    );
  const c: Correction = {
    id: ref("SC"),
    payment,
    amount,
    reason: reason.trim(),
    explanation: explanation.trim(),
    operator: employeeSession.operator,
    date: postingDay().date,
    status: "Pending",
  };
  commitPayroll(
    [
      {
        previous: r.e,
        patch: {
          monthlySalaries: replaceSlip(r.e, {
            ...s,
            corrections: [...s.corrections, c],
            version: s.version + 1,
          }),
        },
        ref: c.id,
        label: "Salary payment correction requested",
      },
    ],
    "bank",
  );
  queue(
    "Financial approval request",
    c.id,
    "Independent review requested",
    "Salary correction · " + c.id,
  );
  return c;
}
export function pendingCorrections(staff: Employee[]) {
  return staff.flatMap((e) =>
    (e.monthlySalaries ?? []).flatMap((s) =>
      s.corrections
        .filter((c) => c.status === "Pending")
        .map((c) => ({ ...c, employee: e.id, name: s.name, month: s.month })),
    ),
  );
}
export function exportMonth(m: string, ids: string[]) {
  access("export");
  const rows = listMonth(m).filter((r) => ids.includes(r.id));
  return {
    title: "Monthly Salary Register",
    columns: [
      "Employee ID",
      "Employee name",
      "Designation",
      "Salary month",
      "Gross (INR)",
      "Deductions (INR)",
      "Net (INR)",
      "Paid (INR)",
      "Balance (INR)",
      "Record status",
      "Payment status",
      "Setup status",
    ],
    rows: rows.map((r) => [
      r.id,
      r.name,
      r.designation,
      m,
      ...[r.gross, r.deductions, r.net, r.paid, r.balance].map((v) =>
        v === null ? "" : v / 100,
      ),
      r.state,
      r.payment,
      r.setup,
    ]),
  };
}
export { paise };
