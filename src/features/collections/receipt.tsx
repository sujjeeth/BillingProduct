"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Printer, Download } from "lucide-react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { docTitle, type Paper } from "@/features/receipts/document";
import { PrintableFeeReceipt } from "@/features/receipts/paper";
import { receiptSettings } from "@/config/receipts";
import {
  changes,
  getPdf,
  prepareOne,
  receiptDetail,
  subscribeReceipts,
} from "@/services/receipt-documents";
import type { Receipt } from "./model";
import { permitted } from "@/services/staff-access";
export { docTitle };
export function printReceipt(
  r: Receipt,
  paper: Paper = r.branding?.paper ?? receiptSettings.paper,
  copies = 1,
) {
  if (!permitted("fees.export"))
    throw Error("Receipt export access is restricted.");
  const d = receiptDetail(r.year, r.ref, r.studentId);
  return printSchoolDocument(
    r.ref,
    paper,
    "Receipt print document",
    <>
      {Array.from({ length: Math.max(1, Math.min(3, copies)) }, (_, i) => (
        <div key={i} className="copy">
          <PrintableFeeReceipt r={d.r} corrections={d.corrections} />
        </div>
      ))}
    </>,
  );
}
export function printSchoolDocument(
  ref: string,
  paper: Paper,
  title: string,
  content: import("react").ReactNode,
) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.style.cssText =
    "position:fixed;width:1px;height:1px;left:-10000px;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument,
    win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw Error("Print preview unavailable.");
  }
  doc.title = ref;
  const style = doc.createElement("style");
  style.textContent =
    "@page{size:" +
    paper +
    " portrait;margin:10mm}body{background:white;margin:0}.copy+.copy{break-before:page}";
  doc.head.appendChild(style);
  const root = createRoot(doc.body);
  const cleanup = () => {
    root.unmount();
    frame.remove();
  };
  try {
    flushSync(() => root.render(content));
    win.addEventListener("afterprint", cleanup, { once: true });
    win.focus();
    win.print();
  } catch (e) {
    cleanup();
    throw e;
  }
}
export async function downloadReceipt(
  r: Receipt,
  copy: "original" | "current" = "current",
) {
  if (!permitted("fees.export"))
    throw Error("Receipt export access is restricted.");
  await prepareOne(r.year, r.ref);
  const blob = await getPdf(r.year, r.ref, copy),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download =
    r.ref +
    (r.currentStatus ? (copy === "original" ? "-original" : "-current") : "") +
    ".pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function ReceiptActions({ r }: { r: Receipt }) {
  const [busy, setBusy] = useState(false);
  useSyncExternalStore(subscribeReceipts, changes, () => 0);
  const d = receiptDetail(r.year, r.ref, r.studentId);
  useEffect(() => {
    void prepareOne(r.year, r.ref).catch(() =>
      toast.error("Unable to retrieve receipt."),
    );
  }, [r.year, r.ref]);
  if (!permitted("fees.export")) return null;
  return (
    <>
      <Button
        onClick={() => {
          try {
            printReceipt(r);
          } catch {
            toast.error("Print preview unavailable.");
          }
        }}
      >
        <Printer size={15} />
        Print {r.status === "Settled" ? "receipt" : "acknowledgement"}
      </Button>
      <Button
        disabled={busy || d.pdf !== "Ready"}
        title={
          d.pdf === "Ready"
            ? "Download receipt PDF"
            : "PDF " + d.pdf.toLowerCase()
        }
        onClick={async () => {
          setBusy(true);
          try {
            await downloadReceipt(r);
          } catch {
            toast.error("PDF download failed. Please retry.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Download size={15} />
        {busy
          ? "Retrieving…"
          : d.pdf === "Ready"
            ? "Download PDF"
            : d.pdf === "Failed"
              ? "PDF generation failed"
              : "Preparing receipt"}
      </Button>
    </>
  );
}
export function ReceiptPreview({
  r,
  close,
  extra,
}: {
  r: Receipt;
  close: () => void;
  extra?: React.ReactNode;
}) {
  const d = receiptDetail(r.year, r.ref, r.studentId);
  return (
    <Modal kind="receipt-modal" title={docTitle(r)} onClose={close}>
      <div className="dialog-body">
        <PrintableFeeReceipt r={d.r} corrections={d.corrections} />
        <div className="actions">
          <ReceiptActions r={d.r} />
          {extra}
        </div>
      </div>
    </Modal>
  );
}
