"use client";
import { DocumentLogo, pdfFooter } from "@/components/document-brand";
import { useEffect, useRef, useState } from "react";
import { Upload, FileText, Trash2, Printer, Download } from "lucide-react";
import { Button, Modal } from "@/components/ui/primitives";
import { receiptSettings as school } from "@/config/receipts";
import { paperStyle } from "@/features/receipts/paper";
import { printSchoolDocument } from "@/features/collections/receipt";
import { accountName, expenseByRef, readBill } from "@/services/expenditures";
import { displayDate, money } from "@/lib/finance";
import { toast } from "sonner";
import { message } from "@/features/fees/shared";
import { hasVoucher, type Expense, type Bill } from "./model";

export function BillPreview({
  bill,
  close,
}: {
  bill: Bill;
  close: () => void;
}) {
  return (
    <Modal title={bill.name} kind="exp-doc-modal" onClose={close}>
      <BillContent bill={bill} />
    </Modal>
  );
}
function BillContent({ bill }: { bill: Bill }) {
  const media = useRef<HTMLDivElement>(null),
    link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(bill.blob),
      node = media.current?.firstElementChild;
    node?.setAttribute("src", url);
    link.current?.setAttribute("href", url);
    return () => URL.revokeObjectURL(url);
  }, [bill]);
  return (
    <>
      <div className="exp-media" ref={media}>
        {bill.type === "application/pdf" ? (
          <iframe title={bill.name} />
        ) : (
          // Local file previews use temporary object URLs and preserve the original image.
          // eslint-disable-next-line @next/next/no-img-element
          <img alt={bill.name} />
        )}
      </div>
      <footer className="form-footer">
        <a className="btn btn-outline" ref={link} download={bill.name}>
          <Download size={15} />
          Download file
        </a>
      </footer>
    </>
  );
}
export function BillField({
  bill,
  change,
  pending,
  disabled = false,
}: {
  bill?: Bill;
  change: (v?: Bill) => void;
  pending: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null),
    ticket = useRef(0),
    [preview, setPreview] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file || disabled) return;
    const n = ++ticket.current;
    setBusy(true);
    pending(true);
    setError("");
    try {
      const doc = await readBill(file);
      if (n === ticket.current) change(doc);
    } catch (e) {
      if (n === ticket.current) setError(message(e));
    } finally {
      if (n === ticket.current) {
        setBusy(false);
        pending(false);
      }
    }
  }
  return (
    <div className="exp-bills">
      <input
        className="sr-only"
        type="file"
        tabIndex={-1}
        ref={input}
        aria-label="Supporting file"
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {bill ? (
        <div className="emp-document">
          <FileText size={18} />
          <div>
            <b>{bill.name}</b>
            <small>{Math.max(1, Math.ceil(bill.size / 1024))} KB</small>
          </div>
          <Button onClick={() => setPreview(true)}>Preview</Button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Remove attachment"
            onClick={() => change(undefined)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="exp-drop"
          disabled={disabled || busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void pick(e.dataTransfer.files[0]);
          }}
        >
          <Upload size={19} />
          <span>
            <b>{busy ? "Checking file…" : "Choose or drop a bill"}</b>
            <small>PDF, JPG or PNG · up to 5 MB</small>
          </span>
        </button>
      )}
      {error && (
        <p role="alert" className="ledger-error">
          {error}
        </p>
      )}
      {preview && bill && (
        <BillPreview bill={bill} close={() => setPreview(false)} />
      )}
    </div>
  );
}
function voucherFields(e: Expense): [string, string][] {
  return [
    ["Voucher number", e.ref],
    ["Financial date", displayDate(e.date)],
    ["Description", e.description],
    ["Category", e.categoryName],
    ["Vendor / payee", e.vendor || "—"],
    ["Invoice reference", e.invoice || "—"],
    ["Payment method", e.method],
    ["Paying account", accountName(e.account)],
    ["Payment reference", e.reference || "—"],
    ...(e.chequeDate
      ? [["Cheque date", displayDate(e.chequeDate)] as [string, string]]
      : []),
    ["Payment status", e.settlement],
    ["Approval", e.approval],
    ["Recorded by", e.operator],
  ];
}
function VoucherPaper({ e }: { e: Expense }) {
  return (
    <article className="receipt-paper school-paper">
      <style>{paperStyle}</style>
      <header className="paper-brand">
        <DocumentLogo brand={e.branding} />
        <div>
          <b>{(e.branding || school).school}</b>
          <small>
            {(e.branding || school).address} {e.branding?.email}
          </small>
        </div>
      </header>
      <div className="paper-title">
        <h3>Expense voucher</h3>
        <small>Internal school document</small>
      </div>
      <dl className="paper-info">
        {voucherFields(e).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="paper-total">
        <b>Voucher amount</b>
        <b>{money(e.amount!)}</b>
      </p>
      <footer>
        {e.branding
          ? [e.branding.signatory, e.branding.note].filter(Boolean).join(" · ")
          : "Authorized signatory _____________________"}
      </footer>
    </article>
  );
}
function currentVoucher(ref: string) {
  const e = expenseByRef(ref);
  if (!hasVoucher(e)) throw Error("Voucher available after recording.");
  return e;
}
export async function voucherPdf(ref: string, paper: "A4" | "A5" = "A5") {
  const e = currentVoucher(ref),
    [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
  const pdf = new jsPDF({ format: paper.toLowerCase() });
  pdf.setTextColor(24, 55, 90);
  pdf.setFontSize(16);
  pdf.setDrawColor(32, 75, 129);
  pdf.setLineWidth(0.5);
  if (e.branding?.logo) {
    pdf.addImage(e.branding.logo, 10, 10, 10, 10);
  } else if (e.branding?.showLogo !== false) {
    pdf.lines(
      [
        [4, -2],
        [4, 2],
        [-4, 2],
        [-4, -2],
      ],
      12,
      14,
    );
    pdf.lines(
      [
        [0, 2],
        [2, 1],
        [2, -1],
        [0, -2],
      ],
      14,
      15,
    );
  }
  pdf.text((e.branding || school).school, 24, 16);
  pdf.setFontSize(10);
  pdf.text(
    e.branding
      ? [e.branding.address, e.branding.email].filter(Boolean).join(" · ")
      : "Internal expense voucher",
    12,
    24,
  );
  autoTable(pdf, {
    startY: 30,
    margin: { left: e.branding?.margin ?? 12, right: e.branding?.margin ?? 12 },
    body: [
      ...voucherFields(e),
      ["Voucher amount", money(e.amount!).replace("₹", "INR ")],
    ],
    theme: "striped",
    styles: { fontSize: 8 },
    didDrawPage: () => {
      pdf.setFontSize(8);
      pdf.text(
        e.branding ? "" : "Authorized signatory _____________________",
        12,
        pdf.internal.pageSize.getHeight() - 9,
      );
    },
  });
  pdfFooter(pdf, e.branding);
  pdf.save(e.ref + ".pdf");
}
export function printVoucher(ref: string, paper: "A5" | "A4" = "A5") {
  printSchoolDocument(
    ref,
    paper,
    "Expense voucher print document",
    <VoucherPaper e={currentVoucher(ref)} />,
  );
}
export function VoucherPreview({
  e,
  close,
}: {
  e: Expense;
  close: () => void;
}) {
  const [paper, setPaper] = useState<"A4" | "A5">(e.branding?.paper ?? "A5");
  return (
    <Modal title="Expense voucher" kind="exp-doc-modal" onClose={close}>
      <div className="exp-paper">
        <VoucherPaper e={e} />
      </div>
      <footer className="form-footer">
        <select
          aria-label="Paper size"
          value={paper}
          onChange={(ev) => setPaper(ev.target.value as typeof paper)}
        >
          <option>A5</option>
          <option>A4</option>
        </select>
        <Button
          onClick={() => {
            try {
              printVoucher(e.ref, paper);
            } catch (err) {
              toast.error(message(err));
            }
          }}
        >
          <Printer size={15} />
          Print
        </Button>
        <Button
          variant="default"
          onClick={() =>
            voucherPdf(e.ref, paper).catch((err) => toast.error(message(err)))
          }
        >
          <Download size={15} />
          Download PDF
        </Button>
      </footer>
    </Modal>
  );
}
