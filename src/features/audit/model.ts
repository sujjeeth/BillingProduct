import { money } from "@/lib/finance";
import type { Cap } from "@/features/access/model";
export const categories = [
  "Financial",
  "Approvals",
  "Security",
  "Configuration",
] as const;
export type Category = (typeof categories)[number];
export const modules = {
  students: "Students",
  "fee-structure": "Fee Structure",
  "collect-fees": "Collect Fees",
  "fee-ledger": "Fee Ledger",
  receipts: "Receipts",
  "whatsapp-logs": "WhatsApp Logs",
  employees: "Employee Register",
  "salary-ledger": "Salary Ledger",
  expenditure: "Expenditure Register",
  vendors: "Vendors & Payables",
  "cash-bank": "Cash & Bank Balances",
  "daily-closing": "Daily Closing",
  reports: "Reports",
  "staff-access": "Staff & Access",
  settings: "Settings",
  "audit-logs": "Audit Logs",
  dashboard: "Dashboard",
};
export type Module = keyof typeof modules;
export const names = {
  FEE_PAYMENT_CREATED: "Fee payment recorded",
  FEE_ASSIGNED: "Student fees assigned",
  FEE_STRUCTURE_UPDATED: "Fee structure revised",
  CATEGORY_UPDATED: "Category configuration changed",
  STUDENT_SAVED: "Student record saved",
  REFUND: "Refund posted",
  REVERSAL: "Payment reversal posted",
  CORRECTION_REQUESTED: "Fee correction requested",
  RECEIPT_GENERATED: "Receipt document generated",
  NOTIFICATION: "Receipt notification updated",
  EMPLOYEE_ACTIVITY: "Employee record updated",
  SALARY_CONFIG_UPDATED: "Employee salary structure revised",
  SALARY_ACTIVITY: "Payroll activity recorded",
  EXPENSE_ACTIVITY: "Expense activity recorded",
  VENDOR_ACTIVITY: "Supplier activity recorded",
  TREASURY_ACTIVITY: "Cash or bank activity recorded",
  DAY_CLOSE: "Financial-day activity recorded",
  ACCESS_ACTIVITY: "School access activity recorded",
  ROLE_APPLIED: "Staff access permissions changed",
  REPORT_GENERATED: "Financial report generated",
  REPORT_EXPORTED: "Financial report exported",
  AUDIT_EXPORTED: "Audit history exported",
  SETTING_CHANGED: "School configuration changed",
};
export type Kind = keyof typeof names;
export interface Change {
  field: string;
  before: string | null;
  after: string | null;
}
export interface Entry {
  schoolId: string;
  eventId: string;
  sequence: number;
  occurredAt: string;
  financialDate?: string;
  module: Module;
  type: Kind;
  title: string;
  category: Category;
  entity: string;
  ref: string;
  actor: string;
  actorType: "Staff" | "Correspondent" | "System" | "Unavailable";
  role?: string;
  outcome: string;
  reason?: string;
  correlation: string;
  approval?: string;
  method?: string;
  account?: string;
  relatedRef?: string;
  amount?: number;
  changes: Change[];
  granted?: Cap[];
  removed?: Cap[];
  authorizedBy?: string;
  initiator?: string;
  href?: string;
  sensitive: boolean;
}
export type Input = Pick<
  Entry,
  "module" | "type" | "category" | "entity" | "ref"
> &
  Partial<
    Omit<
      Entry,
      "module" | "type" | "category" | "entity" | "ref" | "eventId" | "sequence"
    >
  >;
export const zone = "Asia/Kolkata";
const dateKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: zone,
  dateStyle: "medium",
  timeStyle: "short",
});
export function dayAt(value: string | Date) {
  if (typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value))
    return value;
  return dateKey.format(new Date(value));
}
export function displayTime(s: string) {
  if (s.length === 10) return s + " · time unavailable";
  return timestamp.format(new Date(s));
}
export function normalizeTime(s: string) {
  return /^\d{4}-\d\d-\d\dT[\d:.]+$/.test(s) ? s + "+05:30" : s;
}
export const titleOf = (e: Pick<Entry, "type" | "title">) =>
  e.title || names[e.type] || "Activity recorded";
export const change = (
  field: string,
  before: string | null,
  after: string | null,
): Change => ({ field, before, after });
export const financialChange = (
  field: string,
  before?: number | null,
  after?: number | null,
) =>
  change(
    field,
    before == null ? null : money(before),
    after == null ? null : money(after),
  );
export const outcomeOf = (label: string) =>
  /reject/i.test(label)
    ? "Rejected"
    : /fail|unsuccessful/i.test(label)
      ? "Failed"
      : /cancel/i.test(label)
        ? "Cancelled"
        : /expire/i.test(label)
          ? "Expired"
          : /supersed/i.test(label)
            ? "Superseded"
            : /approved|authorized by/i.test(label)
              ? "Approved"
              : /requested|submitted|queued|pending/i.test(label)
                ? "Requested"
                : "Recorded";
export const approvalLabel = (s: string) =>
  /requested|submitted|approved|rejected|expired|superseded|authorization|approval/i.test(
    s,
  );
export const presets = [
  "Today",
  "Yesterday",
  "Last 7 Days",
  "Last 30 Days",
  "This Month",
  "October demo archive",
  "Custom Range",
];
export function rangeFor(preset: string, today = dayAt(new Date())) {
  const back = (n: number) =>
    new Date(Date.parse(today + "T12:00:00Z") - 86400000 * n)
      .toISOString()
      .slice(0, 10);
  if (preset === "October demo archive")
    return { from: "2026-10-01", to: "2026-10-31" };
  return {
    from:
      preset === "This Month"
        ? today.slice(0, 8) + "01"
        : back(
            preset === "Yesterday"
              ? 1
              : preset === "Last 7 Days"
                ? 6
                : preset === "Last 30 Days"
                  ? 29
                  : 0,
          ),
    to: preset === "Yesterday" ? back(1) : today,
  };
}
export const emptyFilters = {
  category: "",
  module: "",
  actor: "",
  type: "",
  outcome: "",
  actorType: "",
  entity: "",
  sensitive: "",
  approval: "",
  search: "",
  target: "",
};
export type Filters = typeof emptyFilters;
export function matches(e: Entry, f: Filters) {
  return (
    (!f.category || e.category === f.category) &&
    (!f.module || e.module === f.module) &&
    (!f.actor || e.actor === f.actor) &&
    (!f.type || titleOf(e) === f.type) &&
    (!f.outcome || e.outcome === f.outcome) &&
    (!f.actorType || e.actorType === f.actorType) &&
    (!f.entity || e.entity === f.entity) &&
    (!f.sensitive || (f.sensitive === "Sensitive") === e.sensitive) &&
    (!f.approval ||
      e.approval?.toLowerCase().includes(f.approval.toLowerCase())) &&
    (!f.target || e.ref === f.target) &&
    [
      titleOf(e),
      e.eventId,
      e.actor,
      e.ref,
      e.relatedRef,
      e.approval,
      e.correlation,
      e.reason,
    ]
      .join(" ")
      .toLowerCase()
      .includes(f.search.trim().toLowerCase())
  );
}
