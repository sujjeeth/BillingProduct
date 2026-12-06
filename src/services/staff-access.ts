import { expiry as accountantExpiry } from "@/features/auth/service";
import {
  snapshot as management,
  mask,
  applyVerified,
  type Role as Recipient,
  type Destination,
  queue,
} from "@/features/management/store";
import {
  checkProtected,
  applyProtected,
  protectedValue,
  describeProtected,
  type Protected,
} from "@/config/settings";
import { bindAuditOperator, appendStaffAudit } from "./audit-store";
import { revisionDetails, getStructure } from "./fees";
import { freezeSnapshot } from "@/lib/immutable";
import { verifiedFeeDecision } from "@/features/management/verification";
import { accessAudit } from "./audit-adapters";
import { auditSchool as schoolId } from "./audit-store";
import {
  caps,
  inviteSchema,
  validMobile,
  privileged,
  roles,
  type Cap,
  type Directory,
  type InviteInput,
  type Member,
  type Request,
  type Role,
} from "@/features/access/model";

export const staffKey = [schoolId, "staff-access"] as const;
const week = 7 * 86400000;
const iso = () => new Date().toISOString();
const future = () => new Date(Date.now() + week).toISOString();
const created = "2026-10-06T04:45:00Z",
  last = "2026-10-31T05:15:00Z";
function seed(): Directory {
  const members: Member[] = [
    {
      id: "GW-U001",
      name: "Arun S",
      email: "arun.s@greenwood.example",
      role: "Accountant",
      status: "Active",
      mfa: "MFA Enabled",
      last,
      verified: true,
    },
    {
      id: "GW-U002",
      name: "Meera Rao",
      email: "meera.rao@greenwood.example",
      role: "Correspondent",
      status: "Active",
      mfa: "MFA Enabled",
      last: created,
      verified: true,
    },
    {
      id: "GW-U003",
      name: "Divya Nair",
      email: "divya.n@greenwood.example",
      role: "Accounts Assistant",
      status: "Invited",
      mfa: "Unknown",
      last: "",
      verified: false,
      invite: {
        status: "Pending",
        created: iso(),
        expires: future(),
        by: "Arun S",
      },
    },
    {
      id: "GW-U005",
      name: "Riya Menon",
      email: "riya.m@greenwood.example",
      role: "Accounts Assistant",
      status: "Active",
      mfa: "Enrollment Required",
      last: created,
      verified: true,
    },
    {
      id: "GW-U006",
      name: "Nikhil Das",
      email: "nikhil.d@greenwood.example",
      role: "Read-only Reviewer",
      status: "Invited",
      mfa: "Unknown",
      last: "",
      verified: false,
      invite: {
        status: "Expired",
        created,
        expires: "2026-10-13T04:45:00Z",
        by: "Arun S",
      },
    },
    {
      id: "GW-U004",
      name: "Vikram Shah",
      email: "vikram.s@greenwood.example",
      role: "Read-only Reviewer",
      status: "Suspended",
      mfa: "Enrollment Required",
      last: created,
      verified: true,
    },
  ].map((m) => ({ ...m, school: schoolId, created })) as Member[];
  for (const m of members.filter((x) => x.verified)) {
    m.invite = {
      status: "Accepted",
      created,
      expires: "2026-10-13T04:45:00Z",
      by: "School onboarding",
    };
  }
  return {
    members,
    sessions: [
      {
        id: "desk",
        member: "GW-U001",
        device: "Chrome · Windows",
        created,
        last,
        revoked: false,
      },
      {
        id: "mobile",
        member: "GW-U001",
        device: "Mobile browser",
        created,
        last: created,
        revoked: false,
      },
      {
        id: "assistant-workstation",
        member: "GW-U005",
        device: "Browser unavailable",
        created,
        last: created,
        revoked: false,
      },
      {
        id: "review",
        member: "GW-U002",
        device: "Browser unavailable",
        created,
        last: created,
        revoked: false,
      },
    ].map((s) => ({ ...s, school: schoolId })),
    requests: [],
    events: members.flatMap((m) => [
      {
        school: schoolId,
        at: m.invite?.created || created,
        operator: "School onboarding",
        target: m.id,
        label:
          m.invite?.status === "Accepted"
            ? "Invitation accepted"
            : "Staff invited",
        ref: m.id,
      },
      ...(m.last
        ? [
            {
              school: schoolId,
              at: m.last,
              operator: m.name,
              target: m.id,
              label: "Successful sign-in",
              ref: m.id,
            },
          ]
        : []),
    ]),
  };
}
export type Command =
  | { action: "withdrawRequest"; id: string }
  | {
      action: "destination";
      recipient: Recipient;
      field: Destination;
      value: string;
      reason: string;
    }
  | { action: "verifyDestination"; id: string }
  | { action: "setting"; setting: Protected; reason: string }
  | { action: "invite"; input: InviteInput }
  | {
      action:
        | "profile"
        | "role"
        | "restore"
        | "suspend"
        | "contact"
        | "resend"
        | "cancel"
        | "reset"
        | "revoke";
      target: string;
      reason?: string;
      role?: Role;
      value?: string;
    }
  | {
      action: "workflow";
      value: import("@/features/operations/model").Workflow;
      key: string;
    }
  | { action: "feeRevision"; target: string }
  | { action: "invalidateRevision"; id: string }
  | { action: "decide"; id: string; approve: boolean };
