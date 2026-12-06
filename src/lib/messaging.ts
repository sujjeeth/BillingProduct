import type { Student, Payment, DeliveryEvent } from "./finance";
import { money } from "./finance";
import { receiptSettings } from "@/config/receipts";

export const statuses = [
  "Waiting for Document",
  "Queued",
  "Processing",
  "Sent",
  "Delivered",
  "Read",
  "Failed",
  "Skipped",
] as const;
export type DeliveryStatus = (typeof statuses)[number];
export const categories = [
  "Service unavailable",
  "Recipient verification",
  "Consent unavailable",
  "Document unavailable",
  "Template unavailable",
  "Unknown",
] as const;
export type FailureCategory = (typeof categories)[number];
export type RequestMode = "Automatic" | "Manual" | "Manual Resend";
export type DeliveryIntent = "send" | "retry" | "resend";
export const progress = (s: string) =>
  ["Waiting for Document", "Queued", "Processing", "Sent"].includes(s);
export const confirmed = (s: string) => s === "Delivered" || s === "Read";
// Mock equivalent of an opaque, server-owned registered contact version.
const contacts = new Map<string, string>();
const contactNumbers = new Map<string, string>();
export function matchesRecipient(
  token: string | undefined,
  masked: string,
  digits: string,
) {
  if (digits.length < 4) return false;
  if (digits.length === 4) return masked.endsWith(digits);
  const phone = token ? contactNumbers.get(token) : undefined;
  if (!phone) return false;
  return (
    digits === phone ||
    (digits.length === 12 &&
      digits.startsWith("91") &&
      digits.slice(2) === phone) ||
    (phone.length === 12 && phone.startsWith("91") && phone.slice(2) === digits)
  );
}
export function contactKey(s: Pick<Student, "guardian" | "whatsapp">) {
  const value = JSON.stringify([s.guardian, s.whatsapp.replace(/\D/g, "")]);
  let key = contacts.get(value);
  if (!key) {
    key = crypto.randomUUID();
    contacts.set(value, key);
    contactNumbers.set(key, s.whatsapp.replace(/\D/g, ""));
  }
  return key;
}
export function captureMessage(
  s: Student,
  p: Pick<Payment, "ref" | "amount">,
  id: string,
  mode: RequestMode,
  source: string,
) {
  return {
    id,
    mode,
    source,
    operator: mode === "Automatic" ? "School billing system" : "Arun S",
    type: "Fee Receipt",
    school: receiptSettings.school,
    name: s.name,
    admission: s.admission,
    grade: s.grade,
    section: s.section,
    guardian: s.guardian,
    contact: contactKey(s),
    amount: p.amount,
    body: receiptSettings.template(s.name, money(p.amount), p.ref),
    attachment: p.ref + ".pdf",
  };
}
export type MessageSnapshot = ReturnType<typeof captureMessage>;
export function eventGroups(events: DeliveryEvent[], ref: string) {
  const groups = new Map<string, DeliveryEvent[]>();
  for (const e of events) {
    const id = e.messageId ?? "WA-" + ref;
    const group = groups.get(id) ?? [];
    if (
      !group.some((v) =>
        e.eventId
          ? v.eventId === e.eventId
          : v.status === e.status && v.at === e.at && v.attempt === e.attempt,
      )
    )
      group.push(e);
    groups.set(id, group);
  }
  return groups;
}
const rank: Record<DeliveryStatus, number> = {
  "Waiting for Document": 0,
  Queued: 1,
  Processing: 2,
  Sent: 3,
  Skipped: 4,
  Failed: 5,
  Delivered: 6,
  Read: 7,
};
export function latest(events: DeliveryEvent[]) {
  const successful = events.filter((e) => confirmed(e.status));
  if (successful.length)
    return successful.reduce((best, e) =>
      rank[e.status] > rank[best.status] ||
      (e.status === best.status && e.at > best.at)
        ? e
        : best,
    );
  return events.reduce<DeliveryEvent | undefined>(
    (best, e) =>
      !best ||
      e.attempt > best.attempt ||
      (e.attempt === best.attempt &&
        (rank[e.status] > rank[best.status] ||
          (e.status === best.status && e.at > best.at)))
        ? e
        : best,
    undefined,
  );
}
export function lastNotification(events: DeliveryEvent[], ref: string) {
  return [...eventGroups(events, ref).entries()]
    .sort((a, b) => a[1][0].at.localeCompare(b[1][0].at))
    .at(-1);
}
export function schoolTime(at: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date(at));
}
// New demo activity follows the school's open accounting day.
export function demoTime(year: string) {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return new Date(year.slice(0, 4) + "-10-31T" + time + "+05:30").toISOString();
}
export const nextAction: Record<FailureCategory, string> = {
  "Service unavailable": "Retry delivery after the service recovers.",
  "Recipient verification":
    "Review the registered guardian details in Students before authorizing another copy.",
  "Consent unavailable": "Verify the guardian’s messaging consent in Students.",
  "Document unavailable": "Open the receipt and check PDF generation.",
  "Template unavailable":
    "Ask the school administrator to review the receipt template.",
  Unknown:
    "Contact the school administrator to investigate the delivery record.",
};
