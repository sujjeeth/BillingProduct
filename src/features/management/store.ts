import { z } from "zod";
import { contact } from "@/features/access/model";
import { auditSchool, appendStaffAudit } from "@/services/audit-store";
import { schoolConfig } from "@/config/settings";
export const roles = ["Principal", "Correspondent"] as const,
  channels = ["Email", "WhatsApp", "SMS"] as const;
export type Role = (typeof roles)[number];
export type Channel = (typeof channels)[number];
export const rules = {
  "Financial day opening": ["Email", "WhatsApp"],
  "Financial day closing": ["Email", "WhatsApp"],
  "Daily financial report": ["Email", "WhatsApp"],
  "Monthly financial report": ["Email", "WhatsApp"],
  "Custom management report": ["Email", "WhatsApp"],
  "Reconciliation discrepancy": ["Email", "WhatsApp"],
  "Financial approval request": ["SMS"],
  "Approval outcome": ["Email"],
  "Authorization OTP": ["SMS"],
} as const;
export type Kind = keyof typeof rules;
export const kinds = Object.keys(rules) as Kind[];
export function mandatory(k: Kind) {
  return k === "Financial approval request" || k === "Authorization OTP";
}
export interface ManagementContact {
  name: string;
  designation: string;
  mobile: string;
  whatsapp: string;
  email: string;
  active: boolean;
  mobileVerified: boolean;
  emailVerified: boolean;
  updated: string;
  verified: string;
  version: number;
}
export type Delivery =
  | "Queued"
  | "Processing"
  | "Submitted to Provider"
  | "Delivered"
  | "Failed"
  | "Cancelled"
  | "Reconciliation required";
export interface Attempt {
  at: string;
  status: Delivery;
  reason?: string;
}
export type ReportAttachment =
  | {
      type: "daily";
      snapshot: import("@/features/closing/model").Snapshot;
      closed?: import("@/features/closing/model").Closed;
    }
  | {
      type: "period";
      document: import("@/features/reports/schedules").Document;
    };
