"use client";
import Link from "next/link";
import { ArrowUpRight, UserRound, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import {
  balance,
  paid,
  net,
  money,
  displayDate,
  initials,
  overdueAmount,
  type Student,
} from "@/lib/finance";
import {
  obligations,
  receiptFor,
  rowStatus,
  type Receipt,
  type Obligation,
} from "./model";
export function StudentOverview({
  s,
  date,
  change,
}: {
  s: Student;
  date: string;
  change: () => void;
}) {
  return (
    <>
      <section className="panel collect-identity">
        <div className="identity-main">
          <span className="avatar large">{initials(s.name)}</span>
          <div>
            <h2>{s.name}</h2>
            <p>
              {s.admission} · Class {s.grade} – {s.section} · AY {s.year}
            </p>
          </div>
          <Badge tone={s.enrollment === "Active" ? "green" : "gray"}>
            {s.enrollment}
          </Badge>
        </div>
        <div className="identity-foot">
          <span>
            <UserRound size={14} />
            {s.guardian} · •••• {s.phone.slice(-4)}
          </span>
          <div>
            <Link className="text-link" href={"/students?student=" + s.id}>
              View profile <ArrowUpRight size={13} />
            </Link>
            <button className="text-link" onClick={change}>
              Change student
            </button>
          </div>
        </div>
      </section>
      <section className="panel collect-balances">
        {[
          ["Total assigned fee", money(s.assigned)],
          ["Total paid", money(paid(s))],
          ["Outstanding balance", money(balance(s))],
        ].map(([k, v], i) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
            {i === 2 && (
              <small className="overdue-note">
                {money(overdueAmount(s, date))} overdue
              </small>
            )}
          </div>
        ))}
      </section>
      {s.concession > 0 && (
        <details className="panel collect-section">
          <summary>Concessions and net payable</summary>
          <p>
            Gross {money(s.assigned)} · Concessions {money(s.concession)} · Net
            payable {money(net(s))} · Settled {money(paid(s))} · Outstanding{" "}
            {money(balance(s))}
          </p>
        </details>
      )}
    </>
  );
}
export function Installments({
  s,
  date,
  selected,
  choose,
}: {
  s: Student;
  date: string;
  selected: string[];
  choose: (ids: string[]) => void;
}) {
  const rows = obligations(s),
    available = rows.filter((r) => r.available > 0);
  return (
    <section className="panel collect-table">
      <div className="card-heading">
        <div>
          <h2>Fee installments</h2>
          <p>Select the installments this payment covers.</p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select all outstanding installments"
                  disabled={!available.length}
                  checked={
                    !!available.length &&
                    available.every((r) => selected.includes(r.id))
                  }
                  onChange={(e) =>
                    choose(e.target.checked ? available.map((r) => r.id) : [])
                  }
                />
              </th>
              <th>Installment</th>
              <th>Due date</th>
              <th className="amount">Assigned</th>
              <th className="amount">Paid</th>
              <th className="amount">Outstanding</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                className={selected.includes(r.id) ? "selected" : ""}
              >
                <td>
                  <input
                    aria-label={"Select " + r.name}
                    type="checkbox"
                    disabled={!r.available}
                    checked={selected.includes(r.id)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...selected, r.id]
                          : selected.filter((x) => x !== r.id),
                      )
                    }
                  />
                </td>
                <td>
                  <details>
                    <summary>{r.name}</summary>
                    <small>
                      {r.categories.join(", ") || "Assigned fee"}
                      {r.concession > 0 &&
                        " · concession " + money(r.concession)}
                    </small>
                  </details>
                </td>
                <td>{displayDate(r.due)}</td>
                <td className="amount">{money(r.assigned)}</td>
                <td className="amount">{money(r.paid)}</td>
                <td className="amount">
                  {money(r.outstanding)}
                  {r.reserved > 0 && (
                    <small>{money(r.reserved)} reserved</small>
                  )}
                </td>
                <td>
                  <Badge
                    tone={
                      r.reserved
                        ? "purple"
                        : !r.outstanding
                          ? "green"
                          : r.due < date
                            ? "red"
                            : "blue"
                    }
                  >
                    {rowStatus(r, date)}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="fee-breakdown">
        <summary>Fee component breakdown</summary>
        {(
          s.feeItems ?? [
            { name: "Annual fees", amount: s.assigned, optional: false },
          ]
        ).map((f) => (
          <div key={f.name}>
            <span>
              {f.name}
              {f.optional ? " · Optional" : ""}
            </span>
            <b>{money(f.amount)}</b>
          </div>
        ))}
      </details>
    </section>
  );
}
export function History({
  s,
  preview,
}: {
  s: Student;
  preview: (r: Receipt) => void;
}) {
  const recent = [...s.payments]
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  return (
    <section className="panel collect-table">
      <div className="card-heading">
        <h2>Recent payments</h2>
        <Link className="text-link" href={"/fee-ledger?student=" + s.id}>
          View full fee ledger <ArrowUpRight size={13} />
        </Link>
      </div>
      {recent.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Document</th>
                <th>Method</th>
                <th className="amount">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((p) => {
                const r = receiptFor(s, p);
                return (
                  <tr key={p.ref}>
                    <td>{displayDate(p.date)}</td>
                    <td>
                      <button className="text-link" onClick={() => preview(r)}>
                        {p.ref}
                      </button>
                    </td>
                    <td>{r.method}</td>
                    <td className="amount">{money(p.amount)}</td>
                    <td>
                      <Badge
                        tone={
                          r.currentStatus
                            ? "purple"
                            : r.status === "Settled"
                              ? "green"
                              : "amber"
                        }
                      >
                        {r.currentStatus ?? r.status}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="section-empty">
          <Clock3 size={15} />
          No payments recorded.
        </p>
      )}
    </section>
  );
}
export function selectedTotal(rows: Obligation[], ids: string[]) {
  return rows
    .filter((r) => ids.includes(r.id))
    .reduce((n, r) => n + r.available, 0);
}
