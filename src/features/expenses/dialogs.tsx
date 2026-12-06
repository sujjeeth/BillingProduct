"use client";
import { useApprovalReview } from "@/features/management/request-dialog";
import { useState } from "react";
import Link from "next/link";
import { Download, FileText, X, FileCheck2, Pencil, Tags } from "lucide-react";
import { Badge, Button, Modal, Select } from "@/components/ui/primitives";
import { Sheet } from "@/features/ledger/details";
import { Facts } from "@/components/ui/facts";
import { Field } from "@/features/fees/shared";
import { useSave } from "@/features/employees/dialog-shell";
import { downloadReport } from "@/features/ledger/exports";
import { displayDate, money } from "@/lib/finance";
import {
  exportExpenses,
  attachExpenseBill,
  accountName,
  saveCategory,
  requestExpenseCorrection,
  reviewCheque,
} from "@/services/expenditures";
import {
  hasVoucher,
  pending,
  statusOf,
  type Expense,
  type Category,
  type Bill,
  type Range,
} from "./model";
import { BillField, BillPreview } from "./documents";
import { motion } from "motion/react";

export function StatusBadge({ e }: { e: Expense }) {
  const s = statusOf(e);
  return (
    <Badge
      tone={
        s === "Recorded"
          ? "green"
          : s === "Draft"
            ? "gray"
            : s === "Rejected" || s === "Reversed"
              ? "red"
              : "amber"
      }
    >
      {s}
    </Badge>
  );
}
export type Action =
  | "view"
  | "bill"
  | "voucher"
  | "download"
  | "print"
  | "edit"
  | "correct"
  | "cheque"
  | "approval";
