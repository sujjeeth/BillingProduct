"use client";
import { CorrectionRequest } from "@/features/operations/corrections";
import { schoolConfig } from "@/config/settings";
import { DocumentLogo, pdfFooter } from "@/components/document-brand";
import { useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { Button, Badge } from "@/components/ui/primitives";
import { Facts } from "@/components/ui/facts";
import { Field, message } from "@/features/fees/shared";
import { money } from "@/lib/finance";
import { accountName } from "@/services/expenditures";
import { expenseSnapshot } from "@/services/expense-store";
import { today, readBook } from "@/services/payables";
import {
  invoiceRow,
  ledger,
  type Book,
  type Payment,
  type Vendor,
  type InvoiceRow,
} from "./model";
import { BillPreview } from "@/features/expenses/documents";
import type { Bill } from "@/features/expenses/model";
import { downloadReport } from "@/features/ledger/exports";
import { Frame, type Open } from "./forms";
import { receiptSettings } from "@/config/receipts";
import { paperStyle } from "@/features/receipts/paper";
import { printSchoolDocument } from "@/features/collections/receipt";
export function LedgerTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: (string | number)[][];
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="exp-note">No entries in this period.</p>}
    </div>
  );
}
const statementHeaders = [
  "Date",
  "Entry",
  "Reference",
  "Increase",
  "Decrease",
  "Running payable",
];
function statement(b: Book, v: string, from: string, to: string) {
  const l = ledger(b, v, from, to);
  return [
    ["", "Brought forward", "", "", "", l.opening / 100],
    ...l.lines.map((x) => [
      x.date,
      x.label,
      x.id,
      x.plus / 100,
      x.minus / 100,
      x.balance / 100,
    ]),
    ["", "Closing payable", "", "", "", l.closing / 100],
  ];
}
export function ExportDialog({
  b,
  rows,
  directory,
  vendor,
  close,
}: {
  b: Book;
  rows: InvoiceRow[];
  directory: Vendor[];
  vendor?: string;
  close: () => void;
}) {
  const [scope, choose] = useState(
      vendor ? "Vendor statement" : "Filtered invoices",
    ),
    [v, setV] = useState(vendor ?? b.vendors[0]?.id ?? ""),
    [from, start] = useState(""),
    [to, end] = useState(today()),
    [fmt, format] = useState<"PDF" | "Excel">("Excel"),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  async function run() {
    try {
      wait(true);
      err("");
      const b = readBook("export"),
        all = b.invoices.map((i) => invoiceRow(b, i, today()));
      if (from > to) throw Error("Check statement dates.");
      let columns: string[], data: (string | number)[][];
      const context = [receiptSettings.school, "Amounts in INR"];
      if (scope === "Vendor statement") {
        columns = statementHeaders;
        data = statement(b, v, from, to);
        context.push(
          b.vendors.find((x) => x.id === v)!.name + " · " + v,
          (from || "Inception") + " to " + to,
        );
      } else if (scope === "Vendor directory") {
        columns = [
          "Vendor ID",
          "Name",
          "Category",
          "Status",
          "Outstanding INR",
        ];
        data = directory.map((v) => [
          v.id,
          v.name,
          v.category,
          v.active ? "Active" : "Inactive",
          all
            .filter((i) => i.vendor === v.id)
            .reduce((n, i) => n + i.balance, 0) / 100,
        ]);
      } else if (scope === "Vendor payments") {
        columns = [
          "Voucher",
          "Vendor",
          "Date",
          "Method",
          "Amount INR",
          "Settlement",
          "Allocation references",
        ];
        data = b.payments.map((p) => [
          p.id,
          p.name,
          p.date,
          p.method,
          p.amount / 100,
          p.settlement,
          p.allocations.map((a) => a.invoice).join(", "),
        ]);
      } else {
        columns = [
          "Vendor",
          "Internal reference",
          "Supplier invoice",
          "Date",
          "Due",
          "Total INR",
          "Paid INR",
          "Balance INR",
          "Lifecycle",
          "Payment status",
        ];
        data = (
          scope === "Filtered invoices"
            ? rows
            : all.filter((i) =>
                scope === "Overdue invoices"
                  ? i.bucket === "Overdue"
                  : i.balance > 0,
              )
        ).map((i) => [
          i.name,
          i.id,
          i.number,
          i.date,
          i.due,
          i.total / 100,
          i.paid / 100,
          i.balance / 100,
          i.state,
          i.payStatus,
        ]);
      }
      await downloadReport(
        {
          file: "Greenwood-" + scope,
          count: data.length,
          context,
          sections: [{ title: scope, columns, rows: data }],
        },
        fmt,
      );
      toast.success("Export downloaded.");
      close();
    } catch (e) {
      err(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Frame
      title="Export Vendors & Payables"
      close={close}
      error={error}
      footer={
        <Button disabled={busy} variant="default" onClick={run}>
          Download {fmt}
        </Button>
      }
    >
      <Field title="Export scope">
        <select
          aria-label="Export scope"
          value={scope}
          onChange={(e) => choose(e.target.value)}
        >
          {[
            "Filtered invoices",
            "All outstanding payables",
            "Overdue invoices",
            "Vendor directory",
            "Vendor statement",
            "Vendor payments",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </Field>
      {scope === "Vendor statement" && (
        <>
          <Field title="Vendor">
            <select
              aria-label="Statement vendor"
              value={v}
              onChange={(e) => setV(e.target.value)}
            >
              {b.vendors.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
          <Period from={from} to={to} start={start} end={end} />
        </>
      )}
      <Field title="Format">
        <select
          aria-label="File format"
          value={fmt}
          onChange={(e) => format(e.target.value as typeof fmt)}
        >
          <option>Excel</option>
          <option>PDF</option>
        </select>
      </Field>
    </Frame>
  );
}
function Period({
  from,
  to,
  start,
  end,
}: {
  from: string;
  to: string;
  start: (v: string) => void;
  end: (v: string) => void;
}) {
  return (
    <div className="exp-fields">
      <Field title="From">
        <input
          type="date"
          value={from}
          max={to}
          onChange={(e) => start(e.target.value)}
        />
      </Field>
      <Field title="Through">
        <input
          type="date"
          value={to}
          min={from}
          onChange={(e) => end(e.target.value)}
        />
      </Field>
    </div>
  );
}
export function Voucher({
  b,
  p,
  open,
  close,
}: {
  b: Book;
  p: Payment;
  open: Open;
  close: () => void;
}) {
  const [file, setFile] = useState<Bill>();
  const rows = p.allocations.map((a) => [
      b.invoices.find((i) => i.id === a.invoice)!.number,
      money(a.amount),
    ]),
    facts: [string, string][] = [
      ["Voucher", p.id],
      ["Vendor", p.name + " · " + p.vendor],
      ["Payment date", p.date],
      ["Method", p.method],
      ["School paying account", accountName(p.account)],
      ["Transaction reference", p.reference || "—"],
      ["Settlement", p.settlement],
      ["Recorded by", p.operator],
      ["Approval", "Not required"],
      ["Amount", money(p.amount)],
    ];
  const paper = (
    <article className="receipt-paper school-paper">
      <style>{paperStyle}</style>
      <header className="paper-brand">
        <DocumentLogo brand={p.branding} />
        <b>{(p.branding || receiptSettings).school}</b>
        {p.branding && (
          <small>
            {p.branding.address} {p.branding.email}
          </small>
        )}
      </header>
      <h3>Supplier payment voucher</h3>
      <Facts items={facts} />
      <LedgerTable headers={["Invoice", "Allocation"]} rows={rows} />
      <footer>
        {p.branding
          ? [p.branding.signatory, p.branding.note].join(" ")
          : "Authorized signatory __________________"}
      </footer>
    </article>
  );
  async function pdf() {
    try {
      readBook("export");
      const [{ jsPDF }, { autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const doc = new jsPDF();
      if (p.branding?.logo) doc.addImage(p.branding.logo, 14, 8, 12, 12);
      doc.text(
        (p.branding || receiptSettings).school,
        p.branding?.logo ? 30 : 14,
        18,
      );
      if (p.branding) {
        doc.setFontSize(8);
        doc.text(
          [p.branding.address, p.branding.email].filter(Boolean).join(" · "),
          14,
          24,
        );
        doc.setFontSize(14);
      }
      doc.text("Supplier payment voucher", 14, 30);
      autoTable(doc, {
        startY: 38,
        margin: {
          left: p.branding?.margin ?? 14,
          right: p.branding?.margin ?? 14,
        },
        body: [
          ...facts,
          ...rows,
          ...(p.branding ? [] : [["Authorized signatory", "________________"]]),
        ].map((r) => r.map((s) => s.replaceAll("₹", "INR "))),
      });
      pdfFooter(doc, p.branding);
      doc.save(p.id + ".pdf");
    } catch (e) {
      toast.error(message(e));
    }
  }
  return (
    <Frame
      title="Vendor Payment Voucher"
      close={close}
      footer={
        <>
          <Button onClick={() => open("correction", p.id)}>
            Request Correction
          </Button>
          <Button
            onClick={() =>
              printSchoolDocument(p.id, "A4", "Supplier payment voucher", paper)
            }
          >
            Print
          </Button>
          <Button variant="default" onClick={pdf}>
            Download PDF
          </Button>
        </>
      }
    >
      {paper}
      {p.settlement === "Pending Clearance" && (
        <p className="exp-note">
          Bank-confirmed cheque clearance is unavailable in this demo.
          Allocations remain reserved.
        </p>
      )}
      {p.bill && (
        <Button onClick={() => setFile(p.bill)}>View payment evidence</Button>
      )}
      {file && <BillPreview bill={file} close={() => setFile(undefined)} />}
    </Frame>
  );
}
export function Details({
  b,
  invoice,
  vendor,
  initial,
  open,
  close,
}: {
  b: Book;
  invoice?: InvoiceRow;
  vendor: Vendor;
  initial?: string;
  open: Open;
  close: () => void;
}) {
  const [tab, select] = useState(initial || "Overview"),
    [bill, file] = useState<Bill>(),
    [from, start] = useState(""),
    [to, end] = useState(today()),
    v = vendor,
    i = invoice,
    rows = b.invoices
      .filter((i) => i.vendor === v.id)
      .map((i) => invoiceRow(b, i, today())),
    payments = i ? i.payments : b.payments.filter((p) => p.vendor === v.id),
    total = (k: "total" | "balance" | "paid", over = false) =>
      rows
        .filter(
          (r) => r.state === "Posted" && (!over || r.bucket === "Overdue"),
        )
        .reduce((n, r) => n + r[k], 0);
  return (
    <Frame
      drawer
      title={i ? i.name : v.name}
      close={close}
      footer={
        i ? (
          <>
            {i.state === "Posted" && i.paid > 0 && (
              <CorrectionRequest
                kind="Vendor refund"
                source={{
                  ref: i.id,
                  type: "Vendor invoice",
                  amount: i.total,
                  account: "Original payment account",
                  date: i.date,
                  status: i.payStatus,
                  eligible: i.paid,
                  year:
                    schoolConfig().academic.find(
                      (y) => y.start <= i.date && i.date <= y.end,
                    )?.id ?? "",
                  subject: v.id,
                }}
              />
            )}
            {i.state === "Draft" && (
              <Button onClick={() => open("editInvoice", i.id)}>
                Edit Draft
              </Button>
            )}
            {i.state === "Posted" && (
              <Button onClick={() => open("correction", i.id)}>
                Request Correction
              </Button>
            )}
            {i.available > 0 && (
              <>
                <Button onClick={() => open("credit", i.id)}>
                  Credit Note
                </Button>
                <Button variant="default" onClick={() => open("payment", i.id)}>
                  Record Payment
                </Button>
              </>
            )}
          </>
        ) : (
          <>
            <Button onClick={() => open("export", v.id)}>
              Export Statement
            </Button>
            {total("balance") > 0 && (
              <Button onClick={() => open("pay", v.id)}>
                Allocate Payment
              </Button>
            )}
            {v.active && (
              <Button
                variant="default"
                onClick={() => open("newInvoice", v.id)}
              >
                Record Invoice
              </Button>
            )}
          </>
        )
      }
    >
      <p>{i ? i.number + " · " + i.id : v.id + " · " + v.category}</p>
      <div className="actions">
        <Badge tone="blue">
          {i ? i.state : v.active ? "Active" : "Inactive"}
        </Badge>
        {i && <Badge>{i.payStatus}</Badge>}
        {i?.bucket && (
          <Badge tone={i.bucket === "Overdue" ? "red" : "amber"}>
            {i.bucket}
          </Badge>
        )}
      </div>
      <div className="vp-metrics">
        {(i
          ? [
              ["Invoice total", i.total],
              ["Paid", i.paid],
              ["Outstanding", i.balance],
            ]
          : [
              ["Lifetime posted", total("total")],
              ["Settled", total("paid")],
              ["Outstanding", total("balance")],
              ["Overdue", total("balance", true)],
            ]
        ).map(([k, n]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{money(Number(n))}</b>
          </div>
        ))}
      </div>
      <div className="tabs">
        {(i
          ? ["Overview", "Payments", "Documents", "Activity"]
          : ["Overview", "Invoices", "Payments", "Ledger"]
        ).map((x) => (
          <button key={x} aria-pressed={tab === x} onClick={() => select(x)}>
            {x}
          </button>
        ))}
      </div>
      {tab === "Overview" &&
        (i ? (
          <>
            <Facts
              items={[
                ["Invoice date", i.date],
                ["Due date", i.due || "No due date"],
                ["Description", i.description],
                ["Category", i.category],
                ["Reference", i.reference || "—"],
                ["Approved credits", money(i.credits)],
                ["Reserved for cheques", money(i.reserved)],
                ["Notes", i.notes || "—"],
              ]}
            />
            {i.items.length > 0 && (
              <LedgerTable
                headers={["Item", "Qty", "Unit", "Discount", "Tax"]}
                rows={i.items.map((l) => [
                  l.description,
                  l.quantity,
                  money(l.unit),
                  money(l.discount),
                  money(l.tax),
                ])}
              />
            )}
          </>
        ) : (
          <>
            <Facts
              items={[
                ["Business address", v.address || "—"],
                ["Contact person", v.contact || "—"],
                ["Phone", v.phone || "—"],
                ["Email", v.email || "—"],
                ["GSTIN", v.gst || "—"],
                ["Terms", v.terms ? v.terms + " days" : "Unspecified"],
                [
                  "Receiving account",
                  v.last4 ? "•••• " + v.last4 : "Unspecified",
                ],
                ["Notes", v.notes || "—"],
              ]}
            />
            <Button onClick={() => open("editVendor", v.id)}>
              Edit Vendor
            </Button>
            <Button onClick={() => open("bank", v.id)}>
              Manage Payment Details
            </Button>
            {expenseSnapshot()
              .rows.filter((e) => e.vendor === v.name)
              .map((e) => (
                <Link
                  className="text-link"
                  href={"/expenditure?ref=" + e.ref}
                  key={e.ref}
                >
                  Direct expense · {e.ref}
                </Link>
              ))}
          </>
        ))}
      {tab === "Payments" &&
        (!payments.length ? (
          <p>No vendor payment history.</p>
        ) : (
          payments.map((p) => (
            <Button key={p.id} onClick={() => open("voucher", p.id)}>
              {p.id} · {p.date} · {p.method} · {money(p.amount)} ·{" "}
              {p.settlement}
            </Button>
          ))
        ))}
      {tab === "Documents" && i && (
        <>
          {i.bill ? (
            <Button onClick={() => file(i.bill)}>View {i.bill.name}</Button>
          ) : (
            <p className="exp-note">Supplier document unavailable.</p>
          )}
          {payments.map((p) => (
            <Button key={p.id} onClick={() => open("voucher", p.id)}>
              Payment voucher · {p.id}
            </Button>
          ))}
          {b.requests
            .filter((r) => r.target === i.id && r.bill)
            .map((r) => (
              <Button key={r.id} onClick={() => file(r.bill)}>
                View {r.kind} evidence
              </Button>
            ))}
        </>
      )}
      {tab === "Activity" &&
        i &&
        b.events
          .filter(
            (a) => a.target === i.id || payments.some((p) => p.id === a.target),
          )
          .map((a, n) => (
            <p key={n}>
              {a.date} · {a.label} · {a.operator}
            </p>
          ))}
      {tab === "Invoices" &&
        (!rows.length ? (
          <p>No invoices recorded.</p>
        ) : (
          rows.map((r) => (
            <button
              className="exp-file"
              key={r.id}
              onClick={() => open("invoice", r.id)}
            >
              <FileText />
              {r.number} · {r.due || "No due date"}
              <b>
                {money(r.paid)} paid · {money(r.balance)} due
              </b>
            </button>
          ))
        ))}
      {tab === "Ledger" && (
        <>
          <Period from={from} to={to} start={start} end={end} />
          <LedgerTable
            headers={statementHeaders}
            rows={statement(b, v.id, from, to).map((r) =>
              r.map((v, i) =>
                i >= 3 && typeof v === "number"
                  ? money(Math.round(v * 100))
                  : v,
              ),
            )}
          />
        </>
      )}
      {i &&
        b.requests
          .filter((r) => r.target === i.id)
          .map((r) => (
            <Link
              key={r.id}
              className="text-link"
              href="/dashboard?review=approvals"
            >
              {r.kind} · {r.status} · {r.id}
            </Link>
          ))}
      {bill && <BillPreview bill={bill} close={() => file(undefined)} />}
    </Frame>
  );
}
