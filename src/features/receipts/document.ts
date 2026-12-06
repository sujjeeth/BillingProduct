import { receiptSettings as school } from "@/config/receipts";
import { displayDate, money, type PaymentCorrection } from "@/lib/finance";
import type { Receipt } from "@/features/collections/model";
export type Paper = "A5" | "A4";
export const docTitle = (r: Receipt) =>
  r.status === "Settled" ? "Fee receipt" : "Cheque acknowledgement";
export function documentFields(r: Receipt): [string, string][] {
  return [
    ["Document number", r.ref],
    ["Payment date", displayDate(r.date)],
    ["Academic year", r.year],
    ["Student", r.name],
    ["Admission number", r.admission],
    ["Class & section", r.grade + " – " + r.section],
  ];
}
export function paymentFields(r: Receipt): [string, string][] {
  return [
    ["Payment method", r.method],
    ["Receiving account", r.account],
    ...(r.reference
      ? [["Transaction reference", r.reference] as [string, string]]
      : []),
    ...(r.bank ? [["Issuing bank", r.bank] as [string, string]] : []),
    ...(r.chequeDate
      ? [["Cheque date", displayDate(r.chequeDate)] as [string, string]]
      : []),
    ...(r.remaining !== undefined
      ? [["Balance at time of payment", money(r.remaining)] as [string, string]]
      : []),
    ["Received by", r.accountant],
  ];
}
export const documentNote = (r: Receipt) =>
  r.status === "Settled"
    ? (r.branding?.note ?? school.note)
    : "Cheque received subject to clearance. Settlement is pending.";
// Direct PDF output keeps document generation independent of the current page or theme.
export async function renderReceiptPdf(
  r: Receipt,
  corrections: PaymentCorrection[] = [],
): Promise<Blob> {
  const brand = r.branding || school;
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({
    format: brand.paper.toLowerCase(),
    unit: "mm",
    compress: true,
    putOnlyUsedFonts: true,
  });
  const width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight(),
    margin = r.branding?.margin ?? 12;
  let y = 16;
  const normalized = (s: string) =>
    s.replaceAll("₹", "INR ").replaceAll("–", "-").replaceAll("—", "-");
  function line(
    value: string,
    size = 9,
    bold = false,
    x = margin,
    maxWidth = width - margin - x,
  ) {
    const str = normalized(value);
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const rows = pdf.splitTextToSize(str, maxWidth) as string[];
    for (const row of rows) {
      if (y > height - margin) {
        pdf.addPage();
        y = margin;
      }
      if (/[^\x20-\xff]/.test(row) && typeof document !== "undefined") {
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d");
        if (!ctx) throw Error("Unable to render receipt text.");
        const font = (bold ? "bold " : "") + size * 4 + "px Arial, sans-serif";
        ctx.font = font;
        canvas.width = Math.ceil(ctx.measureText(row).width) + 3;
        canvas.height = size * 6;
        ctx.font = font;
        ctx.fillStyle = "#17273d";
        ctx.fillText(row, 0, size * 4);
        const h = (size * 6 * 0.3528) / 4;
        pdf.addImage(
          canvas.toDataURL(),
          "PNG",
          x,
          y - size * 0.3528,
          Math.min(maxWidth, (canvas.width * h) / canvas.height),
          h,
        );
      } else pdf.text(row, x, y);
      y += size * 0.42 + 1;
    }
  }
  pdf.setTextColor(22, 43, 68);
  pdf.setDrawColor(32, 75, 129);
  pdf.setLineWidth(0.6);
  if (r.branding?.logo) {
    pdf.addImage(r.branding.logo, margin, 9, 10, 10);
  } else if (r.branding?.showLogo !== false) {
    pdf.lines(
      [
        [4, -2],
        [4, 2],
        [-4, 2],
        [-4, -2],
      ],
      margin,
      13,
    );
    pdf.lines(
      [
        [0, 2],
        [2, 1],
        [2, -1],
        [0, -2],
      ],
      margin + 2,
      14,
    );
  }
  line(brand.school, 16, true, margin + 12);
  line([brand.address, brand.email].filter(Boolean).join(" · "), 8);
  y += 2;
  pdf.setDrawColor(196, 206, 216);
  pdf.line(margin, y, width - margin, y);
  y += 7;
  line(docTitle(r), 13, true);
  line("Demo document", 8);
  if (r.currentStatus) {
    line("Current copy · " + r.currentStatus, 11, true);
    for (const c of corrections)
      line(
        c.type +
          " · " +
          c.ref +
          " · " +
          displayDate(c.date) +
          " · " +
          money(c.amount),
      );
    line(
      "Net retained    " +
        money(r.amount - corrections.reduce((n, c) => n + c.amount, 0)),
    );
  }
  for (const [k, v] of documentFields(r)) line(k + "    " + v);
  y += 2;
  line("Payment allocation", 10, true);
  for (const l of r.lines) line(l.name + "    " + money(l.amount));
  y += 2;
  line("Original amount    " + money(r.amount), 12, true);
  for (const [k, v] of paymentFields(r)) line(k + "    " + v);
  y += 2;
  if (r.branding?.signatory) line(r.branding.signatory, 8);
  line(documentNote(r), 8);
  line("System-generated school document.", 8);
  pdf.setProperties({
    title: r.ref + " · " + docTitle(r),
    author: brand.school,
  });
  return pdf.output("blob");
}
