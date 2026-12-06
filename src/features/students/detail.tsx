"use client";
import { Arrears, Concessions, EnrollmentHistory } from "@/features/operations/concessions";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  BookOpenText,
  Download,
  Eye,
  FileText,
  WalletCards,
  X,
} from "lucide-react";
import { Badge, Modal } from "@/components/ui/primitives";
import {
  balance,
  displayDate,
  initials,
  money,
  net,
  paid,
  status,
  type Student,
} from "@/lib/finance";
import { receiptFor } from "@/features/collections/model";
import {
  ReceiptPreview,
  downloadReceipt,
  docTitle,
} from "@/features/collections/receipt";
import { toast } from "sonner";
const query = "(min-width: 1400px)";
export const wideSnapshot = () => matchMedia(query).matches;
export const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export const tone = (v: string) =>
  ({
    "Fully Paid": "green",
    Overdue: "red",
    "Fee Setup Pending": "purple",
    Outstanding: "amber",
    Active: "green",
  })[v] || "gray";
import { Facts } from "@/components/ui/facts";
export { Facts };
export function Detail({ s, close }: { s: Student; close: () => void }) {
  const [tab, setTab] = useState("Overview"),
    [doc, setDoc] = useState(""),
    wide = useSyncExternalStore(subscribeWide, wideSnapshot, () => false);
  const fees = [
    ["Assigned", money(s.assigned)],
    ["Paid", money(paid(s))],
    ["Outstanding", money(balance(s))],
  ];
  const state = status(s, s.year.slice(0, 4) + "-10-31");
  const documentPayment = s.payments.find((p) => p.ref === doc);
  const content = (
    <>
      <header className="detail-head">
        <span className="avatar large">{initials(s.name)}</span>
        <div>
          <h2>{s.name}</h2>
          <p>
            {s.admission} · {s.grade} – {s.section}
          </p>
        </div>
        <button
          className="icon-btn"
          aria-label="Close student details"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="detail-enroll">
        <Badge tone={tone(s.enrollment)}>{s.enrollment}</Badge>
        <Badge tone={tone(state)}>{state}</Badge>
      </div>
      <div className="detail-tabs" aria-label="Student detail sections">
        {["Overview", "Fee Summary", "Enrollment", "Documents", "Activity"].map(
          (t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ),
        )}
      </div>
      <div className="detail-content" key={tab}>
        {tab === "Overview" ? (
          <>
            <h3>Student information</h3>
            <Facts
              items={[
                ["Admission number", s.admission],
                ["Class & section", s.grade + " – " + s.section],
                ["Academic year", s.year],
                ["Guardian", s.guardian],
                ["Contact number", s.phone],
                ["Joining date", displayDate(s.joining)],
              ]}
            />
            <h3>Current year fees</h3>
            <div className="mini-fees">
              {fees.map(([k, v], i) => (
                <div key={k} className={["blue", "green", "amber"][i]}>
                  <small>{k}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
          </>
        ) : tab === "Fee Summary" ? (
          <>
            <h3>Fee summary</h3>
            <div className="actions"><Arrears s={s}/><Concessions year={s.year} student={s}/></div>
            <Facts
              items={[
                ["Assigned", money(s.assigned)],
                ["Concessions", money(s.concession)],
                ["Net payable", money(net(s))],
                ["Paid", money(paid(s))],
                ["Outstanding", money(balance(s))],
              ]}
            />
            <h3>Fee categories</h3>
            <Facts
              items={
                s.feeItems
                  ? s.feeItems.map((f) => [
                      f.name + (f.optional ? " (optional)" : ""),
                      money(f.amount),
                    ])
                  : s.assigned
                    ? [["Annual tuition", money(s.assigned)]]
                    : [["Fee setup", "Pending"]]
              }
            />
            {s.feeSchedule ? (
              <>
                <h3>Assigned installments</h3>
                <Facts
                  items={s.feeSchedule.map((r) => [
                    r.name + " · " + displayDate(r.due),
                    money(r.amount),
                  ])}
                />
              </>
            ) : (
              s.assigned > 0 && (
                <p>
                  Annual installment · {state}
                  {balance(s) > 0 && " · Due " + displayDate(s.due)}
                </p>
              )
            )}
            <h3>Payment history</h3>
            {s.payments.length ? (
              <Facts
                items={s.payments.map((p) => [
                  displayDate(p.date) +
                    " · " +
                    p.ref +
                    (p.posting?.receipt.status === "Awaiting clearance"
                      ? " · Pending clearance"
                      : ""),
                  money(p.amount),
                ])}
              />
            ) : (
              <p>No recorded payments.</p>
            )}
          </>
        ) : tab === "Enrollment" ? (
          <>
            <h3>Enrollment history</h3><EnrollmentHistory s={s}/>
            <Facts
              items={[
                ["Academic year", s.year],
                ["Class & section", s.grade + " – " + s.section],
                ["Admission date", displayDate(s.joining)],
                ["Enrollment status", s.enrollment],
              ]}
            />
            {s.notes && <p>{s.notes}</p>}
          </>
        ) : tab === "Documents" ? (
          <>
            <h3>Financial documents</h3>
            <p>Demo receipts generated from recorded payments.</p>
            {s.payments.length ? (
              s.payments.map((p) => (
                <div className="document-row" key={p.ref}>
                  <FileText size={17} />
                  <div>
                    <b>{p.ref}</b>
                    <small>
                      {p.posting ? docTitle(p.posting.receipt) : "Receipt"} ·{" "}
                      {displayDate(p.date)}
                    </small>
                  </div>
                  <button
                    aria-label={"View " + p.ref}
                    onClick={() => setDoc(p.ref)}
                  >
                    <Eye size={16} />
                  </button>
                  <button
                    aria-label={"Download " + p.ref}
                    onClick={() =>
                      void downloadReceipt(receiptFor(s, p)).catch(() =>
                        toast.error("PDF download failed."),
                      )
                    }
                  >
                    <Download size={16} />
                  </button>
                </div>
              ))
            ) : (
              <p>No financial documents.</p>
            )}
          </>
        ) : (
          <>
            <h3>Financial activity</h3>
            <ol className="timeline">
              {[...s.activity]
                .reverse()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((a, i) => (
                  <li key={i}>
                    <b>{a.label}</b>
                    <small>{displayDate(a.date)}</small>
                  </li>
                ))}
            </ol>
          </>
        )}
      </div>
      <footer className="detail-footer">
        <Link href={"/collect-fees?student=" + s.id} className="btn primary">
          <WalletCards size={15} />
          Collect fees
        </Link>
        <Link href={"/fee-ledger?student=" + s.id} className="btn btn-outline">
          <BookOpenText size={15} />
          View fee ledger
        </Link>
      </footer>
      {documentPayment && (
        <ReceiptPreview
          r={receiptFor(s, documentPayment)}
          close={() => setDoc("")}
        />
      )}
    </>
  );
  return wide ? (
    <motion.aside
      className="panel detail"
      aria-label="Student details"
      initial={{ x: 12, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.22 }}
    >
      {content}
    </motion.aside>
  ) : (
    <Modal
      title="Student details"
      hideTitle
      kind="student-sheet"
      onClose={close}
    >
      {content}
    </Modal>
  );
}
