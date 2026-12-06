import { treasurySnapshot, commit, day } from "@/services/treasury-store";
import { history, position } from "@/services/treasury";
import { approvedFeeDecision, feeRequest } from "@/services/ledger";
import { records } from "@/services/workspace";
import { financialVersion } from "@/features/collections/model";
import { expenseSnapshot, changeExpenses } from "@/services/expense-store";
import { vendorSnapshot, publish } from "@/services/vendor-store";
import { employeeSnapshot, commitPayroll } from "@/services/employees";
import { money } from "@/lib/finance";
import { snapshot } from "./store";
type Outcome = "Approved" | "Rejected" | "Expired" | "Cancelled";
export function sourceRequest(ref: string) {
  const notified = snapshot().events.findLast(
      (e) => e.ref === ref && e.kind === "Financial approval request",
    ),
    created = notified?.at || "",
    base = {
      by: "Arun S",
      created,
      expires: created
        ? Date.parse(created) + 7 * 86400000
        : Number.MAX_SAFE_INTEGER,
      application: "Not Applied",
      source: "financial" as const,
    };
  const f = feeRequest(ref);
  if (f) {
    const student = records(f.year).find((s) => s.id === f.studentId),
      p = student?.payments.find((p) => p.ref === f.ref);
    return {
      ...base,
      id: ref,
      kind: f.type,
      record: f.ref,
      original: p ? money(p.amount) : "Unavailable",
      proposal: money(f.amount) + " · " + f.policy,
      reason: f.reason + " " + f.notes,
      date: f.date,
      status: f.status === "Pending approval" ? "Pending" : f.status,
      version: JSON.stringify([f, student && financialVersion(student)]),
      update: (s: Outcome) => approvedFeeDecision(f, s),
    };
  }
  const treasury = treasurySnapshot();
  const t = treasury.requests.find(
    (x) =>
      x.id === ref &&
      !["Closing approval", "Reopening approval", "Daily opening"].includes(
        x.kind,
      ),
  );
  if (t) {
    const account = treasury.accounts.find((x) => x.id === t.account);
    const movements = history();
    const original = movements.find(
      (x) => x.id === t.target || x.reference === t.target,
    );
    const balance = account
      ? position(account, day, movements).running
      : undefined;
    return {
      ...base,
      id: ref,
      kind: t.kind,
      record: t.target,
      original: original
        ? original.description + " · " + money(original.amount)
        : account
          ? account.name + " · " + money(balance ?? 0)
          : "Existing account record",
      proposal: t.proposal,
      reason: [t.reason, t.reference, t.bill?.name].filter(Boolean).join(" · "),
      date: t.date,
      status: "Pending",
      version: JSON.stringify([t, account, original, balance]),
      update: (s: Outcome) =>
        commit(
          { requests: treasurySnapshot().requests.filter((x) => x.id !== ref) },
          t.kind + " " + s,
          ref,
          t.date,
        ),
    };
  }
  const b = vendorSnapshot(),
    v = b.requests.find((x) => x.id === ref);
  if (v) {
    const original =
      b.payments.find((x) => x.id === v.target) ||
      b.invoices.find((x) => x.id === v.target);
    return {
      ...base,
      id: ref,
      kind: v.kind,
      record: v.target,
      original: original
        ? money("amount" in original ? original.amount : original.total)
        : "Unavailable",
      proposal: v.proposal || money(v.amount),
      reason: [v.reason, v.notes, v.reference].filter(Boolean).join(" · "),
      date: v.date,
      status: v.status,
      version: JSON.stringify([v, original]),
      update: (s: Outcome) =>
        publish({
          ...b,
          requests: b.requests.map((x) => (x === v ? { ...x, status: s } : x)),
        }),
    };
  }
  const expenses = expenseSnapshot();
  for (const e of expenses.rows) {
    const a = e.approvals.find((x) => x.id === ref);
    if (a)
      return {
        ...base,
        id: ref,
        kind: a.kind,
        record: e.ref,
        original: e.amount === null ? "Unavailable" : money(e.amount),
        proposal: a.proposal,
        reason: [a.reason, a.explanation, a.evidence?.name]
          .filter(Boolean)
          .join(" · "),
        date: a.date,
        status: a.status,
        version: JSON.stringify([a, e.version]),
        update: (s: Outcome) =>
          changeExpenses({
            ...expenses,
            rows: expenses.rows.map((x) =>
              x === e
                ? {
                    ...e,
                    version: e.version + 1,
                    approval:
                      a.kind === "Expense authorization" ? s : e.approval,
                    approvals: e.approvals.map((x) =>
                      x === a ? { ...x, status: s } : x,
                    ),
                  }
                : x,
            ),
          }),
      };
  }
  for (const e of employeeSnapshot())
    for (const slip of e.monthlySalaries || []) {
      const c = slip.corrections.find((x) => x.id === ref);
      if (c) {
        const pay = e.payments.find((x) => x.ref === c.payment);
        return {
          ...base,
          id: ref,
          kind: "Salary payment correction",
          record: c.payment,
          original: pay ? money(pay.amount) : "Unavailable",
          proposal: "Proposed reduction · " + money(c.amount),
          reason: c.reason + " · " + c.explanation,
          date: c.date,
          status: c.status,
          version: JSON.stringify([c, e.version, slip.version]),
          update: (s: Outcome) =>
            commitPayroll(
              [
                {
                  previous: e,
                  patch: {
                    monthlySalaries: e.monthlySalaries!.map((x) =>
                      x === slip
                        ? {
                            ...x,
                            version: x.version + 1,
                            corrections: x.corrections.map((x) =>
                              x === c ? { ...x, status: s } : x,
                            ),
                          }
                        : x,
                    ),
                  },
                  label: "Correction " + s,
                  ref,
                },
              ],
              "bank",
            ),
        };
      }
    }
  return null;
}
