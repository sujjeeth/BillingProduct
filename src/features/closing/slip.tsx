"use client";
import {
  DocumentLogo,
  pdfFooter,
  DocumentFooter,
} from "@/components/document-brand";
import { useState } from "react";
import { Printer, Download } from "lucide-react";
import { receiptSettings as school } from "@/config/receipts";
import { money, displayDate } from "@/lib/finance";
import { Frame } from "@/features/payables/forms";
import { Button } from "@/components/ui/primitives";
import { printSchoolDocument } from "@/features/collections/receipt";
import { breakdown, difference, type Closed, type Snapshot } from "./model";
export const amount = (n: number | null) =>
  n === null ? "Unavailable" : money(n);
const sections = (s: Snapshot) => [
  {
    title: "Opening and closing by account",
    cols: [
      "Financial account",
      "Opening",
      "Expected",
      "Observed",
      "Difference",
    ],
    rows: s.accounts.map((a) => [
      a.name + " · " + a.identifier,
      amount(a.opening),
      amount(a.expected),
      amount(a.observation?.actual ?? null),
      amount(difference(a)),
    ]),
  },
  {
    title: "External money received",
    cols: ["Category", "Amount"],
    rows: [
      ...breakdown(s, "External Inflow").map(([k, n]) => [k, money(n)]),
      ["Total received", money(s.received)],
    ],
  },
  {
    title: "External money paid",
    cols: ["Category", "Amount"],
    rows: [
      ...breakdown(s, "External Outflow").map(([k, n]) => [k, money(n)]),
      ...s.movements
        .filter(
          (m) =>
            m.type === "Authorized Correction" &&
            m.source === "Refund" &&
            m.status === "Settled",
        )
        .map((m) => ["Fee refund", money(m.amount)]),
      ["Total paid", money(s.paid)],
    ],
  },
  {
    title: "Internal transfers",
    cols: ["Reference", "Status", "Amount"],
    rows: s.movements
      .filter((m) => m.type === "Internal Transfer")
      .map((m) => [m.id, m.status, money(m.amount)]),
  },
];
function meta(s: Snapshot, v?: Closed, superseded = false) {
  return [
    displayDate(s.date),
    v ? v.id + " · Version " + v.version : "Draft — Not Approved",
    ...(superseded ? ["Superseded historical version"] : []),
    "Prepared by Arun S",
    v
      ? "Authorized by " +
        v.by +
        " · " +
        v.at.replace("T", " ") +
        " IST · " +
        v.approval
      : "Authorization pending",
  ];
}
const css =
  ".dc-paper{box-sizing:border-box;background:#fff;color:#13263b;font:12px Arial,sans-serif;padding:20px}.dc-paper header{border-bottom:2px solid #244771;padding-bottom:12px}.dc-paper header svg{float:right}.dc-paper h2{font-size:20px;margin:5px 0}.dc-paper h3{font-size:14px;margin:16px 0 5px}.dc-paper p{margin:5px 0;overflow-wrap:anywhere}.dc-paper table{width:100%;border-collapse:collapse;font-size:11px}.dc-paper th,.dc-paper td{padding:6px 3px;text-align:left;border-bottom:1px solid #dce3eb;overflow-wrap:anywhere}.dc-paper th{background:#f1f5f9}.dc-paper footer{margin-top:26px;border-top:1px solid #66788a;padding-top:5px}";