export interface NotificationEvent {
  id: string;
  ref: string;
  key: string;
  kind: Kind;
  role: Role;
  channel: Channel;
  destination: string;
  at: string;
  subject: string;
  body: string;
  attempts: Attempt[];
  report?: string;
  attachment?: ReportAttachment;
}
export interface ManagementWorkflowPort {
  enqueue(event: Readonly<NotificationEvent>): Promise<void>;
  reconcile(eventId: string): Promise<Delivery>;
  retry(eventId: string, attempt: number): Promise<void>;
  prepareDocument(
    reference: string,
    type: "receipt" | "daily closing" | "management report",
  ): Promise<string>;
}
export interface ReportShareRequest {
  reference: string;
  title: string;
  period: string;
  status: string;
  sections: string[];
  recipients: Role[];
  channel: "Email" | "WhatsApp";
  message: string;
}
export type Preference = {
  Principal: boolean;
  Correspondent: boolean;
  channels: Channel[];
};
const initialTime = contact.verified;
const principal: ManagementContact = {
  name: "Anita Menon",
  designation: "Principal",
  mobile: "+91 •••••• 0148",
  email: "a••••@g••••.edu",
  whatsapp: "",
  active: true,
  emailVerified: true,
  mobileVerified: true,
  updated: initialTime,
  verified: initialTime,
  version: 1,
};
const correspondent: ManagementContact = {
  ...principal,
  ...contact,
  designation: "Correspondent",
};
let data = {
  contacts: { Principal: principal, Correspondent: correspondent },
  events: [] as NotificationEvent[],
  prefs: Object.fromEntries(
    kinds.map((k) => [
      k,
      {
        Principal: !mandatory(k) && k !== "Approval outcome",
        Correspondent: true,
        channels: [...rules[k]],
      },
    ]),
  ) as Record<Kind, Preference>,
};
const subs = new Set<() => void>();
export function subscribe(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}
export function snapshot(school = auditSchool) {
  if (school !== auditSchool) throw Error("School access restricted.");
  return data;
}
function publish() {
  data = { ...data };
  subs.forEach((f) => f());
}
export function audit(title: string, ref: string) {
  appendStaffAudit({
    title,
    ref,
    entity: "Management communication",
    category: "Configuration",
    module: "settings",
    type: "SETTING_CHANGED",
  });
}
export function profile(
  role: Role,
  name: string,
  designation: string,
  active: boolean,
  version: number,
) {
  const c = data.contacts[role];
  if (c.version !== version) throw Error("Contact changed. Reopen the editor.");
  const fields = z
    .object({
      name: z.string().trim().min(2).max(80),
      designation: z.string().trim().min(2).max(80),
    })
    .parse({ name, designation });
  if (role === "Correspondent" && !active)
    throw Error("The independent authorizer must stay active.");
  data.contacts = {
    ...data.contacts,
    [role]: {
      ...c,
      ...fields,
      active,
      updated: new Date().toISOString(),
      version: version + 1,
    },
  };
  audit("Management contact profile updated", role);
  publish();
}
export type Destination = "mobile" | "email" | "whatsapp";
export function mask(field: Destination, value: string) {
  if (field === "email") {
    const email = z.email().parse(value.trim());
    return (
      email[0] +
      "••••@" +
      email.split("@")[1][0] +
      "••••." +
      email.split(".").at(-1)
    );
  }
  const n = value.replace(/[ ()-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(n))
    throw Error("Include the country code in the phone number.");
  return "•••• " + n.slice(-4);
}
export function applyVerified(
  role: Role,
  field: Destination,
  masked: string,
  version: number,
  ref: string,
) {
  const c = data.contacts[role];
  if (c.version !== version)
    throw Error("Contact changed. Submit a fresh request.");
  const at = new Date().toISOString();
  data.contacts = {
    ...data.contacts,
    [role]: {
      ...c,
      [field]: masked,
      version: version + 1,
      updated: at,
      verified: at,
    },
  };
  audit("Replacement verified and applied", ref);
  publish();
}
export function preference(k: Kind, p: Preference) {
  if (
    mandatory(k) &&
    (p.Principal || !p.Correspondent || p.channels.join() !== "SMS")
  )
    throw Error("Authorization routing is protected.");
  if (p.channels.some((ch) => !(rules[k] as readonly Channel[]).includes(ch)))
    throw Error("Unsupported channel.");
  data.prefs = { ...data.prefs, [k]: structuredClone(p) };
  audit("Notification preference updated", k);
  publish();
}
export function address(role: Role, ch: Channel) {
  const c = data.contacts[role];
  return !c.active
    ? ""
    : ch === "Email"
      ? c.emailVerified
        ? c.email
        : ""
      : c.mobileVerified
        ? (ch === "WhatsApp" && c.whatsapp) || c.mobile
        : "";
}
export function eligible(k: Kind, r: Role, ch: Channel) {
  const p = data.prefs[k];
  return (
    (!mandatory(k) || r === "Correspondent") &&
    p[r] &&
    p.channels.includes(ch) &&
    !!address(r, ch)
  );
}
export function queue(
  k: Kind,
  ref: string,
  subject: string,
  body: string,
  opts: {
    roles?: Role[];
    channels?: Channel[];
    key?: string;
    report?: string;
    attachment?: ReportAttachment;
  } = {},
) {
  const added: NotificationEvent[] = [];
  for (const role of new Set(opts.roles || roles))
    for (const channel of new Set(opts.channels || data.prefs[k].channels)) {
      if (!eligible(k, role, channel)) continue;
      const key = JSON.stringify([opts.key ?? ref, k, role, channel]);
      if (data.events.some((e) => e.key === key)) continue;
      const at = new Date().toISOString();
      added.push({
        id: "MC-" + crypto.randomUUID().slice(0, 12),
        key,
        ref,
        role,
        channel,
        destination: address(role, channel),
        kind: k,
        subject,
        body,
        report: opts.report,
        attachment: opts.attachment && structuredClone(opts.attachment),
        at,
        attempts: [{ at, status: "Queued" }],
      });
    }
  if (added.length) {
    data.events = [...added, ...data.events];
    audit(k + " notification requested", ref);
    publish();
  }
  return added;
}
export function delivery(id: string, action: "retry" | "failure" | "unknown") {
  const e = data.events.find((e) => e.id === id);
  if (!e) throw Error("Communication unavailable.");
  const last = e.attempts.at(-1)!;
  if (
    action === "retry"
      ? last.status !== "Failed" ||
        !eligible(e.kind, e.role, e.channel) ||
        address(e.role, e.channel) !== e.destination
      : process.env.NODE_ENV === "production" || last.status !== "Queued"
  )
    throw Error("This attempt is ineligible.");
  const attempt: Attempt = {
    at: new Date().toISOString(),
    status:
      action === "retry"
        ? "Queued"
        : action === "unknown"
          ? "Reconciliation required"
          : "Failed",
    reason:
      action === "failure"
        ? "Demo provider rejected the attempt before submission."
        : undefined,
  };
  data.events = data.events.map((x) =>
    x === e ? { ...x, attempts: [...x.attempts, attempt] } : x,
  );
  audit(
    action === "retry"
      ? "Notification retry requested"
      : "Delivery " + attempt.status,
    id,
  );
  publish();
}
export const schoolName = () => schoolConfig().profile.name;
