import {
  obligations,
  settled,
  type Posting,
} from "@/features/collections/model";
export const effectiveSchoolDate = "2026-10-31";
export const years = ["2026–27", "2025–26"] as const;
export type Year = string;
export const classes = [
  "LKG",
  "UKG",
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];
export const annualFees = [
  58, 60, 63, 68, 72, 76, 80, 82, 85, 95, 98, 104, 109, 115,
].map((n) => n * 100_000);
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 ? 2 : 0,
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
export const number = (n: number) => n.toLocaleString("en-IN");
export const displayDate = (date: string) =>
  typeof document !== "undefined" &&
  document.documentElement.dataset.dateFormat === "YYYY-MM-DD"
    ? date
    : typeof document !== "undefined" &&
        document.documentElement.dataset.dateFormat === "DD/MM/YYYY"
      ? date.split("-").reverse().join("/")
      : new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
export const initials = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("");
export type Enrollment = "Active" | "Inactive" | "Transferred";
export interface Payment {
  documentSeed?: "Pending" | "Failed";
  deliveryHistory?: DeliveryEvent[];
  recordedAt?: string;
  importedReceipt?: Posting["receipt"];
  corrections?: PaymentCorrection[];
  posting?: Posting;
  ref: string;
  date: string;
  amount: number;
}
export interface DeliveryEvent {
  status: import("./messaging").DeliveryStatus;
  messageId?: string;
  eventId?: string;
  snapshot?: import("./messaging").MessageSnapshot;
  category?: import("./messaging").FailureCategory;
  requestedBy?: string;
  source?: string;
  at: string;
  attempt: number;
  reason?: string;
  recipient: string;
}
export interface PostedChange {
  ref: string;
  date: string;
  amount: number;
  reason: string;
  requestedBy: string;
  approvedBy: string;
  installment: string;
}
export interface PaymentCorrection extends PostedChange {
  type: "Refund" | "Payment Reversal";
}
export const corrected = (p: Payment) =>
  (p.corrections ?? []).reduce((n, c) => n + c.amount, 0);
export const adjusted = (s: Student) =>
  (s.adjustments ?? []).reduce((n, c) => n + c.amount, 0);
export interface Student {
  id: string;
  admission: string;
  name: string;
  grade: string;
  section: string;
  year: Year;
  joining: string;
  guardian: string;
  phone: string;
  whatsapp: string;
  receiptConsent?: boolean;
  enrollment: Enrollment;
  notes: string;
  assigned: number;
  assignedOn?: string;
  feeVersion?: string;
  feeItems?: { name: string; amount: number; optional: boolean }[];
  feeSchedule?: { name: string; amount: number; due: string }[];
  concession: number;
  concessionRecord?: Omit<PostedChange, "amount" | "installment">;
  adjustments?: PostedChange[];
  due: string;
  payments: Payment[];
  activity: { date: string; label: string }[];
}
export const paid = (s: Student) =>
  s.payments.reduce(
    (sum, p) => sum + (settled(p) ? p.amount - corrected(p) : 0),
    0,
  );
export const net = (s: Student) => s.assigned + adjusted(s) - s.concession;
export const balance = (s: Student) => net(s) - paid(s);
export const overdueAmount = (s: Student, asOf: string) =>
  obligations(s)
    .filter((r) => r.due < asOf)
    .reduce((sum, r) => sum + r.outstanding, 0);
export const status = (s: Student, asOf: string) =>
  !s.assigned
    ? "Fee Setup Pending"
    : !balance(s)
      ? "Fully Paid"
      : overdueAmount(s, asOf) > 0
        ? "Overdue"
        : "Outstanding";
export function feeTotals(students: Student[]) {
  const assigned = students.reduce((sum, s) => sum + net(s), 0),
    collected = students.reduce((sum, s) => sum + paid(s), 0);
  return {
    assigned,
    collected,
    outstanding: assigned - collected,
    rate: assigned ? (collected / assigned) * 100 : 0,
  };
}
export function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  return month + "-" + new Date(y, m, 0).getDate();
}
export function monthLabel(month: string, short = false) {
  return new Date(month + "-15T12:00:00").toLocaleDateString("en-GB", {
    month: short ? "short" : "long",
    year: "numeric",
  });
}
