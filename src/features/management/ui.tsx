"use client";
import { openingPreview, closingPreview } from "./financial";
import { getDay } from "@/services/daily-closing";
import { Paper as DailyPaper } from "@/features/closing/slip";
import { ReportPaper } from "@/features/reports/document";
import type { ReportAttachment } from "./store";
import { useState } from "react";
import Link from "next/link";
import { ShieldCheck, UserRound, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { Card, Field, Row, Switch, message } from "@/features/settings/shared";
import {
  access,
  actorId,
  permitted,
  submitAccess,
} from "@/services/staff-access";
import { useAccess } from "@/features/access/shared";
import {
  roles,
  channels,
  kinds,
  rules,
  mandatory,
  mask,
  address,
  profile,
  preference,
  delivery,
  eligible,
  queue,
  type Role,
  type Channel,
  type Kind,
  type Destination,
  type NotificationEvent,
} from "./store";
import "./management.css";
import { useManagement } from "./use-management";
function accountant() {
  if (!permitted("staff.manage"))
    throw Error("Management configuration access restricted.");
}
function run(fn: () => void) {
  try {
    accountant();
    fn();
  } catch (e) {
    toast.error(message(e));
  }
}
type Edit = "profile" | "destination" | "verification";
function ContactForm({
  role,
  mode,
  close,
}: {
  role: Role;
  mode: Edit;
  close: () => void;
}) {
  const c = useManagement().contacts[role],
    [v, set] = useState(c),
    [field, F] = useState<Destination>("mobile"),
    [value, V] = useState(""),
    [reason, R] = useState(""),
    [review, S] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  return (
    <Modal
      kind="student-sheet mg-contact-sheet"
      title={
        mode === "profile"
          ? "Edit " + role + " contact"
          : mode === "destination"
            ? "Request " + role + " contact change"
            : "Contact verification"
      }
      onClose={close}
    >
      <form
        className="dialog-body set-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          try {
            accountant();
            if (mode === "profile")
              profile(role, v.name, v.designation, v.active, v.version);
            else {
              const masked = mask(field, value);
              if (!review) {
                if (reason.trim().length < 5)
                  throw Error("Enter a reason of at least five characters.");
                S(masked);
                return;
              }
              if (c.version !== v.version)
                throw Error("Contact changed. Reopen this request.");
              B(true);
              await submitAccess({
                action: "destination",
                recipient: role,
                field,
                value,
                reason,
              });
            }
            toast.success(
              mode === "profile"
                ? "Contact saved"
                : "Pending independent authorization",
            );
            close();
          } catch (e) {
            E(message(e));
          } finally {
            B(false);
          }
        }}
      >
        {mode === "verification" ? (
          <>
            <Row title="Registered mobile" detail={c.mobile + " · Verified"} />
            <Row title="Official email" detail={c.email + " · Verified"} />
            <p>
              Replacement destinations require an approved change and
              independent verification. Live verification is unavailable in this
              demonstration.
            </p>
          </>
        ) : mode === "profile" ? (
          <>
            <Field title="Full name">
              <input
                required
                value={v.name}
                onChange={(e) => set({ ...v, name: e.target.value })}
              />
            </Field>
            <Field title="Designation">
              <input
                required
                value={v.designation}
                onChange={(e) => set({ ...v, designation: e.target.value })}
              />
            </Field>
            {role === "Principal" && (
              <Switch
                title="Active recipient"
                on={v.active}
                change={() => set({ ...v, active: !v.active })}
              />
            )}
          </>
        ) : review ? (
          <>
            <Row title="Registered destination" detail={c[field] || c.mobile} />
            <Row title="Proposed destination" detail={review} />
            <Row title="Reason" detail={reason} />
            <Row
              title="Requesting accountant"
              detail={access.member(actorId)?.name}
            />
            <p>
              The registered correspondent authorizes this change. Verification
              of the replacement is required before activation.
            </p>
            <Button onClick={() => S("")}>Back to Edit</Button>
          </>
        ) : (
          <>
            <Field title="Destination">
              <select aria-label="Destination"
                value={field}
                onChange={(e) => {
                  F(e.target.value as Destination);
                  V("");
                }}
              >
                {["mobile", "whatsapp", "email"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field title={"Proposed " + field}>
              <input
                type={field === "email" ? "email" : "tel"}
                required
                value={value}
                onChange={(e) => V(e.target.value)}
              />
            </Field>
            <Field title="Reason">
              <textarea
                required
                minLength={5}
                value={reason}
                onChange={(e) => R(e.target.value)}
              />
            </Field>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {mode !== "verification" && (
          <Button variant="default" type="submit" disabled={busy}>
            {mode === "profile"
              ? "Save contact"
              : review
                ? "Submit for Approval"
                : "Review change"}
          </Button>
        )}
        <Button onClick={close}>
          {mode === "verification" ? "Close" : "Cancel"}
        </Button>
      </form>
    </Modal>
  );
}
export function ManagementContacts() {
  const d = useManagement(),
    directory = useAccess(),
    [form, F] = useState<{ role: Role; mode: Edit }>(),
    [history, H] = useState<Role>();
  return (
    <>
      <div className="mg-cards">
        {roles.map((role) => {
          const c = d.contacts[role];
          return (
            <Card
              key={role}
              title={role}
              hint={
                role === "Principal"
                  ? "Financial information recipient"
                  : "Independent Financial Authorizer"
              }
            >
              {role === "Principal" ? <UserRound /> : <ShieldCheck />}
              <h3>{c.name}</h3>
              <small>
                {c.designation} · {c.active ? "Active" : "Inactive"}
              </small>
              {[
                ["Registered mobile", c.mobile + " · Verified"],
                ["WhatsApp", c.whatsapp || "Uses registered mobile"],
                ["Official email", c.email + " · Verified"],
                ["Last verified", new Date(c.verified).toLocaleString()],
                ["Last updated", new Date(c.updated).toLocaleString()],
              ].map(([k, v]) => (
                <Row key={k} title={k} detail={v} />
              ))}
              <div className="actions">
                {(["profile", "destination", "verification"] as const).map(
                  (m, i) => (
                    <Button key={m} onClick={() => F({ role, mode: m })}>
                      {
                        [
                          "Edit Contact",
                          "Request Contact Change",
                          "Verify Contact",
                        ][i]
                      }
                    </Button>
                  ),
                )}
                <Button onClick={() => H(role)}>Communication history</Button>
                <Link href="/settings?section=notifications">
                  Manage notifications
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
      <Card title="Contact change requests">
        {directory.requests.filter((x) => x.destination).length === 0 && (
          <p>No management contact changes requested.</p>
        )}
        {directory.requests
          .filter((x) => x.destination)
          .map((r) => (
            <Row
              key={r.id}
              title={r.destination!.role + " · " + r.destination!.field}
              detail={r.id + " · " + r.proposal + " · " + r.reason}
            >
              <span>
                {r.status === "Approved" && !r.destination!.applied
                  ? "Awaiting replacement verification"
                  : r.destination!.applied
                    ? "Applied"
                    : r.status}
              </span>
            </Row>
          ))}
      </Card>
      {form && <ContactForm {...form} close={() => F(undefined)} />}{" "}
      {history && (
        <Modal
          title="Management communication history"
          kind="student-sheet"
          onClose={() => H(undefined)}
        >
          <div className="dialog-body set-scroll">
            <History initial={history} />
          </div>
        </Modal>
      )}
    </>
  );
}
export function ManagementNotifications() {
  const d = useManagement();
  return (
    <>
      <Card
        title="Management notification preferences"
        hint="Select recipients and channels for each event. Mandatory SMS authorizations use the verified correspondent only."
      >
        <div className="mg-tablewrap">
          <table>
            <thead>
              <tr>
                {["Notification type", ...roles, "Channel", "Trigger"].map(
                  (k) => (
                    <th key={k}>{k}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {kinds.map((k) => (
                <tr key={k}>
                  <th>{k}</th>
                  {roles.map((r) => (
                    <td key={r}>
                      <input
                        type="checkbox"
                        aria-label={r + " · " + k}
                        checked={d.prefs[k][r]}
                        disabled={mandatory(k)}
                        onChange={(e) =>
                          run(() =>
                            preference(k, {
                              ...d.prefs[k],
                              [r]: e.target.checked,
                            }),
                          )
                        }
                      />
                      {mandatory(k) && (
                        <small>
                          {r === "Principal" ? "Restricted" : "Required"}
                        </small>
                      )}
                    </td>
                  ))}
                  <td>
                    {rules[k].map((ch) => (
                      <label key={ch}>
                        <input
                          type="checkbox"
                          aria-label={k + " · " + ch}
                          disabled={mandatory(k)}
                          checked={d.prefs[k].channels.includes(ch)}
                          onChange={(e) =>
                            run(() =>
                              preference(k, {
                                ...d.prefs[k],
                                channels: e.target.checked
                                  ? [...d.prefs[k].channels, ch]
                                  : d.prefs[k].channels.filter((x) => x !== ch),
                              }),
                            )
                          }
                        />
                        {ch}
                      </label>
                    ))}
                  </td>
                  <td>
                    {k.includes("Custom")
                      ? "On request"
                      : k.includes("Monthly")
                        ? "When shared"
                        : k.includes("closing") || k.includes("Daily")
                          ? "After finalization"
                          : k.includes("opening")
                            ? "After authorization"
                            : "On event"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Communication channels">
        {channels.map((ch) => (
          <details className="mg-channel" key={ch}>
            <summary>{ch} · Demonstration Only</summary>
            <p>
              Local queue available. Provider delivery and reconciliation
              require backend integration.
            </p>
          </details>
        ))}
      </Card>
      <NotificationPreviews />
      <History />
    </>
  );
}
function NotificationPreviews() {
  const [kind, select] = useState<"opening" | "closing">("opening");
  const [channel, setChannel] = useState<"Email" | "WhatsApp">("Email");
  const closed = getDay("2026-10-30").versions[0];
  const sample =
    kind === "opening"
      ? openingPreview(
          "SAMPLE-OPEN",
          "2026-10-30",
          "30 Oct 2026, 9:00 AM",
          [
            {
              id: "cash",
              name: "Cash counter",
              kind: "cash",
              expected: 5000000,
              observed: 5000000,
            },
            {
              id: "bank",
              name: "Bank",
              kind: "bank",
              expected: 2105000000,
              observed: 2105000000,
            },
          ],
          "No discrepancies recorded",
        )
      : closed && closingPreview(closed);
  return (
    <Card
      title="Day opening and closing previews"
      hint="Sample management messages. Previewing a message does not queue it for delivery."
    >
      <div className="set-grid">
        <Field title="Financial event">
          <select aria-label="Financial event"
            value={kind}
            onChange={(e) => select(e.target.value as typeof kind)}
          >
            <option value="opening">Day opening</option>
            <option value="closing">Finalized daily closing</option>
          </select>
        </Field>
        <Field title="Preview channel">
          <select aria-label="Preview channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value as typeof channel)}
          >
            <option>Email</option>
            <option>WhatsApp</option>
          </select>
        </Field>
      </div>
      {sample && (
        <div className="set-note">
          <strong>{sample.subject}</strong>
          <p className="mg-body">
            {channel === "Email" ? sample.summary : sample.compact}
          </p>
        </div>
      )}
      {kind === "closing" && closed && channel === "Email" && (
        <details>
          <summary>Preview daily financial slip</summary>
          <div className="mg-tablewrap">
            <DailyPaper s={closed.snapshot} v={closed} />
          </div>
        </details>
      )}
    </Card>
  );
}
export function History({ initial }: { initial?: Role }) {
  const d = useManagement(),
    [role, R] = useState<string>(initial || ""),
    [ch, C] = useState(""),
    [kind, K] = useState(""),
    [status, S] = useState(""),
    [from, F] = useState(""),
    [to, T] = useState(""),
    [id, I] = useState("");
  const filtered = d.events.filter(
      (e) =>
        (!role || e.role === role) &&
        (!ch || e.channel === ch) &&
        (!kind || e.kind === kind) &&
        (!status || e.attempts.at(-1)?.status === status) &&
        (!from || e.at.slice(0, 10) >= from) &&
        (!to || e.at.slice(0, 10) <= to),
    ),
    event = d.events.find((e) => e.id === id);
  return (
    <Card title="Management communication history">
      <div className="set-grid">
        {[
          { title: "Recipient", value: role, set: R, items: roles },
          { title: "Channel", value: ch, set: C, items: channels },
          { title: "Type", value: kind, set: K, items: kinds },
          {
            title: "Delivery status",
            value: status,
            set: S,
            items: [
              "Queued",
              "Processing",
              "Submitted to Provider",
              "Delivered",
              "Failed",
              "Cancelled",
              "Reconciliation required",
            ],
          },
        ].map((f) => (
          <Field key={f.title} title={f.title}>
            <select value={f.value} onChange={(e) => f.set(e.target.value)}>
              <option value="">All</option>
              {f.items.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        ))}
        <Field title="From date">
          <input type="date" value={from} onChange={(e) => F(e.target.value)} />
        </Field>
        <Field title="To date">
          <input type="date" value={to} onChange={(e) => T(e.target.value)} />
        </Field>
      </div>
      {!filtered.length && <p>No communications match these filters.</p>}
      {filtered.map((e) => (
        <Row
          key={e.id}
          title={e.subject}
          detail={[
            new Date(e.at).toLocaleString(),
            e.kind,
            e.role,
            e.destination,
            e.channel,
            e.ref,
            e.attempts.at(-1)?.status,
          ].join(" · ")}
        >
          <Button onClick={() => I(e.id)}>View notification</Button>
        </Row>
      ))}
      {event && <EventDialog e={event} close={() => I("")} />}
    </Card>
  );
}
function EventDialog({
  e,
  close,
}: {
  e: NotificationEvent;
  close: () => void;
}) {
  const last = e.attempts.at(-1)!;
  return (
    <Modal title={e.channel + " preview"} onClose={close}>
      <div className="dialog-body set-form">
        <Row title={e.subject} detail={e.role + " · " + e.destination} />
        <p className="mg-body">{e.body}</p>
        {e.attachment && (
          <details>
            <summary>Preview shared report</summary>
            {e.attachment.type === "daily" ? (
              <DailyPaper s={e.attachment.snapshot} v={e.attachment.closed} />
            ) : (
              <ReportPaper
                doc={e.attachment.document}
                s={e.attachment.document.sections}
                n={1}
                total={1}
              />
            )}
          </details>
        )}
        {e.report?.startsWith("DC-") && (
          <Link
            href={
              "/daily-closing?date=" +
              e.report.slice(3, 7) +
              "-" +
              e.report.slice(7, 9) +
              "-" +
              e.report.slice(9, 11) +
              "&closed=" +
              e.report
            }
          >
            View daily financial slip
          </Link>
        )}
        <small>
          {e.id} · {e.ref}
        </small>
        {e.attempts.map((a, i) => (
          <Row
            key={i}
            title={a.status}
            detail={a.at + " · " + (a.reason || "Demo history")}
          />
        ))}
        {last.status === "Failed" && (
          <Button onClick={() => run(() => delivery(e.id, "retry"))}>
            Retry Notification
          </Button>
        )}
        {process.env.NODE_ENV === "development" && last.status === "Queued" && (
          <div className="actions">
            <Button onClick={() => run(() => delivery(e.id, "failure"))}>
              Simulate provider failure
            </Button>
            <Button onClick={() => run(() => delivery(e.id, "unknown"))}>
              Simulate unknown outcome
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
export function Share({
  title,
  period,
  status,
  sections,
  reference,
  kind,
  preview,
  attachment,
  initial = false,
  disabled = false,
}: {
  title: string;
  period: string;
  status: string;
  sections: string[];
  reference: string;
  kind: Kind;
  preview: React.ReactNode;
  attachment: ReportAttachment;
  initial?: boolean;
  disabled?: boolean;
}) {
  const [open, O] = useState(initial),
    [channel, C] = useState<Channel>("Email"),
    [selected, S] = useState<Role[]>(() =>
      roles.filter((r) => eligible(kind, r, "Email")),
    ),
    [note, N] = useState(""),
    [error, E] = useState(""),
    [key, K] = useState(() => crypto.randomUUID());
  useManagement();
  function choose(ch: Channel) {
    C(ch);
    S(roles.filter((r) => eligible(kind, r, ch)));
  }
  return (
    <>
      <Button
        disabled={disabled}
        onClick={() => {
          choose("Email");
          N("");
          E("");
          K(crypto.randomUUID());
          O(true);
        }}
      >
        <Mail size={15} />
        Send to Management
      </Button>
      {open && (
        <Modal
          title="Share financial report"
          kind="mg-share-dialog"
          onClose={() => O(false)}
        >
          <form
            className="dialog-body set-form set-scroll"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                if (
                  !permitted("report.export") ||
                  !selected.length ||
                  selected.some((r) => !eligible(kind, r, channel))
                )
                  throw Error("Select eligible verified recipients.");
                const added = queue(
                  kind,
                  reference,
                  title,
                  [period, status, "Sections · " + sections.join(", "), note]
                    .filter(Boolean)
                    .join("\n"),
                  {
                    roles: selected,
                    channels: [channel],
                    report: reference,
                    key,
                    attachment,
                  },
                );
                if (!added.length)
                  throw Error("This share has already been queued.");
                toast.success(
                  "Management communication queued in demonstration",
                );
                O(false);
              } catch (e) {
                E(message(e));
              }
            }}
          >
            <Row title={title} detail={period + " · " + status} />
            <Row title="Report sections" detail={sections.join(", ")} />
            <Field title="Communication channel">
              <select aria-label="Communication channel"
                value={channel}
                onChange={(e) => choose(e.target.value as Channel)}
              >
                {(["Email", "WhatsApp"] as const)
                  .filter((ch) =>
                    (rules[kind] as readonly string[]).includes(ch),
                  )
                  .map((ch) => (
                    <option key={ch}>{ch}</option>
                  ))}
              </select>
            </Field>
            {roles.map((r) => (
              <label key={r}>
                <input
                  type="checkbox"
                  checked={selected.includes(r)}
                  disabled={!eligible(kind, r, channel)}
                  onChange={(e) =>
                    S(
                      e.target.checked
                        ? [...selected, r]
                        : selected.filter((x) => x !== r),
                    )
                  }
                />{" "}
                {r} · {address(r, channel)}
              </label>
            ))}
            <Field title="Accountant message (optional)">
              <textarea
                maxLength={400}
                value={note}
                onChange={(e) => N(e.target.value)}
              />
            </Field>
            <details>
              <summary>Preview report</summary>
              {preview}
            </details>
            <small>
              Demonstration queue · Secure document delivery requires the
              backend.
            </small>
            {error && <p role="alert">{error}</p>}
            <Button variant="default" type="submit" disabled={!selected.length}>
              Queue management notification
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
