"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Badge, State } from "@/components/ui/primitives";
import { access, actorId, permitted } from "@/services/staff-access";
import {
  capLabel,
  caps,
  groups,
  initials,
  stamp,
  type Cap,
  type Member,
  type Role,
  type AccessEvent,
} from "./model";
export function useAccess() {
  useEffect(() => {
    access.expire();
    const timer = setInterval(access.expire, 30_000);
    return () => clearInterval(timer);
  }, []);
  return useSyncExternalStore(
    access.subscribe,
    access.snapshot,
    access.snapshot,
  );
}
export function Status({ value }: { value: string }) {
  return (
    <Badge
      tone={
        ["Active", "Verified", "MFA Enabled", "Accepted", "Approved"].includes(
          value,
        )
          ? "green"
          : ["Pending", "Invited", "Enrollment Required", "Expired"].includes(
                value,
              )
            ? "amber"
            : ["Suspended", "Rejected", "Revoked"].includes(value)
              ? "red"
              : "gray"
      }
    >
      {value}
    </Badge>
  );
}
export function Identity({ m }: { m: Member }) {
  return (
    <span className="sa-identity">
      <span className="avatar">{initials(m.name)}</span>
      <span>
        <strong>
          {m.name} {m.id === actorId && <small className="sa-you">You</small>}
        </strong>
        <small>{m.email}</small>
      </span>
    </span>
  );
}
export function Matrix({ role }: { role: Role }) {
  return (
    <div className="sa-groups">
      {Object.entries(groups).map(([group, entries]) => {
        const allowed = Object.keys(entries).filter((c) =>
          caps(role).includes(c as Cap),
        );
        return (
          <details key={group}>
            <summary>
              {group}
              <small>
                {allowed.length ? allowed.length + " enabled" : "No Access"}
              </small>
            </summary>
            <div>
              {Object.entries(entries).map(([c, label]) => (
                <div className="sa-line" key={c}>
                  <span>{label}</span>
                  <Badge tone={allowed.includes(c) ? "blue" : "gray"}>
                    {allowed.includes(c)
                      ? {
                          view: "View",
                          record: "Record",
                          export: "Export",
                          authorize: "Authorize",
                          change: "Request Changes",
                          request: "Request Changes",
                          manage: "Manage",
                        }[c.split(".")[1]] || "Enabled"
                      : "No Access"}
                  </Badge>
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}
export function Comparison({ before, after }: { before: Role; after: Role }) {
  const diff = (a: Role, b: Role) =>
    caps(a)
      .filter((c) => !caps(b).includes(c))
      .map(capLabel);
  return (
    <CapabilityChanges
      granted={diff(after, before)}
      removed={diff(before, after)}
    />
  );
}
export function CapabilityChanges({
  granted,
  removed,
}: {
  granted: string[];
  removed: string[];
}) {
  return (
    <div className="sa-note sa-fade">
      <strong>Newly granted</strong>
      <p>{granted.join(" · ") || "None"}</p>
      <strong>Removed</strong>
      <p>{removed.join(" · ") || "None"}</p>
    </div>
  );
}
export function Activity({ events }: { events: AccessEvent[] }) {
  return events.length ? (
    <ol className="sa-events">
      {[...events]
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((e, i) => (
          <li key={e.ref + i}>
            <strong>{e.label}</strong>
            <small>
              {stamp(e.at)} · {e.operator}
            </small>
            <small>
              {e.target} · {e.ref}
            </small>
          </li>
        ))}
    </ol>
  ) : (
    <State title="No access activity recorded" />
  );
}
export type Action =
  | "View Staff"
  | "Edit Profile"
  | "Review Permissions"
  | "Request Role Change"
  | "Request Password Reset"
  | "View Sessions"
  | "Revoke Sessions"
  | "Suspend Access"
  | "Request Access Restoration"
  | "Invitation Details"
  | "Resend Invitation"
  | "Request New Invitation"
  | "Cancel Invitation"
  | "View Access History"
  | "Request Contact Change";
export function actions(m: Member): Action[] {
  const result: Action[] = [
    "View Staff",
    "Review Permissions",
    "View Access History",
  ];
  if (!permitted("staff.manage")) return result;
  if (m.invite) result.push("Invitation Details");
  result.push("Edit Profile");
  if (m.status === "Active") {
    result.push("Request Password Reset", "View Sessions");
    if (access.snapshot().sessions.some((s) => s.member === m.id && !s.revoked))
      result.push("Revoke Sessions");
    const essential =
      ["Accountant", "Correspondent"].includes(m.role) &&
      access
        .snapshot()
        .members.filter(
          (x) =>
            x.school === m.school && x.role === m.role && x.status === "Active",
        ).length === 1;
    if (m.id !== actorId && !essential)
      result.push("Request Role Change", "Suspend Access");
  }
  if (m.status === "Suspended") result.push("Request Access Restoration");
  if (m.invite?.status === "Pending")
    result.push("Resend Invitation", "Cancel Invitation");
  if (m.invite && ["Expired", "Cancelled"].includes(m.invite.status))
    result.push("Request New Invitation");
  return result;
}
export function Restricted() {
  return (
    <section className="panel">
      <State title="Access Restricted">
        Your current school membership and session must authorize this
        operation.
      </State>
    </section>
  );
}
