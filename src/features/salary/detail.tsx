"use client";
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { Sheet } from "@/features/ledger/details";
import { Facts } from "@/components/ui/facts";
import { Badge, Button, State } from "@/components/ui/primitives";
import { money, monthLabel, displayDate, initials } from "@/lib/finance";
import { allowed } from "@/services/employees";
import type { Row } from "./model";
export type Action =
  | "view"
  | "edit"
  | "pay"
  | "finalize"
  | "document"
  | "correct"
  | "generate"
  | "employee"
  | "payment"
  | "adjustments";
export type Act = (a: Action, r: Row, ref?: string) => void;
export function Status({ s }: { s: string }) {
  return (
    <Badge
      tone={
        s === "Paid"
          ? "green"
          : ["Pending", "Partial", "Review required"].includes(s)
            ? "amber"
            : s === "Draft"
              ? "blue"
              : s === "Setup Pending"
                ? "purple"
                : "gray"
      }
    >
      {s}
    </Badge>
  );
}
export function Detail({
  r,
  close,
  act,
  initial,
}: {
  r: Row;
  close: () => void;
  act: Act;
  initial: string;
}) {
  const [tab, setTab] = useState(initial),
    s = r.slip;
  return (
    <Sheet title={"Salary record · " + r.name} close={close}>
      <header className="dialog-head emp-detail-head salary-head">
        <span className="avatar large">{initials(r.name)}</span>
        <div>
          <h2>{r.name}</h2>
          <small>
            {r.id} · {r.designation} · {monthLabel(r.month)}
          </small>
        </div>
        <button
          className="icon-btn"
          aria-label="Close salary details"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="emp-summary">
        <div className="actions">
          <Badge>{r.state}</Badge>
          {r.payment !== "Not applicable" && <Status s={r.payment} />}
        </div>
        <div className="emp-metrics salary-metrics">
          {[
            [r.state === "Draft" ? "Draft net" : "Net payable", r.net],
            ["Paid", r.paid],
            ["Outstanding", r.balance],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{typeof v === "number" ? money(v) : "—"}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="detail-tabs ledger-detail-tabs">
        {["Breakdown", "Payments", "Adjustments", "Salary Slip"].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
            {t === tab && (
              <motion.span
                layoutId="salary-details-indicator"
                transition={{ duration: 0.18 }}
              />
            )}
          </button>
        ))}
      </div>
      <div className="emp-scroll emp-pane" key={tab}>
        {tab === "Breakdown" &&
          (s ? (
            <>
              <h3>Recurring configuration</h3>
              <p>
                {s.config.id} · Effective {displayDate(s.config.effective)}
              </p>
              <Facts
                items={[
                  ...s.config.earnings.map(
                    (c) => [c.name, money(c.amount)] as [string, string],
                  ),
                  ...s.config.deductions.map(
                    (c) => [c.name, "−" + money(c.amount)] as [string, string],
                  ),
                ]}
              />
              {s.adjustments.length > 0 && (
                <>
                  <h3>Monthly adjustments</h3>
                  <Facts
                    items={s.adjustments.map((c, i) => [
                      i + 1 + ". " + c.name,
                      (c.type === "Monthly deduction" ? "−" : "+") +
                        money(c.amount),
                    ])}
                  />
                </>
              )}
              <h3>Salary record</h3>
              <Facts
                items={[
                  ["Reference", s.id],
                  ["Gross salary", money(r.gross!)],
                  ["Deductions", money(r.deductions!)],
                  ["Record status", r.state],
                  ["Configuration", r.setup],
                  ["Payment status", r.payment],
                  [
                    "Approval",
                    s.corrections.some((c) => c.status === "Pending")
                      ? "Payment correction pending"
                      : "Direct finalization authority · demo",
                  ],
                ]}
              />
            </>
          ) : (
            <State title={r.status}>
              {r.period.review
                ? "Employment or salary changed during this period. An authorized review is required."
                : r.period.missing
                  ? "Configure a recurring salary in Employee Register."
                  : "Generate this month’s draft to review salary components."}
            </State>
          ))}
        {tab === "Payments" &&
          (r.payments.length ? (
            r.payments.map((p) => (
              <details className="emp-box" key={p.ref}>
                <summary>
                  {p.ref} · {money(p.amount)}
                </summary>
                <Facts
                  items={[
                    ["Actual date", displayDate(p.date)],
                    ["Method", p.method],
                    ["Paying account", p.accountName ?? "Unrecorded"],
                    ["Transaction reference", p.transaction || "—"],
                    ["Recorded by", p.operator ?? "Unrecorded"],
                    ["Payment status", p.status],
                    ["Notes", p.notes || "—"],
                  ]}
                />
                <div className="actions">
                  <Button onClick={() => act("document", r, p.ref)}>
                    Payment Acknowledgement
                  </Button>
                  {allowed("bank") && (
                    <Button
                      disabled={s?.corrections.some(
                        (c) => c.payment === p.ref && c.status === "Pending",
                      )}
                      onClick={() => act("correct", r, p.ref)}
                    >
                      Request Payment Correction
                    </Button>
                  )}
                </div>
              </details>
            ))
          ) : (
            <State title="No salary payments recorded" />
          ))}
        {tab === "Adjustments" && (
          <>
            {!s?.adjustments.length && !s?.corrections.length && (
              <State title="No adjustments or correction requests" />
            )}
            {s?.adjustments.map((a, i) => (
              <div className="emp-box" key={i}>
                <h3>
                  {a.name} · {money(a.amount)}
                </h3>
                <Facts
                  items={[
                    ["Type", a.type],
                    ["Reason", a.reason],
                    ["Salary month", a.month],
                    ["Supporting reference", a.reference || "—"],
                    ["Recorded", displayDate(a.at.slice(0, 10))],
                    ["Recorded by", a.operator],
                    [
                      "Authorization",
                      s.state === "Draft" ? "Draft review" : "Finalized",
                    ],
                  ]}
                />
              </div>
            ))}
            {s?.corrections.map((c) => (
              <div className="emp-box" key={c.id}>
                <h3>
                  {c.id} · {c.status}
                </h3>
                <Facts
                  items={[
                    ["Original payment", c.payment],
                    ["Proposed reduction", money(c.amount)],
                    ["Reason", c.reason],
                    ["Explanation", c.explanation],
                    ["Requested by", c.operator],
                    ["Request date", displayDate(c.date)],
                  ]}
                />
                <Link className="text-link" href="/dashboard?review=approvals">
                  View correspondent approvals
                </Link>
              </div>
            ))}
          </>
        )}
        {tab === "Salary Slip" &&
          (r.state === "Finalized" ? (
            <section className="emp-box">
              <h3>Monthly salary statement</h3>
              <p>
                {monthLabel(r.month)} · {s!.id}
              </p>
              <p>
                Earnings, deductions and settlement as of the statement date.
              </p>
              <Button onClick={() => act("document", r)}>
                Preview Salary Statement
              </Button>
            </section>
          ) : (
            <State title="Salary statement unavailable">
              Finalize the monthly salary to issue a statement.
            </State>
          ))}
      </div>
      <footer className="form-footer emp-footer">
        <Link
          className="btn btn-outline"
          href={"/employees?employee=" + encodeURIComponent(r.id)}
        >
          Employee details
        </Link>
        {r.state === "Draft" ? (
          <>
            <Button onClick={() => act("edit", r)}>Edit Draft</Button>
            <Button variant="default" onClick={() => act("finalize", r)}>
              Review and Finalize
            </Button>
          </>
        ) : r.balance! > 0 && allowed("bank") ? (
          <Button variant="default" onClick={() => act("pay", r)}>
            Record Payment
          </Button>
        ) : !s && r.period.config && !r.period.review ? (
          <Button onClick={() => act("generate", r)}>Generate Salary</Button>
        ) : null}
      </footer>
    </Sheet>
  );
}
