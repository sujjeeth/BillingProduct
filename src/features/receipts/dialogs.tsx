"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Download,
  FileText,
  LoaderCircle,
  MessageCircle,
  Printer,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Modal, Button, Select } from "@/components/ui/primitives";
import { Facts } from "@/components/ui/facts";
import { Field } from "@/features/fees/shared";
import { money, displayDate } from "@/lib/finance";
import { confirmed, schoolTime, type DeliveryIntent } from "@/lib/messaging";
import { receiptSettings as school } from "@/config/receipts";
import {
  deliveryVersion,
  queueAuthorizedDelivery,
  retryPdf,
  unavailable,
  type ReceiptDetail,
} from "@/services/receipt-documents";
import { records, studentKey } from "@/services/workspace";
import { exportRows, type ReceiptQuery } from "@/services/receipts";
import { printReceipt } from "@/features/collections/receipt";
import { downloadReport } from "@/features/ledger/exports";
import { type Paper } from "./document";

export function SendDialog({
  d,
  intent,
  target,
  source = "Receipts",
  close,
}: {
  d: ReceiptDetail;
  intent?: DeliveryIntent;
  target?: string;
  source?: string;
  close: () => void;
}) {
  const r = d.r,
    [version] = useState(() => deliveryVersion(r.year, r.ref)),
    [attempts] = useState(
      () => d.events.filter((e) => e.status === "Queued").length,
    ),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false),
    client = useQueryClient();
  const resend = d.events.length > 0,
    action = intent ?? (resend ? "resend" : "send"),
    reason = unavailable(d, action, target),
    delivered = d.events
      .filter((e) => confirmed(e.status))
      .sort((a, b) => a.at.localeCompare(b.at))
      .at(-1),
    original = d.events.find(
      (e) => e.messageId === target && e.snapshot,
    )?.snapshot;

  return (
    <Modal
      title={
        action === "retry"
          ? "Retry Message Delivery"
          : intent === "resend"
            ? "Resend Receipt"
            : "Send Receipt via WhatsApp"
      }
      kind="receipt-action-dialog"
      onClose={() => {
        if (!sending) close();
      }}
    >
      <div className="dialog-body">
        <Facts
          items={[
            ["Student", r.name],
            ["Receipt", r.ref],
            ["Original amount", money(r.amount)],
            ["Registered guardian", d.guardian],
            ["Registered mobile", d.masked],
            ["Latest delivery", d.delivery],
            ...((action === "retry"
              ? [
                  [
                    "Previous attempts",
                    String(
                      Math.max(
                        ...d.events
                          .filter((e) => e.messageId === target)
                          .map((e) => e.attempt),
                      ),
                    ),
                  ],
                  [
                    "Latest failure",
                    d.events
                      .filter(
                        (e) => e.messageId === target && e.status === "Failed",
                      )
                      .at(-1)?.reason ?? "Reason unavailable",
                  ],
                ]
              : []) as [string, string][]),
          ]}
        />
        <div className="receipt-message">
          <h3>Message preview</h3>
          <p>
            {action === "retry"
              ? original?.body
              : school.template(r.name, money(r.amount), r.ref)}
          </p>
          <small>
            <FileText size={14} />
            {r.ref}.pdf
          </small>
        </div>
        {resend && (
          <p>
            {action === "retry"
              ? "This adds an attempt to the existing message using its original recipient and content."
              : (delivered
                  ? "Previously confirmed on " +
                    schoolTime(delivered.at) +
                    " IST. "
                  : "") +
                "Confirm to send another copy to the registered guardian."}
          </p>
        )}
        <small>
          Demo delivery queue · No external messaging provider configured.
        </small>
        {(reason || error) && (
          <p className="ledger-error" role="alert">
            {error || reason}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <Button disabled={sending} onClick={close}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={sending || !!reason}
          aria-busy={sending}
          onClick={async () => {
            setSending(true);
            try {
              await queueAuthorizedDelivery(
                r.year,
                r.ref,
                attempts,
                resend,
                version,
                action,
                target,
                source,
              );
              client.setQueryData(studentKey(r.year), records(r.year));
              toast.success(
                action === "retry"
                  ? "Retry queued successfully."
                  : action === "resend"
                    ? "Receipt resend requested."
                    : "Receipt queued for WhatsApp delivery.",
              );
              close();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Delivery request failed.",
              );
              setSending(false);
            }
          }}
        >
          {sending ? (
            <LoaderCircle size={15} className="animate-spin" />
          ) : (
            <MessageCircle size={15} />
          )}
          {action === "retry"
            ? "Confirm Retry"
            : resend
              ? "Resend Receipt"
              : "Send Receipt"}
        </Button>
      </footer>
    </Modal>
  );
}
export function RetryDialog({
  d,
  close,
}: {
  d: ReceiptDetail;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal
      title="Retry Receipt Generation"
      kind="receipt-action-dialog"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="dialog-body">
        <Facts
          items={[
            ["Receipt", d.r.ref],
            ["Payment status", d.r.currentStatus ?? d.r.status],
            ["Document status", d.pdf],
            ["Generation details", d.failure ?? "Generation in progress."],
          ]}
        />
        <p>
          The payment is already recorded. Retrying creates the missing PDF
          under the same receipt number.
        </p>
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="form-footer">
        <Button disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={busy || d.pdf !== "Failed"}
          onClick={async () => {
            setBusy(true);
            try {
              await retryPdf(d.r.year, d.r.ref);
              toast.success("Receipt PDF is ready.");
              close();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Generation failed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <RefreshCw size={15} />
          {busy ? "Generating…" : "Retry Generation"}
        </Button>
      </footer>
    </Modal>
  );
}
export function PrintDialog({
  d,
  close,
}: {
  d: ReceiptDetail;
  close: () => void;
}) {
  const [paper, setPaper] = useState<Paper>(
      d.r.branding?.paper ?? school.paper,
    ),
    [copies, setCopies] = useState(1);
  return (
    <Modal title="Print settings" onClose={close}>
      <div className="dialog-body">
        <Field title="Paper size">
          <Select
            value={paper}
            label="Paper size"
            onChange={(e) => setPaper(e.target.value as Paper)}
          >
            <option value="A5">A5 compact receipt</option>
            <option value="A4">A4 standard document</option>
          </Select>
        </Field>
        <Field title="Copies in document">
          <Select
            label="Copies in document"
            value={copies}
            onChange={(e) => setCopies(+e.target.value)}
          >
            {[1, 2, 3].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </Field>
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="default"
          onClick={() => {
            try {
              printReceipt(d.r, paper, copies);
              close();
            } catch {
              toast.error("Print preview unavailable.");
            }
          }}
        >
          <Printer size={15} />
          Open print dialog
        </Button>
      </footer>
    </Modal>
  );
}
export function ExportDialog({
  q,
  selected,
  close,
}: {
  q: ReceiptQuery;
  selected: string[];
  close: () => void;
}) {
  const [scope, setScope] = useState<"filtered" | "selected" | "all">(
      "filtered",
    ),
    [format, setFormat] = useState<"Excel" | "PDF">("Excel"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const rows = exportRows(q, scope, selected),
    range =
      scope === "filtered" && (q.f.from || q.f.through)
        ? (q.f.from ? displayDate(q.f.from) : "Earliest") +
          " – " +
          (q.f.through ? displayDate(q.f.through) : "Latest")
        : "All issue dates";
  return (
    <Modal
      title="Export Receipt Register"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="dialog-body">
        <Field title="Records">
          <Select
            label="Export scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as typeof scope)}
          >
            <option value="filtered">Current filtered records</option>
            <option value="selected" disabled={!selected.length}>
              Selected receipts ({selected.length})
            </option>
            <option value="all">All receipts for academic year</option>
          </Select>
        </Field>
        <Field title="File format">
          <Select
            label="File format"
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            <option>Excel</option>
            <option>PDF</option>
          </Select>
        </Field>
        <Facts
          items={[
            ["Academic year", q.year],
            ["Issue dates", range],
            ["Receipts included", String(rows.length)],
          ]}
        />
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="form-footer">
        <Button disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={busy || !rows.length}
          onClick={async () => {
            setBusy(true);
            try {
              await downloadReport(
                {
                  count: rows.length,
                  file: "Receipt-register-" + q.year,
                  context: [
                    school.school,
                    "Academic year " + q.year,
                    range,
                    "Original amounts in INR",
                  ],
                  sections: [
                    {
                      title: "Receipt register",
                      columns: [
                        "Receipt",
                        "Student",
                        "Admission",
                        "Class / section",
                        "Payment date",
                        "Original amount",
                        "Method",
                        "Financial status",
                        "PDF status",
                        "WhatsApp status",
                      ],
                      rows: rows.map((r) => [
                        r.ref,
                        r.name,
                        r.admission,
                        r.grade + " – " + r.section,
                        r.date,
                        r.amount / 100,
                        r.method,
                        r.financial,
                        r.pdf,
                        r.delivery,
                      ]),
                    },
                  ],
                },
                format,
              );
              toast.success("Receipt register exported.");
              close();
            } catch {
              setError("Unable to export the receipt register. Please retry.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download size={15} />
          {busy ? "Preparing…" : "Download " + format}
        </Button>
      </footer>
    </Modal>
  );
}
