"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  History as HistoryIcon,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Check,
  Clock3,
  ChevronRight,
  Info,
  ClipboardCheck,
  LockKeyhole,
  Mail,
  FileText,
} from "lucide-react";
import { Button, Badge, Stat, Loading } from "@/components/ui/primitives";
import { useStudents } from "@/components/providers";
import { expenseSnapshot, subscribeExpenses } from "@/services/expense-store";
import { vendorSnapshot, subscribeVendors } from "@/services/vendor-store";
import { employeeSnapshot, subscribeEmployees } from "@/services/employees";
import {
  treasurySnapshot,
  subscribeTreasury,
  day,
} from "@/services/treasury-store";
import {
  getDay,
  snapshot,
  readiness,
  isEditable,
  expireDue,
  canReopen,
} from "@/services/daily-closing";
import { Verification } from "@/features/treasury/verify";
import { TreasuryForm } from "@/features/treasury/forms";
import { Frame } from "@/features/payables/forms";
import { Facts } from "@/components/ui/facts";
import { money, displayDate } from "@/lib/finance";
import { difference, verification, breakdown } from "./model";
import {
  ClosingForm,
  Approval,
  Opening,
  Notifications,
  History,
  Archive,
  Lines,
  type Panel,
} from "./dialogs";
import { Slip, amount, downloadSlip } from "./slip";
import { toast } from "sonner";
function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel dc-card">
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function DailyClosingPage() {
  const params = useSearchParams(),
    initial = params.get("date");
  return (
    <Workspace
      key={params.toString()}
      initial={initial && /^\d{4}-\d{2}-\d{2}$/.test(initial) ? initial : day}
      request={params.get("request")}
      success={params.get("closed") === "1"}
    />
  );
}
function Workspace({
  initial,
  request,
  success,
}: {
  initial: string;
  request: string | null;
  success: boolean;
}) {
  const students = useStudents();
  useSyncExternalStore(subscribeTreasury, treasurySnapshot, treasurySnapshot);
  useSyncExternalStore(subscribeExpenses, expenseSnapshot, expenseSnapshot);
  useSyncExternalStore(subscribeVendors, vendorSnapshot, vendorSnapshot);
  useSyncExternalStore(subscribeEmployees, employeeSnapshot, employeeSnapshot);
  const [date, setDate] = useState(initial),
    [panel, P] = useState<Panel | undefined>(
      request
        ? { kind: "approval", id: request }
        : success
          ? { kind: "success" }
          : undefined,
    );
  useEffect(() => {
    expireDue();
    const timer = setInterval(expireDue, 1000);
    return () => clearInterval(timer);
  }, []);
  const d = getDay(date),
    s = snapshot(date),
    checks = readiness(s, d),
    block = checks.filter((c) => !c.ok),
    active = isEditable(date),
    latest = d.versions.at(-1),
    final =
      !!latest && ["Closed", "Reopening Approval Pending"].includes(d.state),
    auth = d.requests.at(-1),
    pending = d.state.includes("Approval Pending"),
    notOpen =
      d.state === "Not Opened" || d.state === "Opening Approval Pending",
    unavailable = date < day && !latest,
    viewable = !unavailable && !notOpen;
  const show = (kind: string, id?: string, tab?: string) =>
      P({ kind, id, tab }),
    close = () => P(undefined),
    pick = (date: string) => {
      if (date) {
        setDate(date);
        close();
      }
    },
    route = (key: string) => {
      if (key === "differences") {
        const a = s.accounts.find(
          (a) => verification(a) === "Difference Detected",
        );
        if (a) show("difference", a.id);
      } else show(key);
    };
  const primary =
    final && !pending
      ? "Download Daily Slip"
      : pending
        ? "View Approval Request"
        : d.state === "Finalization Failed"
          ? "View Finalization Details"
          : d.state === "Not Opened"
            ? "Open Financial Day"
            : !checks[0].ok
              ? "Review Opening"
              : !checks[1].ok
                ? "Review Transactions"
                : !checks[4].ok
                  ? "Review Differences"
                  : !checks[2].ok
                    ? "Verify Closing Balances"
                    : !checks[3].ok
                      ? "Review Blocking Operations"
                      : "Review & Submit Closing";
  function act() {
    if (final && !pending && latest) {
      downloadSlip(latest.snapshot, latest).catch(() =>
        toast.error("PDF unavailable. Please retry."),
      );
      return;
    }
    if (d.state === "Opening Approval Pending") {
      show("opening");
      return;
    }
    if (pending || d.state === "Finalization Failed") {
      show("approval", auth?.id);
      return;
    }
    if (notOpen) {
      show("day");
      return;
    }
    route(
      !checks[0].ok
        ? "opening"
        : !checks[1].ok
          ? "review"
          : !checks[4].ok
            ? "differences"
            : !checks[2].ok
              ? "verify"
              : !checks[3].ok
                ? "operations"
                : "submit",
    );
  }
  if (students.isPending) return <Loading />;
  if (students.isError)
    return (
      <div className="panel dc-card">
        <h2>Financial records unavailable</h2>
        <Button onClick={() => students.refetch()}>Retry</Button>
      </div>
    );
  const mismatchCount = s.accounts.filter(
    (a) => difference(a) !== null && difference(a) !== 0,
  ).length;
  const steps = [
    [
      "Day Opening",
      notOpen ? (pending ? "Pending Approval" : "Not Started") : "Completed",
      notOpen ? "Opening authorization" : "09:00 IST · Approved",
    ],
    [
      "Daily Review",
      checks[1].ok ? "Completed" : active ? "In Progress" : "Not Started",
      d.reviewedAt || "Transaction register",
    ],
    [
      "Reconciliation",
      final
        ? "Completed"
        : !checks[2].ok || !checks[4].ok
          ? "Requires Attention"
          : "Completed",
      checks[2].detail,
    ],
    [
      "Approval & Lock",
      final && !pending
        ? "Completed"
        : pending
          ? "Pending Approval"
          : d.state === "Finalization Failed" || d.state === "Closing Rejected"
            ? "Requires Attention"
            : "Not Started",
      latest?.id || auth?.id || "Correspondent review",
    ],
  ];
  const v = d.versions.find((v) => v.id === panel?.id) || latest,
    r = d.requests.find((r) => r.id === panel?.id) || auth,
    a = s.accounts.find((a) => a.id === panel?.id);
  return (
    <div className="dc-page">
      <div className="page-head">
        <div>
          <h1>Daily Closing</h1>
          <p>
            Reconcile accounts, review transactions and close the financial day.
          </p>
        </div>
        <div className="actions">
          <label className="dc-date">
            <CalendarDays size={15} />
            <input
              aria-label="Financial date"
              type="date"
              value={date}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          <Button onClick={() => show("history")}>
            <HistoryIcon size={15} />
            Closing History
          </Button>
        </div>
      </div>
      {unavailable ? (
        <Section title="Historical closing unavailable">
          <p>
            No finalized snapshot is available for {displayDate(date)} in this
            demonstration.
          </p>
          <Button onClick={() => show("history")}>
            Browse Closing History
          </Button>
        </Section>
      ) : (
        <>
          <section className="panel dc-progress">
            <header>
              <span>
                <CalendarDays size={16} />
                {displayDate(date)}
              </span>
              <Badge tone={final ? "green" : pending ? "amber" : "blue"}>
                {d.state}
              </Badge>
            </header>
            <ol>
              {steps.map(([name, state, caption], i) => (
                <li
                  key={name}
                  className={
                    (!notOpen || i === 0) && state === "Completed"
                      ? "done"
                      : !notOpen && state === "Requires Attention"
                        ? "attention"
                        : ""
                  }
                >
                  <span className="dc-step">
                    {(!notOpen || i === 0) && state === "Completed" ? (
                      <Check size={15} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <div>
                    <strong>{name}</strong>
                    <small>{notOpen && i > 0 ? "Not Started" : state}</small>
                    <small>{notOpen && i > 0 ? "" : caption}</small>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {notOpen ? (
            <Section title={d.state}>
              <p>
                {pending
                  ? "Opening observations are awaiting correspondent authorization."
                  : "Submit the opening observations before recording financial activity."}
              </p>
              <Button variant="default" onClick={act}>
                {primary}
              </Button>
              {pending && (
                <Link href="/dashboard?review=approvals">
                  Dashboard approvals →
                </Link>
              )}
            </Section>
          ) : (
            <>
              <div className="cb-stats">
                {[
                  [Wallet, "Approved Opening Balance", s.opening, "blue"],
                  [ArrowDownLeft, "Total Money In", s.received, "green"],
                  [ArrowUpRight, "Total Money Out", s.paid, "red"],
                  [
                    Landmark,
                    "Expected Closing Balance",
                    s.expected,
                    "blue",
                  ] as const,
                ].map((item) => {
                  const [Icon, label, n, tone] = item as [
                    typeof Wallet,
                    string,
                    number | null,
                    string,
                  ];
                  return (
                    <Stat
                      key={label}
                      icon={Icon}
                      label={label}
                      value={amount(n)}
                      tone={tone}
                    />
                  );
                })}
              </div>
              <Section
                title="Account reconciliation"
                action={
                  <div className="actions">
                    <Badge tone={checks[4].ok ? "gray" : "amber"}>
                      {mismatchCount}{" "}
                      {mismatchCount === 1 ? "mismatch" : "mismatches"}
                    </Badge>
                    {active && (
                      <Button onClick={() => show("verify")}>
                        <ClipboardCheck size={14} />
                        Verify Closing Balances
                      </Button>
                    )}
                  </div>
                }
              >
                <p>
                  {checks[2].detail} ·{" "}
                  {final ? "Approved closing snapshot" : "Financial-day cutoff"}
                </p>
                <div className="dc-table-wrap">
                  <table className="dc-table">
                    <thead>
                      <tr>
                        {[
                          "Financial account",
                          "Expected closing",
                          "Actual observed",
                          "Difference",
                          "Verification status",
                          "Actions",
                        ].map((l, i) => (
                          <th key={i}>{l}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {s.accounts.map((a) => {
                        const status = verification(a),
                          dif = difference(a);
                        return (
                          <tr key={a.id}>
                            <td>
                              <b>{a.name}</b>
                              <small>{a.identifier}</small>
                            </td>
                            <td>{amount(a.expected)}</td>
                            <td>
                              {a.observation
                                ? money(a.observation.actual)
                                : "—"}
                            </td>
                            <td className={dif ? "cb-loss" : ""}>
                              {dif === null ? "—" : money(dif)}
                            </td>
                            <td>
                              <Badge
                                tone={
                                  status === "Matched"
                                    ? "green"
                                    : status === "Difference Detected"
                                      ? "red"
                                      : "amber"
                                }
                              >
                                {status}
                              </Badge>
                            </td>
                            <td>
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  active && (!a.observation || a.stale)
                                    ? show("verify", a.id)
                                    : show("difference", a.id)
                                }
                              >
                                {active && (!a.observation || a.stale)
                                  ? "Verify"
                                  : dif
                                    ? "Review Difference"
                                    : "View Verification"}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Section>
              <div className="dc-pair">
                <Section
                  title="Daily financial breakdown"
                  action={
                    <Button
                      variant="ghost"
                      onClick={() => show("transactions")}
                    >
                      View Transactions
                    </Button>
                  }
                >
                  <div className="dc-break">
                    {(["External Inflow", "External Outflow"] as const).map(
                      (k, i) => {
                        const data = breakdown(s, k),
                          refund = s.movements
                            .filter(
                              (m) =>
                                m.status === "Settled" &&
                                m.type === "Authorized Correction" &&
                                m.source === "Refund",
                            )
                            .reduce((n, m) => n + m.amount, 0);
                        if (i && refund) data.push(["Fee refunds", refund]);
                        return (
                          <div key={k}>
                            <h3>{i ? "Money paid" : "Money received"}</h3>
                            {data.length ? (
                              data.map(([c, n]) => (
                                <p className="dc-line" key={c}>
                                  {c}
                                  <b>{money(n)}</b>
                                </p>
                              ))
                            ) : (
                              <p className="dc-empty">
                                No settled {i ? "payments" : "receipts"}
                              </p>
                            )}
                            <div className="dc-line">
                              <b>Total</b>
                              <b>{money(i ? s.paid : s.received)}</b>
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                  <button
                    className="dc-linkrow"
                    onClick={() => show("transfers")}
                  >
                    <span>Internal transfers</span>
                    <b>
                      {
                        s.movements.filter(
                          (m) => m.type === "Internal Transfer",
                        ).length
                      }{" "}
                      recorded <ChevronRight size={13} />
                    </b>
                  </button>
                  {!!s.adjustment && (
                    <p>Authorized adjustments · {money(s.adjustment)}</p>
                  )}
                </Section>
                <Section
                  title="Closing readiness"
                  action={
                    <small>
                      {checks.length - block.length} of {checks.length} complete
                    </small>
                  }
                >
                  <progress
                    value={checks.length - block.length}
                    max={checks.length}
                  />
                  {checks.map((c) => (
                    <div className="dc-check" key={c.label}>
                      {c.ok ? (
                        <Check className="cb-gain" size={16} />
                      ) : (
                        <Clock3 size={16} />
                      )}
                      <div>
                        <b>{c.label}</b>
                        <small>{c.detail}</small>
                      </div>
                      {!c.ok && active && (
                        <Button variant="ghost" onClick={() => route(c.action)}>
                          Review
                        </Button>
                      )}
                    </div>
                  ))}
                  {!!s.warnings.length && (
                    <Button onClick={() => show("operations")}>
                      {s.warnings.length} informational items
                    </Button>
                  )}
                </Section>
              </div>
              <div className="panel dc-bar">
                <div>
                  <strong>
                    {final
                      ? "Approved closing version " + latest!.version
                      : pending
                        ? "Awaiting independent authorization"
                        : d.state === "Finalization Failed"
                          ? "Authorization recorded · finalization failed"
                          : block.length
                            ? "Closing requires review"
                            : "Ready for closing review"}
                  </strong>
                  <small>
                    {final ? latest!.id : block.length + " blocking checks"} ·
                    Frontend demonstration
                  </small>
                </div>
                <div className="actions">
                  <Button
                    onClick={() => show("slip", final ? latest?.id : undefined)}
                  >
                    <FileText size={15} />
                    Preview Daily Slip
                  </Button>
                  <Button variant="default" onClick={act}>
                    <LockKeyhole size={15} />
                    {primary}
                  </Button>
                </div>
              </div>
              <div className="dc-links">
                <Button variant="ghost" onClick={() => show("opening")}>
                  <Info size={14} />
                  Day Opening Review
                </Button>
                <Button variant="ghost" onClick={() => show("mail")}>
                  <Mail size={14} />
                  Notification Status
                </Button>
                {auth && (
                  <Button
                    variant="ghost"
                    onClick={() => show("approval", auth.id)}
                  >
                    Approval Activity
                  </Button>
                )}
                {canReopen(date) && (
                  <Button onClick={() => show("reopen")}>
                    Request Reopening
                  </Button>
                )}
              </div>
            </>
          )}
        </>
      )}
      {panel?.kind === "history" && (
        <History
          close={close}
          select={(date, id, tab, request) => {
            setDate(date);
            show(request ? "approval" : "archive", id, tab);
          }}
        />
      )}
      {panel?.kind === "archive" && v && (
        <Archive v={v} d={d} tab={panel.tab} show={show} close={close} />
      )}
      {panel?.kind === "opening" && <Opening date={date} d={d} close={close} />}
      {panel?.kind === "mail" && (
        <Notifications date={date} d={d} s={s} close={close} />
      )}
      {panel?.kind === "verify" && active && (
        <Verification id={panel.id} close={close} />
      )}
      {panel && ["day", "correction"].includes(panel.kind) && (
        <TreasuryForm view={panel} close={close} open={show} date={date} />
      )}
      {panel && ["submit", "review", "reopen"].includes(panel.kind) && (
        <ClosingForm s={s} d={d} kind={panel.kind} close={close} show={show} />
      )}
      {panel?.kind === "approval" && r && (
        <Approval r={r} d={d} close={close} finalized={() => show("success")} />
      )}
      {panel?.kind === "slip" && viewable && (
        <Slip
          s={panel.id && v ? v.snapshot : s}
          v={panel.id ? v : undefined}
          superseded={!!panel.id && v?.id !== latest?.id}
          close={close}
        />
      )}
      {panel?.kind === "success" && final && latest && (
        <Frame
          title="Financial Day Closed Successfully"
          close={close}
          drawer
          footer={
            <Button variant="default" onClick={() => show("slip", latest.id)}>
              Preview Daily Slip
            </Button>
          }
        >
          <Check className="dc-success" size={32} />
          <Facts
            items={[
              ["Financial date", date],
              ["Closing reference", latest.id],
              ["Recorded balance", amount(latest.snapshot.expected)],
              ["Reconciliation", "All accounts matched"],
              ["Authorized by", latest.by],
              ["Closed at", latest.at + " IST"],
              ["Records", "Locked"],
              ["Daily slip", "Ready"],
              ["Closing email", d.closingMail],
            ]}
          />
          <Button onClick={close}>View Closed Day</Button>
          <Button onClick={act}>Download Daily Slip</Button>
        </Frame>
      )}
      {panel?.kind === "difference" && a && (
        <Frame
          title={
            difference(a)
              ? "Review Reconciliation Difference"
              : "Account Verification"
          }
          close={close}
          drawer
        >
          <h3>{a.name}</h3>
          <Facts
            items={[
              [
                "Expected at observation",
                amount(a.observation?.expected ?? null),
              ],
              ["Current expected", amount(a.expected)],
              ["Actual observed", amount(a.observation?.actual ?? null)],
              ["Difference", amount(difference(a))],
              ["Timestamp", a.observation?.at || "Unavailable"],
              ["Possible explanation", a.observation?.reason || "—"],
              ["Evidence", a.observation?.reference || "—"],
            ]}
          />
          <h3>Account movements</h3>
          <Lines
            s={{
              ...s,
              movements: s.movements.filter(
                (m) => m.account === a.id || m.destination === a.id,
              ),
            }}
          />
          {active && (
            <>
              <Button onClick={() => show("verify", a.id)}>
                {a.kind === "cash" ? "Recount Cash" : "Verify Balance"}
              </Button>
              {a.observation && (
                <Button
                  onClick={() => show("correction", a.observation!.id, a.id)}
                >
                  Request Financial Correction
                </Button>
              )}
              <Link href={"/cash-bank?account=" + encodeURIComponent(a.id)}>
                Review account movements →
              </Link>
              <div className="dc-links">
                {[
                  ["Fee collection", "collect-fees"],
                  ["Expense", "expenditure"],
                  ["Salary", "salary-ledger"],
                  ["Supplier payment", "vendors"],
                ].map(([n, path]) => (
                  <Link key={path} href={"/" + path}>
                    {n}
                  </Link>
                ))}
              </div>
            </>
          )}
        </Frame>
      )}
      {panel &&
        ["operations", "transactions", "transfers"].includes(panel.kind) && (
          <Frame
            title={
              panel.kind === "operations"
                ? "Pending Financial Operations"
                : panel.kind === "transfers"
                  ? "Internal Transfers"
                  : "Daily Transactions"
            }
            drawer
            close={close}
          >
            {panel.kind === "operations" ? (
              <>
                <p>{s.pending.join(" · ") || "No blocking operations."}</p>
                <p>
                  {s.warnings.join(" · ") ||
                    "No informational settlement warnings."}
                </p>
                <Link href="/cash-bank">Review Cash &amp; Bank Balances →</Link>
              </>
            ) : (
              <Lines
                s={s}
                only={
                  panel.kind === "transfers" ? "Internal Transfer" : undefined
                }
              />
            )}
          </Frame>
        )}
    </div>
  );
}
