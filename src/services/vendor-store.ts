import { queue } from "@/features/management/store";
import { appendStaffAudit as appendAudit } from "./audit-store";
import { approvalLabel } from "@/features/audit/model";
import type { Book, Vendor, Invoice } from "@/features/payables/model";
export const blankProfile = {
  name: "",
  category: "",
  address: "",
  contact: "",
  phone: "",
  email: "",
  terms: "30",
  gst: "",
  notes: "",
};
const vendors: Vendor[] = [
  "Lotus Stationery",
  "Campus Facilities",
  "Greenline Motors",
  "Meridian Books",
  "Brightlink Systems",
  "South City Utilities",
].map((name, i) => ({
  ...blankProfile,
  id: "VEN-00" + (i + 1),
  name,
  category: [
    "Office & Stationery",
    "Maintenance & Repairs",
    "Transport",
    "Educational Supplies",
    "IT & Software",
    "Utilities",
  ][i],
  terms: ["30", "15", "30", "60", "", "0"][i],
  active: i !== 5,
  version: 1,
}));
const invoices: Invoice[] = Array.from({ length: 10 }, (_, i) => ({
  id: "SI-" + (1001 + i),
  vendor: vendors[i % 6].id,
  name: vendors[i % 6].name,
  category: vendors[i % 6].category,
  number: ["LS", "CF", "GM", "MB", "BS", "SC"][i % 6] + "-" + (710 + i),
  description: [
    "Classroom stationery",
    "Electrical maintenance",
    "Fleet servicing",
    "Library books",
    "Annual software support",
    "Water service",
  ][i % 6],
  date: "2026-10-0" + (1 + (i % 8)),
  due: [
    "2026-10-20",
    "2026-11-04",
    "2026-11-15",
    "2026-10-31",
    "",
    "2026-10-25",
  ][i % 6],
  posted: i === 9 ? "" : "2026-10-12",
  total: [32500, 48500, 29750, 35400, 19000, 12400][i % 6] * 100,
  items: [],
  notes: "",
  reference: "",
  state: i === 9 ? "Draft" : "Posted",
  version: 1,
  requiresBill: i % 6 === 1,
}));
let book: Book = {
  vendors,
  invoices,
  payments: [
    {
      id: "VP-1001",
      name: vendors[0].name,
      vendor: vendors[0].id,
      amount: 1250000,
      date: "2026-10-19",
      method: "Bank Transfer",
      account: "federal",
      reference: "DEMO-VP-1019",
      chequeDate: "",
      notes: "",
      allocations: [{ invoice: invoices[0].id, amount: 1250000, version: 1 }],
      operator: "Opening register",
      settlement: "Settled",
      settled: "2026-10-19",
      opening: true,
    },
  ],
  requests: [],
  events: invoices.map((i) => ({
    date: i.posted || i.date,
    target: i.id,
    vendor: i.vendor,
    label: i.state === "Draft" ? "Opening draft" : "Opening invoice",
    operator: "Opening register",
  })),
};
const listeners = new Set<() => void>();
export const vendorSnapshot = () => book;
export function subscribeVendors(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function publish(b: Book) {
  const prior = book;
  const count = book.events.length;
  book = b;
  for (const r of b.requests)
    if (r.status === "Pending" && !prior.requests.some((x) => x.id === r.id))
      queue(
        "Financial approval request",
        r.id,
        "Independent review requested",
        r.kind + " · " + r.id,
      );
  for (const a of b.events.slice(count)) {
    const inv = b.invoices.find((x) => x.id === a.target),
      payment = b.payments.find((x) => x.id === a.target),
      request = b.requests.find(
        (x) =>
          x.id === a.target ||
          (x.target === a.target && !prior.requests.some((y) => y.id === x.id)),
      ),
      old = prior.invoices.find((x) => x.id === a.target);
    appendAudit({
      type: "VENDOR_ACTIVITY",
      module: "vendors",
      entity: inv
        ? "Supplier invoice"
        : payment
          ? "Supplier payment"
          : "Supplier record",
      ref: a.target,
      category: approvalLabel(a.label) ? "Approvals" : "Financial",
      title: a.label,
      actor: a.operator,
      financialDate: a.date,
      approval: request?.id,
      correlation: "vendor-record/" + a.target,
      amount: payment?.amount ?? inv?.total,
      relatedRef: inv?.number,
      reason: request?.reason,
      changes: inv
        ? [
            {
              field: "Invoice status",
              before: old?.state ?? null,
              after: inv.state,
            },
          ]
        : [],
      href:
        "/vendors?" +
        (inv
          ? "invoice=" + inv.id
          : payment
            ? "payment=" + payment.id
            : "vendor=" + a.vendor),
    });
  }
  listeners.forEach((fn) => fn());
}
export const vendorOutflow = (id: string) =>
  book.payments
    .filter((p) => !p.opening && p.settlement === "Settled" && p.account === id)
    .reduce((s, p) => s + p.amount, 0);
