import { queue } from "@/features/management/store";
import { appendStaffAudit as appendAudit } from "./audit-store";
import { approvalLabel } from "@/features/audit/model";
import {
  editable,
  type DayRecord,
  type Lifecycle,
} from "@/features/closing/model";
import { accounts } from "@/mocks/workspace";
import type { Bill } from "@/features/expenses/model";
import { effectiveSchoolDate } from "@/lib/finance";
export const day = effectiveSchoolDate;
// Imported receipts predate the available treasury balance archive.
export const balanceArchiveStart = "2026-10-10";
export const hasBalanceAt = (date: string) =>
  date >= balanceArchiveStart && date <= day;
export type Account = {
  id: string;
  name: string;
  type: string;
  kind: "cash" | "bank";
  amount: number;
  active: boolean;
  configured: boolean;
  bank: string;
  holder: string;
  branch: string;
  description: string;
  created: string;
};
export type Movement = {
  id: string;
  date: string;
  time: string;
  description: string;
  reference: string;
  account: string;
  destination?: string;
  amount: number;
  type:
    | "External Inflow"
    | "External Outflow"
    | "Internal Transfer"
    | "Authorized Correction";
  source: string;
  method: string;
  status: string;
  operator: string;
  href: string;
  included?: boolean;
  bill?: Bill;
  notes?: string;
};
export type Observation = {
  id: string;
  account: string;
  at: string;
  expected: number;
  actual: number;
  source: string;
  reason: string;
  reference: string;
  version: string;
};
export type Request = {
  created?: string;
  opening?: import("@/features/management/financial").OpeningLine[];
  id: string;
  date: string;
  kind: string;
  account: string;
  target: string;
  reason: string;
  proposal: string;
  reference: string;
  bill?: Bill;
};
type Treasury = {
  days: Record<string, DayRecord>;
  evidence: { target: string; bill: Bill }[];
  accounts: Account[];
  movements: Movement[];
  checks: Observation[];
  requests: Request[];
  events: { date: string; target: string; label: string }[];
};
let state: Treasury = {
  days: {},
  evidence: [],
  accounts: accounts.map((a) => ({
    ...a,
    kind: a.id === "cash" ? "cash" : "bank",
    active: true,
    configured: true,
    bank: a.id === "cash" ? "" : a.name,
    holder: "Greenwood School",
    branch: "",
    description: "",
    created: "2026-04-01",
  })),
  movements: [],
  checks: accounts.slice(0, 2).map((a) => ({
    id: "VER-OPEN-" + a.id,
    account: a.id,
    at: day + (a.id === "cash" ? "T09:10" : "T09:15"),
    expected: a.amount,
    actual: a.amount - (a.id === "cash" ? 50000 : 0),
    source: a.id === "cash" ? "Physical Cash Count" : "Bank Statement",
    reason: a.id === "cash" ? "Physical count under review" : "",
    reference: a.id === "cash" ? "COUNT-1031" : "STMT-1031",
    version: "",
  })),
  requests: [],
  events: [],
};
const listeners = new Set<() => void>();
export const treasurySnapshot = () => state;
export function subscribeTreasury(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
export function commit(
  change: Partial<Treasury>,
  label: string,
  target: string,
  date = day,
) {
  const previous = state;
  state = {
    ...state,
    ...change,
    events: [...state.events, { date, target, label }],
  };
  if (!change.days) {
    const m = state.movements.find((x) => x.id === target),
      r = change.requests?.find(
        (x) => !previous.requests.some((y) => y.id === x.id),
      ),
      a = change.accounts?.find((x) => x.id === target),
      before = previous.accounts.find((x) => x.id === target);
    appendAudit({
      module: "cash-bank",
      type: "TREASURY_ACTIVITY",
      entity: m
        ? "Account movement"
        : r
          ? "Authorization request"
          : "Account record",
      category:
        r || approvalLabel(label)
          ? "Approvals"
          : change.accounts
            ? "Configuration"
            : "Financial",
      ref: target,
      title: label.split(" · ")[0],
      changes: a
        ? [
            {
              field: "Account name",
              before: before?.name ?? null,
              after: a.name,
            },
            {
              field: "Status",
              before: before ? (before.active ? "Active" : "Inactive") : null,
              after: a.active ? "Active" : "Inactive",
            },
          ]
        : [],
      actor: m?.operator,
      amount: m?.amount,
      financialDate: date,
      method: m?.method,
      approval: r?.id,
      reason: r?.reason,
      account: m
        ? state.accounts.find((a) => a.id === m.account)?.name
        : undefined,
    });
  }
  for (const r of change.requests || [])
    if (!previous.requests.some((x) => x.id === r.id))
      queue(
        "Financial approval request",
        r.id,
        "Independent review requested",
        r.kind + " · " + r.id,
      );
  for (const check of change.checks || [])
    if (
      check.actual !== check.expected &&
      !previous.checks.some((x) => x.id === check.id)
    )
      queue(
        "Reconciliation discrepancy",
        check.id,
        "Account reconciliation alert",
        "A discrepancy requires review · " + check.id,
      );
  listeners.forEach((f) => f());
}
export function lifecycle(date: string): Lifecycle {
  return (
    state.days[date]?.state ??
    (date === day
      ? "Open"
      : date < day
        ? "Closed"
        : state.requests.some(
              (r) => r.kind === "Daily opening" && r.date === date,
            )
          ? "Opening Approval Pending"
          : "Not Opened")
  );
}
export const postingAllowed = (date = day) =>
  date === day && editable(lifecycle(date));
export function requireOpen() {
  if (!postingAllowed())
    throw Error("Financial day locked · " + lifecycle(day) + ".");
}
export function leg(m: Movement, id: string) {
  if (m.status !== "Settled") return 0;
  if (m.destination === id) return m.amount;
  if (m.account !== id) return 0;
  return m.type === "External Inflow" ? m.amount : -m.amount;
}
export function treasuryDelta(id: string) {
  return state.movements.reduce((s, m) => s + leg(m, id), 0);
}
export const newId = (prefix: string) =>
  prefix + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
