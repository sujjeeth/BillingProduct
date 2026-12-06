"use client";
import { Share } from "@/features/management/ui";
import { appendStaffAudit as appendAudit } from "@/services/audit-store";
import { useState } from "react";
import Link from "next/link";
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Printer,
  Download,
} from "lucide-react";
import { Button, Stat, Badge } from "@/components/ui/primitives";
import { Frame } from "@/features/payables/forms";
import { Field, message } from "@/features/fees/shared";
import { money, displayDate } from "@/lib/finance";
import { daily, groups, sum } from "@/services/reports";
import { day, leg } from "@/services/treasury-store";
import { verification } from "@/features/closing/model";
import { amount, Paper, Slip, downloadSlip } from "@/features/closing/slip";
import { printSchoolDocument } from "@/features/collections/receipt";
import { Card, Table, Drill } from "./shared";
import { movements, type Schedule } from "./schedules";
import { excel } from "./document";
import { defaults } from "@/services/reports";
import { allowed } from "@/services/employees";
export function DailyReport() {
  const [date, set] = useState(day),
    [id, V] = useState(""),
    [panel, P] = useState(""),
    [drill, D] = useState<Schedule>(),
    [fmt, F] = useState("PDF"),
    [busy, B] = useState(false),
    [error, E] = useState("");
  const { s, closed, state, versions } = daily(date, id),
    superseded = state.startsWith("Superseded"),
    scope = displayDate(date) + " · " + state,
    usable = date <= day;
  const accounts: Schedule = {
    title: "Account reconciliation",
    columns: [
      "Account",
      "Opening",
      "Inflows",
      "Outflows",
      "Closing",
      "Observed",
      "Difference",
      "Verification",
    ],
    currency: [1, 2, 3, 4, 5, 6],
    rows: s.accounts.map((a) => [
      a.name,
      a.opening,
      sum(s.movements, (m) => Math.max(0, leg(m, a.id))),
      sum(s.movements, (m) => Math.max(0, -leg(m, a.id))),
      a.expected,
      a.observation?.actual ?? null,
      a.observation ? a.observation.actual - a.observation.expected : null,
      verification(a),
    ]),
  };
  function account(i: number) {
    const a = s.accounts[i],
      rows = s.movements.filter(
        (m) => m.account === a.id || m.destination === a.id,
      );
    const table = movements(rows, a.name + " · movements");
    table.title =
      a.name +
      " · " +
      (a.observation
        ? a.observation.source + " · " + a.observation.at + " IST"
        : "Not verified");
    D(table);
  }
  async function run() {
    try {
      B(true);
      E("");
      if (!allowed("export")) throw Error("Export access restricted.");
      if (fmt === "PDF") {
        await downloadSlip(s, closed, superseded);
        appendAudit({
          module: "reports",
          type: "REPORT_EXPORTED",
          category: "Financial",
          entity: "Daily report",
          ref: closed?.id || date,
          financialDate: date,
          method: "PDF",
          outcome: "Exported",
        });
      } else
        await excel({
          title: "Daily Report",
          type: "Daily Report",
          dataVersion: closed?.id || "Provisional-" + date,
          id: closed?.id || "Draft-" + date,
          at: new Date().toISOString(),
          filters: { ...defaults, from: date, to: date },
          status: state,
          coverage: closed
            ? "Approved closing version " + closed.version
            : "Financial-day register",
          sections: [accounts, movements(s.movements)],
          remarks: "",
          level: "Detailed",
        });
      P("");
    } catch (e) {
      E(message(e));
    } finally {
      B(false);
    }
  }
  return (
    <div className="rp-page">
      <div className="page-head">
        <div>
          <h1>Daily Report</h1>
          <p>
            Review the school’s complete financial activity for a selected day.
          </p>
        </div>
        <div className="actions">
          <Share
            attachment={{ type: "daily", snapshot: s, closed }}
            disabled={!usable || superseded}
            title="Daily financial report"
            kind="Daily financial report"
            period={date}
            status={state}
            reference={closed?.id || "Provisional-" + date}
            sections={[
              "Daily financial slip",
              "Account reconciliation",
              "Financial movements",
            ]}
            preview={<Paper s={s} v={closed} superseded={superseded} />}
          />
          <input
            type="date"
            aria-label="Financial date"
            value={date}
            onChange={(e) => {
              if (e.target.value) {
                set(e.target.value);
                V("");
              }
            }}
          />
          <Button
            disabled={!usable}
            onClick={() =>
              printSchoolDocument(
                closed?.id || "Draft-" + date,
                "A4",
                "Daily Report",
                <Paper s={s} v={closed} superseded={superseded} />,
              )
            }
          >
            <Printer size={15} />
            Print Report
          </Button>
          <Button
            variant="default"
            disabled={!usable}
            onClick={() => P("export")}
          >
            <Download size={15} />
            Export
          </Button>
        </div>
      </div>
      <div className="rp-strip panel">
        <strong>{displayDate(date)}</strong>
        <Badge tone={closed ? "green" : "amber"}>{state}</Badge>
        {versions.length > 0 && (
          <select
            aria-label="Closing version"
            value={id}
            onChange={(e) => V(e.target.value)}
          >
            <option value="">Current report</option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id}
              </option>
            ))}
          </select>
        )}
        <Link href={"/daily-closing?date=" + date}>View Daily Closing →</Link>
      </div>
      {usable ? (
        <>
          <div className="cb-stats">
            {(
              [
                [Wallet, "Approved Opening Balance", s.opening],
                [ArrowDownLeft, "Total Money Received", s.received],
                [ArrowUpRight, "Total Money Paid", s.paid],
                [
                  Landmark,
                  closed
                    ? "Approved Closing Balance"
                    : "Expected Closing Balance",
                  s.expected,
                ],
              ] as const
            ).map(([icon, title, n], i) => (
              <Stat
                key={title}
                icon={icon}
                tone={["blue", "green", "red", "blue"][i]}
                label={title}
                value={amount(n)}
                onClick={() =>
                  D(
                    i === 0 || i === 3
                      ? accounts
                      : movements(
                          groups(s.movements, i === 1 ? "in" : "out").flatMap(
                            (g) => g.items,
                          ),
                          title,
                        ),
                  )
                }
              />
            ))}
          </div>
          <div className="rp-pair">
            {["in", "out"].map((k, i) => (
              <Card
                key={k}
                title={i ? "Money paid" : "Money received"}
                sub="Settled external movements"
              >
                {groups(s.movements, k).map((g) => (
                  <button
                    key={g.name}
                    className="rp-row"
                    onClick={() => D(movements(g.items, g.name))}
                  >
                    {g.name} · {g.items.length}
                    <b>{money(g.total)}</b>
                  </button>
                ))}
                {!groups(s.movements, k).length && (
                  <p>No settled {i ? "payments" : "receipts"} for this day.</p>
                )}
              </Card>
            ))}
          </div>
          <Card
            title="Account balances and reconciliation"
            sub="Select an account for its verification source, cutoff and movements."
          >
            <Table s={accounts} open={account} />
          </Card>
          <div className="rp-strip panel">
            <Button
              onClick={() =>
                D(
                  movements(
                    s.movements.filter((m) => m.type === "Internal Transfer"),
                    "Internal transfers",
                  ),
                )
              }
            >
              Internal Transfers (
              {s.movements.filter((m) => m.type === "Internal Transfer").length}
              )
            </Button>
            {s.adjustment !== 0 && (
              <span>Authorized adjustments · {money(s.adjustment)}</span>
            )}
            <span>
              {closed
                ? closed.id + " · " + closed.by + " · " + closed.at + " IST"
                : "Draft statement · financial day not approved"}
            </span>
            <Button onClick={() => P("slip")}>Preview Daily Slip</Button>
          </div>
        </>
      ) : (
        <Card title="Financial day not opened">
          <p>Choose an earlier date to view recorded activity.</p>
        </Card>
      )}
      {panel === "slip" && (
        <Slip s={s} v={closed} superseded={superseded} close={() => P("")} />
      )}{" "}
      {panel === "export" && (
        <Frame
          title="Export Daily Report"
          close={() => P("")}
          error={error}
          footer={
            <Button disabled={busy} variant="default" onClick={run}>
              Download {fmt}
            </Button>
          }
        >
          <p>{scope}</p>
          <p>
            {fmt === "PDF"
              ? "Daily closing statement"
              : "Account reconciliation and detailed movements"}{" "}
            · {s.movements.length} movements
          </p>
          <Field title="Format">
            <select
              aria-label="Format"
              value={fmt}
              onChange={(e) => F(e.target.value)}
            >
              <option>PDF</option>
              <option>Excel</option>
            </select>
          </Field>
        </Frame>
      )}
      {drill && <Drill s={drill} scope={scope} close={() => D(undefined)} />}
    </div>
  );
}
