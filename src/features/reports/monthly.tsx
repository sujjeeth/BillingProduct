"use client";
import {
  schoolConfig,
  configuredClasses,
  configuredYears,
} from "@/config/settings";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Landmark,
  Download,
  FileText,
  CalendarDays,
} from "lucide-react";
import { Button, Stat, Badge } from "@/components/ui/primitives";
import { Frame } from "@/features/payables/forms";
import { money, displayDate, type Year } from "@/lib/finance";
import { treasurySnapshot } from "@/services/treasury-store";
import {
  type Filters,
  defaults,
  flow,
  groups,
  sum,
  buckets,
  rate,
  report,
} from "@/services/reports";
import { amount } from "@/features/closing/slip";
import { Card, Chart, Table, Drill } from "./shared";
import {
  type Schedule,
  type Document,
  schedules,
  makeDocument,
  movements,
  choices,
  accountStatement,
  invoiceSchedule,
} from "./schedules";
import { Builder, Viewer, archive } from "./document";
import { Period, Compare } from "./period";
const tabs = [
  "Overview",
  "Fee Summary",
  "Salaries",
  "Expenses & Vendors",
  "Cash & Bank",
];
export function MonthlyReport({ meeting = false }: { meeting?: boolean }) {
  const [f, F] = useState<Filters>(defaults),
    [tab, T] = useState(tabs[0]),
    [panel, P] = useState(meeting ? "Prepare Management Report" : ""),
    [drill, D] = useState<Schedule>(),
    [directShare, setDirectShare] = useState(false),
    [historyDoc, H] = useState<Document>(),
    [statusFilter, SF] = useState("");
  const reduce = useReducedMotion();
  // Report data is invalidated by the shared stores and student query in the route boundary.
  const r = report(f),
    x = schedules(r),
    b = r.book,
    close = () => P(""),
    range = f.from + " – " + f.to,
    update = (v: Partial<Filters>) => F({ ...f, ...v }),
    scope = range + " · " + (f.account || "All accounts"),
    trend = buckets(f, b.moves),
    feeTotal = sum(r.fees, (s) => s.net),
    collected = sum(r.fees, (s) => s.paid),
    feeDue = sum(r.fees, (s) => s.outstanding),
    overdue = sum(r.fees, (s) => s.overdue),
    vendorDue = sum(r.vendors, (v) => v.outstanding);
  const staffIds = new Set(r.salary.map((s) => s.id)),
    unpaidIds = new Set(
      r.salary.filter((s) => s.outstanding > 0).map((s) => s.id),
    );
  const source = (kind: string) =>
    D(
      movements(
        b.moves.filter((m) => flow(m) === kind),
        kind === "in" ? "Money received" : "Money paid",
      ),
    );
  function classDetail(i: number) {
    const c = r.classes[i];
    D({
      title: "Class " + c.name + " · student fee position",
      columns: x.students.columns,
      rows: c.students.map((s) => [
        s.admission,
        s.name,
        s.grade,
        s.section,
        s.net,
        s.paid,
        s.outstanding,
        s.overdue,
        s.due,
      ]),
      currency: x.students.currency,
      links: c.students.map(
        (s) =>
          "/fee-ledger?student=" + s.id + "&ay=" + encodeURIComponent(f.year),
      ),
    });
  }
  return (
    <div className="rp-page">
      <div className="page-head">
        <div>
          <h1>Monthly / Custom Report</h1>
          <p>Understand and present the school’s financial position.</p>
        </div>
        <div className="actions">
          <Button
            onClick={() => {
              setDirectShare(true);
              H(
                makeDocument(r, {
                  title: meeting
                    ? "Management meeting report"
                    : "Monthly financial report",
                  type: meeting
                    ? "Management meeting report"
                    : "Monthly financial report",
                  sections: [...choices.slice(0, 9)],
                  detailed: false,
                  remarks: "",
                }),
              );
            }}
          >
            Send to Management
          </Button>
          <Button onClick={() => P("period")}>
            <CalendarDays size={15} />
            Reporting Period
          </Button>
          <Button onClick={() => P("Export Excel")}>
            <Download size={15} />
            Export Excel
          </Button>
          <Button variant="default" onClick={() => P("Generate Report")}>
            <FileText size={15} />
            Generate Report
          </Button>
        </div>
      </div>
      <div className="rp-strip panel">
        <strong>
          {displayDate(f.from)} – {displayDate(f.to)}
        </strong>
        <Badge tone={b.approved === b.days ? "green" : "amber"}>
          {b.approved === b.days
            ? "Approved closing coverage"
            : "Provisional period"}
        </Badge>
        <small>
          {b.approved} of {b.days} calendar dates have approved snapshots
        </small>
        <select
          aria-label="Financial account"
          value={f.account}
          onChange={(e) => update({ account: e.target.value })}
        >
          <option value="">All accounts</option>
          <option value="physical">Physical cash</option>
          {treasurySnapshot().accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="cb-stats">
        {(
          [
            [ArrowDownLeft, "Total Money Received", b.received, "green"],
            [ArrowUpRight, "Total Money Paid", b.spent, "red"],
            [ArrowLeftRight, "Net Cash Movement", b.net, "blue"],
            [Landmark, "Closing Balance", b.closing, "blue"],
          ] as const
        ).map(([icon, title, n, tone], i) => (
          <Stat
            key={title}
            icon={icon}
            label={title}
            value={amount(n)}
            tone={tone}
            onClick={() =>
              i < 2
                ? source(i ? "out" : "in")
                : D(i === 2 ? x.movements : x.accounts)
            }
          />
        ))}
      </div>
      <div className="rp-tabs" aria-label="Report sections">
        {tabs.map((t) => (
          <button aria-pressed={t === tab} key={t} onClick={() => T(t)}>
            {t}
            {t === tab && (
              <motion.span
                layoutId="report-tab-indicator"
                transition={{ duration: reduce ? 0 : 0.18 }}
              />
            )}
          </button>
        ))}
      </div>
      <div className="rp-content" key={tab}>
        {tab === "Overview" ? (
          <>
            <div className="rp-pair">
              <Card
                title="Money received and paid"
                sub="Settled cash flows by transaction date"
              >
                <Chart
                  data={trend}
                  keys={[
                    {
                      key: "received",
                      name: "Money received",
                      color: "var(--green)",
                    },
                    { key: "paid", name: "Money paid", color: "var(--blue)" },
                  ]}
                  onPick={(i) =>
                    D(
                      movements(
                        b.moves.filter(
                          (m) =>
                            m.date >= trend[i].from && m.date <= trend[i].to,
                        ),
                        trend[i].from + " – " + trend[i].to,
                      ),
                    )
                  }
                />
              </Card>
              <Card
                title="Outstanding obligations"
                sub={"At " + displayDate(f.to) + " · school-wide obligations"}
              >
                {[
                  ["Outstanding student fees", money(feeDue), x.students],
                  [
                    "Overdue student fees",
                    money(overdue),
                    {
                      ...x.students,
                      rows: x.students.rows.filter((row) => Number(row[7]) > 0),
                      links: r.fees
                        .filter((s) => s.overdue > 0)
                        .map(
                          (s) =>
                            "/fee-ledger?student=" +
                            s.id +
                            "&ay=" +
                            encodeURIComponent(f.year),
                        ),
                    },
                  ],
                  ["Pending salary", amount(r.salaryDue), x.pendingPayroll],
                  ["Supplier payables", money(vendorDue), x.suppliers],
                ].map((item) => (
                  <button
                    className="rp-row"
                    key={String(item[0])}
                    onClick={() => D(item[2] as Schedule)}
                  >
                    {String(item[0])}
                    <b>{String(item[1])}</b>
                  </button>
                ))}
                <small>
                  Fee AY {f.year} · Class {f.grade || "All"} · Staff{" "}
                  {f.staff || "All"}
                </small>
              </Card>
            </div>
            <Card
              title="Financial overview"
              sub="Net cash movement is the change from settled account activity. Outstanding obligations are reported separately."
            >
              <div className="rp-row">
                <span>Opening balance</span>
                <b>{amount(b.opening)}</b>
              </div>
              <Table
                s={x.activity}
                open={(i) =>
                  D(
                    movements(
                      [...groups(b.moves, "in"), ...groups(b.moves, "out")][i]
                        .items,
                      String(x.activity.rows[i][0]),
                    ),
                  )
                }
              />
              {!!b.transferNet && (
                <p>Net internal transfer legs · {money(b.transferNet)}</p>
              )}
              {!!b.adjustments && (
                <p>Authorized adjustments · {money(b.adjustments)}</p>
              )}
              <div className="rp-row">
                <span>Closing balance</span>
                <b>{amount(b.closing)}</b>
              </div>
            </Card>
          </>
        ) : tab === "Fee Summary" ? (
          <>
            <div className="rp-strip panel">
              <strong>Fee obligations at {displayDate(f.to)}</strong>
              <select
                aria-label="Fee academic year"
                value={f.year}
                onChange={(e) => update({ year: e.target.value as Year })}
              >
                {configuredYears().map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <select
                aria-label="Fee class"
                value={f.grade}
                onChange={(e) => update({ grade: e.target.value })}
              >
                <option value="">All classes</option>
                {configuredClasses().map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <small>
                Academic year and class apply only to fee obligations.
              </small>
            </div>
            <div className="rp-pair">
              <Card
                title="Fee position"
                sub={
                  "Collection rate " +
                  rate(collected, feeTotal) +
                  " · collected ÷ net assigned"
                }
              >
                <Table s={x.fee} /><p>Previous-year arrears · {money(r.position.arrears)}</p><p>Combined outstanding · {money(r.position.combined)}</p>
              </Card>
              <Card
                title="Assigned and outstanding by class"
                sub="Academic-year totals at the selected cutoff"
              >
                <Chart
                  horizontal
                  data={r.classes.map((c) => ({
                    name: c.name,
                    assigned: c.total,
                    outstanding: c.outstanding,
                  }))}
                  keys={[
                    {
                      key: "assigned",
                      name: "Net assigned",
                      color: "var(--blue)",
                    },
                    {
                      key: "outstanding",
                      name: "Outstanding",
                      color: "var(--amber-chart)",
                    },
                  ]}
                  onPick={classDetail}
                />
                <button
                  className="rp-row"
                  onClick={() =>
                    D(
                      movements(
                        b.moves.filter(
                          (m) =>
                            flow(m) === "in" && m.source === "Fee Collection",
                        ),
                        "Period fee receipts",
                      ),
                    )
                  }
                >
                  Period fee receipts · cash scope
                  <b>
                    {money(
                      sum(
                        b.moves.filter(
                          (m) =>
                            flow(m) === "in" && m.source === "Fee Collection",
                        ),
                        (m) => m.amount,
                      ),
                    )}
                  </b>
                </button>
              </Card>
            </div>
            <Card
              title="Class-wise fee position"
              sub="Overdue fees are unpaid installments past their due date."
            >
              <Table s={x.grades} open={classDetail} />
            </Card>
          </>
        ) : tab === "Salaries" ? (
          <>
            <div className="rp-strip panel">
              <strong>
                Salary months · {f.from.slice(0, 7)} – {f.to.slice(0, 7)}
              </strong>
              <select
                aria-label="Staff category"
                value={f.staff}
                onChange={(e) => update({ staff: e.target.value })}
              >
                <option value="">All staff</option>
                <option>Teaching</option>
                <option>Non-Teaching</option>
              </select>
              <small>
                Finalized obligations and their settlements through {f.to}
              </small>
            </div>
            <Card
              title="Salary settlement"
              sub={
                r.salaryAccess
                  ? "Accrued obligations are amounts owed for finalized salaries. Cash payments follow their actual payment dates."
                  : "Salary access restricted."
              }
            >
              <Table s={x.salarySummary} />
              <p>
                Fully paid employees · {staffIds.size - unpaidIds.size}　
                Partial / unpaid employees · {unpaidIds.size}　 Setup pending ·{" "}
                {r.setup}
              </p>
              <progress
                aria-label="Salary settlement progress"
                max={sum(r.salary, (s) => s.net) || 1}
                value={sum(r.salary, (s) => s.paid)}
              />
            </Card>
            <Card
              title="Salary register"
              sub="Select an employee to view their salary ledger."
            >
              <Table s={x.payroll} />
            </Card>
          </>
        ) : tab === "Expenses & Vendors" ? (
          <>
            <div className="rp-pair">
              <Card
                title="Operating expense payments"
                sub={
                  "Direct payments · " +
                  money(sum(r.expenses, (e) => e.m.amount))
                }
              >
                <Chart
                  horizontal
                  data={x.expenseGroups.rows.map((row) => ({
                    name: String(row[0]),
                    amount: Number(row[2]),
                  }))}
                  keys={[{ key: "amount", name: "Paid", color: "var(--blue)" }]}
                  onPick={(i) =>
                    D(
                      movements(
                        r.expenses
                          .filter(
                            (e) => e.category === x.expenseGroups.rows[i][0],
                          )
                          .map((e) => e.m),
                        String(x.expenseGroups.rows[i][0]),
                      ),
                    )
                  }
                />
                <small>
                  {r.expenses.length} payments · Cash{" "}
                  {money(
                    sum(
                      r.expenses.filter((e) => e.m.method === "Cash"),
                      (e) => e.m.amount,
                    ),
                  )}{" "}
                  · Bank{" "}
                  {money(
                    sum(
                      r.expenses.filter((e) => e.m.method !== "Cash"),
                      (e) => e.m.amount,
                    ),
                  )}
                </small>
              </Card>
              <Card
                title="Vendor position"
                sub="School-wide · invoices and settlements are separate"
              >
                {[
                  ["Posted invoices", sum(r.vendors, (v) => v.invoiced)],
                  ["Settled payments", sum(r.vendors, (v) => v.paid)],
                  ["Outstanding", vendorDue],
                  ["Overdue", sum(r.vendors, (v) => v.overdue)],
                  [
                    "Upcoming payments",
                    sum(r.vendors, (v) =>
                      sum(
                        v.invoices.filter(
                          (i) => i.balance > 0 && i.due >= f.to,
                        ),
                        (i) => i.balance,
                      ),
                    ),
                  ],
                  [
                    "Approved credits at cutoff",
                    sum(r.vendors, (v) => v.credits),
                  ],
                ].map(([k, n]) => (
                  <button
                    className="rp-row"
                    key={k}
                    onClick={() =>
                      D(
                        k === "Overdue" || k === "Upcoming payments"
                          ? invoiceSchedule(
                              r,
                              k === "Overdue" ? "overdue" : "upcoming",
                            )
                          : x.suppliers,
                      )
                    }
                  >
                    {k}
                    <strong>{money(Number(n))}</strong>
                  </button>
                ))}
              </Card>
            </div>
            <Card title="Direct expense register">
              <Table s={x.expense} />
            </Card>
            <Card
              title="Supplier balances"
              sub="Select a vendor to inspect invoice balances and due dates."
            >
              <Table
                s={x.suppliers}
                open={(i) => {
                  const v = r.vendors[i];
                  D({
                    title: v.name + " · invoice statement",
                    columns: [
                      "Invoice",
                      "Posted",
                      "Due",
                      "Total",
                      "Paid",
                      "Outstanding",
                    ],
                    currency: [3, 4, 5],
                    rows: v.invoices.map((j) => [
                      j.number,
                      j.posted,
                      j.due || "—",
                      j.total,
                      j.paid,
                      j.balance,
                    ]),
                    links: v.invoices.map((j) => "/vendors?invoice=" + j.id),
                  });
                }}
              />
            </Card>
          </>
        ) : (
          <>
            <Card
              title="Account balances"
              sub="Recorded balances through the period end. Differences compare actual and expected at the observation cutoff."
            >
              <div className="rp-accounts">
                {b.lines.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => D(accountStatement(r, a.id))}
                  >
                    <small>{a.identifier}</small>
                    <b>{a.name}</b>
                    <strong>{amount(a.expected)}</strong>
                    <Badge tone={a.status === "Matched" ? "green" : "amber"}>
                      {a.status}
                    </Badge>
                  </button>
                ))}
              </div>
              <Table
                s={x.accounts}
                open={(i) => D(accountStatement(r, b.lines[i].id))}
              />
            </Card>
            <Card
              title="Account movements"
              sub="Internal transfers move funds between school accounts. Select an account above for both its transfer legs and its running balance."
            >
              <Table s={x.movements} />
            </Card>
          </>
        )}
      </div>
      <div className="rp-strip panel">
        <Button onClick={() => P("compare")}>Compare Period</Button>
        <Button onClick={() => P("terms")}>Report Terms</Button>
        <Button onClick={() => P("history")}>Report History</Button>
        <Button onClick={() => P("Prepare Management Report")}>
          Prepare Meeting Report
        </Button>
      </div>
      {r.unallocated.count > 0 && (
        <small>
          Cash totals include account-linked transactions. {r.unallocated.count}{" "}
          imported fee receipts totaling {money(r.unallocated.total)} have no
          account allocation.
        </small>
      )}
      <small>
        Frontend demonstration · India Standard Time · Financial year begins in{" "}
        {new Intl.DateTimeFormat("en", { month: "long" }).format(
          new Date(2026, schoolConfig().financialMonth - 1, 1),
        )}
      </small>
      {panel === "terms" && (
        <Frame title="Report Terms" close={close}>
          {[
            [
              "Net cash movement",
              "Change in the selected accounts from settled receipts, payments, transfer legs and authorized adjustments.",
            ],
            [
              "Collection rate",
              "Settled fees collected divided by net assigned fees for the same academic year and class.",
            ],
            [
              "Outstanding balance",
              "The remaining amount owed at the reporting cutoff.",
            ],
            [
              "Overdue balance",
              "The unpaid amount whose due date has passed at the cutoff.",
            ],
            [
              "Accrued obligations",
              "Recognized amounts owed, including finalized salaries and posted supplier invoices.",
            ],
            [
              "Reconciliation difference",
              "Observed actual balance minus expected balance at the same verification cutoff.",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <strong>{k}</strong>
              <p>{v}</p>
            </div>
          ))}
        </Frame>
      )}
      {panel === "period" && <Period f={f} apply={update} close={close} />}{" "}
      {panel === "compare" && <Compare f={f} close={close} />}{" "}
      {[
        "Export Excel",
        "Prepare Management Report",
        "Generate Report",
      ].includes(panel) && (
        <Builder
          r={r}
          kind={panel}
          selected={
            panel === "Export Excel"
              ? {
                  "Fee Summary": choices[2],
                  Salaries: choices[3],
                  "Expenses & Vendors": undefined,
                  "Cash & Bank": choices[6],
                  Overview: undefined,
                }[tab]
              : undefined
          }
          close={close}
        />
      )}
      {panel === "history" && (
        <Frame title="Generated Report History" drawer close={close}>
          <p>Documents generated in this browser session.</p>
          <select
            aria-label="Report status"
            value={statusFilter}
            onChange={(e) => SF(e.target.value)}
          >
            <option value="">All report statuses</option>
            {[...new Set(archive.map((d) => d.status))].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {archive.length ? (
            archive
              .filter((d) => !statusFilter || d.status === statusFilter)
              .map((d) => (
                <button
                  key={d.id}
                  className="rp-row"
                  onClick={() => {
                    close();
                    H(d);
                  }}
                >
                  <div>
                    <b>{d.title}</b>
                    <small>
                      {d.id} · Arun S · {d.at} · {d.filters.from} –{" "}
                      {d.filters.to}
                    </small>
                    <small>{d.status} · Snapshot available</small>
                  </div>
                </button>
              ))
          ) : (
            <p>No generated reports yet.</p>
          )}
        </Frame>
      )}
      {historyDoc && (
        <Viewer
          shareInitially={directShare}
          doc={historyDoc}
          close={() => {
            H(undefined);
            setDirectShare(false);
          }}
        />
      )}{" "}
      {drill && <Drill s={drill} scope={scope} close={() => D(undefined)} />}
    </div>
  );
}
