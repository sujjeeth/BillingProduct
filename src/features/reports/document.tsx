"use client";
import { Share } from "@/features/management/ui";
import {
  DocumentLogo,
  pdfFooter,
  DocumentFooter,
} from "@/components/document-brand";
import { appendStaffAudit as appendAudit } from "@/services/audit-store";
import { useState } from "react";
import { receiptSettings as school } from "@/config/receipts";
import { Frame } from "@/features/payables/forms";
import { Modal, Button } from "@/components/ui/primitives";
import { Field, message } from "@/features/fees/shared";
import { printSchoolDocument } from "@/features/collections/receipt";
import { downloadReport } from "@/features/ledger/exports";
import { allowed } from "@/services/employees";
import { type Report } from "@/services/reports";
import {
  choices,
  makeDocument,
  label,
  type Schedule,
  type Config,
  type Document,
} from "./schedules";
import { toast } from "sonner";
export const archive: Document[] = [];
// Keep each printable schedule together when it fits, and repeat headings for larger registers.
function slices(doc: Document): Schedule[][] {
  const pages: Schedule[][] = [];
  let page: Schedule[] = [],
    used = 0;
  for (const section of doc.sections) {
    const chunkSize = section.columns.length > 6 ? 12 : 16;
    for (let i = 0; i < Math.max(1, section.rows.length); i += chunkSize) {
      const chunk = { ...section, rows: section.rows.slice(i, i + chunkSize) };
      const cost =
        chunk.rows.reduce(
          (n, r) =>
            n +
            Math.max(
              1,
              ...r.map((v) =>
                Math.ceil(
                  String(v ?? "").length /
                    Math.max(20, 110 / section.columns.length),
                ),
              ),
            ),
          0,
        ) + 3;
      if (used && used + cost > 24) {
        pages.push(page);
        page = [];
        used = 0;
      }
      page.push(chunk);
      used += cost;
    }
  }
  if (page.length) pages.push(page);
  return pages;
}
function context(d: Document) {
  return [
    d.filters.from + " to " + d.filters.to,
    d.status + " · " + d.coverage,
    "Cash scope: " +
      (d.filters.account || "All accounts") +
      " · Fee AY " +
      d.filters.year +
      " · Class " +
      (d.filters.grade || "All") +
      " · Staff " +
      (d.filters.staff || "All"),
    d.id +
      " · Data version " +
      d.dataVersion +
      " · Prepared by Arun S · " +
      new Date(d.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) +
      " IST",
  ];
}
export async function excel(d: Document) {
  if (!allowed("export")) throw Error("Export access restricted.");
  const safe = (v: string) => (/^[=+@\-\t\r]/.test(v) ? "'" + v : v);
  await downloadReport(
    {
      file:
        d.type.replaceAll(" ", "-") +
        "-" +
        d.filters.from +
        "-to-" +
        d.filters.to,
      context: [(d.branding || school).school, ...context(d).map(safe)],
      count: d.sections.length,
      sections: d.sections.map((s, i) => ({
        title: i + 1 + " " + s.title.replace(/[\\/?*\[\]:]/g, " "),
        columns: s.columns.map((c, i) =>
          s.currency.includes(i) ? c + " (INR)" : c,
        ),
        rows: s.rows.map((r) =>
          r.map((v, i) =>
            v === null
              ? "Unavailable"
              : typeof v === "string"
                ? safe(v)
                : s.currency.includes(i)
                  ? v / 100
                  : v,
          ),
        ),
      })),
    },
    "Excel",
  );
  appendAudit({
    module: "reports",
    type: "REPORT_EXPORTED",
    category: "Financial",
    entity: "Report",
    ref: d.id,
    method: "Excel",
    outcome: "Exported",
  });
}
export async function pdf(d: Document) {
  if (!allowed("export")) throw Error("Export access restricted.");
  const [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]),
    p = new jsPDF({ format: "a4" });
  const plain = (s: string) =>
    s
      .replaceAll("₹", "INR ")
      .replace(/[—–]/g, "-")
      .replaceAll("·", " / ");
  const header = () => {
    if (d.branding?.logo) {
      p.addImage(d.branding.logo, 14, 10, 10, 10);
    } else if (d.branding?.showLogo !== false) {
      p.setFillColor(34, 74, 136);
      p.roundedRect(14, 10, 10, 10, 2, 2, "F");
      p.setDrawColor(255);
      p.lines(
        [
          [3, -1.5],
          [3, 1.5],
          [-3, 1.5],
          [-3, -1.5],
        ],
        16,
        14,
      );
      p.line(17, 16, 19, 18);
      p.line(19, 18, 22, 16);
    }
    p.setFontSize(12);
    p.text((d.branding || school).school, 28, 15);
    p.setFontSize(8);
    p.text(
      [(d.branding || school).address, d.branding?.email]
        .filter(Boolean)
        .join(" · "),
      28,
      20,
    );
    p.setFontSize(14);
    p.text(p.splitTextToSize(plain(d.title), 180), 14, 29);
    p.setFontSize(8);
    p.text(
      context(d)
        .map(plain)
        .flatMap((s) => p.splitTextToSize(s, 180)),
      14,
      44,
    );
  };
  for (const [index, sections] of slices(d).entries()) {
    if (index) p.addPage();
    let y = 69;
    for (const section of sections) {
      autoTable(p, {
        startY: y,
        margin: {
          top: 69,
          bottom: 18,
          left: d.branding?.margin ?? 14,
          right: d.branding?.margin ?? 14,
        },
        head: [
          [{ content: section.title, colSpan: section.columns.length }],
          section.columns,
        ],
        body: section.rows.length
          ? section.rows.map((r) =>
              r.map((_, i) => plain(label(section, r, i))),
            )
          : [["No matching records"]],
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [33, 62, 100] },
        rowPageBreak: "avoid",
        pageBreak: "auto",
        showHead: "everyPage",
      });
      y =
        (p as typeof p & { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 6;
      if (section.title === choices[0] && y < 248) {
        const flows = section.rows.filter((r) =>
          ["Money received", "Money paid"].includes(String(r[0])),
        );
        const max = Math.max(1, ...flows.map((r) => Number(r[1])));
        for (const row of flows) {
          p.setFontSize(8);
          p.text(String(row[0]), 15, y);
          p.setFillColor(
            row[0] === "Money received" ? 24 : 52,
            row[0] === "Money received" ? 135 : 91,
            122,
          );
          p.rect(51, y - 2, (Number(row[1]) / max) * 85, 2, "F");
          y += 5;
        }
      }
    }
  }
  for (let i = 1; i <= p.getNumberOfPages(); i++) {
    p.setPage(i);
    header();
    p.setFontSize(8);
    p.text(
      "Confidential / School management     Prepared by Arun S     Reviewed by __________________",
      14,
      282,
    );
    p.text(i + " / " + p.getNumberOfPages(), 184, 282);
  }
  pdfFooter(p, d.branding);
  p.save(
    d.type.replaceAll(" ", "-") +
      "-" +
      d.filters.from +
      "-" +
      d.filters.to +
      ".pdf",
  );
  appendAudit({
    module: "reports",
    type: "REPORT_EXPORTED",
    category: "Financial",
    entity: "Report",
    ref: d.id,
    method: "PDF",
    outcome: "Exported",
  });
}
const paperCSS =
  ".report-paper{background:white;color:#152a42;font:12px Arial,sans-serif;padding:22px;box-sizing:border-box;overflow-wrap:anywhere}.report-paper header{border-bottom:2px solid #254a83;margin-bottom:14px}.report-paper h2{font-size:19px}.report-paper p{margin:4px 0}.report-paper table{width:100%;border-collapse:collapse}.report-paper td,.report-paper th{padding:6px 3px;text-align:left;border-bottom:1px solid #d8e1eb}.report-paper th{background:#eff3f8}.report-paper tr{break-inside:avoid}.report-paper footer{margin-top:20px;border-top:1px solid #cbd4de;padding-top:8px;font-size:10px}.report-paper+.report-paper{break-before:page}";
