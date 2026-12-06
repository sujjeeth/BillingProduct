"use client";
import LocalImage from "next/image";
import { GraduationCap } from "lucide-react";
import { receiptSettings as school } from "@/config/receipts";
import {
  docTitle,
  documentFields,
  paymentFields,
  documentNote,
} from "./document";
import type { Receipt } from "@/features/collections/model";
import { money, displayDate, type PaymentCorrection } from "@/lib/finance";
export const paperStyle = `
.receipt-paper.school-paper{box-sizing:border-box;background:white;color:#192a40;color-scheme:light;font:12px/1.5 Arial,sans-serif;border:1px solid #d9dfe7;border-radius:5px;padding:24px;overflow-wrap:anywhere;text-align:left}
.school-paper *{box-sizing:border-box}.school-paper .paper-brand{display:flex;align-items:center;gap:11px;padding-bottom:12px;border-bottom:2px solid #274e7e}
.school-paper .paper-logo{color:#224b7f;flex:none}.school-paper .paper-brand b{font-size:20px;letter-spacing:-.6px}.school-paper small{display:block;font-size:10px;color:#536172}
.school-paper .paper-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:14px 0}.school-paper h3{font:700 17px/1.2 Arial;margin:0;color:#192a40}
.school-paper .paper-info{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 14px;margin:0 0 16px}.school-paper .paper-info>div{display:block;padding:0}.school-paper dt{font-size:10px;color:#566576}.school-paper dd{margin:0;text-align:left;font-size:12px;font-weight:600}
.school-paper table{border-collapse:collapse;width:100%;margin:10px 0;color:#182a40;font:inherit}.school-paper th,.school-paper td{padding:6px 4px;text-align:left;border-bottom:1px solid #d8dfe5}.school-paper th{background:#f0f4f8;font-size:11px}.school-paper :is(th,td):last-child{text-align:right}
.school-paper .paper-total{display:flex;justify-content:space-between;font-size:13px;background:#eff4f8;padding:8px;margin:0 0 14px}.school-paper footer{border-top:1px solid #d5dee8;padding-top:9px;color:#4a586c;font-size:10px}
.school-paper .paper-correction{padding:8px 10px;background:#fff3dc;color:#694400;border-left:3px solid #9a680c;margin:0 0 12px;font-size:11px}.school-paper .paper-correction strong{display:block}
@media print{.receipt-paper.school-paper{box-shadow:none;border:0;padding:0}.school-paper tr{break-inside:avoid}.school-paper thead{display:table-header-group}}
`;
export function PrintableFeeReceipt({
  r,
  corrections = [],
}: {
  r: Receipt;
  corrections?: PaymentCorrection[];
}) {
  const brand = r.branding || school;
  const fields = (rows: [string, string][]) => (
    <dl className="paper-info">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <article className="receipt-paper school-paper">
      <style>{paperStyle}</style>
      <header className="paper-brand">
        {r.branding?.logo ? (
          <LocalImage
            unoptimized
            alt="School logo"
            width={40}
            height={40}
            src={r.branding.logo}
          />
        ) : (
          r.branding?.showLogo !== false && (
            <GraduationCap size={34} className="paper-logo" aria-hidden />
          )
        )}
        <div>
          <b>{brand.school}</b>
          <small>
            {[brand.address, brand.email].filter(Boolean).join(" · ")}
          </small>
        </div>
      </header>
      <div className="paper-title">
        <h3>{docTitle(r)}</h3>
        <small>Demo document</small>
      </div>
      {r.currentStatus && (
        <div className="paper-correction">
          <strong>Current financial status · {r.currentStatus}</strong>
          {corrections.map((c) => (
            <div key={c.ref}>
              {c.type} · {c.ref} · {displayDate(c.date)} · {money(c.amount)}
            </div>
          ))}
          {corrections.length > 0 && (
            <div>
              Net retained{" "}
              {money(r.amount - corrections.reduce((n, c) => n + c.amount, 0))}
            </div>
          )}
        </div>
      )}
      {fields(documentFields(r))}
      <table>
        <thead>
          <tr>
            <th>Payment allocation</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.name}</td>
              <td>{money(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="paper-total">
        <b>Original amount</b>
        <b>{money(r.amount)}</b>
      </div>
      {fields([...paymentFields(r), ["Status", r.status]])}
      <footer>
        {r.branding?.signatory && <p>{r.branding.signatory}</p>}
        {documentNote(r)}
        <small>System-generated school document.</small>
      </footer>
    </article>
  );
}
