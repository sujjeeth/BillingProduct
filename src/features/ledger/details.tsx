"use client";
import { Arrears, Concessions } from "@/features/operations/concessions";
import { CorrectionRequest } from "@/features/operations/corrections";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ChevronDown,
  Download,
  FileText,
  WalletCards,
  X,
} from "lucide-react";
import { Badge, Button, Modal, State } from "@/components/ui/primitives";
import { Facts } from "@/components/ui/facts";
import { ReceiptActions } from "@/features/collections/receipt";
import {
  obligations,
  receiptFor,
  rowStatus,
} from "@/features/collections/model";
import {
  displayDate,
  initials,
  money,
  type Payment,
  type Student,
} from "@/lib/finance";
import { financialDay } from "@/services/collections";
import { type Approval, type CorrectionKind } from "@/services/ledger";
import {
  eligible,
  history,
  labelTone,
  statement,
  summary,
  type Entry,
} from "./model";

export const detailTabs = [
  "Ledger",
  "Installments",
  "Payments",
  "Adjustments",
] as const;
export type DetailTab = (typeof detailTabs)[number];
export function Sheet({
  title,
  split,
  children,
  close,
}: {
  title: string;
  split?: boolean;
  children: ReactNode;
  close: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (split) panel.current?.focus({ preventScroll: true });
  }, [split, title]);
  return split ? (
    <aside
      ref={panel}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.currentTarget.contains(e.target as Node))
          close();
      }}
      className="panel ledger-aside"
      aria-label={title}
    >
      {children}
    </aside>
  ) : (
    <Modal
      title={title}
      hideTitle
      kind="student-sheet ledger-sheet"
      onClose={close}
    >
      {children}
    </Modal>
  );
}
function Statement({ s, open }: { s: Student; open: (e: Entry) => void }) {
  const [from, setFrom] = useState(""),
    [until, setUntil] = useState("");
  const { opening, lines } = statement(s, from, until);
  return (
    <>
      <div className="ledger-subhead">
        <h3>Financial statement</h3>
        <p>
          Positive movements increase the fee balance. Negative movements reduce
          it.
        </p>
      </div>
      <div className="ledger-dates">
        <label>
          From{" "}
          <input
            type="date"
            value={from}
            max={until || undefined}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Through{" "}
          <input
            type="date"
            value={until}
            min={from || undefined}
            onChange={(e) => setUntil(e.target.value)}
          />
        </label>
      </div>
      {from && (
        <div className="fee-line">
          <span>Brought-forward balance</span>
          <b>{money(opening)}</b>
        </div>
      )}
      {lines.length ? (
        <div className="table-scroll ledger-mini">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description / reference</th>
                <th className="amount">Movement</th>
                <th className="amount">Balance</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((e) => (
                <tr key={e.ref}>
                  <td>{displayDate(e.date)}</td>
                  <td>
                    <button className="ledger-link" onClick={() => open(e)}>
                      {e.type}
                    </button>
                    <small>{e.ref}</small>
                  </td>
                  <td className="amount">
                    {e.movement > 0 ? "+" : ""}
                    {money(e.movement)}
                  </td>
                  <td className="amount">
                    <b>{money(e.running)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <State
          title={
            s.assigned
              ? "No entries in this period"
              : "Fee structure not assigned"
          }
        />
      )}
    </>
  );
}
function Installments({ s }: { s: Student }) {
  const rows = obligations(s);
  if (!rows.length)
    return (
      <State title="No installment information">
        Assign a fee structure to establish the student’s payment schedule.
      </State>
    );
  return (
    <>
      <h3>Installment schedule</h3>
      {rows.map((r) => {
        const items =
          s.feeItems?.filter((i) => r.categories.includes(i.name)) ?? [];
        return (
          <article className="ledger-install" key={r.id}>
            <div className="ledger-install-heading">
              <div>
                <b>{r.name}</b>
                <small>Due {displayDate(r.due)}</small>
              </div>
              <Badge
                tone={r.reserved ? "amber" : r.outstanding ? "blue" : "green"}
              >
                {r.reserved
                  ? "Pending Clearance"
                  : rowStatus(r, financialDay(s.year).date)}
              </Badge>
            </div>
            <Facts
              items={[
                ["Assigned", money(r.assigned)],
                ["Concession", money(r.concession)],
                ["Paid", money(r.paid)],
                ["Pending clearance", money(r.reserved)],
                ["Remaining", money(r.outstanding)],
              ]}
            />
            <details>
              <summary>
                Fee category breakdown <ChevronDown size={15} />
              </summary>
              <div className="ledger-installdata">
                {items.length ? (
                  <Facts
                    items={items.map((i) => [
                      i.name +
                        (rows.length > 1 && !i.optional ? " (annual)" : ""),
                      money(i.amount),
                    ])}
                  />
                ) : (
                  <p>
                    Category details were unavailable in the opening record.
                  </p>
                )}
              </div>
            </details>
          </article>
        );
      })}
    </>
  );
}
export function ApprovalCard({ a }: { a: Approval }) {
  return (
    <article className="ledger-record">
      <div>
        <b>{a.type} request</b>
        <Badge tone="amber">{a.status}</Badge>
      </div>
      <Facts
        items={[
          ["Approval reference", a.id],
          ["Application status", "Not applied"],
          ["Evidence reference", a.evidence || "None"],
          ["Amount", money(a.amount)],
          ["Reason", a.reason],
          ["Requested by", a.requestedBy],
          ["Requested date", displayDate(a.date)],
          ["Original payment", a.ref],
          ...(a.method
            ? ([
                ["Proposed method", a.method],
                ["Obligation treatment", a.policy],
              ] as [string, string][])
            : []),
          ...(a.notes
            ? [["Supporting notes", a.notes] as [string, string]]
            : []),
        ]}
      />
    </article>
  );
}
export function StudentDetail({
  s,
  requests,
  tab,
  setTab,
  close,
  open,
  preview,
  onExport,
  split,
}: {
  s: Student;
  requests: Approval[];
  tab: DetailTab;
  setTab: (v: DetailTab) => void;
  close: () => void;
  open: (e: Entry) => void;
  preview: (p: Payment) => void;
  onExport: () => void;
  split: boolean;
}) {
  const day = financialDay(s.year),
    r = summary(s, day.date),
    entries = history(s),
    changes = entries.filter(
      (e) => !["Fee Assignment", "Fee Payment"].includes(e.type),
    );
  return (
    <Sheet title={"Student ledger · " + s.name} split={split} close={close}>
      <header className="detail-head">
        <span className="avatar large">{initials(s.name)}</span>
        <div>
          <h2>{s.name}</h2>
          <p>
            {s.admission} · {s.grade} – {s.section} · AY {s.year}
          </p>
        </div>
        <button
          aria-label="Close student ledger"
          className="icon-btn"
          onClick={close}
        >
          <X size={19} />
        </button>
      </header>
      <div className="ledger-detail-status">
        <Badge tone={labelTone(r.status)}>{r.status}</Badge>
      </div>
      <div className="actions"><Arrears s={s}/><Concessions student={s} year={s.year}/></div>
      <div className="ledger-metrics">
        {(
          [
            ["Net assigned", r.assigned],
            ["Total paid", r.paid],
            ["Outstanding", r.balance],
            ["Overdue", r.overdue],
          ] as const
        ).map(([k, n]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{s.assigned ? money(n) : "—"}</strong>
          </div>
        ))}
      </div>
      <div className="detail-tabs ledger-detail-tabs">
        {detailTabs.map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
            {tab === t && (
              <motion.span
                layoutId="ledger-detail-tab"
                transition={{ duration: 0.16 }}
              />
            )}
          </button>
        ))}
      </div>
      <div className="detail-content ledger-detail-body" key={tab}>
        {tab === "Ledger" && <Statement s={s} open={open} />}
        {tab === "Installments" && <Installments s={s} />}
        {tab === "Payments" &&
          (s.payments.length ? (
            <>
              <h3>Payment history</h3>
              {[...s.payments]
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((p) => {
                  const e = entries.find((t) => t.ref === p.ref)!,
                    receipt = receiptFor(s, p);
                  return (
                    <article className="ledger-record" key={p.ref}>
                      <div>
                        <button className="ledger-link" onClick={() => open(e)}>
                          {money(p.amount)} · {e.method}
                        </button>
                        <Badge tone={labelTone(e.state)}>{e.state}</Badge>
                      </div>
                      <p>
                        {displayDate(p.date)} · {receipt.account}
                      </p>
                      <p>
                        {receipt.lines
                          .map((l) => l.name + " " + money(l.amount))
                          .join(" · ")}
                      </p>
                      <button className="text-link" onClick={() => preview(p)}>
                        <FileText size={14} />
                        {p.ref}
                      </button>
                    </article>
                  );
                })}
            </>
          ) : (
            <State title="No payments recorded" />
          ))}
        {tab === "Adjustments" &&
          (changes.length || requests.length ? (
            <>
              <h3>Adjustments and approvals</h3>
              {requests.map((a) => (
                <ApprovalCard a={a} key={a.id} />
              ))}
              {changes.map((e) => (
                <article className="ledger-record" key={e.ref}>
                  <div>
                    <button className="ledger-link" onClick={() => open(e)}>
                      {e.type} · {money(e.amount)}
                    </button>
                    <Badge tone="green">Posted</Badge>
                  </div>
                  <p>{e.notes}</p>
                  <Facts
                    items={[
                      ["Reference", e.sourceRef ?? e.ref],
                      ["Date", displayDate(e.date)],
                      ["Requested by", e.recordedBy ?? "Opening record"],
                      [
                        "Approved by",
                        e.approvedBy ?? "Unavailable in opening record",
                      ],
                    ]}
                  />
                </article>
              ))}
            </>
          ) : (
            <State title="No financial adjustments">
              Approved changes and pending requests for this student will appear
              here.
            </State>
          ))}
      </div>
      <footer className="detail-footer">
        <Button onClick={onExport}>
          <Download size={15} />
          Export Statement
        </Button>
        {day.open && r.collectible ? (
          <Link href={"/collect-fees?student=" + s.id} className="btn primary">
            <WalletCards size={15} />
            Collect Fees
          </Link>
        ) : (
          <Button disabled>Collect Fees</Button>
        )}
      </footer>
    </Sheet>
  );
}
export function TransactionDetail({
  s,
  e,
  requests,
  back,
  close,
  preview,
  correct,
  approvalOnly,
  split,
}: {
  s: Student;
  e: Entry;
  requests: Approval[];
  back?: () => void;
  close: () => void;
  preview: (p: Payment) => void;
  correct: (k: CorrectionKind) => void;
  approvalOnly?: boolean;
  split: boolean;
}) {
  const p = s.payments.find((p) => p.ref === e.ref),
    r = p && receiptFor(s, p),
    related = requests.filter((a) => a.ref === e.ref),
    limit = p && eligible(p);
  return (
    <Sheet title="Transaction details" close={close} split={split}>
      <header className="dialog-head">
        <div>
          {back && (
            <button className="text-link" onClick={back}>
              <ArrowLeft size={14} />
              Student ledger
            </button>
          )}
          <h2>Transaction details</h2>
        </div>
        <button
          className="icon-btn"
          aria-label="Close transaction details"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="detail-content ledger-detail-body">
        <div className="ledger-transaction-heading">
          <div>
            <small>{e.type}</small>
            <h2>{money(e.amount)}</h2>
          </div>
          <Badge tone={labelTone(e.state)}>{e.state}</Badge>
        </div>
        <Facts
          items={[
            ["Transaction ID", e.ref],
            ["Student", s.name + " · " + s.admission],
            ["Class & section", s.grade + " – " + s.section],
            ["Academic year", s.year],
            ["Financial date", displayDate(e.date)],
            [
              "Recorded timestamp",
              e.recordedAt
                ? new Date(e.recordedAt).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  }) + " IST"
                : "Time unavailable in source record",
            ],
            ...(r
              ? ([
                  ["Document number", r.ref],
                  ["Payment method", r.method],
                  ["Receiving account", r.account],
                ] as [string, string][])
              : []),
            ...(e.sourceRef
              ? [["Related reference", e.sourceRef] as [string, string]]
              : []),
            ["Recorded by", e.recordedBy ?? "School fee register"],
            ...(e.approvedBy
              ? [["Approved by", e.approvedBy] as [string, string]]
              : []),
          ]}
        />
        {p && r && limit && <CorrectionRequest kind="Credit adjustment" source={{ref:p.ref,type:e.type,amount:p.amount,account:r.account,date:p.date,status:e.state,eligible:limit.remaining,subject:s.id,year:s.year}}/>}
        {e.notes && (
          <>
            <h3>Notes</h3>
            <p>{e.notes}</p>
          </>
        )}
        {r && p && (
          <>
            <h3>Payment allocation</h3>
            <Facts items={r.lines.map((l) => [l.name, money(l.amount)])} />
            <div className="ledger-action-group">
              <Button onClick={() => preview(p)}>
                <FileText size={14} />
                View {r.status === "Settled" ? "receipt" : "acknowledgement"}
              </Button>
              <ReceiptActions r={r} />
            </div>
          </>
        )}
        {related.length > 0 && (
          <section
            tabIndex={-1}
            ref={(el) => {
              if (el && approvalOnly) el.scrollIntoView({ block: "nearest" });
            }}
          >
            <h3>Approval history</h3>
            {related.map((a) => (
              <ApprovalCard key={a.id} a={a} />
            ))}
          </section>
        )}
        {p &&
          limit &&
          limit.remaining > 0 &&
          !related.length &&
          financialDay(s.year).open && (
            <>
              <h3>Financial corrections</h3>
              <div className="ledger-action-group">
                <Button onClick={() => correct("Refund")}>
                  Request Refund
                </Button>
                {limit.reversal && (
                  <Button onClick={() => correct("Payment Reversal")}>
                    Request Reversal
                  </Button>
                )}
              </div>
            </>
          )}
      </div>
    </Sheet>
  );
}
