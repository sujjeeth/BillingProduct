import { latest, lastNotification } from "@/lib/messaging";
import { receiptFor } from "@/features/collections/model";
import { financialDay } from "./collections";
import { records, schoolId } from "./workspace";
import { pdfState, prepareArchive } from "./receipt-documents";
import { type Year } from "@/lib/finance";
export const receiptTabs = [
  "All Receipts",
  "Valid Receipts",
  "Reversed / Refunded",
  "PDF Pending",
] as const;
export const filtersBlank = {
  search: "",
  from: "",
  through: "",
  grade: "",
  method: "",
  section: "",
  financial: "",
  pdf: "",
  delivery: "",
  student: "",
};
export type ReceiptFilters = typeof filtersBlank;
export interface ReceiptQuery {
  year: Year;
  f: ReceiptFilters;
  tab: (typeof receiptTabs)[number];
  page: number;
  size: number;
  order: string;
  desc: boolean;
}
export const receiptKey = (year: Year) => [schoolId, "receipts", year] as const;
export function receiptRows(year: Year) {
  return records(year)
    .flatMap((s) =>
      s.payments.map((p) => {
        const r = receiptFor(s, p);
        return {
          ref: r.ref,
          studentId: s.id,
          name: r.name,
          admission: r.admission,
          date: r.date,
          grade: r.grade,
          section: r.section,
          amount: r.amount,
          method: r.method,
          reference: r.reference,
          financial:
            r.currentStatus ??
            (r.status === "Settled" ? "Valid" : "Pending Clearance"),
          pdf: pdfState(year, p),
          delivery:
            latest(lastNotification(p.deliveryHistory ?? [], p.ref)?.[1] ?? [])
              ?.status ??
            (p.posting?.delivery === "Queued" ? "Queued" : "Not Sent"),
        };
      }),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.ref.localeCompare(a.ref, "en", { numeric: true }),
    );
}
export type ReceiptRow = ReturnType<typeof receiptRows>[number];
const isPending = (r: ReceiptRow) =>
  r.pdf === "Pending" || r.pdf === "Generating";
function inTab(r: ReceiptRow, t: ReceiptQuery["tab"]) {
  return (
    t === "All Receipts" ||
    (t === "Valid Receipts"
      ? r.financial === "Valid"
      : t === "PDF Pending"
        ? isPending(r)
        : ["Partially Refunded", "Refunded", "Reversed"].includes(r.financial))
  );
}
export function register(q: ReceiptQuery) {
  const all = receiptRows(q.year),
    date = financialDay(q.year).date,
    f = q.f,
    term = f.search.trim().toLowerCase();
  const stats = {
    today: all.filter(
      (r) => r.date === date && r.financial !== "Pending Clearance",
    ).length,
    month: all.filter(
      (r) =>
        r.date.startsWith(date.slice(0, 7)) &&
        r.financial !== "Pending Clearance",
    ).length,
    pending: all.filter(isPending).length,
    failed: all.filter((r) => r.delivery === "Failed").length,
  };
  const filtered = all.filter(
    (r) =>
      (!f.student || r.studentId === f.student) &&
      (!f.from || r.date >= f.from) &&
      (!f.through || r.date <= f.through) &&
      (!f.grade || r.grade === f.grade) &&
      (!f.method || r.method === f.method) &&
      (!f.section || r.section === f.section) &&
      (!f.financial ||
        (f.financial === "Issued receipt"
          ? r.financial !== "Pending Clearance"
          : r.financial === f.financial)) &&
      (!f.pdf || r.pdf === f.pdf) &&
      (!f.delivery || r.delivery === f.delivery) &&
      [r.ref, r.name, r.admission, r.reference].some((v) =>
        v.toLowerCase().includes(term),
      ),
  );
  const counts = Object.fromEntries(
    receiptTabs.map((t) => [t, filtered.filter((r) => inTab(r, t)).length]),
  );
  const matching = filtered.filter((r) => inTab(r, q.tab));
  if (q.order)
    matching.sort((a, b) => {
      const x = a[q.order as keyof ReceiptRow],
        y = b[q.order as keyof ReceiptRow];
      const value =
        typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y), "en", { numeric: true });
      return q.desc ? -value : value;
    });
  const page = Math.max(
    0,
    Math.min(q.page, Math.ceil(matching.length / q.size) - 1),
  );
  return {
    stats,
    counts,
    total: all.length,
    count: matching.length,
    page,
    rows: matching.slice(page * q.size, (page + 1) * q.size),
  };
}
export async function loadReceipts(q: ReceiptQuery) {
  await prepareArchive(q.year);
  return register(q);
}
export function exportRows(
  q: ReceiptQuery,
  scope: "filtered" | "selected" | "all",
  selected: string[],
) {
  if (scope === "filtered")
    return register({ ...q, page: 0, size: Number.MAX_SAFE_INTEGER }).rows;
  const ids = new Set(selected);
  return receiptRows(q.year).filter((r) => scope === "all" || ids.has(r.ref));
}
