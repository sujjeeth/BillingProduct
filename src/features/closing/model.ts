import { schoolConfig } from "@/config/settings";
import type { Movement, Observation } from "@/services/treasury-store";
export type Lifecycle =
  | "Not Opened"
  | "Opening Approval Pending"
  | "Open"
  | "Closing Review"
  | "Closing Approval Pending"
  | "Closing Rejected"
  | "Finalization Failed"
  | "Closed"
  | "Reopening Approval Pending"
  | "Reopened";
export type Mail =
  | "Not Requested"
  | "Queued"
  | "Submitted to Email Provider"
  | "Delivered"
  | "Failed";
export type AccountLine = {
  id: string;
  name: string;
  kind: "cash" | "bank";
  identifier: string;
  opening: number | null;
  expected: number | null;
  observation: Observation | null;
  stale: boolean;
};
export type Snapshot = {
  branding?: import("@/config/settings").Branding;
  date: string;
  accounts: AccountLine[];
  movements: Movement[];
  opening: number | null;
  expected: number | null;
  received: number;
  paid: number;
  adjustment: number;
  pending: string[];
  warnings: string[];
  reviewKey: string;
  version: string;
};
export type Status =
  "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled" | "Superseded";
export type Auth = {
  id: string;
  kind: "Closing" | "Reopening";
  status: Status;
  snapshot: Snapshot;
  remarks: string;
  parent: string;
  created: string;
  expires: number;
  events: { at: string; label: string }[];
};
export type Closed = {
  id: string;
  version: number;
  snapshot: Snapshot;
  approval: string;
  remarks: string;
  at: string;
  by: string;
};
export type DayRecord = {
  state: Lifecycle;
  review: string;
  reviewedAt: string;
  reviewedAfter: string;
  requests: Auth[];
  versions: Closed[];
  openingMail: Mail;
  closingMail: Mail;
};
export function initialDay(state: Lifecycle): DayRecord {
  return {
    state,
    review: "",
    reviewedAt: "",
    reviewedAfter: "",
    requests: [],
    versions: [],
    openingMail:
      state === "Open" && schoolConfig().notifications.opening
        ? "Queued"
        : "Not Requested",
    closingMail: "Not Requested",
  };
}
export const editable = (state: Lifecycle) =>
  ["Open", "Closing Review", "Closing Rejected", "Reopened"].includes(state);
export const difference = (a: AccountLine) =>
  a.observation ? a.observation.actual - a.observation.expected : null;
export function verification(a: AccountLine) {
  return !a.observation
    ? "Not Verified"
    : a.stale
      ? "Verification Outdated"
      : difference(a) !== 0
        ? "Difference Detected"
        : "Matched";
}
export function category(m: Movement) {
  return m.source === "Other Income" ? m.description.split(" · ")[0] : m.source;
}
export function breakdown(s: Snapshot, type: Movement["type"]) {
  const amounts = new Map<string, number>();
  for (const m of s.movements)
    if (m.status === "Settled" && m.type === type)
      amounts.set(category(m), (amounts.get(category(m)) || 0) + m.amount);
  return [...amounts];
}
