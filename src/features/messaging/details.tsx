"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { useState } from "react";
import {
  CheckCheck,
  CircleAlert,
  FileText,
  GraduationCap,
  MessageCircle,
  RotateCw,
  X,
} from "lucide-react";
import { Button, Modal } from "@/components/ui/primitives";
import { Sheet } from "@/features/ledger/details";
import { Facts } from "@/components/ui/facts";
import { Status } from "@/features/receipts/detail";
import { initials, money } from "@/lib/finance";
import { confirmed, nextAction, schoolTime } from "@/lib/messaging";
import {
  failureCategory,
  type Message,
  type MessagingHealth,
} from "@/services/whatsapp-logs";
import { profileUrl, receiptUrl, type Act } from "./register";

export type Pane = "Message" | "Delivery Timeline" | "Details";
export function MessageDrawer({
  m,
  initial,
  close,
  act,
}: {
  m: Message;
  initial: Pane;
  close: () => void;
  act: Act;
}) {
  const [tab, setTab] = useState<Pane>(initial);
  return (
    <Sheet title={"Message details " + m.id} close={close}>
      <header className="dialog-head msg-drawer-head">
        <div className="receipt-id-head">
          <span className="icon-tile green">
            <MessageCircle size={20} />
          </span>
          <div>
            <h2>{m.type}</h2>
            <small>
              {m.id} · {m.ref}
            </small>
          </div>
        </div>
        <button
          className="icon-btn"
          aria-label="Close message details"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <section className="msg-recipient">
        <div className="msg-person">
          <span className="avatar">{initials(m.name)}</span>
          <div>
            <h3>{m.name}</h3>
            <small>
              {m.admission} · {m.grade} – {m.section} · AY {m.year}
            </small>
          </div>
          <Status value={m.status} />
        </div>
        <Facts
          items={[
            ["Registered guardian", m.guardian],
            ["Original recipient", m.recipient],
            ["Receipt amount", money(m.amount)],
          ]}
        />
      </section>
      <div className="detail-tabs ledger-detail-tabs">
        {(["Message", "Delivery Timeline", "Details"] as const).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
            {tab === t && (
              <motion.span
                layoutId="message-drawer-tab"
                transition={{ duration: 0.18 }}
              />
            )}
          </button>
        ))}
      </div>
      <div className="receipt-pane msg-pane" key={tab}>
        {tab === "Message" ? (
          <>
            <div className="msg-preview">
              <div className="msg-school">
                <span className="icon-tile green">
                  <GraduationCap size={19} />
                </span>
                <b>{m.school ?? "School sender"}</b>
              </div>
              <div className="msg-bubble">
                <p>
                  {m.body ??
                    "Original message content is unavailable in this historical record."}
                </p>
                {m.attachment && (
                  <Link href={receiptUrl(m)} className="msg-attachment">
                    <FileText size={23} />
                    <span>
                      <b>{m.attachment}</b>
                      <small>Fee receipt · PDF</small>
                    </span>
                  </Link>
                )}
                <small>
                  {schoolTime(m.at)} IST{" "}
                  {confirmed(m.status) && <CheckCheck size={15} />} · {m.status}
                </small>
              </div>
            </div>
            {m.status === "Failed" && (
              <button
                className="msg-failure-link"
                onClick={() => act("failure", m)}
              >
                <CircleAlert size={16} />{" "}
                {m.reason ?? "Failure reason unavailable."} <b>View details</b>
              </button>
            )}
            {m.status === "Waiting for Document" && (
              <p className="receipt-notice">
                The receipt document is being prepared.
              </p>
            )}
          </>
        ) : tab === "Delivery Timeline" ? (
          <div className="msg-timeline">
            {Array.from(new Set(m.timeline.map((e) => e.attempt))).map((n) => (
              <section key={n}>
                <h3>Attempt {n}</h3>
                <ol>
                  {m.timeline
                    .filter((e) => e.attempt === n)
                    .map((e, i) => (
                      <li key={i}>
                        <Status value={e.status} />
                        <time>{schoolTime(e.at)} IST</time>
                        {e.reason && <p>{e.reason}</p>}
                        {e.requestedBy && (
                          <small>
                            {e.requestedBy} · {e.source}
                          </small>
                        )}
                      </li>
                    ))}
                </ol>
              </section>
            ))}
            {m.status === "Failed" && (
              <p>{m.retryReason || "Another delivery attempt is permitted."}</p>
            )}
          </div>
        ) : (
          <Facts
            items={[
              ["Message reference", m.id],
              ["Message type", m.type],
              ["Receipt number", m.ref],
              ["Academic year", m.year],
              ["Triggered module", m.source],
              ["Requested by", m.operator],
              ["Original delivery mode", m.originalMode],
              ["Latest delivery mode", m.mode],
              ["Requested at", schoolTime(m.at) + " IST"],
              ["Delivery status", m.status],
              ["Total attempts", String(m.attempts)],
              ["Last attempted", schoolTime(m.lastAttempt) + " IST"],
              ["Payment status", m.financial],
              ["Receipt PDF", m.pdf],
            ]}
          />
        )}
      </div>
      <footer className="form-footer msg-footer">
        <Link className="btn btn-outline" href={receiptUrl(m)}>
          <FileText size={15} />
          View Receipt
        </Link>
        {!m.retryReason ? (
          <Button variant="default" onClick={() => act("retry", m)}>
            <RotateCw size={15} />
            Retry Delivery
          </Button>
        ) : m.status === "Failed" ? (
          <Button onClick={() => act("recipient", m)}>Review Recipient</Button>
        ) : (
          !m.resendReason && (
            <Button variant="default" onClick={() => act("resend", m)}>
              Resend Receipt
            </Button>
          )
        )}
      </footer>
    </Sheet>
  );
}
export function ReviewDialog({
  m,
  type,
  close,
  act,
}: {
  m: Message;
  type: "failure" | "recipient";
  close: () => void;
  act: Act;
}) {
  const review = type === "recipient";
  return (
    <Modal
      title={review ? "Review Recipient" : "Delivery Failure Details"}
      kind="receipt-action-dialog"
      onClose={close}
    >
      <div className="dialog-body">
        <Facts
          items={[
            ["Student", m.name],
            ["Admission number", m.admission],
            ["Original registered recipient", m.recipient],
            ...(review
              ? [
                  ["Current registered recipient", m.currentRecipient] as [
                    string,
                    string,
                  ],
                ]
              : []),
            ["Receipt reference", m.ref],
            ["Original request", schoolTime(m.at) + " IST"],
            ["Delivery attempts", String(m.attempts)],
          ]}
        />
        <section className="msg-explain">
          <h3>{failureCategory(m)}</h3>
          <p>{m.reason ?? "The provider supplied no further explanation."}</p>
          <p>
            {review
              ? "Verify the registered guardian’s number and consent in Students. Authorize a new copy after making a correction."
              : nextAction[failureCategory(m)]}
          </p>
        </section>
        <p>The original fee payment remains recorded.</p>
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Close</Button>
        {review ? (
          <Link className="btn btn-default" href={profileUrl(m)}>
            View Student Profile
          </Link>
        ) : !m.retryReason ? (
          <Button variant="default" onClick={() => act("retry", m)}>
            Retry Delivery
          </Button>
        ) : (
          <Button onClick={() => act("recipient", m)}>Review Recipient</Button>
        )}
      </footer>
    </Modal>
  );
}
export function ConnectionDialog({
  health,
  close,
}: {
  health?: MessagingHealth;
  close: () => void;
}) {
  return (
    <Modal
      title="Messaging Connection"
      onClose={close}
      kind="receipt-action-dialog"
    >
      <div className="dialog-body">
        <Facts
          items={[
            ["Provider", health?.provider ?? "Unknown"],
            ["School sender", health?.sender ?? "Unverified"],
            ["Connection status", health?.status ?? "Status Unknown"],
            ["Receipt template", health?.template ?? "Unknown"],
            [
              "Last successful check",
              health?.lastSuccess
                ? schoolTime(health.lastSuccess)
                : "No verified connection recorded",
            ],
          ]}
        />
        <p>
          This workspace queues demo requests in memory. Live delivery requires
          a configured school messaging provider.
        </p>
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Close</Button>
        <Link className="btn btn-default" href="/settings">
          Open Settings
        </Link>
      </footer>
    </Modal>
  );
}