export function ReportPaper({
  doc,
  s,
  n,
  total,
}: {
  doc: Document;
  s: Schedule[];
  n: number;
  total: number;
}) {
  return (
    <article className="report-paper">
      <style>{paperCSS}</style>
      <header>
        <strong>
          <DocumentLogo brand={doc.branding} />{" "}
          {(doc.branding || school).school}
        </strong>
        <p>
          {(doc.branding || school).address} {doc.branding?.email}
        </p>
        <h2>{doc.title}</h2>
        {context(doc).map((x) => (
          <p key={x}>{x}</p>
        ))}
      </header>
      {s.map((s) => (
        <section key={s.title}>
          <h3>{s.title}</h3>
          <table>
            <thead>
              <tr>
                {s.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((_, j) => (
                    <td key={j}>{label(s, r, j)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!s.rows.length && <p>No matching records.</p>}
          {s.title === choices[0] && (
            <div>
              {s.rows
                .filter((r) =>
                  ["Money received", "Money paid"].includes(String(r[0])),
                )
                .map((row) => (
                  <p key={String(row[0])}>
                    {row[0]}{" "}
                    <meter
                      aria-label={String(row[0])}
                      value={Number(row[1])}
                      min={0}
                      max={Math.max(
                        1,
                        ...s.rows
                          .filter((r) =>
                            ["Money received", "Money paid"].includes(
                              String(r[0]),
                            ),
                          )
                          .map((r) => Number(r[1])),
                      )}
                    />
                  </p>
                ))}
            </div>
          )}
        </section>
      ))}
      <footer>
        <DocumentFooter brand={doc.branding} />
        Confidential · School management · Prepared by Arun S · Reviewed by
        ______________ · Page {n} of {total}
      </footer>
    </article>
  );
}
export function Viewer({
  doc,
  close,
  back,
  shareInitially = false,
}: {
  doc: Document;
  close: () => void;
  back?: () => void;
  shareInitially?: boolean;
}) {
  const [n, page] = useState(0),
    [zoom, Z] = useState(100),
    [busy, B] = useState(false),
    [error, E] = useState("");
  const pages = slices(doc);
  return (
    <Modal title="Report Preview" kind="rp-viewer" onClose={close}>
      <div className="rp-preview-tools">
        <Share
          initial={shareInitially}
          attachment={{ type: "period", document: doc }}
          title={doc.title}
          period={doc.filters.from + " – " + doc.filters.to}
          kind={
            /management|meeting/i.test(doc.type)
              ? "Custom management report"
              : "Monthly financial report"
          }
          reference={doc.id}
          sections={doc.sections.map((s) => s.title)}
          status={doc.status}
          preview={<ReportPaper doc={doc} s={doc.sections} n={1} total={1} />}
        />
        <Button disabled={!n} onClick={() => page(n - 1)}>
          Previous
        </Button>
        <span>
          {n + 1} / {pages.length}
        </span>
        <Button disabled={n + 1 >= pages.length} onClick={() => page(n + 1)}>
          Next
        </Button>
        <select
          aria-label="Preview zoom"
          value={zoom}
          onChange={(e) => Z(Number(e.target.value))}
        >
          {[75, 100, 125].map((z) => (
            <option key={z} value={z}>
              {z}%
            </option>
          ))}
        </select>
      </div>
      <div className="rp-paperwrap">
        <div style={{ zoom: zoom / 100 }}>
          <ReportPaper doc={doc} s={pages[n]} n={n + 1} total={pages.length} />
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <footer className="form-footer">
        {back && <Button onClick={back}>Back to Configuration</Button>}
        <Button
          onClick={() =>
            printSchoolDocument(
              doc.id,
              "A4",
              doc.title,
              <>
                {pages.map((s, i) => (
                  <ReportPaper
                    key={i}
                    doc={doc}
                    s={s}
                    n={i + 1}
                    total={pages.length}
                  />
                ))}
              </>,
            )
          }
        >
          Print
        </Button>
        <Button
          variant="default"
          disabled={busy}
          onClick={async () => {
            try {
              B(true);
              await pdf(doc);
              if (!archive.some((x) => x.id === doc.id)) archive.unshift(doc);
              toast.success("PDF downloaded.");
            } catch (e) {
              E(message(e));
            } finally {
              B(false);
            }
          }}
        >
          Download PDF
        </Button>
      </footer>
    </Modal>
  );
}
export function Builder({
  r,
  kind,
  close,
  selected,
}: {
  r: Report;
  kind: string;
  close: () => void;
  selected?: string;
}) {
  const exportMode = kind === "Export Excel",
    type =
      kind === "Prepare Management Report"
        ? "Management Report"
        : "Monthly Financial Report";
  const [cfg, set] = useState<Config>({
      title: "",
      remarks: "",
      detailed: exportMode,
      sections: selected
        ? [selected]
        : exportMode
          ? [...choices.slice(0, 9)]
          : [choices[0], choices[1], choices[5], choices[8]],
      type,
    }),
    [doc, D] = useState<Document>(),
    [format, F] = useState(exportMode ? "Excel" : "PDF"),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const update = (v: Partial<Config>) => set({ ...cfg, ...v });
  async function generate() {
    try {
      E("");
      B(true);
      const data = makeDocument(r, cfg);
      appendAudit({
        module: "reports",
        type: "REPORT_GENERATED",
        category: "Financial",
        entity: "Report",
        ref: data.id,
        outcome: "Generated",
      });
      if (format === "Excel") {
        await excel(data);
        archive.unshift(data);
        toast.success("Excel workbook downloaded.");
        close();
      } else D(data);
    } catch (e) {
      E(message(e));
    } finally {
      B(false);
    }
  }
  if (doc) return <Viewer doc={doc} close={close} back={() => D(undefined)} />;
  return (
    <Frame
      title={kind}
      close={close}
      drawer
      error={error}
      footer={
        <Button
          variant="default"
          disabled={busy || !cfg.sections.length}
          onClick={generate}
        >
          {format === "Excel" ? "Download Excel" : "Preview Report"}
        </Button>
      }
    >
      <div>
        <strong>
          {r.f.from} – {r.f.to}
        </strong>
        <p>
          {r.book.status} · {r.f.account || "All accounts"} · Fee AY{" "}
          {r.f.year}
        </p>
        <small>
          Class {r.f.grade || "All"} · Staff {r.f.staff || "All"} ·{" "}
          {r.book.moves.length} account movements
        </small>
      </div>
      <Field title="Report title (optional)">
        <input
          maxLength={80}
          value={cfg.title}
          onChange={(e) => update({ title: e.target.value })}
        />
      </Field>
      <div className="exp-fields">
        <Field title="Report level">
          <select
            aria-label="Report level"
            value={cfg.detailed ? "Detailed" : "Summary"}
            onChange={(e) =>
              update({ detailed: e.target.value === "Detailed" })
            }
          >
            <option>Summary</option>
            <option>Detailed</option>
          </select>
        </Field>
        <Field title="Export format">
          <select
            aria-label="Export format"
            value={format}
            onChange={(e) => F(e.target.value)}
          >
            <option>PDF</option>
            <option>Excel</option>
          </select>
        </Field>
      </div>
      <div className="actions">
        <Button onClick={() => update({ sections: [...choices] })}>
          Select All
        </Button>
        <Button onClick={() => update({ sections: [] })}>Clear All</Button>
      </div>
      {choices.map((x) => (
        <label key={x} className="rp-check">
          <input
            type="checkbox"
            checked={cfg.sections.includes(x)}
            onChange={(e) =>
              update({
                sections: e.target.checked
                  ? [...cfg.sections, x]
                  : cfg.sections.filter((s) => s !== x),
              })
            }
          />
          {x}
        </label>
      ))}
      {cfg.sections.includes(choices[9]) && (
        <Field title="Accountant observations (manually entered)">
          <textarea
            maxLength={2000}
            value={cfg.remarks}
            onChange={(e) => update({ remarks: e.target.value })}
          />
        </Field>
      )}
    </Frame>
  );
}
