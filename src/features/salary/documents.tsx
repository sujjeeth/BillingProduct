"use client";
import {
  DocumentLogo,
  pdfFooter,
  DocumentFooter,
} from "@/components/document-brand";
import { useRef } from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { money, displayDate, monthLabel } from "@/lib/finance";
import { receiptSettings } from "@/config/receipts";
import { getRow, postingDay } from "@/services/salary-ledger";
import type { Row } from "./model";
type Doc = {
  branding?: import("@/config/settings").Branding;
  title: string;
  ref: string;
  month: string;
  employee: string;
  name: string;
  designation: string;
  date: string;
  sections: { label: string; rows: [string, string][] }[];
};
function documentData(row: Row, payment?: string): Doc {
  const r = getRow(row.id, row.month),
    s = r.slip;
  if (!s || r.state !== "Finalized")
    throw Error("Finalize the salary before generating a statement.");
  const p = payment ? r.payments.find((x) => x.ref === payment) : undefined;
  if (payment && !p) throw Error("Payment acknowledgement unavailable.");
  const sections: Doc["sections"] = p
    ? [
        {
          label: "Recorded payment",
          rows: [
            ["Payment amount", money(p.amount)],
            ["Payment method", p.method],
            ["School paying account", p.accountName ?? "Unrecorded"],
            ["Transaction reference", p.transaction || "—"],
            ["Recorded by", p.operator ?? "Unrecorded"],
            ["Payment status", "Recorded"],
          ],
        },
      ]
    : [
        {
          label: "Earnings",
          rows: [
            ...s.config.earnings.map(
              (c) => [c.name, money(c.amount)] as [string, string],
            ),
            ...s.adjustments
              .filter((c) => c.type === "Additional earning")
              .map(
                (c) =>
                  [c.name + " · monthly", money(c.amount)] as [string, string],
              ),
            ["Gross salary", money(r.gross!)],
          ],
        },
        {
          label: "Deductions",
          rows: [
            ...s.config.deductions.map(
              (c) => [c.name, money(c.amount)] as [string, string],
            ),
            ...s.adjustments
              .filter((c) => c.type === "Monthly deduction")
              .map(
                (c) =>
                  [c.name + " · monthly", money(c.amount)] as [string, string],
              ),
            ["Total deductions", money(r.deductions!)],
          ],
        },
        {
          label: "Settlement",
          rows: [
            ["Net payable", money(r.net!)],
            ["Paid to date", money(r.paid!)],
            ["Outstanding", money(r.balance!)],
            ["Payment status", r.payment],
          ],
        },
      ];
  return {
    branding: p ? p.branding : s.branding,
    title: p ? "Salary Payment Acknowledgement" : "Monthly Salary Statement",
    ref: p?.ref ?? s.id,
    month: monthLabel(r.month),
    employee: r.id,
    name: s.name,
    designation: s.designation,
    date: displayDate(p?.date ?? postingDay().date),
    sections,
  };
}
export async function downloadSalary(row: Row, payment?: string) {
  const d = documentData(row, payment),
    [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
  const pdf = new jsPDF();
  pdf.setFillColor(20, 51, 88);
  pdf.rect(0, 0, 210, 29, "F");
  pdf.setTextColor(255);
  pdf.setFontSize(17);
  if (d.branding?.logo) pdf.addImage(d.branding.logo, 14, 8, 12, 12);
  pdf.text(
    (d.branding || receiptSettings).school,
    d.branding?.logo ? 30 : 15,
    18,
  );
  if (d.branding) {
    pdf.setFontSize(8);
    pdf.text(
      [d.branding.address, d.branding.email].filter(Boolean).join(" · "),
      15,
      26,
    );
  }
  pdf.setTextColor(20, 40, 65);
  pdf.setFontSize(15);
  pdf.text(d.title, 15, 43);
  pdf.setFontSize(10);
  pdf.text(
    [
      d.ref + "  |  " + d.date,
      d.name + "  |  " + d.employee,
      d.designation + "  |  Salary month " + d.month,
    ],
    15,
    53,
  );
  autoTable(pdf, {
    startY: 75,
    head: [["Description", "Details / amount"]],
    body: d.sections.flatMap((sec) => [
      [sec.label, ""],
      ...sec.rows.map(([k, v]) => [k, v.replace("₹", "INR ")]),
    ]),
    headStyles: { fillColor: [26, 60, 102] },
    styles: { fontSize: 10 },
    margin: {
      bottom: 18,
      left: d.branding?.margin ?? 14,
      right: d.branding?.margin ?? 14,
    },
  });
  pdfFooter(pdf, d.branding);
  pdf.save(d.ref + (payment ? "-acknowledgement" : "-statement") + ".pdf");
}
export function SalaryDocument({
  r,
  payment,
  close,
}: {
  r: Row;
  payment?: string;
  close: () => void;
}) {
  const root = useRef<HTMLElement>(null),
    d = documentData(r, payment);
  function print() {
    const frame = document.createElement("iframe");
    frame.title = "Salary document print preview";
    frame.style.cssText =
      "position:fixed;left:-9999px;width:1px;height:1px;border:0";
    document.body.append(frame);
    const doc = frame.contentDocument,
      win = frame.contentWindow;
    if (!doc || !win || !root.current) {
      frame.remove();
      toast.error("Print preview unavailable.");
      return;
    }
    doc.title = d.ref;
    const css = doc.createElement("style");
    css.textContent =
      "@page{size:A4;margin:" +
      (d.branding?.margin ?? 15) +
      "mm}body{font:13px Arial;color:#142941;background:white}header{border-bottom:2px solid;padding-bottom:12px}svg{width:24px;height:24px}small{display:block}dl>div{display:flex;justify-content:space-between;padding:5px;border-bottom:1px solid #ddd}dd{margin:0}";
    doc.head.append(css);
    doc.body.append(root.current.cloneNode(true));
    win.addEventListener("afterprint", () => frame.remove(), { once: true });
    win.focus();
    win.print();
  }
  return (
    <Modal title={d.title} kind="salary-doc-modal" onClose={close}>
      <div className="salary-doc-scroll">
        <article className="salary-paper" ref={root}>
          <header>
            <DocumentLogo brand={d.branding} />
            <strong>{(d.branding || receiptSettings).school}</strong>
            <small>
              {(d.branding || receiptSettings).address} {d.branding?.email}
            </small>
          </header>
          <h2>{d.title}</h2>
          <p>
            {d.ref} · {d.date}
          </p>
          <h3>
            {d.name} · {d.employee}
          </h3>
          <p>
            {d.designation} · Salary month {d.month}
          </p>
          {d.sections.map((sec) => (
            <section key={sec.label}>
              <h3>{sec.label}</h3>
              <dl>
                {sec.rows.map(([k, v], i) => (
                  <div key={i}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <DocumentFooter brand={d.branding} />
        </article>
      </div>
      <footer className="form-footer">
        <Button onClick={print}>
          <Printer size={15} />
          Print
        </Button>
        <Button
          variant="default"
          onClick={async () => {
            try {
              await downloadSalary(r, payment);
              toast.success("Salary document downloaded.");
            } catch {
              toast.error("Document download failed.");
            }
          }}
        >
          <Download size={15} />
          Download PDF
        </Button>
      </footer>
    </Modal>
  );
}