function MissingBill({ e }: { e: Expense }) {
  const [file, setFile] = useState<Bill>(),
    [reading, setReading] = useState(false),
    save = useSave();
  return (
    <div className="exp-form">
      <p className="exp-note">
        {e.billRequired
          ? "Required supporting bill missing."
          : "No supporting bill attached."}
      </p>
      <BillField bill={file} change={setFile} pending={setReading} />
      {file && (
        <Button
          disabled={reading || save.busy}
          onClick={() =>
            save.run(
              () => attachExpenseBill(e.ref, e.version, file),
              "Supporting bill attached.",
              () => setFile(undefined),
            )
          }
        >
          Attach Bill
        </Button>
      )}
      {save.error && <p role="alert">{save.error}</p>}
    </div>
  );
}
export function Detail({
  e,
  close,
  act,
}: {
  e: Expense;
  close: () => void;
  act: (a: Action, e: Expense) => void;
}) {
  const [tab, setTab] = useState("Overview"),
    [evidence, setEvidence] = useState<Bill>();
  return (
    <Sheet title={e.description} close={close}>
      <header className="exp-detail-header">
        <span className="icon-tile blue">
          <FileText size={22} />
        </span>
        <div>
          <h2>{e.description}</h2>
          <small>
            {e.ref} · {displayDate(e.date)}
          </small>
        </div>
        <button
          aria-label="Close expense details"
          className="icon-btn"
          onClick={close}
        >
          <X size={17} />
        </button>
      </header>
      <div className="exp-highlight">
        <div>
          <small>Expense amount</small>
          <strong>{e.amount === null ? "—" : money(e.amount)}</strong>
        </div>
        <StatusBadge e={e} />
      </div>
      <div className="tabs ledger-tabs">
        {["Overview", "Documents", "Activity"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="emp-scroll exp-detail-content" key={tab}>
        {tab === "Overview" ? (
          <>
            <h3>Expense details</h3>
            <Facts
              items={[
                ["Expense category", e.categoryName],
                ["Vendor / payee", e.vendor || "—"],
                ["Invoice number", e.invoice || "—"],
                ["Original amount", e.amount === null ? "—" : money(e.amount)],
                ["Payment method", e.method],
                ["Paying account", accountName(e.account)],
                ["Transaction reference", e.reference || "—"],
                ...(e.chequeDate
                  ? [
                      ["Cheque date", displayDate(e.chequeDate)] as [
                        string,
                        string,
                      ],
                    ]
                  : []),
                ["Record status", e.state],
                ["Payment settlement", e.settlement],
                ["Authorization", e.approval],
                ["Recorded by", e.operator],
                ["Notes", e.notes || "—"],
              ]}
            />
            {e.settlement === "Reported externally" && (
              <p className="exp-note">
                External payment reported. Reconciliation is pending.
              </p>
            )}
            {e.approvals.map((a) => (
              <div key={a.id} className="exp-request">
                <Badge tone="amber">{a.status}</Badge>
                <h4>{a.kind}</h4>
                <p>
                  {a.proposal} · {a.reason}
                </p>
                {a.explanation && <p>{a.explanation}</p>}
                <Link href="/dashboard?review=approvals" className="text-link">
                  {a.id} · View approval
                </Link>
              </div>
            ))}
          </>
        ) : tab === "Documents" ? (
          <>
            <h3>Supporting documents</h3>
            {e.bill ? (
              <button className="exp-file" onClick={() => act("bill", e)}>
                <FileText />
                {e.bill.name}
                <b>View bill</b>
              </button>
            ) : (
              <MissingBill e={e} />
            )}
            {hasVoucher(e) && (
              <button className="exp-file" onClick={() => act("voucher", e)}>
                <FileCheck2 />
                Internal expense voucher<b>Preview</b>
              </button>
            )}
            {e.approvals.map(
              (a) =>
                a.evidence && (
                  <button
                    className="exp-file"
                    key={a.id}
                    onClick={() => setEvidence(a.evidence)}
                  >
                    <FileText />
                    {a.evidence.name}
                    <b>View evidence</b>
                  </button>
                ),
            )}
          </>
        ) : (
          <>
            <h3>Activity history</h3>
            <ol className="exp-timeline">
              {e.events.map((a, i) => (
                <li key={i}>
                  <b>{a.label}</b>
                  <small>
                    {displayDate(a.date)} · {a.by}
                  </small>
                  {a.note && <p>{a.note}</p>}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
      <footer className="form-footer">
        {e.state === "Draft" && (
          <Button variant="default" onClick={() => act("edit", e)}>
            Edit Draft
          </Button>
        )}
        {hasVoucher(e) &&
          !pending(e).some((a) => a.kind === "Expense correction") && (
            <Button onClick={() => act("correct", e)}>
              Request Correction
            </Button>
          )}
        {e.settlement === "Pending Clearance" && (
          <Button onClick={() => act("cheque", e)}>Review Cheque Status</Button>
        )}
        {hasVoucher(e) && (
          <Button variant="default" onClick={() => act("download", e)}>
            <Download size={14} />
            Download Voucher
          </Button>
        )}
      </footer>
      {evidence && (
        <BillPreview bill={evidence} close={() => setEvidence(undefined)} />
      )}
    </Sheet>
  );
}
export function Categories({
  items,
  close,
}: {
  items: Category[];
  close: () => void;
}) {
  const [q, search] = useState(""),
    [name, setName] = useState(""),
    [id, setId] = useState(""),
    save = useSave();
  const shown = items.filter((c) =>
    c.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Modal
      title="Manage Categories"
      kind="student-sheet ledger-sheet exp-form-sheet"
      onClose={close}
    >
      <div className="emp-scroll exp-form">
        <Field title="Search categories">
          <input
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="Search by category name"
          />
        </Field>
        <div className="exp-cat-entry">
          <Field title={id ? "Rename category" : "New category"}>
            <input
              value={name}
              maxLength={64}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Button
            variant="default"
            disabled={save.busy}
            onClick={() =>
              save.run(
                () =>
                  saveCategory(
                    name,
                    id || undefined,
                    items.find((c) => c.id === id)?.active ?? true,
                  ),
                id ? "Category renamed." : "Expense category added.",
                () => {
                  setId("");
                  setName("");
                },
              )
            }
          >
            {id ? "Save Name" : "Add Category"}
          </Button>
          {id && (
            <Button
              onClick={() => {
                setId("");
                setName("");
              }}
            >
              Cancel
            </Button>
          )}
        </div>
        {save.error && (
          <p role="alert" className="ledger-error">
            {save.error}
          </p>
        )}
        {shown.map((c) => (
          <div key={c.id} className="exp-cat-row">
            <Tags size={15} />
            <div>
              <b>{c.name}</b>
              <small>
                {c.active ? "Active" : "Inactive"}
                {c.billRequired ? " · Bill required" : ""}
              </small>
            </div>
            <button
              className="icon-btn"
              aria-label={"Rename " + c.name}
              onClick={() => {
                setId(c.id);
                setName(c.name);
              }}
            >
              <Pencil size={14} />
            </button>
            <Button
              disabled={save.busy}
              onClick={() =>
                save.run(
                  () => saveCategory(c.name, c.id, !c.active),
                  c.active ? "Category deactivated." : "Category activated.",
                  () => {},
                )
              }
            >
              {c.active ? "Deactivate" : "Activate"}
            </Button>
          </div>
        ))}
        {!shown.length && <p>No matching categories.</p>}
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Done</Button>
      </footer>
    </Modal>
  );
}
export function Resolution({
  e,
  cheque,
  close,
}: {
  e: Expense;
  cheque: boolean;
  close: () => void;
}) {
  const approval = useApprovalReview(close);
  const [reason, setReason] = useState(""),
    [proposal, setProposal] = useState(""),
    [explain, setExplain] = useState(""),
    [outcome, setOutcome] = useState<"Cleared" | "Rejected">("Cleared"),
    [bill, setBill] = useState<Bill>(),
    [readingFile, setReadingFile] = useState(false),
    save = useSave();
  return (
    <Modal
      title={cheque ? "Review Cheque Status" : "Request Expense Correction"}
      kind="ledger-confirm"
      onClose={close}
    >
      <div className="dialog-body exp-form">
        {approval.dialog}
        <Facts
          items={[
            ["Original voucher", e.ref],
            ["Original amount", money(e.amount!)],
            ["Category", e.categoryName],
            ["Payment method", e.method],
            ["Paying account", accountName(e.account)],
            ...(cheque
              ? ([
                  ["Cheque number", e.reference],
                  ["Cheque date", displayDate(e.chequeDate)],
                  ["Settlement", e.settlement],
                ] as [string, string][])
              : []),
          ]}
        />
        {cheque ? (
          <>
            <Field title="Confirmed bank outcome">
              <select
                aria-label="Confirmed bank outcome"
                value={outcome}
                onChange={(v) => setOutcome(v.target.value as typeof outcome)}
              >
                <option>Cleared</option>
                <option>Rejected</option>
              </select>
            </Field>
            <p className="exp-note">
              {outcome === "Cleared"
                ? "Record confirmed clearance on the open financial day. The book balance will decrease by " +
                  money(e.amount!) +
                  "."
                : "Record the bank rejection. Settled totals will stay unchanged."}
            </p>
          </>
        ) : (
          <Field title="Proposed change">
            <input
              value={proposal}
              onChange={(v) => setProposal(v.target.value)}
              placeholder="Describe the required change"
            />
          </Field>
        )}
        <Field
          title={cheque ? "Bank confirmation reference" : "Correction reason"}
        >
          <input value={reason} onChange={(v) => setReason(v.target.value)} />
        </Field>
        {!cheque && (
          <>
            <Field title="Supporting explanation">
              <textarea
                rows={2}
                value={explain}
                onChange={(v) => setExplain(v.target.value)}
              />
            </Field>
            <BillField bill={bill} change={setBill} pending={setReadingFile} />
            <p className="exp-note">
              This request goes to the correspondent. Any financial adjustment
              requires separate posting and evidence of the actual movement.
            </p>
          </>
        )}
        {save.error && (
          <p role="alert" className="ledger-error">
            {save.error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="default"
          disabled={save.busy || readingFile}
          onClick={async () => {
            if (
              !cheque &&
              !(await approval.review({
                kind: "Expense correction",
                record: e.ref,
                original: money(e.amount!),
                proposed: proposal,
                reason,
                explanation: explain,
                evidence: bill?.name,
              }))
            )
              return;
            return save.run(
              () =>
                cheque
                  ? reviewCheque(e.ref, e.version, outcome, reason)
                  : requestExpenseCorrection(
                      e.ref,
                      e.version,
                      reason,
                      proposal,
                      explain,
                      bill,
                    ),
              cheque
                ? "Cheque status recorded."
                : "Correction approval request submitted.",
              close,
            );
          }}
        >
          {cheque ? "Record Bank Outcome" : "Submit Correction Request"}
        </Button>
      </footer>
    </Modal>
  );
}
export function ExpenseExport({
  period,
  filtered,
  selected,
  r,
  close,
}: {
  period: Expense[];
  filtered: Expense[];
  selected: string[];
  r: Range;
  close: () => void;
}) {
  const [scope, choose] = useState("Current filtered expenses"),
    [fmt, format] = useState<"Excel" | "PDF">("Excel"),
    save = useSave();
  const rows =
    scope === "Current filtered expenses"
      ? filtered
      : scope === "Selected expense records"
        ? period.filter((x) => selected.includes(x.ref))
        : period;
  return (
    <Modal
      title="Export Expense Register"
      kind="ledger-confirm"
      onClose={close}
    >
      <div className="dialog-body exp-form">
        <Select
          label="Export scope"
          value={scope}
          onChange={(e) => choose(e.target.value)}
        >
          {[
            "Current filtered expenses",
            "Selected expense records",
            "All expenses in period",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
        <Select
          label="File format"
          value={fmt}
          onChange={(e) => format(e.target.value as typeof fmt)}
        >
          <option>Excel</option>
          <option>PDF</option>
        </Select>
        <p>
          {rows.length} records · {displayDate(r.from)} – {displayDate(r.to)}
        </p>
        {save.error && <p role="alert">{save.error}</p>}
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="default"
          disabled={!rows.length || save.busy}
          onClick={() =>
            save.run(
              () =>
                downloadReport(
                  {
                    file: "Expense-register-" + r.from + "-" + r.to,
                    context: [
                      "Greenwood School",
                      r.from + " to " + r.to,
                      "Amounts in INR",
                    ],
                    count: rows.length,
                    sections: [
                      {
                        title: "Expense Register",
                        columns: [
                          "Voucher / reference",
                          "Date",
                          "Description",
                          "Category",
                          "Vendor / payee",
                          "Amount (INR)",
                          "Method",
                          "Paying account",
                          "Record status",
                          "Settlement",
                          "Approval",
                          "Correction references",
                        ],
                        rows: exportExpenses(rows.map((x) => x.ref)).map(
                          (e) => {
                            return [
                              e.ref,
                              e.date,
                              e.description,
                              e.categoryName,
                              e.vendor,
                              e.amount === null ? "" : e.amount / 100,
                              e.method,
                              accountName(e.account),
                              e.state,
                              e.settlement,
                              e.approval,
                              e.approvals
                                .filter((a) => a.kind === "Expense correction")
                                .map((a) => a.id)
                                .join(", "),
                            ];
                          },
                        ),
                      },
                    ],
                  },
                  fmt,
                ),
              "Expense register downloaded.",
              close,
            )
          }
        >
          Download {fmt}
        </Button>
      </footer>
    </Modal>
  );
}
export function SlidingTab({ active, id }: { active: boolean; id: string }) {
  return (
    active && (
      <motion.i
        aria-hidden="true"
        className="exp-underline"
        layoutId={id}
        transition={{ duration: 0.18 }}
      />
    )
  );
}
