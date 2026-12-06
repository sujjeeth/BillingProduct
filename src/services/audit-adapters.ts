import { appendAudit, appendStaffAudit } from "./audit-store";
import {
  approvalLabel,
  change,
  financialChange,
  outcomeOf,
  type Input,
} from "@/features/audit/model";
import type { Expense } from "@/features/expenses/model";
import type { Employee } from "@/features/employees/model";
import type { Auth } from "@/features/closing/model";
import {
  caps,
  type Directory,
  type AccessEvent,
} from "@/features/access/model";
import type { Student, Payment, DeliveryEvent } from "@/lib/finance";
export function notificationAudit(
  ref: string,
  year: string,
  financialDate: string,
  event: DeliveryEvent,
  historical = false,
) {
  const provider = ["Sent", "Delivered", "Read", "Failed"].includes(
    event.status,
  );
  appendAudit(
    {
      module: "whatsapp-logs",
      type: "NOTIFICATION",
      category: "Financial",
      entity: "Receipt",
      ref,
      financialDate,
      occurredAt: historical ? event.at : undefined,
      actor: provider
        ? "Messaging provider"
        : event.requestedBy || "Notification service",
      actorType: provider ? "System" : undefined,
      initiator: event.requestedBy,
      title: "Receipt notification · " + event.status,
      outcome: event.status,
      reason: event.category,
      correlation: "receipt/" + year + "/" + ref,
    },
    "delivery/" +
      year +
      "/" +
      ref +
      "/" +
      (event.eventId || [event.at, event.attempt, event.status].join("/")),
  );
}
export function paymentAudit(s: Student, p: Payment, historical = false) {
  const receipt = p.posting?.receipt || p.importedReceipt,
    common = {
      entity: "Receipt",
      ref: p.ref,
      financialDate: p.date,
      correlation: "receipt/" + s.year + "/" + p.ref,
      href:
        "/receipts?student=" +
        encodeURIComponent(s.id) +
        "&ref=" +
        encodeURIComponent(p.ref),
    };
  const write = historical ? appendAudit : appendStaffAudit;
  write(
    {
      ...common,
      module: "collect-fees",
      type: "FEE_PAYMENT_CREATED",
      category: "Financial",
      occurredAt: historical ? p.recordedAt || p.date : undefined,
      actor: receipt?.accountant,
      amount: p.amount,
      method: receipt?.method,
      account: receipt?.account,
      outcome: receipt?.status || "Recorded",
    },
    "payment/" + s.year + "/" + p.ref,
  );
  for (const d of p.deliveryHistory || [])
    notificationAudit(p.ref, s.year, p.date, d, historical);
  for (const c of p.corrections || [])
    appendAudit(
      {
        ...common,
        module: "fee-ledger",
        type: c.type === "Refund" ? "REFUND" : "REVERSAL",
        category: "Financial",
        occurredAt: c.date,
        financialDate: c.date,
        amount: c.amount,
        reason: c.reason,
        authorizedBy: c.approvedBy,
        initiator: c.requestedBy,
        outcome: "Posted",
        relatedRef: c.ref,
      },
      "correction/" + s.year + "/" + c.ref,
    );
}
export function expenseAudit(e: Expense, old?: Expense, historical = false) {
  for (const [i, a] of e.events.entries()) {
    if (i < (old?.events.length || 0)) continue;
    const approval = approvalLabel(a.label),
      r = approval ? e.approvals.at(-1) : undefined;
    const write = historical ? appendAudit : appendStaffAudit;
    write(
      {
        module: "expenditure",
        type: "EXPENSE_ACTIVITY",
        category: approval ? "Approvals" : "Financial",
        entity: "Expense voucher",
        ref: e.ref,
        title: a.label,
        actor: a.by,
        occurredAt: historical ? a.date : undefined,
        financialDate: e.date,
        amount: e.amount ?? undefined,
        method: e.method,
        href: "/expenditure?ref=" + encodeURIComponent(e.ref),
        approval: r?.id,
        reason: r?.reason,
        changes: historical
          ? []
          : [
              change("Category", old?.categoryName ?? null, e.categoryName),
              financialChange("Amount", old?.amount, e.amount),
              change("Record status", old?.state ?? null, e.state),
            ],
      },
      "expense/" + e.ref + "/" + i,
    );
  }
}
export function employeeAudit(e: Employee, old?: Employee) {
  const added = e.activity.slice(
    0,
    e.activity.length - (old?.activity.length || 0),
  );
  for (const a of added) {
    const salary = /salary|payroll/i.test(a.label),
      after = e.salaries.find((x) => x.id === a.ref),
      before = after
        ? old?.salaries.filter((x) => x.effective <= after.effective).at(-1)
        : undefined,
      salaryChanged = !!after;
    const components = (["earnings", "deductions"] as const).flatMap((k) => {
      const l = before?.[k] || [],
        r = after?.[k] || [];
      return [...new Set([...l, ...r].map((c) => c.name))].map((name) =>
        financialChange(
          name,
          l.find((x) => x.name === name)?.amount,
          r.find((x) => x.name === name)?.amount,
        ),
      );
    });
    const p = e.payments.find((x) => x.ref === a.ref);
    appendStaffAudit(
      {
        module: salary ? "salary-ledger" : "employees",
        type: salaryChanged
          ? "SALARY_CONFIG_UPDATED"
          : salary
            ? "SALARY_ACTIVITY"
            : "EMPLOYEE_ACTIVITY",
        category: approvalLabel(a.label)
          ? "Approvals"
          : salary
            ? "Financial"
            : "Configuration",
        title: a.label,
        entity: salary ? "Salary record" : "Employee",
        ref: a.ref,
        correlation: "employee/" + e.id,
        actor: a.operator,
        occurredAt: a.at,
        financialDate: p?.date,
        amount: p?.amount,
        method: p?.method,
        changes: salaryChanged ? components : [],
        reason: after?.reason,
        href: "/employees?employee=" + encodeURIComponent(e.id),
        sensitive: true,
      },
      "employee/" + e.id + "/" + e.version + "/" + a.ref + "/" + a.label,
    );
  }
}
export function accessAudit(a: AccessEvent, next: Directory, old?: Directory) {
  if (a.target.startsWith("settings/")) return;
  const req = next.requests.find((x) => x.id === a.ref),
    after = next.members.find((x) => x.id === a.target),
    before = old?.members.find((x) => x.id === a.target),
    operator = old?.members.find((x) => x.name === a.operator);
  if(req?.workflow){
    appendStaffAudit({module:"staff-access",category:"Approvals",type:"ACCESS_ACTIVITY",
      entity:req.kind,ref:req.id,approval:req.id,correlation:req.id,actor:a.operator,
      occurredAt:a.at,title:req.kind+" · "+a.label.split(" · ")[0]});
    return;
  }
  const common: Input = {
    module: "staff-access",
    category: req && approvalLabel(a.label) ? "Approvals" : "Security",
    type: "ACCESS_ACTIVITY",
    entity: "School membership",
    ref: a.target,
    correlation: "staff/" + a.target,
    actor: a.operator,
    role: operator?.role,
    actorType: operator?.role === "Correspondent" ? "Correspondent" : undefined,
    occurredAt: a.at,
    title: a.label.split(" · ")[0],
    approval: req?.id,
    reason: req?.reason,
    initiator: req
      ? next.members.find((m) => m.id === req.by)?.name
      : undefined,
    href: "/staff-access?member=" + encodeURIComponent(a.target),
    changes:
      req?.kind === "Role change" &&
      req.status === "Pending" &&
      before &&
      req.role
        ? [change("Proposed role", before.role, req.role)]
        : before && after && !req
          ? [
              change("Membership", before.status, after.status),
              change("MFA enrollment", before.mfa, after.mfa),
            ]
          : [],
  };
  const key = ["access", a.at, a.ref, a.target, a.label].join("/");
  appendAudit(common, key);
  if (
    req?.status === "Approved" &&
    before &&
    after &&
    before.role !== after.role
  )
    appendAudit(
      {
        ...common,
        category: "Security",
        type: "ROLE_APPLIED",
        title: "",
        actor: "Access service",
        actorType: "System",
        role: undefined,
        authorizedBy: a.operator,
        outcome: "Applied",
        changes: [change("Assigned role", before.role, after.role)],
        granted: caps(after.role).filter((c) => !caps(before.role).includes(c)),
        removed: caps(before.role).filter((c) => !caps(after.role).includes(c)),
      },
      key + "/applied",
    );
  if (
    req?.status === "Approved" &&
    before?.status === "Suspended" &&
    after?.status === "Active"
  )
    appendAudit(
      {
        ...common,
        category: "Security",
        title: "School access restored",
        actor: "Access service",
        actorType: "System",
        role: undefined,
        authorizedBy: a.operator,
        outcome: "Applied",
        changes: [change("Membership", "Suspended", "Active")],
      },
      key + "/restored",
    );
}
export function closingAudit(
  date: string,
  r: Auth,
  start: number,
  historical = false,
  versionRef?: string,
) {
  for (const [i, a] of r.events.entries()) {
    if (i < start) continue;
    const decision = /correspondent|authorization simulated/i.test(a.label),
      applied = /finaliz|locked|reopened/i.test(a.label),
      system = applied || /notification|mail|expir|supersed/i.test(a.label);
    appendAudit(
      {
        module: "daily-closing",
        type: "DAY_CLOSE",
        category: applied ? "Financial" : "Approvals",
        entity: "Financial day",
        ref: applied && versionRef ? versionRef : date,
        approval: r.id,
        correlation: "day/" + date,
        title: a.label.split(" · ")[0],
        occurredAt: historical ? a.at : undefined,
        financialDate: date,
        actor: decision
          ? "School correspondent"
          : system
            ? "Closing service"
            : /by Arun S/.test(a.label)
              ? "Arun S"
              : undefined,
        actorType: decision ? "Correspondent" : system ? "System" : undefined,
        outcome: /reject/i.test(a.label)
          ? "Rejected"
          : decision
            ? "Approved"
            : /submit/i.test(a.label)
              ? "Requested"
              : outcomeOf(a.label),
        method: decision
          ? "Independent correspondent authorization"
          : undefined,
        reason: r.remarks,
        href:
          "/daily-closing?date=" +
          date +
          "&request=" +
          encodeURIComponent(r.id),
      },
      "close/" + date + "/" + r.id + "/" + i,
    );
  }
}
