"use client";
import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  BookOpenText,
  Download,
  FileClock,
  FileText,
  MessageCircle,
  Printer,
  Settings2,
  X,
} from "lucide-react";
import { Badge, Button, State } from "@/components/ui/primitives";
import { Facts } from "@/components/ui/facts";
import { displayDate, money } from "@/lib/finance";
import { PrintableFeeReceipt } from "./paper";
import { paymentFields } from "./document";
import { unavailable, type ReceiptDetail } from "@/services/receipt-documents";
export const tabs = ["Receipt", "Payment Details", "Delivery History"] as const;
export type Tab = (typeof tabs)[number];
export type Action =
  | "view"
  | "payment"
  | "print"
  | "download"
  | "original"
  | "settings"
  | "send"
  | "retry"
  | "ledger"
  | "correction";
export function Status({ value }: { value: string }) {
  const tone = ["Valid", "Ready", "Delivered", "Read"].includes(value)
    ? "green"
    : ["Failed", "Reversed"].includes(value)
      ? "red"
      : [
            "Waiting for Document",
            "Pending",
            "Generating",
            "Queued",
            "Pending Clearance",
          ].includes(value)
        ? "amber"
        : ["Refunded", "Partially Refunded"].includes(value)
          ? "purple"
          : ["Sent", "Processing"].includes(value)
            ? "blue"
            : "gray";
  return <Badge tone={tone}>{value}</Badge>;
}
const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso)) + " IST";
export function ReceiptDrawer({
  d,
  initial,
  close,
  act,
  busy,
}: {
  d: ReceiptDetail;
  initial: Tab;
  close: () => void;
  act: (a: Action, ref: string) => void;
  busy: boolean;
}) {
  const [tab, setTab] = useState<Tab>(initial),
    r = d.r,
    financial =
      r.currentStatus ??
      (r.status === "Settled" ? "Valid" : "Pending Clearance"),
    reason = unavailable(d, d.events.length ? "resend" : "send");
  const link =
    "/fee-ledger?student=" +
    encodeURIComponent(r.studentId) +
    "&transaction=" +
    encodeURIComponent(r.ref);
  return (
    <>
      <header className="dialog-head">
        <div className="receipt-id-head">
          <span className="icon-tile blue">
            <FileText size={20} />
          </span>
          <div>
            <h2>{r.ref}</h2>
            <small>
              {displayDate(r.date)} · AY {r.year}
            </small>
          </div>
        </div>
        <button className="icon-btn" aria-label="Close receipt" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="receipt-state-strip">
        <span>
          Financial <Status value={financial} />
        </span>
        <span>
          PDF <Status value={d.pdf} />
        </span>
      </div>
      <div className="detail-tabs ledger-detail-tabs">
        {tabs.map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
            {t === tab && (
              <motion.span
                layoutId="receipt-tab"
                transition={{ duration: 0.16 }}
              />
            )}
          </button>
        ))}
      </div>
      <div
        className={
          "detail-content receipt-pane " +
          (tab === "Receipt" ? "receipt-viewer" : "")
        }
        key={tab}
      >
        {tab === "Receipt" && (
          <>
            {d.pdf !== "Ready" && (
              <div className="receipt-notice">
                <FileClock size={17} />
                <span>
                  {d.pdf === "Failed"
                    ? d.failure
                    : "Preparing receipt PDF. The payment record is available below."}
                </span>
                {d.pdf === "Failed" && (
                  <button
                    className="text-link"
                    onClick={() => act("retry", r.ref)}
                  >
                    Retry generation
                  </button>
                )}
              </div>
            )}
            <PrintableFeeReceipt r={r} corrections={d.corrections} />
            {r.currentStatus && (
              <div className="receipt-original">
                <Button
                  disabled={busy || d.pdf !== "Ready"}
                  onClick={() => act("original", r.ref)}
                >
                  Download original PDF
                </Button>
                <button
                  className="text-link"
                  onClick={() => act("correction", r.ref)}
                >
                  View related correction
                </button>
              </div>
            )}
          </>
        )}
        {tab === "Payment Details" && (
          <>
            <h3>Original payment</h3>
            <Facts
              items={[
                ["Payment ID", r.ref],
                ["Receipt number", r.ref],
                ["Student", r.name + " · " + r.admission],
                ["Academic year", r.year],
                ["Financial date", displayDate(r.date)],
                ["Original amount", money(r.amount)],
                ...paymentFields(r),
                [
                  "Recorded timestamp",
                  d.recordedAt
                    ? stamp(d.recordedAt)
                    : "Unavailable in opening record",
                ],
                ["Financial status", financial],
              ]}
            />
            {d.notes && <p>{d.notes}</p>}
            <h3>Allocation</h3>
            <Facts items={r.lines.map((l) => [l.name, money(l.amount)])} />
            <h3>Refund and reversal history</h3>
            {d.corrections.length ? (
              d.corrections.map((c) => (
                <article className="ledger-record" key={c.ref}>
                  <b>
                    {c.type} · {money(c.amount)}
                  </b>
                  <p>
                    {c.ref} · {displayDate(c.date)}
                  </p>
                  <p>{c.reason}</p>
                </article>
              ))
            ) : (
              <p>No posted refunds or reversals.</p>
            )}
            <Link className="text-link" href={link}>
              <BookOpenText size={15} />
              View Fee Ledger
            </Link>
          </>
        )}
        {tab === "Delivery History" && (
          <>
            <h3>WhatsApp delivery</h3>
            <Facts
              items={[
                ["Registered guardian", d.guardian],
                ["Registered mobile", d.masked],
                ["Latest status", d.delivery],
                [
                  "Retry attempts",
                  String(
                    Math.max(
                      0,
                      d.events.filter(
                        (e) => e.status === "Queued" && e.attempt > 1,
                      ).length,
                    ),
                  ),
                ],
              ]}
            />
            {d.events.length ? (
              <ol className="timeline">
                {[...d.events].reverse().map((e, i) => (
                  <li key={i}>
                    <b>
                      {e.status === "Queued" ? "Delivery requested" : e.status}{" "}
                      · Attempt {e.attempt}
                    </b>
                    <small>
                      {stamp(e.at)} · {e.recipient}
                      {e.messageId && " · " + e.messageId}
                    </small>
                    {e.reason && <p>{e.reason}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <State
                title={
                  d.delivery === "Not Sent"
                    ? "No delivery requests"
                    : "Detailed delivery history unavailable"
                }
              />
            )}
            <Link
              className="text-link"
              href={
                "/whatsapp-logs?student=" +
                encodeURIComponent(r.studentId) +
                "&ref=" +
                encodeURIComponent(r.ref)
              }
            >
              View WhatsApp Logs
            </Link>
          </>
        )}
      </div>
      <div className="receipt-footer">
        <div className="actions">
          <Button onClick={() => act("print", r.ref)}>
            <Printer size={15} />
            Print
          </Button>
          <button
            aria-label="Print settings"
            title="Print settings"
            className="icon-btn"
            onClick={() => act("settings", r.ref)}
          >
            <Settings2 size={16} />
          </button>
          <Button
            disabled={busy || d.pdf !== "Ready"}
            title={
              d.pdf === "Ready" ? "Download PDF" : "PDF " + d.pdf.toLowerCase()
            }
            onClick={() => act("download", r.ref)}
          >
            <Download size={15} />
            {busy ? "Retrieving…" : "Download PDF"}
          </Button>
          <Button
            variant="default"
            disabled={!!reason}
            title={reason || "Send to registered guardian"}
            onClick={() => act("send", r.ref)}
          >
            <MessageCircle size={15} />
            {d.delivery === "Not Sent" ? "Send WhatsApp" : "Resend WhatsApp"}
          </Button>
        </div>
        {reason && <small>{reason}</small>}
      </div>
    </>
  );
}
