import { z } from "zod";

export const roles = [
  "Accountant",
  "Accounts Assistant",
  "Read-only Reviewer",
  "Correspondent",
] as const;
export type Role = (typeof roles)[number];
export const descriptions: Record<Role, string> = {
  Accountant:
    "Operates the school’s accounts and submits protected changes for review.",
  "Accounts Assistant":
    "Records fee payments and ordinary expenses within the school.",
  "Read-only Reviewer":
    "Reviews school financial summaries. Export requires a separate grant.",
  Correspondent:
    "Independently reviews eligible requests using the registered approval contact.",
};
export const groups = {
  "Student & Fee Management": {
    "fees.view": "View student fee records",
    "fees.record": "Record payments",
    "fees.change": "Request fee changes",
    "fees.export": "Export fee data",
  },
  "Salary & Expenditure": {
    "salary.view": "View salaries",
    "salary.record": "Record salary payments",
    "expense.record": "Record ordinary expenses",
    "expense.change": "Request expenditure changes",
    "vendor.manage": "Manage vendor accounts",
  },
  "Cash & Bank Operations": {
    "cash.view": "View accounts",
    "cash.record": "Record movements",
  },
  "Daily Closing": {
    "closing.request": "Request closing or reopening",
    "closing.authorize": "Authorize independent requests",
  },
  Reports: {
    "report.view": "View financial summaries",
    "report.export": "Export financial reports",
  },
  Administration: {
    "audit.view": "View authorized audit history",
    "audit.export": "Export authorized audit history",
    "staff.view": "View staff directory",
    "staff.manage": "Manage software access",
    "access.authorize": "Authorize protected access changes",
  },
} as const;
type Values<T> = T[keyof T];
export type Cap = Values<{
  [G in keyof typeof groups]: keyof (typeof groups)[G];
}>;
export const templates: Record<Role, Cap[]> = {
  Accountant: [
    "fees.view",
    "fees.record",
    "fees.change",
    "fees.export",
    "salary.view",
    "salary.record",
    "expense.record",
    "expense.change",
    "vendor.manage",
    "cash.view",
    "cash.record",
    "closing.request",
    "report.view",
    "report.export",
    "audit.view",
    "audit.export",
    "staff.view",
    "staff.manage",
  ],
  "Accounts Assistant": ["fees.view", "fees.record", "expense.record"],
  "Read-only Reviewer": ["report.view"],
  Correspondent: ["closing.authorize", "access.authorize"],
};
export const caps = (r: Role) => templates[r];
export const capLabel = (c: Cap) =>
  Object.assign({}, ...Object.values(groups))[c] as string;
export const memberships = [
  "Active",
  "Invited",
  "Suspended",
  "Archived",
] as const;
export const invitations = [
  "Pending",
  "Accepted",
  "Expired",
  "Cancelled",
] as const;
export const enrollments = [
  "MFA Enabled",
  "Enrollment Required",
  "Not Enrolled",
  "Unknown",
] as const;
export type InviteState = (typeof invitations)[number];
export interface Invitation {
  status: InviteState;
  created: string;
  expires: string;
  by: string;
}
export interface Member {
  id: string;
  school: string;
  name: string;
  email: string;
  role: Role;
  status: (typeof memberships)[number];
  mfa: (typeof enrollments)[number];
  created: string;
  last: string;
  verified: boolean;
  invite?: Invitation;
  maskedMobile?: string;
  notes?: string;
}
export interface Session {
  id: string;
  school: string;
  member: string;
  device: string;
  created: string;
  last: string;
  revoked: boolean;
}
export interface AccessEvent {
  school: string;
  at: string;
  operator: string;
  target: string;
  label: string;
  ref: string;
}
export interface Request {
  id: string;
  school: string;
  kind:
    | "Role change"
    | "Privileged invitation"
    | "Restore access"
    | "Contact change"
    | "Configuration change"
    | "Fee structure revision"
    | import("@/features/operations/model").Operation;
  workflow?: import("@/features/operations/model").Workflow & { key: string };
  revision?: { fingerprint: string; original: string; approvedBy?: string };
  destination?: {
    role: import("@/features/management/store").Role;
    field: import("@/features/management/store").Destination;
    original?: string;
    masked: string;
    version: number;
    applied?: boolean;
  };
  setting?: import("@/config/settings").Protected;
  target: string;
  by: string;
  role?: Role;
  reason: string;
  proposal?: string;
  status: "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled";
  created: string;
}
export interface Directory {
  members: Member[];
  sessions: Session[];
  events: AccessEvent[];
  requests: Request[];
}
export const validMobile = (value: string) =>
  /^\+?[\d ()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, ""));
export const inviteSchema = z.object({
  name: z.string().trim().min(2).max(90),
  email: z.email().trim().toLowerCase(),
  role: z.enum(roles),
  mobile: z
    .string()
    .refine((s) => !s || validMobile(s), "Enter a valid mobile number."),
  notes: z.string().trim().max(400),
});
export type InviteInput = z.infer<typeof inviteSchema>;
export const contact = {
  name: "Meera Rao",
  mobile: "•••• 6208",
  email: "m••••@g••••.edu",
  verified: "2026-10-08T09:30:00+05:30",
};
export const stamp = (value: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(new Date(value))
    : "Unavailable";
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
export const privileged = (role: Role) =>
  role === "Accountant" || role === "Correspondent";