export function Paper({
  s,
  v,
  superseded = false,
}: {
  s: Snapshot;
  v?: Closed;
  superseded?: boolean;
}) {
  return (
    <article className="dc-paper">
      <style>{css}</style>
      <header>
        <DocumentLogo brand={s.branding} />
        <strong>{(s.branding || school).school}</strong>
        <p>
          {(s.branding || school).address} {s.branding?.email}
        </p>
        <h2>Daily Financial Closing Statement</h2>
        {meta(s, v, superseded).map((t) => (
          <p key={t}>{t}</p>
        ))}
      </header>
      {sections(s).map((t) => (
        <section key={t.title}>
          <h3>{t.title}</h3>
          {t.rows.length ? (
            <table>
              <thead>
                <tr>
                  {t.cols.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((val, j) => (
                      <td key={j}>{val}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>No internal transfers recorded.</p>
          )}
        </section>
      ))}
      {s.adjustment !== 0 && (
        <p>Authorized adjustments · {money(s.adjustment)}</p>
      )}
      <h3>
        {v ? "Final recorded closing balance" : "Expected closing balance"} ·{" "}
        {amount(s.expected)}
      </h3>
      <p>Approved exceptions · None</p>
      <p>Remarks · {v?.remarks || "—"}</p>
      <footer>
        <DocumentFooter brand={s.branding} />
        Prepared by __________________ &emsp; Authorized signatory
        __________________
      </footer>
    </article>
  );
}
export async function downloadSlip(
  s: Snapshot,
  v?: Closed,
  superseded = false,
) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ format: "a4" }),
    safe = (x: string) =>
      x
        .replaceAll("₹", "INR ")
        .replaceAll("—", "-")
        .replaceAll("·", " / ");
  doc.setFontSize(17);
  if (s.branding?.logo) {
    doc.addImage(s.branding.logo, 14, 10, 12, 12);
  } else if (s.branding?.showLogo !== false) {
    doc.setFillColor(37, 99, 235);
    doc.roundedRect(14, 10, 12, 12, 2, 2, "F");
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.55);
    doc.lines(
      [
        [4, -2],
        [4, 2],
        [-4, 2],
        [-4, -2],
      ],
      16,
      15,
    );
    doc.lines(
      [
        [0, 2],
        [2.5, 1],
        [2.5, -1],
        [0, -2],
      ],
      17.5,
      16,
    );
    doc.line(24, 15, 24, 18);
  }
  doc.text((s.branding || school).school, 29, 17);
  doc.setFontSize(10);
  doc.text(
    [(s.branding || school).address, s.branding?.email]
      .filter(Boolean)
      .join(" · "),
    29,
    22,
  );
  doc.setFontSize(15);
  doc.text("Daily Financial Closing Statement", 14, 35);
  doc.setFontSize(9);
  let y = 43;
  for (const m of meta(s, v, superseded)) {
    doc.text(safe(m), 14, y);
    y += 5;
  }
  for (const section of sections(s)) {
    autoTable(doc, {
      startY: y + 3,
      head: [
        [{ content: section.title, colSpan: section.cols.length }],
        section.cols,
      ],
      body: (section.rows.length
        ? section.rows
        : [["No transfers recorded"]]
      ).map((r) => r.map(safe)),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [34, 61, 98] },
      margin: {
        bottom: 16,
        left: s.branding?.margin ?? 14,
        right: s.branding?.margin ?? 14,
      },
    });
    y = (doc as typeof doc & { lastAutoTable: { finalY: number } })
      .lastAutoTable.finalY;
  }
  autoTable(doc, {
    startY: y + 5,
    head: [["Closing summary", ""]],
    body: [
      [
        v ? "Final recorded balance" : "Expected closing balance",
        safe(amount(s.expected)),
      ],
      ["Authorized adjustments", safe(money(s.adjustment))],
      ["Approved exceptions", "None"],
      ["Remarks", safe(v?.remarks || "-")],
      ["Prepared by", "Arun S"],
      ["Authorized signatory", "___________________"],
    ],
    styles: { fontSize: 9 },
  });
  pdfFooter(doc, s.branding);
  doc.save((v?.id || "Draft-" + s.date) + ".pdf");
}
export function Slip({
  s,
  v,
  superseded,
  close,
}: {
  s: Snapshot;
  v?: Closed;
  superseded?: boolean;
  close: () => void;
}) {
  const [error, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <Frame
      title="Daily Financial Slip"
      close={close}
      drawer
      error={error}
      footer={
        <>
          <Button
            onClick={() =>
              printSchoolDocument(
                v?.id || "Draft",
                "A4",
                "Daily Financial Closing Statement",
                <Paper s={s} v={v} superseded={superseded} />,
              )
            }
          >
            <Printer size={14} />
            Print
          </Button>
          <Button
            variant="default"
            disabled={busy}
            onClick={async () => {
              try {
                wait(true);
                await downloadSlip(s, v, superseded);
              } catch {
                set("PDF unavailable. Please retry.");
              } finally {
                wait(false);
              }
            }}
          >
            <Download size={14} />
            Download PDF
          </Button>
        </>
      }
    >
      <Paper s={s} v={v} superseded={superseded} />
    </Frame>
  );
}
