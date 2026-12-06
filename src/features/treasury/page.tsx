"use client";
import { BankConnections } from "@/features/operations/banking";
import { useState, useSyncExternalStore, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Landmark,
  Banknote,
  Wallet,
  Scale,
  CalendarCheck,
  ArrowLeftRight,
  ClipboardCheck,
  ArrowRight,
  Settings2,
} from "lucide-react";
import { useStudents } from "@/components/providers";
import { Loading, Button, Stat, Badge } from "@/components/ui/primitives";
import { money, displayDate } from "@/lib/finance";
import { expenseSnapshot, subscribeExpenses } from "@/services/expense-store";
import { vendorSnapshot, subscribeVendors } from "@/services/vendor-store";
import { employeeSnapshot, subscribeEmployees } from "@/services/employees";
import {
  day,
  lifecycle,
  postingAllowed,
  hasBalanceAt,
  treasurySnapshot,
  subscribeTreasury,
} from "@/services/treasury-store";
import { history, position } from "@/services/treasury";
import { TreasuryForm, type View } from "./forms";
import { Verification } from "./verify";
import { Details } from "./details";
import { Register } from "./register";
import { ExportStatement } from "./statement";
export function CashBankBalancesPage() {
  const params = useSearchParams(), account = params.get("account");
  const [date, choose] = useState(day),
    [view, show] = useState<View | undefined>(() =>
      treasurySnapshot().accounts.some((a) => a.id === account)
        ? { kind: "account", id: account!, tab: "Transactions" }
        : undefined,
    ),
    [pg, page] = useState(0);
  const students = useStudents(),
    s = useSyncExternalStore(
      subscribeTreasury,
      treasurySnapshot,
      treasurySnapshot,
    ),
    expenses = useSyncExternalStore(
      subscribeExpenses,
      expenseSnapshot,
      expenseSnapshot,
    ),
    vendors = useSyncExternalStore(
      subscribeVendors,
      vendorSnapshot,
      vendorSnapshot,
    ),
    staff = useSyncExternalStore(
      subscribeEmployees,
      employeeSnapshot,
      employeeSnapshot,
    );
  // Each source publishes a new snapshot when its settled movements change.
  const rows = useMemo(
    () => history(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s, students.data, expenses, vendors, staff],
  );
  const data = s.accounts
      .filter((a) => a.created <= date && (a.active || date < day))
      .map((a) => {
        const p = position(a, date, rows),
          v = s.checks
            .filter((c) => c.account === a.id && c.at.slice(0, 10) === date)
            .at(-1),
          status = !v
            ? "Not Verified"
            : p.version !== v.version
              ? "New Movements Since Verification"
              : v.actual === v.expected
                ? "Matched at Verification"
                : "Difference Detected";
        return { a, p, v, status };
      }),
    total = (kind: string) =>
      data
        .filter((x) => x.a.configured && (!kind || x.a.kind === kind))
        .reduce((n, x) => n + x.p.running, 0),
    checks = data.filter((x) => x.v),
    diff = checks.reduce((n, x) => n + x.v!.actual - x.v!.expected, 0),
    issues = checks.filter((x) => x.v!.actual !== x.v!.expected).length;
  const open = (kind: string, id?: string, tab?: string) =>
      show({ kind, id, tab }),
    close = () => show(undefined),
    active = postingAllowed(date),
    prior = date < day,
    pending = s.requests.find(
      (r) => r.kind === "Daily opening" && r.date === date,
    ),
    state =
      date === day && lifecycle(date) !== "Open"
        ? lifecycle(date)
        : active
          ? "Day Open"
          : prior
            ? "Day Closed"
            : pending
              ? "Opening Approval Pending"
              : "Day Not Opened",
    available = data.some((x) => x.a.configured),
    display = (n: number) =>
      available && hasBalanceAt(date) ? money(n) : "Unavailable",
    daily = rows.filter((m) => m.date === date && m.status === "Settled"),
    received = daily
      .filter((m) => m.type === "External Inflow")
      .reduce((n, m) => n + m.amount, 0),
    paid = daily
      .filter(
        (m) =>
          m.type === "External Outflow" || m.type === "Authorized Correction",
      )
      .reduce((n, m) => n + m.amount, 0);
  if (students.isPending) return <Loading />;
  if (students.isError)
    return (
      <section className="panel cb-form-card">
        <h2>Account data unavailable</h2>
        <Button onClick={() => students.refetch()}>Retry</Button>
      </section>
    );
  return (
    <div className="ledger-page emp-page exp-page cb-page">
      <div className="page-head">
        <div>
          <h1>Cash &amp; Bank Balances</h1>
          <p>Monitor account balances, movements and reconciliation.</p>
        </div>
        <div className="actions">
          <BankConnections initial={params.get("view")==="connections"}/>
          <input
            aria-label="Financial date"
            type="date"
            min="2026-04-01"
            max="2026-11-01"
            value={date}
            onChange={(e) => {
              if (e.target.validity.valid && e.target.value) {
                choose(e.target.value);
                page(0);
              }
            }}
          />
          <Button disabled={!active} onClick={() => open("transfer")}>
            <ArrowLeftRight size={15} />
            Record Transfer
          </Button>
          <Button
            variant="default"
            disabled={!active}
            onClick={() => open("verify")}
          >
            <ClipboardCheck size={15} />
            Verify Balances
          </Button>
        </div>
      </div>
      <div className="panel cb-day">
        <div>
          <CalendarCheck size={17} />
          <strong>{displayDate(date)}</strong>
          <Badge tone={active ? "blue" : "amber"}>{state}</Badge>
          <small>
            {active
              ? "Opening approved · 09:00 IST"
              : prior
                ? hasBalanceAt(date)
                  ? "Historical balances · read-only"
                  : "Opening balance unavailable · archived movements only"
                : pending
                  ? pending.id
                  : date === day
                    ? "Review the financial-day status in Daily Closing"
                    : "Opening observations required"}
          </small>
        </div>
        {date === day || prior ? (
          <Link href={"/daily-closing?date=" + date}>View Daily Closing →</Link>
        ) : pending ? (
          <Link href="/dashboard?review=approvals">
            View Approval Request →
          </Link>
        ) : (
          <Button onClick={() => open("day")}>Open Financial Day</Button>
        )}
      </div>
      <div className="cb-stats">
        <Stat
          icon={Wallet}
          label="Total Expected Balance"
          value={display(total(""))}
          caption="Cash and bank accounts"
        />
        <Stat
          icon={Banknote}
          tone="teal"
          label="Expected Cash Balance"
          value={display(total("cash"))}
          caption="Physical cash accounts"
        />
        <Stat
          icon={Landmark}
          label="Expected Bank Balance"
          value={display(total("bank"))}
          caption="Recorded bank funds"
        />
        <Stat
          icon={Scale}
          tone={issues ? "red" : "amber"}
          label="Reconciliation Difference"
          value={checks.length ? money(diff) : "Not Verified"}
          caption={
            checks.length +
            " of " +
            data.length +
            " verified · " +
            issues +
            (issues === 1 ? " mismatch" : " mismatches")
          }
        />
      </div>
      <section>
        <div className="cb-heading">
          <h2>Financial Accounts</h2>
          <Button disabled={!active} onClick={() => open("manage")}>
            <Settings2 size={15} /> Manage Accounts
          </Button>
        </div>
        <div className="cb-accounts">
          {data.slice(pg * 3, pg * 3 + 3).map(({ a, p, v, status }) => {
            const Icon = a.kind === "cash" ? Banknote : Landmark;
            return (
              <article className="panel cb-account" key={a.id}>
                <header>
                  <span
                    className={
                      "icon-tile " + (a.kind === "cash" ? "teal" : "blue")
                    }
                  >
                    <Icon size={19} />
                  </span>
                  <div>
                    <h3>{a.name}</h3>
                    <small>{a.type}</small>
                  </div>
                </header>
                <small>Expected balance</small>
                <strong>
                  {a.configured ? display(p.running) : "Opening unavailable"}
                </strong>
                <dl>
                  <div>
                    <dt>Opening balance</dt>
                    <dd>{a.configured ? display(p.opening) : "Unavailable"}</dd>
                  </div>
                  <div>
                    <dt>Observed actual</dt>
                    <dd>{v ? money(v.actual) : "—"}</dd>
                  </div>
                </dl>
                {v && <small>{v.at.replace("T", " ")} IST</small>}
                <footer>
                  <Badge
                    tone={
                      status === "Matched at Verification"
                        ? "green"
                        : status === "Difference Detected"
                          ? "red"
                          : "amber"
                    }
                  >
                    {status}
                  </Badge>
                  <button
                    aria-label={"View account " + a.name}
                    onClick={() => open("account", a.id)}
                  >
                    View Account <ArrowRight size={13} />
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
        {!data.length && <p>No financial accounts configured for this date.</p>}
        {data.length > 3 && (
          <div className="actions">
            <Button disabled={!pg} onClick={() => page(pg - 1)}>
              Previous accounts
            </Button>
            <Button
              disabled={(pg + 1) * 3 >= data.length}
              onClick={() => page(pg + 1)}
            >
              Next accounts
            </Button>
          </div>
        )}
      </section>
      <section className="panel cb-daily">
        <h2>Daily Financial Movement</h2>
        <div>
          {[
            [
              "Approved opening",
              display(
                data
                  .filter((x) => x.a.configured)
                  .reduce((n, x) => n + x.p.opening, 0),
              ),
            ],
            ["External money received", money(received)],
            ["External money paid", money(paid)],
            ["Net external movement", money(received - paid)],
          ].map(([label, value], i) => (
            <div key={label}>
              <small>{label}</small>
              <b className={i === 1 ? "cb-gain" : i === 2 ? "cb-loss" : ""}>
                {value}
              </b>
            </div>
          ))}
        </div>
      </section>
      <Register key={date} rows={rows} date={date} open={open} />
      <small>Frontend demonstration · School timezone Asia/Kolkata</small>
      {view &&
        (view.kind === "verify" ? (
          <Verification id={view.id} close={close} />
        ) : view.kind === "export" ? (
          <ExportStatement
            rows={rows}
            filtered={rows}
            date={date}
            id={view.id}
            close={close}
          />
        ) : ["manage", "movement", "account"].includes(view.kind) ? (
          <Details
            key={view.kind + view.id}
            view={view}
            date={date}
            open={open}
            close={close}
            rows={rows}
          />
        ) : (
          <TreasuryForm
            key={view.kind + view.id}
            view={view}
            date={date}
            open={open}
            close={close}
          />
        ))}
    </div>
  );
}
