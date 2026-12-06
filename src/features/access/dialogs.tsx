"use client";
import { useManagement } from "@/features/management/use-management";
import { useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { toast } from "sonner";
import { Button, Modal, State } from "@/components/ui/primitives";
import { Field, Totals, message } from "@/features/fees/shared";
import {
  actorId,
  currentSession,
  submitAccess,
  type Command,
} from "@/services/staff-access";
import {
  descriptions,
  inviteSchema,
  roles,
  stamp,
  type InviteInput,
  type Member,
  type Role,
} from "./model";
import {
  Activity,
  Comparison,
  Identity,
  Matrix,
  Status,
  useAccess,
  type Action,
} from "./shared";
function useSubmit(close: () => void) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(cmd: Command, label: string) {
    setBusy(true);
    setError("");
    try {
      await submitAccess(cmd);
      toast.success(label);
      close();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error };
}
export function InviteDrawer({ close }: { close: () => void }) {
  const [review, setReview] = useState(false);
  const f = useForm<InviteInput>({
      resolver: zodResolver(inviteSchema),
      defaultValues: {
        name: "",
        email: "",
        role: "Accounts Assistant",
        mobile: "",
        notes: "",
      },
    }),
    v = useWatch({ control: f.control }) as InviteInput,
    s = useSubmit(close),
    data = useAccess();
  return (
    <Modal
      title={review ? "Review Invitation" : "Invite Staff"}
      description="Invitation-only access · Greenwood School"
      kind="sa-sheet"
      onClose={close}
    >
      <form
        className="dialog-body sa-form"
        onSubmit={f.handleSubmit((input) => {
          if (data.members.some((m) => m.email.toLowerCase() === input.email)) {
            f.setError("email", {
              message: "This school membership already exists.",
            });
            setReview(false);
            return;
          }
          if (review)
            void s.run(
              { action: "invite", input },
              "Staff invitation requested.",
            );
          else setReview(true);
        })}
      >
        {review ? (
          <Totals
            items={[
              ["Full name", v.name],
              ["Registered email", v.email],
              ["Assigned role", v.role],
              ["School access", "Greenwood School"],
              [
                "Mobile",
                v.mobile ? "•••• " + v.mobile.slice(-4) : "Not provided",
              ],
              ["Notes", v.notes || "—"],
            ]}
          />
        ) : (
          <>
            <Field title="Full name">
              <input {...f.register("name")} required maxLength={90} />
            </Field>
            <Field title="Email address">
              <input type="email" {...f.register("email")} required />
            </Field>
            <Field title="Mobile number (optional)">
              <input type="tel" {...f.register("mobile")} />
            </Field>
            <Field title="Assigned role">
              <select aria-label="Assigned role" {...f.register("role")}>
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field title="School access">
              <input value="Greenwood School" readOnly />
            </Field>
            <Field title="Notes (optional)">
              <textarea {...f.register("notes")} maxLength={400} />
            </Field>
          </>
        )}
        <div className="sa-note">
          <b>{v.role}</b>
          <p>{descriptions[v.role]}</p>
          {["Accountant", "Correspondent"].includes(v.role) && (
            <p>
              Independent approval is required before queuing this invitation.
            </p>
          )}
        </div>
        <small>
          Demonstration only. Email delivery and secure acceptance require the
          future authentication provider.
        </small>
        {Object.entries(f.formState.errors).map(([k, e]) => (
          <p role="alert" key={k}>
            {e.message}
          </p>
        ))}
        {s.error && <p role="alert">{s.error}</p>}
        <div className="actions">
          {review && <Button onClick={() => setReview(false)}>Back</Button>}
          <Button type="submit" variant="default" disabled={s.busy}>
            {s.busy
              ? "Submitting…"
              : review
                ? "Request Invitation"
                : "Review Invitation"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function StaffDialog({
  m,
  action,
  close,
  open,
}: {
  m: Member;
  action: Action;
  close: () => void;
  open: (a: Action) => void;
}) {
  const contact = useManagement().contacts.Correspondent;
  const d = useAccess(),
    [tab, setTab] = useState(
      action === "Review Permissions"
        ? "Permissions"
        : action === "View Access History"
          ? "Activity"
          : "Overview",
    ),
    [role, setRole] = useState<Role>(roles.find((r) => r !== m.role)!),
    [reason, note] = useState(""),
    [value, setValue] = useState(action === "Edit Profile" ? m.name : ""),
    [session, choose] = useState(""),
    s = useSubmit(close);
  const sessions = d.sessions.filter((x) => x.member === m.id),
    events = d.events.filter((x) => x.target === m.id),
    pending = d.requests.filter((x) => x.target === m.id);
  const facts = (
    <Totals
      items={[
        ["User reference", m.id],
        ["Assigned role", m.role],
        ["School", "Greenwood School"],
        ["Account status", m.status],
        ["Membership created", stamp(m.created)],
        ["Mobile", m.maskedMobile || "Not provided"],
        ["Notes", m.notes || "—"],
        ["Last activity", stamp(m.last)],
        ["Invitation", m.invite?.status || "No invitation on file"],
      ]}
    />
  );
  if (
    ["View Staff", "Review Permissions", "View Access History"].includes(action)
  )
    return (
      <Modal
        title={m.name}
        description={m.id + " · " + m.role + " · Greenwood School"}
        kind="sa-sheet"
        onClose={close}
      >
        <div className="dialog-body sa-form">
          <Identity m={m} />
          <Status value={m.status} />
          <div className="sa-tabs">
            {["Overview", "Permissions", "Security", "Activity"].map((t) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === "Overview" ? (
            <>
              {facts}
              {m.invite && (
                <Button onClick={() => open("Invitation Details")}>
                  Invitation Details
                </Button>
              )}
              {pending.map((r) => (
                <p key={r.id}>
                  {r.kind} · {r.status} · {r.id}
                </p>
              ))}
            </>
          ) : tab === "Permissions" ? (
            <>
              <p>
                {m.status === "Active"
                  ? "Effective role permissions"
                  : "Assigned template · membership access disabled"}
              </p>
              <Matrix role={m.role} />
            </>
          ) : tab === "Security" ? (
            <>
              <Totals
                items={[
                  ["Email verification", m.verified ? "Verified" : "Unknown"],
                  ["Login MFA", m.mfa],
                  [
                    "Active demo sessions",
                    String(sessions.filter((x) => !x.revoked).length),
                  ],
                ]}
              />
              <Button onClick={() => open("View Sessions")}>
                View Sessions
              </Button>
            </>
          ) : (
            <>
              <Activity events={events} />
              <Link className="text-link" href={"/audit-logs?target=" + m.id}>
                View Audit History →
              </Link>
            </>
          )}
        </div>
      </Modal>
    );
  if (action === "Invitation Details")
    return (
      <Modal title={action} onClose={close}>
        <div className="dialog-body sa-form">
          <Identity m={m} />
          {m.invite && (
            <>
              <Totals
                items={[
                  ["Proposed role", m.role],
                  ["Invited by", m.invite.by],
                  ["Created", stamp(m.invite.created)],
                  ["Expires", stamp(m.invite.expires)],
                  ["Status", m.invite.status],
                ]}
              />
              {m.invite.status !== "Accepted" && (
                <div className="actions">
                  <Button
                    onClick={() =>
                      open(
                        m.invite!.status === "Pending"
                          ? "Resend Invitation"
                          : "Request New Invitation",
                      )
                    }
                  >
                    {m.invite.status === "Pending"
                      ? "Resend Invitation"
                      : "Request New Invitation"}
                  </Button>
                  {m.invite.status === "Pending" && (
                    <Button onClick={() => open("Cancel Invitation")}>
                      Cancel Invitation
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    );
  if (action === "View Sessions" || action === "Revoke Sessions")
    return (
      <Modal
        title={session ? "Confirm session revocation" : "Session management"}
        description={m.name + " · Demonstration sessions"}
        kind={session ? "" : "sa-sheet"}
        onClose={close}
      >
        <div className="dialog-body sa-form">
          {session ? (
            <>
              <p>
                Revoke{" "}
                {session === "all"
                  ? "all sessions"
                  : session === "others"
                    ? "other sessions"
                    : "the selected session"}{" "}
                for {m.name}? Revoking the current session restricts this demo
                workspace.
              </p>
              <Button onClick={() => choose("")}>Back</Button>
              <Button
                disabled={s.busy}
                onClick={() =>
                  s.run(
                    { action: "revoke", target: m.id, value: session },
                    "Demo session revocation confirmed.",
                  )
                }
              >
                Confirm revocation
              </Button>
            </>
          ) : (
            <>
              {sessions.length ? (
                sessions.map((x) => (
                  <div className="sa-note" key={x.id}>
                    <strong>{x.device}</strong>{" "}
                    <Status value={x.revoked ? "Revoked" : "Active"} />
                    {x.id === currentSession(actorId) && (
                      <small> Current session</small>
                    )}
                    <p>
                      Created {stamp(x.created)}
                      <br />
                      Last activity {stamp(x.last)}
                    </p>
                    {!x.revoked && (
                      <Button onClick={() => choose(x.id)}>
                        Revoke Session
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <State title="Session information unavailable" />
              )}
              <div className="actions">
                {sessions.some(
                  (x) => !x.revoked && x.id !== currentSession(actorId),
                ) && (
                  <Button onClick={() => choose("others")}>
                    Revoke Other Sessions
                  </Button>
                )}
                {sessions.some((x) => !x.revoked) && (
                  <Button onClick={() => choose("all")}>
                    Revoke All Sessions
                  </Button>
                )}
              </div>
            </>
          )}
          {s.error && <p role="alert">{s.error}</p>}
        </div>
      </Modal>
    );
  const command = {
    "Edit Profile": "profile",
    "Request Role Change": "role",
    "Request Access Restoration": "restore",
    "Suspend Access": "suspend",
    "Request Password Reset": "reset",
    "Request Contact Change": "contact",
    "Cancel Invitation": "cancel",
    "Resend Invitation": "resend",
    "Request New Invitation": "resend",
  } as const;
  const key = command[action as keyof typeof command];
  const hints: Record<string, string> = {
    role: "The current role remains effective until independent authorization.",
    restore:
      "Restoration requires independent review. Revoked sessions remain closed.",
    suspend:
      "Access stops immediately and demo sessions are revoked. Historical financial records are retained.",
    contact:
      "The existing trusted method must authorize replacement. The new contact requires verification before activation. An unavailable original contact requires verified school recovery.",
    reset:
      "The future authentication provider will send a secure recovery link to the registered email. This demo records the request only.",
    cancel:
      "Cancelling invalidates the pending invitation and retains its history.",
    resend:
      "The previous invitation will be replaced. Email delivery is simulated.",
  };
  function submit(e: FormEvent) {
    e.preventDefault();
    void s.run(
      { action: key, target: m.id, role, reason, value },
      {
        role: "Role change request submitted.",
        restore: "Restoration request submitted.",
        contact: "Correspondent contact change requested.",
        suspend: "Staff access suspended.",
        reset: "Password reset requested.",
        profile: "Staff profile updated.",
        cancel: "Invitation cancelled.",
        resend: "Replacement invitation requested.",
      }[key],
    );
  }
  return (
    <Modal
      title={action}
      description={m.name + " · " + m.role + " · " + m.status}
      onClose={close}
    >
      <form className="dialog-body sa-form" onSubmit={submit}>
        <Identity m={m} />
        {hints[key] && <p className="sa-note">{hints[key]}</p>}
        {key === "role" && (
          <>
            <Field title="Proposed role">
              <select
                aria-label="Proposed role"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                {roles
                  .filter((r) => r !== m.role)
                  .map((r) => (
                    <option key={r}>{r}</option>
                  ))}
              </select>
            </Field>
            <Comparison before={m.role} after={role} />
          </>
        )}
        {key === "profile" && (
          <Field title="Full name">
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
          </Field>
        )}
        {key === "contact" && (
          <>
            <p>Existing registered contact · {contact.mobile}</p>
            <Field title="Proposed contact">
              <input
                type="tel"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            </Field>
          </>
        )}
        {["role", "contact", "restore", "suspend"].includes(key) && (
          <Field
            title={
              key === "contact"
                ? "Reason and supporting information"
                : "Reason for change"
            }
          >
            <textarea
              required
              minLength={5}
              maxLength={400}
              value={reason}
              onChange={(e) => note(e.target.value)}
            />
          </Field>
        )}
        {s.error && <p role="alert">{s.error}</p>}
        <div className="actions">
          <Button onClick={close}>Back</Button>
          <Button
            className={key === "suspend" || key === "cancel" ? "sa-danger" : ""}
            type="submit"
            variant="default"
            disabled={s.busy}
          >
            {s.busy
              ? "Submitting…"
              : key === "profile"
                ? "Save Profile"
                : action}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
