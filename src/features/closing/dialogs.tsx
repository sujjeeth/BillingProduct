"use client";
import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button, Badge } from "@/components/ui/primitives";
import { Frame } from "@/features/payables/forms";
import { Field, message } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { money } from "@/lib/finance";
import {
  acknowledge,
  submit,
  withdraw,
  resend,
  canReopen,
  reopen,
  mail,
  retryFinalization,
  allDates,
  getDay,
} from "@/services/daily-closing";
import { day, treasurySnapshot } from "@/services/treasury-store";
import { amount } from "./slip";
import {
  difference,
  verification,
  type Snapshot,
  type DayRecord,
  type Auth,
  type Closed,
} from "./model";
export type Panel = { kind: string; id?: string; tab?: string };
export type Show = (kind: string, id?: string, tab?: string) => void;
export function Lines({ s, only }: { s: Snapshot; only?: string }) {
  const rows = s.movements.filter(
    (m) =>
      !only ||
      m.type === only ||
      (only === "External Outflow" &&
        m.type === "Authorized Correction" &&
        m.source === "Refund"),
  );
  return rows.length ? (
    <div>
      {rows.map((m, i) => (
        <div className="dc-line" key={m.id + i}>
          <div>
            <b>{m.source}</b>
            <small>
              {m.id} · {m.status}
            </small>
            {m.href && <Link href={m.href}>View original transaction</Link>}
          </div>
          <b>{money(m.amount)}</b>
        </div>
      ))}
    </div>
  ) : (
    <p className="dc-empty">
      No {only ? only.toLowerCase() + " movements" : "transactions"} recorded
      for this financial day.
    </p>
  );
}
export function Totals({ s }: { s: Snapshot }) {
  return (
    <Facts
      items={[
        ["Approved opening", amount(s.opening)],
        ["External receipts", money(s.received)],
        ["External payments", money(s.paid)],
        ["Net external movement", money(s.received - s.paid)],
        ...(s.adjustment
          ? [
              ["Authorized adjustments", money(s.adjustment)] as [
                string,
                string,
              ],
            ]
          : []),
        ["Expected closing", amount(s.expected)],
      ]}
    />
  );
}
export function AccountFacts({ s }: { s: Snapshot }) {
  return (
    <>
      {s.accounts.map((a) => (
        <section className="cb-form-card" key={a.id}>
          <strong>{a.name}</strong>
          <Facts
            items={[
              ["Expected", amount(a.expected)],
              ["Observed", amount(a.observation?.actual ?? null)],
              ["Difference", amount(difference(a))],
              ["Verification", verification(a)],
            ]}
          />
        </section>
      ))}
    </>
  );
}
export function ClosingForm({
  s,
  d,
  kind,
  close,
  show,
}: {
  s: Snapshot;
  d: DayRecord;
  kind: string;
  close: () => void;
  show: Show;
}) {
  const [capture] = useState(() => structuredClone(s)),
    [error, err] = useState(""),
    { register, getValues } = useForm<{
      remarks: string;
      reason: string;
      proposal: string;
      explanation: string;
      evidence: string;
    }>();
  const review = kind === "review",
    opening = kind === "reopen";
  function save() {
    try {
      if (review) {
        acknowledge(s.date, capture.reviewKey);
        toast.success("Daily transaction review recorded.");
        close();
      } else {
        const f = getValues(),
          id = opening
            ? reopen(
                s.date,
                f.reason || "",
                f.proposal || "",
                f.explanation || "",
                f.evidence || "",
              )
            : submit(s.date, capture.version, f.remarks || "");
        toast.success("Request submitted for correspondent approval.");
        show("approval", id);
      }
    } catch (e) {
      err(message(e));
    }
  }
  return (
    <Frame
      title={
        review
          ? "Review Daily Transactions"
          : opening
            ? "Request Reopening"
            : "Final Closing Review"
      }
      drawer
      close={close}
      error={error}
      footer={
        <Button variant="default" onClick={save}>
          {review
            ? "Confirm Transaction Review"
            : opening
              ? "Submit Reopening Request"
              : "Submit for Approval"}
        </Button>
      }
    >
      <p>{capture.date} · Prepared by Arun S</p>
      {review ? (
        <>
          <Lines s={capture} />
          <Totals s={capture} />
        </>
      ) : opening ? (
        <>
          <Facts
            items={[
              ["Closing reference", d.versions.at(-1)?.id || "—"],
              ["Approved balance", amount(capture.expected)],
              [
                "Dependent later days",
                canReopen(s.date) ? "None" : "Reopening restricted",
              ],
            ]}
          />
          {(["reason", "proposal", "explanation", "evidence"] as const).map(
            (k, i) => (
              <Field
                key={k}
                title={
                  [
                    "Reason for reopening",
                    "Proposed correction",
                    "Supporting explanation",
                    "Evidence reference",
                  ][i]
                }
              >
                <input {...register(k)} />
              </Field>
            ),
          )}
        </>
      ) : (
        <>
          <Totals s={capture} />
          <AccountFacts s={capture} />
          <p>Readiness checks complete · No approved exceptions</p>
          <p>
            {[...capture.pending, ...capture.warnings].join(" · ") ||
              "No pending financial operations"}
          </p>
          <Field title="Closing remarks (optional)">
            <textarea {...register("remarks")} />
          </Field>
          <Button onClick={close}>Back to Review</Button>
        </>
      )}
    </Frame>
  );
}
export function Approval({
  r,
  d,
  close,
  finalized,
}: {
  r: Auth;
  d: DayRecord;
  finalized: () => void;
  close: () => void;
}) {
  const [error, err] = useState("");
  function run(fn: () => void) {
    try {
      fn();
      err("");
    } catch (e) {
      err(message(e));
    }
  }
  return (
    <Frame
      title={r.kind + " Approval Request"}
      drawer
      close={close}
      error={error}
    >
      <Badge tone={r.status === "Approved" ? "green" : "amber"}>
        {r.status}
      </Badge>
      <Facts
        items={[
          ["Request", r.id],
          ["Financial date", r.snapshot.date],
          ["Closing balance", amount(r.snapshot.expected)],
          [
            "Reconciliation",
            r.snapshot.accounts
              .map((a) => verification(a))
              .every((x) => x === "Matched")
              ? "All accounts matched"
              : "Review required",
          ],
          ["Requested by", "Arun S · Accountant"],
          ["Registered correspondent", "School correspondent · •••• 6208"],
          ["Created", r.created.replace("T", " ") + " IST"],
          [
            "Authorization window",
            r.expires
              ? new Date(
                  Date.parse(r.created + "+05:30") + 15 * 60000,
                ).toLocaleTimeString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  hour: "2-digit",
                  minute: "2-digit",
                }) + " IST · 15-minute demo window"
              : "Archived authorization",
          ],
          ["Remarks", r.remarks || "—"],
        ]}
      />
      <h3>Approval activity</h3>
      {r.events.map((e, i) => (
        <div className="dc-line" key={i}>
          <span>{e.label}</span>
          <small>{e.at.replace("T", " ")} IST</small>
        </div>
      ))}
      {r.status === "Pending" && (
        <>
          <Button onClick={() => run(() => resend(r.snapshot.date, r.id))}>
            Resend Demo Request
          </Button>
          <Button onClick={() => run(() => withdraw(r.snapshot.date, r.id))}>
            Withdraw Request
          </Button>
          <Link
            className="text-link"
            href={
              "/daily-closing/simulator?date=" +
              r.snapshot.date +
              "&request=" +
              r.id
            }
          >
            Open separate correspondent demo →
          </Link>
        </>
      )}
      {d.state === "Finalization Failed" && r.status === "Approved" && (
        <Button
          onClick={() =>
            run(() => {
              retryFinalization(r.snapshot.date);
              finalized();
            })
          }
        >
          Retry Finalization
        </Button>
      )}
    </Frame>
  );
}
export function History({
  select,
  close,
}: {
  select: (date: string, id: string, tab: string, request: boolean) => void;
  close: () => void;
}) {
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [month, setMonth] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [descending, setDescending] = useState(true),
    [page, setPage] = useState(0);
  const entries = allDates().flatMap((date) => {
    const d = getDay(date);
    return [
      ...d.versions.map((v, i) => ({
        date,
        id: v.id,
        version: v.version,
        s: v.snapshot,
        status:
          i < d.versions.length - 1
            ? "Superseded"
            : d.state === "Reopened"
              ? "Reopened"
              : "Closed",
        request: false,
      })),
      ...d.requests
        .filter((r) => !d.versions.some((v) => v.approval === r.id))
        .map((r) => ({
          date,
          id: r.id,
          version: 0,
          s: r.snapshot,
          status: r.kind + " · " + r.status,
          request: true,
        })),
    ];
  });
  const filtered = entries
    .filter(
      (x) =>
        (!from || x.date >= from) &&
        (!to || x.date <= to) &&
        x.date.startsWith(month) &&
        (!status || x.status === status) &&
        x.id.toLowerCase().includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        (descending ? -1 : 1) *
        (a.date.localeCompare(b.date) || a.version - b.version),
    );
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / 5) - 1),
  );
  return (
    <Frame title="Closing History" drawer close={close}>
      <div className="exp-fields">
        <Field title="From date">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field title="Through date">
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
        <Field title="Month">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </Field>
        <Field title="Closing status">
          <select
            aria-label="Closing status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {[...new Set(entries.map((x) => x.status))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field title="Search closing reference">
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </Field>
      <Button onClick={() => setDescending(!descending)}>
        {descending ? "Newest first" : "Oldest first"}
      </Button>
      <div className="dc-table-wrap dc-history">
        <table className="dc-table">
          <thead>
            <tr>
              {[
                "Financial date",
                "Opening",
                "Money in",
                "Money out",
                "Closing",
                "Reconciliation",
                "Status",
                "Actions",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(current * 5, current * 5 + 5).map((x) => (
              <tr key={x.id}>
                <td>
                  <b>{x.date}</b>
                  <small>{x.id}</small>
                </td>
                {[x.s.opening, x.s.received, x.s.paid, x.s.expected].map(
                  (n, i) => (
                    <td key={i}>{amount(n)}</td>
                  ),
                )}
                <td>
                  {x.s.accounts.every((a) => verification(a) === "Matched")
                    ? "Matched"
                    : "Review required"}
                </td>
                <td>
                  <Badge tone={x.status === "Closed" ? "green" : "amber"}>
                    {x.status}
                  </Badge>
                </td>
                <td>
                  {(x.request
                    ? ["Approval & Activity"]
                    : ["Summary", "Approval & Activity", "Documents"]
                  ).map((t) => (
                    <Button
                      variant="ghost"
                      key={t}
                      onClick={() => select(x.date, x.id, t, x.request)}
                    >
                      {t === "Summary"
                        ? "View Closed Day"
                        : t === "Documents"
                          ? "Daily Slip"
                          : "Approval Details"}
                    </Button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtered.length && <p>No closing records match these filters.</p>}
      <div className="actions">
        <Button disabled={!current} onClick={() => setPage(current - 1)}>
          Previous
        </Button>
        <small>Page {current + 1}</small>
        <Button
          disabled={(current + 1) * 5 >= filtered.length}
          onClick={() => setPage(current + 1)}
        >
          Next
        </Button>
      </div>
    </Frame>
  );
}
export function Archive({
  v,
  d,
  tab,
  show,
  close,
}: {
  v: Closed;
  d: DayRecord;
  tab?: string;
  show: Show;
  close: () => void;
}) {
  const [t, set] = useState(tab || "Summary"),
    r = d.requests.find((r) => r.id === v.approval);
  return (
    <Frame title="Historical Closing" close={close} drawer>
      <strong>
        {v.id} · Version {v.version}
      </strong>
      <Badge>
        {v.id !== d.versions.at(-1)?.id ? "Superseded" : "Approved snapshot"}
      </Badge>
      <div className="dc-tabs">
        {[
          "Summary",
          "Account Balances",
          "Transactions",
          "Approval & Activity",
          "Documents",
        ].map((x) => (
          <Button key={x} aria-pressed={x === t} onClick={() => set(x)}>
            {x}
          </Button>
        ))}
      </div>
      {t === "Summary" ? (
        <Totals s={v.snapshot} />
      ) : t === "Account Balances" ? (
        <AccountFacts s={v.snapshot} />
      ) : t === "Transactions" ? (
        <Lines s={v.snapshot} />
      ) : t === "Documents" ? (
        <Button onClick={() => show("slip", v.id)}>
          Preview / Print Daily Slip
        </Button>
      ) : (
        <>
          {r?.events.map((e, i) => (
            <p key={i}>
              {e.at} · {e.label}
            </p>
          ))}
          <Button onClick={() => show("approval", v.approval)}>
            View Approval Request
          </Button>
        </>
      )}
      {canReopen(v.snapshot.date) && v.id === d.versions.at(-1)?.id && (
        <Button onClick={() => show("reopen")}>Request Reopening</Button>
      )}
    </Frame>
  );
}
export function Opening({
  date,
  d,
  close,
}: {
  date: string;
  d: DayRecord;
  close: () => void;
}) {
  const s = d.versions.at(-1)?.snapshot;
  const prior = allDates()
    .filter((dt) => dt < date && getDay(dt).versions.length)
    .sort()
    .at(-1);
  const approved = date === day || !!s;
  const t = treasurySnapshot();
  return (
    <Frame title="Day Opening Review" close={close} drawer>
      <Facts
        items={[
          ["Financial date", date],
          [
            "Opening approval",
            approved ? "Approved · demonstration record" : d.state,
          ],
          [
            "Previous approved closing",
            prior
              ? getDay(prior).versions.at(-1)!.id
              : "Prior reference unavailable",
          ],
          ["Opened by", approved ? "Arun S" : "—"],
          ["Approved by", approved ? "School correspondent" : "—"],
          ["Opening timestamp", approved ? date + " 09:00 IST" : "—"],
          ["Opening email", d.openingMail],
        ]}
      />
      {approved ? (
        <>
          {(
            s?.accounts ||
            t.accounts
              .filter((a) => a.configured)
              .map((a) => ({ id: a.id, name: a.name, opening: a.amount }))
          ).map((a) => (
            <div key={a.id} className="dc-line">
              <b>{a.name}</b>
              <span>{amount(a.opening)}</span>
            </div>
          ))}
          <p>
            Individual opening observations and discrepancy evidence are
            unavailable in the imported opening record.
          </p>
        </>
      ) : (
        <p>
          {t.requests.find((r) => r.kind === "Daily opening" && r.date === date)
            ?.proposal || "Opening observations have not been submitted."}
        </p>
      )}
    </Frame>
  );
}
export function Notifications({
  date,
  d,
  s,
  close,
}: {
  date: string;
  d: DayRecord;
  s: Snapshot;
  close: () => void;
}) {
  const [error, err] = useState("");
  return (
    <Frame title="Management Notifications" close={close} drawer error={error}>
      <p>
        Greenwood School · Registered management email (masked) · Demo
        notification queue
      </p>
      {(["openingMail", "closingMail"] as const).map((k) => (
        <section className="cb-form-card" key={k}>
          <h3>
            {k === "openingMail"
              ? "Opening confirmation"
              : "Closing confirmation"}
          </h3>
          <Badge>{d[k]}</Badge>
          <p>
            {date} · Approved opening {amount(s.opening)}
          </p>
          {k === "openingMail" ? (
            <p>
              Opening authorization and account observations are available in
              Day Opening Review.
            </p>
          ) : d.versions.length ? (
            <>
              <Totals s={d.versions.at(-1)!.snapshot} />
              <p>
                {d.versions.at(-1)!.id} · Authorized by {d.versions.at(-1)!.by}{" "}
                · Approved daily slip available
              </p>
            </>
          ) : (
            <p>Queued after successful finalization.</p>
          )}
          {d[k] === "Failed" && (
            <Button
              onClick={() => {
                try {
                  mail(date, k, "Queued");
                  toast.success("Notification queued for retry.");
                } catch (e) {
                  err(message(e));
                }
              }}
            >
              Retry Notification
            </Button>
          )}
        </section>
      ))}
      <Link
        className="text-link"
        href={"/daily-closing/simulator?date=" + date}
      >
        View notification provider simulator →
      </Link>
    </Frame>
  );
}