export function createAccessService(initial = seed()) {
  let data = structuredClone(initial),
    seq = 0;
  const listeners = new Set<() => void>();
  data = freezeSnapshot(scoped(schoolId));
  const snapshot = () => data;
  const notify = () => {
    freezeSnapshot(data);
    listeners.forEach((fn) => fn());
  };
  const member = (id: string) =>
    data.members.find((m) => m.school === schoolId && m.id === id);
  function can(id: string, c: Cap) {
    const m = member(id);
    return !!m && m.status === "Active" && caps(m.role).includes(c);
  }
  function expire() {
    const due = data.members.filter(
      (m) =>
        m.school === schoolId &&
        m.invite?.status === "Pending" &&
        Date.parse(m.invite.expires) <= Date.now(),
    );
    const overdue = data.requests.filter(
      (r) =>
        (r.status === "Pending" ||
          (r.status === "Approved" &&
            r.revision &&
            !getStructure(r.target).appliedRequest)) &&
        Date.parse(r.created) + week <= Date.now(),
    );
    if (!due.length && !overdue.length) return;
    data = structuredClone(data);
    for (const r of overdue) {
      const record = data.requests.find((x) => x.id === r.id)!;
      record.status = "Expired";
      data.events.unshift({
        school: schoolId,
        at: iso(),
        operator: "Authorization policy",
        target: r.target,
        label: r.kind + " expired",
        ref: r.id,
      });
    }
    for (const { id } of due) {
      member(id)!.invite!.status = "Expired";
      data.events.unshift({
        school: schoolId,
        at: iso(),
        operator: "Invitation policy",
        target: id,
        label: "Invitation expired",
        ref: id,
      });
    }
    notify();
  }
  function scoped(school: string) {
    if (school !== schoolId) throw Error("Access Restricted");
    return {
      members: data.members.filter((m) => m.school === school),
      sessions: data.sessions.filter((m) => m.school === school),
      events: data.events.filter((m) => m.school === school),
      requests: data.requests.filter((m) => m.school === school),
    };
  }
  function command(actorId: string, cmd: Command, school = schoolId) {
    expire();
    const actor = member(actorId);
    if (
      data.sessions.some(
        (s) =>
          s.school === school && s.id === currentSession(actorId) && s.revoked,
      ) ||
      school !== schoolId ||
      !actor ||
      actor.status !== "Active" ||
      actor.mfa !== "MFA Enabled" ||
      !can(
        actorId,
        cmd.action === "decide" || cmd.action === "verifyDestination"
          ? "access.authorize"
          : "staff.manage",
      )
    )
      throw Error("You do not have permission to perform this action.");
    const next = structuredClone(data),
      members = next.members.filter((m) => m.school === school);
    const find = (id: string) => {
      const m = members.find((x) => x.id === id);
      if (!m) throw Error("Staff record unavailable.");
      return m;
    };
    const ref = () => "AC-" + String(++seq).padStart(5, "0");
    const event = (target: string, label: string, id = ref()) =>
      next.events.unshift({
        school,
        at: iso(),
        operator: actor.name,
        target,
        label,
        ref: id,
      });
    const protectedMember = (m: Member) =>
      m.status === "Active" &&
      privileged(m.role) &&
      members.filter((x) => x.status === "Active" && x.role === m.role)
        .length === 1;
    const revoke = (id: string) =>
      next.sessions
        .filter((s) => s.school === school && s.member === id)
        .forEach((s) => (s.revoked = true));
    const request = (
      kind: Request["kind"],
      target: string,
      reason: string,
      role?: Role,
      proposal?: string,
    ) => {
      if (
        next.requests.some(
          (r) =>
            r.school === school &&
            r.kind === kind &&
            r.target === target &&
            r.status === "Pending",
        )
      )
        throw Error("A request is already awaiting authorization.");
      const id = ref();
      next.requests.unshift({
        school,
        id,
        kind,
        target,
        reason,
        role,
        proposal,
        by: actor.id,
        status: "Pending",
        created: iso(),
      });
      event(target, kind + " requested", id);
    };
    const issue = (by: string, previous = "") => ({
      status: "Pending" as const,
      by,
      created: new Date(
        Math.max(Date.now(), (Date.parse(previous) || 0) + 1),
      ).toISOString(),
      expires: future(),
    });
    if (cmd.action === "workflow") {
      if (
        process.env.NODE_ENV !== "development" ||
        !(accountantExpiry() > Date.now()) ||
        actor.role !== "Accountant" ||
        actor.id !== currentOperator()
      )
        throw Error(
          "An authorized development accountant session is required.",
        );
      const v = cmd.value;
      const repeated = next.requests.find((r) => r.workflow?.key === cmd.key);
      if (repeated) {
        if (
          JSON.stringify(repeated.workflow) !==
          JSON.stringify({ ...v, key: cmd.key })
        )
          throw Error("Conflicting request key.");
        return;
      }
      if (!v.reason.trim() || !v.target || !cmd.key)
        throw Error("The proposal requires a target and a reason.");
      request(
        v.kind,
        v.target,
        v.reason,
        undefined,
        v.facts.map(([k, n]) => k + " · " + n).join("\n"),
      );
      next.requests[0].workflow = { ...structuredClone(v), key: cmd.key };
    } else if (cmd.action === "feeRevision") {
      if (actor.role !== "Accountant")
        throw Error("Only the accountant can submit a fee revision.");
      const details = revisionDetails(cmd.target);
      if (
        next.requests.some(
          (r) =>
            r.target === cmd.target &&
            r.revision?.fingerprint === details.fingerprint &&
            ["Pending", "Approved"].includes(r.status),
        )
      )
        return;
      request(
        "Fee structure revision",
        cmd.target,
        details.reason,
        undefined,
        details.proposal,
      );
      next.requests[0].revision = {
        fingerprint: details.fingerprint,
        original: details.original,
      };
    } else if (cmd.action === "invalidateRevision") {
      const r = next.requests.find(
        (x) => x.id === cmd.id && x.revision && x.by === actor.id,
      );
      if (!r || getStructure(r.target).status !== "Draft")
        throw Error("Revision cannot be withdrawn.");
      r.status = "Cancelled";
      event(r.target, "Revision authorization superseded", r.id);
    } else if (cmd.action === "withdrawRequest") {
      const r = next.requests.find(
        (x) => x.id === cmd.id && x.by === actor.id && x.status === "Pending",
      );
      if (!r) throw Error("Only the requester can withdraw a pending request.");
      r.status = "Cancelled";
      event(r.target, "Request withdrawn", r.id);
    } else if (cmd.action === "destination") {
      const c = management().contacts[cmd.recipient];
      if (
        !c ||
        !["mobile", "email", "whatsapp"].includes(cmd.field) ||
        cmd.reason.trim().length < 5
      )
        throw Error("Check the destination and provide a reason.");
      const masked = mask(cmd.field, cmd.value);
      request(
        "Contact change",
        cmd.recipient === "Correspondent" ? "GW-U002" : "management/principal",
        cmd.reason.trim(),
        undefined,
        masked,
      );
      next.requests[0].destination = {
        role: cmd.recipient,
        field: cmd.field,
        masked,
        original: c[cmd.field] || c.mobile,
        version: c.version,
      };
    } else if (cmd.action === "verifyDestination") {
      const r = next.requests.find(
        (x) => x.id === cmd.id && x.school === school,
      );
      if (
        process.env.NODE_ENV === "production" ||
        !r?.destination ||
        r.by === actor.id ||
        r.status !== "Approved" ||
        r.destination.applied
      )
        throw Error(
          "Approved replacement and independent demo verification required.",
        );
      const v = r.destination;
      applyVerified(v.role, v.field, v.masked, v.version, r.id);
      v.applied = true;
      event(r.target, "Contact replacement verified and applied", r.id);
    } else if (cmd.action === "setting") {
      const p = cmd.setting;
      checkProtected(p);
      const previous = protectedValue(p),
        label = describeProtected(p);
      if (cmd.reason.trim().length < 5 || previous === p.value)
        throw Error(
          "Enter a changed value and a reason of at least five characters.",
        );
      const target = "settings/" + p.key;
      for (const old of next.requests)
        if (
          old.target === target &&
          old.status === "Pending" &&
          old.setting?.version !== p.version
        ) {
          old.status = "Cancelled";
          event(target, "Superseded configuration request", old.id);
        }
      request(
        "Configuration change",
        target,
        cmd.reason.trim(),
        undefined,
        label + " · " + previous + " → " + p.value,
      );
      next.requests[0].setting = structuredClone(p);
      appendStaffAudit({
        entity: "School configuration",
        module: "settings",
        category: "Configuration",
        type: "SETTING_CHANGED",
        title: label + " requested",
        ref: next.requests[0].id,
        actor: actor.name,
        role: actor.role,
        reason: cmd.reason,
        changes: [{ field: label, before: previous, after: p.value }],
      });
    } else if (cmd.action === "invite") {
      const input = inviteSchema.parse(cmd.input);
      if (members.some((m) => m.email.toLowerCase() === input.email))
        throw Error(
          "This school membership already exists. Review its invitation details.",
        );
      const id = "GW-" + ref();
      next.members.push({
        school,
        id,
        name: input.name,
        email: input.email,
        notes: input.notes,
        maskedMobile: input.mobile
          ? "•••• " + input.mobile.replace(/\D/g, "").slice(-4)
          : undefined,
        role: input.role,
        status: "Invited",
        mfa: "Unknown",
        created: iso(),
        last: "",
        verified: false,
        invite: privileged(input.role) ? undefined : issue(actor.name),
      });
      if (privileged(input.role))
        request(
          "Privileged invitation",
          id,
          input.notes || "Invitation review",
          input.role,
        );
      else event(id, "Staff invitation queued");
    } else if (cmd.action === "decide") {
      const r = next.requests.find(
        (x) => x.school === school && x.id === cmd.id && x.status === "Pending",
      );
      if (
        !r ||
        r.by === actor.id ||
        (r.target === actor.id && r.kind !== "Contact change")
      )
        throw Error("Independent authorization is required.");
      if (r.workflow) {
        if (!verifiedFeeDecision(r.id, cmd.approve, actor.id))
          throw Error("Independent verification is required.");
      } else if (r.revision) {
        if (
          !verifiedFeeDecision(r.id, cmd.approve, actor.id) ||
          revisionDetails(r.target).fingerprint !== r.revision.fingerprint
        )
          throw Error("Independent request-specific verification is required.");
        if (cmd.approve) r.revision.approvedBy = actor.id;
      } else if (r.destination) {
        if (
          cmd.approve &&
          management().contacts[r.destination.role].version !==
            r.destination.version
        )
          throw Error("Contact has changed. Fresh review required.");
      } else if (r.setting) {
        const previous = protectedValue(r.setting);
        if (cmd.approve) applyProtected(r.setting);
        appendStaffAudit({
          entity: "School configuration",
          module: "settings",
          category: "Configuration",
          type: "SETTING_CHANGED",
          title:
            describeProtected(r.setting) +
            (cmd.approve ? " approved and applied" : " rejected"),
          ref: r.id,
          actor: actor.name,
          role: actor.role,
          initiator: member(r.by)?.name,
          authorizedBy: cmd.approve ? actor.name : undefined,
          reason: r.reason,
          changes: [
            {
              field: describeProtected(r.setting),
              before: previous,
              after: protectedValue(r.setting),
            },
          ],
        });
      } else {
        const m = find(r.target);
        if (cmd.approve) {
          if (r.kind === "Role change") {
            if (m.status !== "Active" || protectedMember(m) || !r.role)
              throw Error("Role change is no longer eligible.");
            m.role = r.role;
            revoke(m.id);
          }
          if (r.kind === "Restore access") {
            if (m.status !== "Suspended")
              throw Error("Restoration is no longer eligible.");
            m.status = "Active";
            if (m.mfa !== "MFA Enabled") m.mfa = "Enrollment Required";
          }
          if (r.kind === "Privileged invitation") m.invite = issue(actor.name);
        }
      }
      r.status = cmd.approve ? "Approved" : "Rejected";
      event(r.target, r.kind + " " + r.status.toLowerCase(), r.id);
    } else {
      const m = find(cmd.target),
        reason = (cmd.reason || "").trim();
      if (
        ["suspend", "role", "restore", "contact"].includes(cmd.action) &&
        reason.length < 5
      )
        throw Error("Enter a reason of at least five characters.");
      switch (cmd.action) {
        case "profile": {
          const name = cmd.value?.trim();
          if (!name || name.length < 2 || name.length > 90)
            throw Error("Enter a valid full name.");
          m.name = name;
          event(m.id, "Profile updated");
          break;
        }
        case "role":
          if (
            m.status !== "Active" ||
            actor.id === m.id ||
            protectedMember(m) ||
            !cmd.role ||
            !roles.includes(cmd.role) ||
            m.role === cmd.role
          )
            throw Error("This role change is restricted.");
          request("Role change", m.id, reason, cmd.role);
          break;
        case "restore":
          if (m.status !== "Suspended")
            throw Error("Only suspended access can be restored.");
          request("Restore access", m.id, reason);
          break;
        case "suspend":
          if (m.status !== "Active" || m.id === actor.id || protectedMember(m))
            throw Error("Essential school access is protected.");
          m.status = "Suspended";
          revoke(m.id);
          next.requests
            .filter(
              (r) =>
                r.school === school &&
                r.target === m.id &&
                r.status === "Pending",
            )
            .forEach((r) => (r.status = "Cancelled"));
          event(m.id, "Staff suspended · " + reason);
          break;
        case "contact":
          if (m.role !== "Correspondent" || !validMobile(cmd.value || ""))
            throw Error("Enter a valid proposed contact number.");
          request(
            "Contact change",
            m.id,
            reason,
            undefined,
            "•••• " + cmd.value!.replace(/\D/g, "").slice(-4),
          );
          next.requests[0].destination = {
            role: "Correspondent",
            field: "mobile",
            original: management().contacts.Correspondent.mobile,
            masked: next.requests[0].proposal!,
            version: management().contacts.Correspondent.version,
          };
          break;
        case "cancel":
          if (m.invite?.status !== "Pending")
            throw Error("Invitation is no longer pending.");
          m.invite.status = "Cancelled";
          m.status = "Archived";
          event(m.id, "Invitation cancelled");
          break;
        case "resend":
          if (
            !m.invite ||
            !["Pending", "Expired", "Cancelled"].includes(m.invite.status) ||
            !["Archived", "Invited"].includes(m.status)
          )
            throw Error("Invitation cannot be replaced.");
          m.status = "Invited";
          if (privileged(m.role)) {
            m.invite.status = "Cancelled";
            request(
              "Privileged invitation",
              m.id,
              "Replacement invitation",
              m.role,
            );
          } else m.invite = issue(actor.name, m.invite.created);
          event(m.id, "Replacement invitation requested");
          break;
        case "reset":
          if (m.status !== "Active")
            throw Error("Recovery requires active membership.");
          event(m.id, "Password recovery requested");
          break;
        case "revoke": {
          const selected = next.sessions.filter(
            (s) =>
              s.school === school &&
              s.member === m.id &&
              !s.revoked &&
              (cmd.value === "all" ||
                (cmd.value === "others"
                  ? s.id !== currentSession(actorId)
                  : s.id === cmd.value)),
          );
          if (!selected.length) throw Error("No eligible sessions remain.");
          selected.forEach((s) => (s.revoked = true));
          event(m.id, "Session revoked · " + selected.length);
          break;
        }
      }
    }
    const added = next.requests.filter(
      (r) => !data.requests.some((x) => x.id === r.id),
    );
    const decisions = next.requests.filter(
      (r) =>
        ["Rejected", "Approved"].includes(r.status) &&
        data.requests.find((x) => x.id === r.id)?.status === "Pending",
    );
    data = next;
    for (const r of added)
      queue(
        "Financial approval request",
        r.id,
        "Independent review requested",
        r.kind + " · " + r.id,
      );
    for (const r of decisions)
      queue(
        "Approval outcome",
        r.id,
        r.kind + " · " + r.status,
        r.id + " · " + r.status,
      );
    notify();
  }
  // Mock callback for a trusted identity provider. No public acceptance endpoint.
  function acceptInvitation(id: string, issued: string, school = schoolId) {
    expire();
    const m = member(id);
    if (
      school !== schoolId ||
      m?.status !== "Invited" ||
      m.invite?.status !== "Pending" ||
      m.invite.created !== issued
    )
      throw Error("Invitation unavailable.");
    data = structuredClone(data);
    const target = member(id)!;
    target.status = "Active";
    target.verified = true;
    target.mfa = "Enrollment Required";
    target.invite!.status = "Accepted";
    data.events.unshift({
      school,
      at: iso(),
      operator: "Demo invitation recipient",
      target: id,
      label: "Invitation accepted",
      ref: id,
    });
    notify();
  }
  return {
    snapshot,
    member,
    scoped,
    can,
    command,
    expire,
    acceptInvitation,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
export const access = createAccessService();
let auditState = access.snapshot();
for (const event of auditState.events) accessAudit(event, auditState);
access.subscribe(() => {
  const next = access.snapshot();
  for (const event of next.events
    .slice(0, next.events.length - auditState.events.length)
    .reverse())
    accessAudit(event, next, auditState);
  auditState = next;
});
export const actorId = process.env.NEXT_PUBLIC_DEMO_STAFF_ID || "GW-U001";
bindAuditOperator(() => access.member(actorId));
const currentOperator = () => actorId;
export const currentSession = (id: string) =>
  ({
    "GW-U001": "desk",
    "GW-U002": "review",
    "GW-U005": "assistant-workstation",
  })[id] || "";
export function sessionActive() {
  return (
    !!access.member(actorId) &&
    access.member(actorId)?.status === "Active" &&
    access
      .snapshot()
      .sessions.some(
        (s) =>
          s.school === schoolId &&
          s.id === currentSession(actorId) &&
          s.member === actorId &&
          !s.revoked,
      )
  );
}
export const permitted = (cap: Cap) =>
  sessionActive() && access.can(actorId, cap);
const routeCaps: Record<string, Cap> = {
  students: "fees.view",
  "collect-fees": "fees.record",
  receipts: "fees.view",
  "fee-ledger": "fees.change",
  "fee-structure": "fees.change",
  "whatsapp-logs": "fees.change",
  employees: "salary.view",
  "salary-ledger": "salary.view",
  expenditure: "expense.record",
  vendors: "vendor.manage",
  "cash-bank": "cash.view",
  "daily-closing": "closing.request",
  reports: "report.view",
  "audit-logs": "audit.view",
  settings: "staff.manage",
};
export function routeAllowed(slug: string) {
  if (!sessionActive()) return false;
  if (slug === "dashboard" || slug === "settings") return true;
  if (slug === "staff-access")
    return permitted("staff.view") || permitted("access.authorize");
  return !!routeCaps[slug] && permitted(routeCaps[slug]);
}
export async function submitAccess(cmd: Command) {
  await new Promise((r) => setTimeout(r, 140));
  if (!sessionActive()) throw Error("Session access is restricted.");
  access.command(actorId, cmd);
}
