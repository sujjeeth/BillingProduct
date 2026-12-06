"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Badge } from "@/components/ui/primitives";
import { Frame } from "@/features/payables/forms";
import { Facts } from "@/components/ui/facts";
import { Field } from "@/features/fees/shared";
import { BillField, BillPreview } from "@/features/expenses/documents";
import type { Bill } from "@/features/expenses/model";
import {
  hasBalanceAt,
  treasurySnapshot,
  commit,
  postingAllowed,
  type Movement,
} from "@/services/treasury-store";
import { position } from "@/services/treasury";
import { money } from "@/lib/finance";
import type { View, Open } from "./forms";
export function Details({
  view,
  rows,
  date,
  close,
  open,
}: {
  view: View;
  rows: Movement[];
  date: string;
  close: () => void;
  open: Open;
}) {
  const router = useRouter();
  const s = treasurySnapshot(),
    a = s.accounts.find((x) => x.id === view.id),
    m = rows.find((m) => m.id === view.id),
    [tab, set] = useState(view.tab || "Overview"),
    [doc, preview] = useState<Bill>(),
    [support, attach] = useState(""),
    [ref, reference] = useState(""),
    [bill, setBill] = useState<Bill>(),
    [busy, wait] = useState(false),
    name = (id: string) => s.accounts.find((a) => a.id === id)?.name || id;
  if (view.kind === "manage")
    return (
      <Frame title="Manage Financial Accounts" close={close} drawer>
        <div className="actions">
          <Button onClick={() => open("newCash")}>Add Cash Account</Button>
          <Button onClick={() => open("newBank")}>Add Bank Account</Button>
        </div>
        {s.accounts.map((a) => (
          <section className="cb-form-card" key={a.id}>
            <strong>{a.name}</strong>
            <p>
              {a.type} · {a.active ? "Active" : "Inactive"}
            </p>
            <div className="actions">
              <Button onClick={() => open("account", a.id)}>
                View Account
              </Button>
              <Button onClick={() => open("edit", a.id)}>Edit</Button>
              {!a.configured && (
                <Button onClick={() => open("opening", a.id)}>
                  Initial Opening Balance
                </Button>
              )}
              <Button onClick={() => open("active", a.id)}>
                {a.active ? "Request deactivation" : "Reactivate"}
              </Button>
            </div>
          </section>
        ))}
      </Frame>
    );
  if (view.kind === "movement" && m)
    return (
      <Frame title={m.source + " details"} close={close} drawer>
        <h2>{money(m.amount)}</h2>
        <Facts
          items={[
            ["Reference", m.id],
            ["Financial date", m.date + " " + (m.time || "")],
            ["Description", m.description],
            ["Movement type", m.type],
            ["Account", name(m.account)],
            ...(m.destination
              ? [["Destination", name(m.destination)] as [string, string]]
              : []),
            ["Method", m.method || "Unavailable"],
            ["Transaction reference", m.reference],
            ["Settlement", m.status],
            ["Recorded by", m.operator],
            ["Notes", m.notes || "—"],
          ]}
        />
        {m.bill && (
          <Button onClick={() => preview(m.bill)}>
            View supporting document
          </Button>
        )}
        {m.href && (
          <Link className="btn btn-outline" href={m.href}>
            View Original Record
          </Link>
        )}
        {s.requests
          .filter((r) => r.target === m.id)
          .map((r) => (
            <p key={r.id}>{r.id} · Pending approval</p>
          ))}
        <Button
          disabled={!postingAllowed(date)}
          onClick={() => open("correction", m.id, m.account)}
        >
          Request Financial Correction
        </Button>
        {doc && <BillPreview bill={doc} close={() => preview(undefined)} />}
      </Frame>
    );
  if (!a) return null;
  const p = position(a, date, rows),
    checks = s.checks
      .filter((c) => c.account === a.id && c.at.slice(0, 10) <= date)
      .reverse(),
    sum = (type: string, sign: number) =>
      p.daily
        .filter((l) => l.m.type === type && Math.sign(l.delta) === sign)
        .reduce((n, l) => n + l.delta, 0);
  return (
    <Frame
      title={a.name}
      close={close}
      drawer
      footer={
        <>
          <Button onClick={() => open("export", a.id)}>Export Statement</Button>
          <Button
            variant="default"
            disabled={!postingAllowed(date) || !a.active || !a.configured}
            onClick={() => open("verify", a.id)}
          >
            Verify Balance
          </Button>
        </>
      }
    >
      <div>
        <Badge>{a.active ? "Active" : "Inactive"}</Badge>
        <p>
          {a.type} · {date}
        </p>
        <h2>
          {a.configured && hasBalanceAt(date)
            ? money(p.running)
            : "Opening unavailable"}
        </h2>
        <small>Expected account balance</small>
      </div>
      <div className="ledger-tabs">
        {["Overview", "Transactions", "Verification", "Details"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => set(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Overview" ? (
        <Facts
          items={[
            [
              "Opening balance",
              a.configured && hasBalanceAt(date)
                ? money(p.opening)
                : "Unavailable",
            ],
            ["External inflows", money(sum("External Inflow", 1))],
            ["External outflows", money(sum("External Outflow", -1))],
            ["Transfers received", money(sum("Internal Transfer", 1))],
            ["Transfers sent", money(sum("Internal Transfer", -1))],
            ["Authorized corrections", money(sum("Authorized Correction", -1))],
            [
              "Expected balance",
              a.configured && hasBalanceAt(date)
                ? money(p.running)
                : "Unavailable",
            ],
          ]}
        />
      ) : tab === "Details" ? (
        <Facts
          items={[
            ["Account name", a.name],
            ["Type", a.type],
            ["Bank", a.bank || "—"],
            ["Holder", a.holder || "—"],
            ["Branch", a.branch || "—"],
            ["Description", a.description || "—"],
          ]}
        />
      ) : tab === "Transactions" ? (
        <>
          <p>Running balance after each settled movement.</p>
          {p.lines.length ? (
            p.lines
              .slice()
              .reverse()
              .map(({ m, delta, running }) => (
                <button
                  className="cb-line"
                  key={m.id}
                  onClick={() => open("movement", m.id)}
                >
                  <span>
                    <b>{m.description}</b>
                    <small>
                      {m.date} · {m.id}
                    </small>
                  </span>
                  <span>
                    {money(delta)}
                    <small>
                      Balance{" "}
                      {hasBalanceAt(m.date) ? money(running) : "unavailable"}
                    </small>
                  </span>
                </button>
              ))
          ) : (
            <p>No movements through this date.</p>
          )}
        </>
      ) : (
        <>
          {!checks.length && <p>No balance verification recorded.</p>}
          {checks.map((c) => (
            <section className="cb-form-card" key={c.id}>
              <strong>
                {c.actual === c.expected
                  ? "Matched at Verification"
                  : a.kind === "bank"
                    ? "Bank balance difference"
                    : c.actual < c.expected
                      ? "Cash shortage"
                      : "Cash surplus"}
              </strong>
              <Facts
                items={[
                  ["Observation", c.at.replace("T", " ") + " IST"],
                  ["Verification source", c.source],
                  ["Expected snapshot", money(c.expected)],
                  ["Observed actual", money(c.actual)],
                  ["Difference", money(c.actual - c.expected)],
                  ["Possible explanation", c.reason || "—"],
                  ["Supporting reference", c.reference || "—"],
                ]}
              />
              {s.events
                .filter((e) => e.target === c.id)
                .map((e, i) => (
                  <p key={i}>{e.label}</p>
                ))}
              {c.actual !== c.expected && (
                <>
                  <Button onClick={() => set("Transactions")}>
                    Review Transactions
                  </Button>
                  <Field title="Record missing transaction">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) router.push(e.target.value);
                      }}
                    >
                      <option value="">Choose originating module</option>
                      {[
                        ["Collect Fees", "collect-fees"],
                        ["Expenses", "expenditure"],
                        ["Salary", "salary-ledger"],
                        ["Vendors", "vendors"],
                      ].map(([n, path]) => (
                        <option key={path} value={"/" + path}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Button
                    disabled={!postingAllowed(date)}
                    onClick={() => attach(c.id)}
                  >
                    Attach Supporting Information
                  </Button>
                  <Button
                    disabled={!postingAllowed(date)}
                    onClick={() => open("correction", c.id, a.id)}
                  >
                    Request Financial Correction
                  </Button>
                </>
              )}
            </section>
          ))}
        </>
      )}
      {support && (
        <Frame
          title="Supporting information"
          close={() => attach("")}
          footer={
            <Button
              disabled={busy || !ref.trim()}
              onClick={() => {
                commit({}, "Evidence · " + ref.trim(), support);
                if (bill) {
                  commit(
                    {
                      evidence: [
                        ...treasurySnapshot().evidence,
                        { target: support, bill },
                      ],
                    },
                    "Attached " + bill.name,
                    support,
                  );
                }
                attach("");
              }}
            >
              Save
            </Button>
          }
        >
          <Field title="Supporting reference">
            <input value={ref} onChange={(e) => reference(e.target.value)} />
          </Field>
          <BillField bill={bill} change={setBill} pending={wait} />
        </Frame>
      )}
      {tab === "Verification" &&
        s.evidence
          .filter((e) => checks.some((c) => c.id === e.target))
          .map((e, i) => (
            <Button key={i} onClick={() => preview(e.bill)}>
              {e.bill.name}
            </Button>
          ))}
      {doc && <BillPreview bill={doc} close={() => preview(undefined)} />}
    </Frame>
  );
}
