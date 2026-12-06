import { access, actorId, permitted, routeAllowed } from "./staff-access";
import { allowed, employeeSnapshot } from "./employees";
import { auditSchool, appendAudit, readAudit } from "./audit-store";
import { paymentAudit, closingAudit, expenseAudit } from "./audit-adapters";
import { records, schoolId } from "./workspace";
import { years } from "@/lib/finance";
import { initialExpenses } from "@/mocks/expense-register";
import { getDay } from "./daily-closing";
import { vendorSnapshot } from "./vendor-store";
import { seedCategories, seedStructures } from "@/mocks/fees";
import { change, financialChange, type Entry } from "@/features/audit/model";
export const auditKey = [schoolId, "audit-register"] as const;
let loaded = false;
export function loadHistory() {
  if (loaded) return;
  for (const y of years)
    for (const s of records(y))
      for (const p of s.payments) paymentAudit(s, p, true);
  for (const e of initialExpenses()) expenseAudit(e, undefined, true);
  for (const v of vendorSnapshot().events.filter(
    (x) => x.operator === "Opening register",
  ))
    appendAudit(
      {
        module: "vendors",
        category: "Financial",
        type: "VENDOR_ACTIVITY",
        title: v.label,
        entity: "Supplier invoice",
        ref: v.target,
        relatedRef: vendorSnapshot().invoices.find((i) => i.id === v.target)
          ?.number,
        actor: v.operator,
        occurredAt: v.date,
        financialDate: v.date,
        href: "/vendors?invoice=" + encodeURIComponent(v.target),
      },
      "opening-vendor/" + v.target,
    );
  for (const s of seedStructures) {
    const prev = seedStructures.find((x) => x.id === s.parent);
    appendAudit(
      {
        module: "fee-structure",
        category: "Configuration",
        type: "FEE_STRUCTURE_UPDATED",
        title: prev ? "Fee structure revised" : "Fee structure recorded",
        entity: "Fee structure",
        ref: s.id,
        actor: s.author,
        occurredAt: s.updated,
        financialDate: s.effective,
        changes: s.components.map((c) =>
          financialChange(
            seedCategories.find((x) => x.id === c.category)?.name ||
              "Fee component",
            prev?.components.find((x) => x.category === c.category)?.amount,
            c.amount,
          ),
        ),
        reason: s.reason,
        correlation: "fee/" + s.family,
      },
      "opening-fee/" + s.id,
    );
  }
  for (const r of getDay("2026-10-30").requests.filter(
    (x) => x.id === "CA-1030",
  ))
    closingAudit(
      "2026-10-30",
      r,
      0,
      true,
      getDay("2026-10-30").versions.find((v) => v.approval === r.id)?.id,
    );
  for (const e of employeeSnapshot())
    for (const p of e.payments.filter((p) => !p.key))
      appendAudit(
        {
          module: "salary-ledger",
          type: "SALARY_ACTIVITY",
          title: "Salary payment recorded",
          category: "Financial",
          entity: "Salary payment",
          ref: p.ref,
          occurredAt: p.date,
          financialDate: p.date,
          amount: p.amount,
          actor: p.operator,
          method: p.method,
          correlation: "employee/" + e.id,
          href: "/employees?employee=" + encodeURIComponent(e.id),
        },
        "opening-salary/" + e.id + "/" + p.ref,
      );
  loaded = true;
}
export const canExportAudit = () =>
  permitted("audit.export") && permitted("audit.view");
export function authorizedAudit(school = schoolId) {
  if (school !== auditSchool || !permitted("audit.view"))
    throw Error("Audit access denied for this school membership.");
  loadHistory();
  return readAudit(
    school,
    (e) =>
      routeAllowed(e.module) &&
      (!["employees", "salary-ledger"].includes(e.module) || allowed("salary")),
  );
}
export function recordExport(count: number, format: string) {
  appendAudit({
    module: "audit-logs",
    type: "AUDIT_EXPORTED",
    category: "Security",
    entity: "Audit export",
    ref: "EXP-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
    actor: access.member(actorId)?.name,
    role: access.member(actorId)?.role,
    outcome: "Exported",
    changes: [change("Events exported", null, String(count))],
    method: format,
  });
}
export function originalLink(e: Entry) {
  if (!e.href) return undefined;
  const slug = e.href.split(/[/?]/)[1];
  return e.href.startsWith("/") &&
    !e.href.startsWith("//") &&
    routeAllowed(slug)
    ? e.href
    : undefined;
}
