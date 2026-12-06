import { type Year } from "@/lib/finance";
import {
  matchesRecipient,
  confirmed,
  eventGroups,
  latest,
  lastNotification,
  progress,
  type FailureCategory,
} from "@/lib/messaging";
import { ApiError } from "@/lib/api";
import { records, schoolId } from "./workspace";
import { financialDay } from "./collections";
import {
  findPayment,
  prepareArchive,
  receiptDetail,
  unavailable,
} from "./receipt-documents";

export const tabs = [
  "All Messages",
  "Delivered",
  "In Progress",
  "Failed",
] as const;
export type MessageTab = (typeof tabs)[number];
export const periods = [
  "Today",
  "Last 7 Days",
  "This Month",
  "Previous Month",
  "Custom Range",
] as const;
export type Period = (typeof periods)[number];
export const blank = {
  search: "",
  grade: "",
  section: "",
  status: "",
  mode: "",
  category: "",
  type: "",
  student: "",
  ref: "",
  from: "",
  through: "",
};
export type Filters = typeof blank;
export type MessageQuery = {
  year: Year;
  period: Period;
  f: Filters;
  tab: MessageTab;
  page: number;
  size: number;
  order: string;
  descending: boolean;
};
export function range(year: Year, period: Period, f: Filters) {
  const today = financialDay(year).date;
  function dayOffset(date: string, n: number) {
    const d = new Date(date + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  const start = today.slice(0, 7) + "-01",
    prev = dayOffset(start, -1);
  switch (period) {
    case "Today":
      return [today, today];
    case "Last 7 Days":
      return [dayOffset(today, -6), today];
    case "Previous Month":
      return [prev.slice(0, 7) + "-01", prev];
    case "Custom Range":
      return [f.from, f.through];
    default:
      return [start, today];
  }
}
function group(status: string): MessageTab {
  if (confirmed(status)) return "Delivered";
  if (progress(status)) return "In Progress";
  return status === "Failed" ? "Failed" : "All Messages";
}
function messages(year: Year, matchPhone = "", studentId = "", ref = "") {
  return records(year)
    .filter((s) => !studentId || studentId === s.id)
    .flatMap((s) =>
      s.payments
        .filter((p) => !ref || p.ref === ref)
        .flatMap((p) => {
          if (!p.deliveryHistory?.length) return [];
          const d = receiptDetail(year, p.ref, s.id);
          const currentId = lastNotification(d.events, p.ref)?.[0];
          return [...eventGroups(d.events, p.ref)].map(([id, history]) => {
            const events = [...history].sort(
                (a, b) => a.attempt - b.attempt || a.at.localeCompare(b.at),
              ),
              first = events[0],
              last = latest(events)!,
              snap = events.find((e) => e.snapshot)?.snapshot;
            const attempts = Math.max(...events.map((e) => e.attempt));
            return {
              id,
              needsAttention: last.status === "Failed" && id === currentId,
              student: s.id,
              ref: p.ref,
              name: snap?.name ?? d.original.name,
              admission: snap?.admission ?? d.original.admission,
              grade: snap?.grade ?? d.original.grade,
              section: snap?.section ?? d.original.section,
              guardian: snap?.guardian ?? "Historical name unavailable",
              recipient: first.recipient,
              currentRecipient: d.masked,
              amount: snap?.amount ?? d.original.amount,
              type: snap?.type ?? "Fee Receipt",
              at: first.at,
              day: new Date(Date.parse(first.at) + 19800000)
                .toISOString()
                .slice(0, 10),
              status: last.status,
              mode: attempts > 1 ? "Retry" : (snap?.mode ?? "Unrecorded"),
              originalMode: snap?.mode ?? "Unrecorded",
              category:
                last.category ?? (last.status === "Failed" ? "Unknown" : ""),
              reason: last.reason,
              attempts,
              lastAttempt: events.find((e) => e.attempt === attempts)!.at,
              source: snap?.source ?? "Unrecorded",
              operator: snap?.operator ?? "Unrecorded",
              body: snap?.body,
              school: snap?.school,
              attachment: snap?.attachment,
              year,
              pdf: d.pdf,
              financial: d.r.currentStatus ?? d.r.status,
              timeline: events.map(
                ({ status, at, attempt, reason, requestedBy, source }) => ({
                  status,
                  at,
                  attempt,
                  reason,
                  requestedBy,
                  source,
                }),
              ),
              retryReason:
                last.status === "Failed"
                  ? unavailable(d, "retry", id)
                  : "Only failed messages can be retried.",
              resendReason: unavailable(d, "resend", id),
              phoneMatch: matchesRecipient(
                snap?.contact,
                first.recipient,
                matchPhone,
              ),
            };
          });
        }),
    );
}
export type Message = ReturnType<typeof messages>[number];
export function getMessage(
  year: Year,
  id: string,
  student: string,
  ref: string,
) {
  const row = messages(year, "", student, ref).find((r) => r.id === id);
  if (!row)
    throw new ApiError(
      404,
      "The message is unavailable in this school and academic year.",
    );
  return row;
}
function counts(rows: Message[]) {
  return {
    "All Messages": rows.length,
    Delivered: rows.filter((r) => confirmed(r.status)).length,
    "In Progress": rows.filter((r) => progress(r.status)).length,
    Failed: rows.filter((r) => r.status === "Failed").length,
  };
}
export function messageRegister(q: MessageQuery) {
  const f = q.f,
    term = f.search.trim().toLowerCase(),
    digits = /^[+\d\s()-]+$/.test(term) ? term.replace(/\D/g, "") : "";
  const [from, through] = range(q.year, q.period, f);
  const scoped = messages(q.year, digits, f.student, f.ref).filter(
    (r) => (!from || r.day >= from) && (!through || r.day <= through),
  );
  const filtered = scoped.filter(
    (r) =>
      (!term ||
        r.phoneMatch ||
        [r.name, r.admission, r.ref, r.id].some((v) =>
          v.toLowerCase().includes(term),
        )) &&
      (!f.grade || r.grade === f.grade) &&
      (!f.section || r.section === f.section) &&
      (!f.status || r.status === f.status) &&
      (!f.mode || r.mode === f.mode) &&
      (!f.category || r.category === f.category) &&
      (!f.type || r.type === f.type),
  );
  const rows = filtered
    .filter((r) => q.tab === "All Messages" || group(r.status) === q.tab)
    .sort((a, b) => {
      const k = (
        ["name", "type", "ref", "at", "status"].includes(q.order)
          ? q.order
          : "at"
      ) as "at" | "name" | "type" | "ref" | "status";
      return (
        (a[k].localeCompare(b[k]) || a.id.localeCompare(b.id)) *
        (q.descending ? -1 : 1)
      );
    });
  const page = Math.min(
    q.page,
    Math.max(0, Math.ceil(rows.length / q.size) - 1),
  );
  const actionableFailures = scoped.filter((r) => r.needsAttention).length;
  return {
    actionableFailures,
    stats: counts(scoped),
    counts: counts(filtered),
    rows: rows.slice(page * q.size, (page + 1) * q.size),
    count: rows.length,
    page,
    from,
    through,
  };
}
export async function listMessages(q: MessageQuery) {
  await prepareArchive(q.year);
  return messageRegister(q);
}
export type MessagingHealth = {
  status:
    "Connected" | "Configuration Required" | "Unavailable" | "Status Unknown";
  provider: string;
  sender: string;
  template: string;
  lastSuccess?: string;
};
export async function messagingHealth(): Promise<MessagingHealth> {
  return {
    status: "Configuration Required",
    provider: "Demo adapter",
    sender: "Greenwood School · demo identity",
    template: "Local fee receipt preview. Provider approval unverified.",
  };
}
export const messageKey = (year: Year) =>
  [schoolId, "whatsapp-logs", year] as const;
export const failureCategory = (m: Message): FailureCategory =>
  (m.category || "Unknown") as FailureCategory;
export function messageReceipt(m: Message) {
  findPayment(m.year, m.ref, m.student);
  return receiptDetail(m.year, m.ref, m.student);
}
