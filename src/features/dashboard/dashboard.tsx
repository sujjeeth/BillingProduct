"use client";
import { annualRange } from "@/features/fees/model";
import { schoolConfig } from "@/config/settings";
import { ApprovalInfo } from "@/features/management/approval-info";
import { useSyncExternalStore } from "react";
import { employeeSnapshot, subscribeEmployees } from "@/services/employees";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  GraduationCap,
  Landmark,
  ReceiptText,
  ShieldCheck,
  Sun,
  Wallet,
  WalletCards,
} from "lucide-react";
import {
  Badge,
  Loading,
  Modal,
  Periods,
  Stat,
  State,
} from "@/components/ui/primitives";
import { useStudents, useWorkspace } from "@/components/providers";
import { pendingCorrections } from "@/services/salary-ledger";
import { expenseSnapshot, subscribeExpenses } from "@/services/expense-store";
import { subscribeVendors, vendorSnapshot } from "@/services/vendor-store";
import { AccessQueue } from "@/features/access/page";
import { useAccess } from "@/features/access/shared";
import { approvalRows } from "@/services/expenditures";
import {
  lifecycle,
  day,
  treasurySnapshot,
  subscribeTreasury,
} from "@/services/treasury-store";
import {
  cash,
  feePosition,
  monthlyFeeReceipts,
  reportingCutoff,
} from "@/services/reports";
import { accountBook } from "@/services/collections";
import { records } from "@/services/workspace";
import { useQuery } from "@tanstack/react-query";
import { listApprovals, approvalsKey } from "@/services/ledger";
import { displayDate, money, monthLabel } from "@/lib/finance";
import { ClassChart, Collection, LedgerLink } from "./charts";
export function Dashboard() {
  const query = useStudents(),
    { month, year } = useWorkspace(),
    params = useSearchParams(),
    router = useRouter(),
    review = params.get("review") === "approvals",
    overdueDetail = params.get("review") === "overdue";
  const [yearStart, yearEnd] = annualRange(year);
  const inAcademicYear = (date: string) => date >= yearStart && date <= yearEnd;
  const { cutoff, future } = reportingCutoff(month);
  const position = feePosition(year, cutoff);
  const collected = monthlyFeeReceipts(month, cutoff);
  const { data: feeRequests = [] } = useQuery({
    queryKey: approvalsKey(year),
    queryFn: () => listApprovals(year),
    staleTime: 0,
  });
  const treasury = useSyncExternalStore(
    subscribeTreasury,
    treasurySnapshot,
    treasurySnapshot,
  );
  const treasuryRequests = treasury.requests.filter((r) =>
    inAcademicYear(r.date),
  );
  const direct = useSyncExternalStore(
    subscribeExpenses,
    expenseSnapshot,
    expenseSnapshot,
  ).rows;
  const suppliers = useSyncExternalStore(
    subscribeVendors,
    vendorSnapshot,
    vendorSnapshot,
  );
  const supplierRequests = suppliers.requests.filter(
    (r) => r.status === "Pending" && inAcademicYear(r.date),
  );
  const expenseRequests = approvalRows(direct).filter((r) =>
    inAcademicYear(r.date),
  );
  const staff = useSyncExternalStore(
    subscribeEmployees,
    employeeSnapshot,
    employeeSnapshot,
  );
  const salaryRequests = pendingCorrections(staff).filter((r) =>
    inAcademicYear(r.date),
  );
  const movements = future
    ? undefined
    : cash({ from: month + "-01", to: cutoff });
  const spending = movements?.spent ?? 0;
  const feeMovements =
    movements?.moves.filter((m) => m.status === "Settled") ?? [];
  const grossReceipts = feeMovements.filter(
    (m) => m.source === "Fee Collection",
  );
  const bankReceipts = grossReceipts
    .filter((m) =>
      movements?.lines.some((a) => a.id === m.account && a.kind === "bank"),
    )
    .reduce((n, m) => n + m.amount, 0);
  const netFeeMovement =
    grossReceipts.reduce((n, m) => n + m.amount, 0) -
    feeMovements
      .filter((m) => m.source === "Refund" || m.source === "Payment Reversal")
      .reduce((n, m) => n + m.amount, 0);
  const accessRequests = useAccess().requests.filter(
    (r) => r.status === "Pending",
  );
  const accounts = accountBook(
    records(
      schoolConfig().academic.find((y) => y.start <= day && y.end >= day)?.id ??
        year,
    ),
  );
  const totalCash = accounts.reduce((n, a) => n + a.expected, 0);
  const banksToVerify = accounts.filter((a) => {
    if (a.kind !== "bank" || !a.active) return false;
    const last = treasury.checks
      .filter((c) => c.account === a.id && c.at.startsWith(day))
      .at(-1);
    return (
      !last || last.actual !== last.expected || last.expected !== a.expected
    );
  });
  const attention = [
    {
      icon: CircleAlert,
      tone: "red",
      title: "Overdue student fees",
      detail:
        money(position.overdue) + " past due through " + displayDate(cutoff),
      count: String(position.overdueCount),
      href: "/dashboard?review=overdue",
    },
    {
      icon: ClipboardCheck,
      tone: "amber",
      title: "Correspondent approvals",
      detail: accessRequests.length
        ? "School access and financial requests to review"
        : treasuryRequests.length
          ? "Treasury and financial requests to review"
          : salaryRequests.length
            ? "Salary and financial requests to review"
            : feeRequests.length
              ? "Fee and expenditure requests to review"
              : "Expenditure requests to review",
      count: String(
        accessRequests.length +
          treasuryRequests.length +
          supplierRequests.length +
          expenseRequests.length +
          feeRequests.length +
          salaryRequests.length,
      ),
      href: "",
    },
    {
      icon: Landmark,
      tone: "blue",
      title: "Bank reconciliation",
      detail:
        banksToVerify.map((a) => a.name).join(", ") || "Bank accounts verified",
      count: String(banksToVerify.length),
      href: "/cash-bank",
    },
    {
      icon: CalendarDays,
      tone: "purple",
      title: "Financial day · " + lifecycle(day),
      detail: "Review the closing balances",
      count: "1",
      href: "/daily-closing",
    },
  ];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>
            Good morning, Arun <Sun className="sun" size={25} />
          </h1>
          <p>
            {future ? "Future reporting period" : monthLabel(month)} · Fee
            balances through {displayDate(cutoff)} (Asia/Kolkata)
          </p>
        </div>
        <Periods />
      </div>
      {query.isPending ? (
        <Loading layout="dashboard" />
      ) : query.isError ? (
        <State
          title="Unable to load financial summary"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : (
        <>
          <div className="stats">
            <Stat
              label="Settled fee receipts"
              icon={ReceiptText}
              tone="green"
              value={money(collected)}
              caption={monthLabel(month)}
            />
            <Stat
              label="Combined outstanding"
              icon={Clock3}
              tone="amber"
              value={money(position.combined)}
              caption="Includes prior-year arrears"
            />
            <Stat
              label="External payments"
              icon={WalletCards}
              tone="blue"
              value={money(spending)}
              caption={monthLabel(month)}
            />
            <Stat
              label="Net movement"
              icon={ArrowLeftRight}
              tone="purple"
              value={money(movements?.net ?? 0)}
              caption="Recorded cash and bank movements"
            />
            <Stat
              label="Cash balance"
              icon={Banknote}
              tone="teal"
              value={money(
                accounts
                  .filter((a) => a.kind === "cash")
                  .reduce((n, a) => n + a.expected, 0),
              )}
              caption={"Current counter · " + displayDate(day)}
            />
          </div>
          {!future && collected === 0 && !movements?.moves.length && (
            <p className="period-note">
              No financial transactions for {monthLabel(month)}.
            </p>
          )}
          <div className="dashboard-grid">
            <Collection
              position={position}
              bankReceipts={bankReceipts}
              netFeeMovement={netFeeMovement}
            />
            <section className="panel bank">
              <div className="card-heading">
                <div>
                  <h2>Cash &amp; bank position</h2>
                  <p>Current book balances · {displayDate(day)}</p>
                </div>
                <LedgerLink href="/cash-bank" />
              </div>
              <div className="bank-rows">
                {accounts.map((a) => (
                  <div className="bank-row" key={a.name}>
                    <span
                      className={
                        "bank-icon " + (a.kind === "cash" ? "green" : "blue")
                      }
                    >
                      {a.kind === "bank" ? (
                        <Landmark size={17} />
                      ) : (
                        <Banknote size={17} />
                      )}
                    </span>
                    <div>
                      <b>{a.name}</b>
                      <small>{a.type}</small>
                    </div>
                    <strong>{money(a.expected)}</strong>
                  </div>
                ))}
              </div>
              <div className="balance-total">
                <span>
                  <Wallet size={16} />
                  Total available
                </span>
                <b>{money(totalCash)}</b>
              </div>
            </section>
            <ClassChart rows={position.current} />
            <section className="panel attention">
              <div className="card-heading">
                <div>
                  <h2>Needs attention</h2>
                  <p>Items requiring your review</p>
                </div>
                <Badge tone="amber">{attention.length} categories</Badge>
              </div>
              <div className="attention-rows">
                {attention.map((a) => {
                  const contents = (
                    <>
                      <span className={"icon-tile " + a.tone}>
                        <a.icon size={18} />
                      </span>
                      <span className="attention-title">
                        <b>{a.title}</b>
                        <small>{a.detail}</small>
                      </span>
                      <span className={"count " + a.tone}>{a.count}</span>
                      <ChevronRight size={15} />
                    </>
                  );
                  return a.href ? (
                    <Link className="attention-row" href={a.href} key={a.title}>
                      {contents}
                    </Link>
                  ) : (
                    <button
                      className="attention-row"
                      key={a.title}
                      onClick={() =>
                        router.push("/dashboard?review=approvals", {
                          scroll: false,
                        })
                      }
                    >
                      {contents}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
          <section className="day-strip panel">
            <span className="icon-tile blue">
              <CalendarDays size={18} />
            </span>
            <div>
              <h2>Daily financial operations</h2>
              <small>{displayDate(day)} · Demo financial day</small>
            </div>
            <div className="day-status">
              <Badge tone="blue">{lifecycle(day)}</Badge>
              <span>
                {treasury.days[day]?.versions.at(-1)?.id || "Daily closing"}
              </span>
              <span className="opening-approved">
                <ShieldCheck size={14} /> Opening approved
              </span>
            </div>
            <Link className="text-link" href="/daily-closing">
              Review day <ArrowUpRight size={14} />
            </Link>
          </section>
          <details className="panel wf-panel"><summary>Students and recent financial activity</summary><p>{query.data?.length || 0} students · AY {year}</p>
          {(movements?.moves||[]).slice(-5).reverse().map((m,i)=><p key={m.id+i}>{m.date} · {m.source} · {money(m.amount)} · {m.reference}</p>)}{!movements?.moves.length&&<p>No movements for this period.</p>}
          <Link href="/cash-bank?view=connections">Review unmatched bank transactions</Link></details>
          <footer className="workspace-note">
            <GraduationCap size={14} /> Greenwood School{" "}
            <span>Demo workspace</span>
          </footer>
        </>
      )}
      {overdueDetail && (
        <Modal
          title="Overdue student fees"
          description={
            "Outstanding installments through " + displayDate(cutoff)
          }
          onClose={() => router.replace("/dashboard", { scroll: false })}
        >
          <div className="dialog-body">
            <strong>Total overdue · {money(position.overdue)}</strong>
            {position.overdueRows.map((row) => (
              <div className="bank-row" key={row.year + "/" + row.id}>
                <div>
                  <b>{row.name}</b>
                  <small>
                    {row.admission} · {row.year} · Class {row.grade}
                  </small>
                </div>
                <strong>{money(row.overdue)}</strong>
              </div>
            ))}
            {!position.overdueRows.length && (
              <p>No overdue installments at this cutoff.</p>
            )}
          </div>
        </Modal>
      )}
      {review && (
        <Modal
          title="Pending correspondent approvals"
          description="Financial and school access requests awaiting independent authorization."
          onClose={() => router.replace("/dashboard", { scroll: false })}
        >
          <div className="dialog-body">
            <AccessQueue />
            {treasuryRequests.map((r) => (
              <article key={r.id} className="request">
                <Badge tone="amber">Pending approval</Badge>
                <h3>{r.kind}</h3>
                <p>
                  {r.id} · {r.date} · {r.target}
                </p>
                <p>
                  {r.reason} · {r.proposal}
                </p>
                <small>Evidence · {r.reference}</small>
                <ApprovalInfo
                  reference={r.id}
                  date={r.date}
                  created={r.created}
                />
                {["Closing approval", "Reopening approval"].includes(
                  r.kind,
                ) && (
                  <Link
                    className="text-link"
                    href={"/daily-closing?date=" + r.date + "&request=" + r.id}
                  >
                    View approval details
                  </Link>
                )}
              </article>
            ))}
            {salaryRequests.map((r) => (
              <article key={r.id} className="request">
                <Badge tone="amber">Pending approval</Badge>
                <h3>Salary payment correction · {r.name}</h3>
                <p>
                  {r.reason} · {displayDate(r.date)}
                </p>
                <div>
                  <Link
                    className="text-link"
                    href={
                      "/salary-ledger?" +
                      new URLSearchParams({
                        employee: r.employee,
                        month: r.month,
                        tab: "adjustments",
                      })
                    }
                  >
                    {r.id}
                  </Link>
                  <b>{money(r.amount)}</b>
                </div>
                <ApprovalInfo reference={r.id} date={r.date} />
              </article>
            ))}
            {feeRequests.map((r) => (
              <article className="request" key={r.id}>
                <Badge tone="amber">{r.status}</Badge>
                <h3>
                  {r.type} · {r.name}
                </h3>
                <p>
                  {r.reason} · {displayDate(r.date)}
                </p>
                <div>
                  <Link
                    className="text-link"
                    href={
                      "/fee-ledger?student=" +
                      r.studentId +
                      "&transaction=" +
                      r.ref
                    }
                  >
                    {r.id}
                  </Link>
                  <b>{money(r.amount)}</b>
                </div>
                <ApprovalInfo reference={r.id} date={r.date} />
              </article>
            ))}
            {supplierRequests.map((r) => (
              <article className="request" key={r.id}>
                <Badge tone="amber">Pending approval</Badge>
                <h3>{r.kind}</h3>
                <p>
                  {r.reason} · {r.date}
                </p>
                <Link
                  className="text-link"
                  href={
                    "/vendors?" +
                    (suppliers.invoices.some((i) => i.id === r.target)
                      ? "invoice="
                      : "payment=") +
                    r.target
                  }
                >
                  {r.id}
                </Link>
                <ApprovalInfo reference={r.id} date={r.date} />
              </article>
            ))}
            {expenseRequests.map((r) => (
              <article key={r.id} className="request">
                <Badge tone="amber">Pending approval</Badge>
                <h3>{r.title}</h3>
                <p>
                  {r.vendor} · {displayDate(r.date)}
                </p>
                <div>
                  <Link
                    className="text-link"
                    href={"/expenditure?ref=" + encodeURIComponent(r.ref)}
                  >
                    {r.id}
                  </Link>
                  <b>{r.amount === null ? "—" : money(r.amount)}</b>
                </div>
                <ApprovalInfo reference={r.id} date={r.date} />
              </article>
            ))}
            <p className="muted">
              Financial authorization requires the registered correspondent’s
              independent request-specific review.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
