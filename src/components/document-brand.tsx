import Image from "next/image";
import { GraduationCap } from "lucide-react";
import type { Branding } from "@/config/settings";
import type { jsPDF } from "jspdf";
export function DocumentLogo({
  brand,
  size = 30,
}: {
  brand?: Branding;
  size?: number;
}) {
  if (brand?.showLogo === false) return null;
  return brand?.logo ? (
    <Image
      unoptimized
      alt="School logo"
      width={size}
      height={size}
      src={brand.logo}
    />
  ) : (
    <GraduationCap size={size} />
  );
}
export function DocumentFooter({ brand }: { brand?: Branding }) {
  return brand ? (
    <div>
      {[brand.signatory, brand.note].filter(Boolean).map((s, i) => (
        <p key={i}>{s}</p>
      ))}
    </div>
  ) : null;
}
export function pdfFooter(pdf: jsPDF, brand?: Branding) {
  if (!brand) return;
  const pages = pdf.getNumberOfPages(),
    width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setTextColor(60);
    pdf.setFontSize(7);
    const lines = pdf.splitTextToSize(
      [brand.signatory, brand.note].filter(Boolean).join(" · "),
      width - 2 * brand.margin,
    ) as string[];
    pdf.text(
      lines,
      brand.margin,
      height - 4 - Math.max(0, lines.length - 1) * 3,
    );
  }
}
