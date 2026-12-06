import { schoolConfig } from "@/config/settings";
import { notificationAudit } from "./audit-adapters";
import { appendAudit } from "./audit-store";
import {
  captureMessage,
  contactKey,
  demoTime,
  eventGroups,
  lastNotification,
  latest,
  progress,
  type DeliveryIntent,
} from "@/lib/messaging";
import { ApiError } from "@/lib/api";
import { receiptSettings } from "@/config/receipts";
import {
  canDeliver,
  receiptFor,
  type Receipt,
} from "@/features/collections/model";
import { renderReceiptPdf } from "@/features/receipts/document";
import { records, schoolId, updateStudentRecords } from "./workspace";
import {
  type Student,
  type Payment,
  type DeliveryEvent,
  type Year,
} from "@/lib/finance";

export type PdfState = "Pending" | "Generating" | "Ready" | "Failed";
interface DocumentJob {
  state: PdfState;
  bytes?: Blob;
  task?: Promise<void>;
  failure?: string;
  scheduled?: boolean;
}
const documents = new Map<string, DocumentJob>();
const listeners = new Set<() => void>();
let revision = 0;
export const changes = () => revision;
export function subscribeReceipts(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function notify() {
  revision++;
  listeners.forEach((fn) => fn());
}
export function findPayment(year: Year, ref: string, studentId?: string) {
  for (const student of records(year)) {
    if (studentId && student.id !== studentId) continue;
    const payment = student.payments.find((p) => p.ref === ref);
    if (payment) return { student, payment };
  }
  throw new ApiError(
    404,
    "Receipt unavailable in this school and academic year.",
  );
}
function stateFor(year: Year, p: Payment) {
  const key = [schoolId, year, p.ref].join("/");
  let job = documents.get(key);
  if (!job) {
    job = {
      state: p.documentSeed === "Failed" ? "Failed" : "Pending",
      ...(p.documentSeed === "Failed"
        ? { failure: "The document renderer stopped before saving the PDF." }
        : {}),
    };
    documents.set(key, job);
  }
  return job;
}
export function pdfState(year: Year, p: Payment) {
  return stateFor(year, p).state;
}
function original(s: Student, p: Payment): Receipt {
  const copy = { ...receiptFor(s, p) };
  delete copy.currentStatus;
  return copy;
}
async function generate(s: Student, p: Payment, announce: boolean) {
  const job = stateFor(s.year, p);
  if (job.task) return job.task;
  if (job.state === "Ready") return;
  job.state = "Generating";
  job.failure = undefined;
  job.task = (async () => {
    try {
      const bytes = await renderReceiptPdf(original(s, p));
      if (!bytes.size) throw Error();
      job.bytes = bytes;
      job.state = "Ready";
      appendAudit(
        {
          module: "receipts",
          type: "RECEIPT_GENERATED",
          category: "Financial",
          entity: "Receipt",
          ref: p.ref,
          financialDate: p.date,
          actor: "Document service",
          actorType: "System",
          correlation: "receipt/" + s.year + "/" + p.ref,
          href: "/receipts?ref=" + p.ref + "&student=" + s.id,
        },
        "pdf/" + s.year + "/" + p.ref,
      );
      if (p.deliveryHistory?.some((e) => e.status === "Waiting for Document"))
        releaseWaitingDocument(s.year, p.ref);
    } catch {
      job.state = "Failed";
      job.failure =
        "The PDF could not be generated. The original payment is recorded.";
    } finally {
      job.task = undefined;
      if (announce) notify();
    }
  })();
  if (announce) notify();
  return job.task;
}
export async function prepareDocument(s: Student, p: Payment, announce = true) {
  const job = stateFor(s.year, p);
  if (job.state === "Failed" || job.state === "Ready") return;
  if (p.documentSeed === "Pending" && job.state === "Pending") {
    if (!job.scheduled) {
      job.scheduled = true;
      setTimeout(() => {
        void generate(s, p, true);
      }, 12000);
    }
    return;
  }
  await generate(s, p, announce);
}
export async function prepareOne(year: Year, ref: string) {
  const { student, payment } = findPayment(year, ref);
  await prepareDocument(student, payment);
}
const warming = new Map<Year, Promise<void>>();
export function prepareArchive(year: Year) {
  let task = warming.get(year);
  if (!task) {
    task = (async () => {
      const items = records(year).flatMap((s) =>
        s.payments.map((p) => ({ s, p })),
      );
      for (let i = 0; i < items.length; i += 24) {
        await Promise.all(
          items
            .slice(i, i + 24)
            .map(({ s, p }) => prepareDocument(s, p, false)),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      notify();
    })().catch((e) => {
      warming.delete(year);
      throw e;
    });
    warming.set(year, task);
  }
  return task;
}
export async function retryPdf(year: Year, ref: string) {
  const { student, payment } = findPayment(year, ref),
    job = stateFor(year, payment);
  if (job.state !== "Failed" && job.state !== "Generating")
    throw new ApiError(409, "Only a failed PDF needs a retry.");
  await (job.task ?? generate(student, payment, true));
  if (pdfState(year, payment) !== "Ready")
    throw new ApiError(503, "Generation failed. Please retry.");
}
export function receiptDetail(year: Year, ref: string, studentId?: string) {
  const { student: s, payment: p } = findPayment(year, ref, studentId),
    r = receiptFor(s, p),
    job = stateFor(year, p);
  const events = p.deliveryHistory ?? [];
  return {
    r,
    original: original(s, p),
    pdf: job.state,
    failure: job.failure,
    events,
    delivery:
      latest(lastNotification(events, ref)?.[1] ?? [])?.status ??
      (p.posting?.delivery === "Queued"
        ? ("Queued" as const)
        : ("Not Sent" as const)),
    guardian: s.guardian,
    masked: mask(s.whatsapp),
    consent: canDeliver(s),
    corrections: p.corrections ?? [],
    recordedAt: p.recordedAt,
    notes: p.posting?.notes ?? "",
  };
}
export type ReceiptDetail = ReturnType<typeof receiptDetail>;
export const mask = (phone: string) =>
  phone ? "•••• " + phone.replace(/\D/g, "").slice(-4) : "Unavailable";
const queuedEvent = (
  s: Student,
  at: string,
  attempt: number,
): DeliveryEvent => ({
  at,
  attempt,
  status: "Queued",
  recipient: mask(s.whatsapp),
});
export async function getPdf(
  year: Year,
  ref: string,
  copy: "current" | "original" = "current",
) {
  const { payment: p, student: s } = findPayment(year, ref),
    job = stateFor(year, p);
  if (job.state !== "Ready" || !job.bytes)
    throw new ApiError(409, "Receipt PDF is not ready.");
  const r = receiptFor(s, p);
  if (copy === "current" && r.currentStatus)
    return renderReceiptPdf(r, p.corrections);
  return job.bytes;
}
export function unavailable(
  d: ReceiptDetail,
  intent?: DeliveryIntent,
  target?: string,
) {
  if (d.r.currentStatus)
    return "Financial corrections restrict WhatsApp delivery. Inspect the linked correction.";
  if (d.r.status !== "Settled")
    return "Receipt delivery is unavailable before cheque clearance.";
  if (!d.consent)
    return "An eligible registered number and guardian consent are required.";
  if (d.pdf !== "Ready") return "A ready PDF is required for delivery.";
  const groups = eventGroups(d.events, d.r.ref);
  if (
    progress(d.delivery) ||
    [...groups.values()].some((events) => progress(latest(events)!.status))
  )
    return "A delivery request is already queued or awaiting confirmation.";
  const last = lastNotification(d.events, d.r.ref);
  const action =
    intent ??
    (last && latest(last[1])?.status === "Failed"
      ? "retry"
      : last
        ? "resend"
        : "send");
  if (target && !groups.has(target))
    return "Message history changed. Review the receipt again.";
  if (action === "retry") {
    if (!last || (target && target !== last[0]))
      return "A newer delivery request exists.";
    const e = latest(last[1])!,
      snap = last[1].find((x) => x.snapshot)?.snapshot;
    if (e.status !== "Failed" || e.category !== "Service unavailable")
      return "Review the failure and registered recipient before requesting another copy.";
    if (
      !snap ||
      snap.contact !== contactKey(findPayment(d.r.year, d.r.ref).student)
    )
      return "Registered recipient changed. Review the recipient before authorizing a new copy.";
    if (e.attempt >= receiptSettings.deliveryLimit)
      return "The retry limit has been reached.";
    if (Date.parse(demoTime(d.r.year)) - Date.parse(e.at) < 60000)
      return "Wait at least one minute before retrying delivery.";
  }
  if (action === "resend" && !last)
    return "No previous message exists for this receipt.";
  if (action === "resend" && last) {
    const previous = latest(last[1])!,
      snapshot = last[1].find((e) => e.snapshot)?.snapshot;
    if (
      previous.category === "Recipient verification" &&
      snapshot?.contact === contactKey(findPayment(d.r.year, d.r.ref).student)
    )
      return "Verify and correct the registered recipient in Students before authorizing a new delivery.";
    if (
      previous.status === "Failed" &&
      snapshot?.contact === contactKey(findPayment(d.r.year, d.r.ref).student)
    ) {
      if (previous.category !== "Service unavailable")
        return "Review the failure before authorizing another copy.";
      const unsuccessful = [...groups.values()].filter(
        (group) =>
          group.some((e) => e.snapshot?.contact === snapshot.contact) &&
          latest(group)?.status === "Failed",
      );
      if (
        unsuccessful.reduce(
          (n, group) => n + (latest(group)?.attempt ?? 0),
          0,
        ) >= receiptSettings.deliveryLimit
      )
        return "The delivery attempt limit has been reached.";
      if (Date.parse(demoTime(d.r.year)) - Date.parse(previous.at) < 60000)
        return "Wait at least one minute before requesting another copy.";
    }
  }
  if (action === "send" && last)
    return "A previous request exists. Confirm a resend.";
  return "";
}
export function requestDelivery(
  year: Year,
  ref: string,
  expectedAttempts: number,
  resend: boolean,
  expectedRecipient: string,
  intent?: DeliveryIntent,
  target?: string,
  source = "Receipts",
) {
  if (!schoolConfig().notifications.receipt)
    throw new ApiError(409, "Receipt notifications are disabled in Settings.");
  const d = receiptDetail(year, ref),
    last = lastNotification(d.events, ref),
    action =
      intent ??
      (last && latest(last[1])?.status === "Failed"
        ? "retry"
        : last
          ? "resend"
          : "send"),
    reason = unavailable(d, action, target);
  if (reason) throw new ApiError(409, reason);
  const { student: s, payment: p } = findPayment(year, ref),
    attempts = d.events.filter((e) => e.status === "Queued").length;
  if (
    expectedAttempts !== attempts ||
    expectedRecipient !== deliveryVersion(year, ref) ||
    resend !== Boolean(last)
  )
    throw new ApiError(
      409,
      "Delivery details changed. Review the registered recipient and confirm again.",
    );
  const retry = action === "retry",
    id = retry ? last![0] : "WA-" + crypto.randomUUID().slice(0, 12);
  const event: DeliveryEvent = {
    ...queuedEvent(
      s,
      demoTime(year),
      retry ? latest(last![1])!.attempt + 1 : 1,
    ),
    messageId: id,
    eventId: crypto.randomUUID(),
    requestedBy: "Arun S",
    source,
    ...(retry
      ? {}
      : {
          snapshot: captureMessage(
            { ...s, name: d.r.name },
            p,
            id,
            action === "resend" ? "Manual Resend" : "Manual",
            source,
          ),
        }),
  };
  appendEvent(year, ref, event, d.events);
}
// Mock transport boundary. Validate against the current record at acceptance time.
export async function queueAuthorizedDelivery(
  ...args: Parameters<typeof requestDelivery>
) {
  await new Promise((resolve) => setTimeout(resolve, 100));
  requestDelivery(...args);
}
function appendEvent(
  year: Year,
  ref: string,
  event: DeliveryEvent,
  previous: DeliveryEvent[],
) {
  const { student: s, payment: p } = findPayment(year, ref);
  const updated: Payment = {
    ...p,
    deliveryHistory: [...previous, event],
    ...(p.posting && event.status === "Queued"
      ? { posting: { ...p.posting, delivery: "Queued" as const } }
      : {}),
  };
  updateStudentRecords(
    year,
    records(year).map((x) =>
      x.id !== s.id
        ? x
        : {
            ...x,
            payments: x.payments.map((v) => (v.ref === ref ? updated : v)),
          },
    ),
  );
  notificationAudit(ref, year, p.date, event);
  notify();
}
function releaseWaitingDocument(year: Year, ref: string) {
  const { student: s, payment: p } = findPayment(year, ref),
    events = p.deliveryHistory ?? [],
    group = lastNotification(events, ref);
  if (!group || latest(group[1])?.status !== "Waiting for Document") return;
  const first = group[1][0],
    eligible =
      canDeliver(s) &&
      first.snapshot?.contact === contactKey(s) &&
      !p.corrections?.length;
  appendEvent(
    year,
    ref,
    {
      at: demoTime(year),
      attempt: 1,
      messageId: group[0],
      recipient: first.recipient,
      eventId: crypto.randomUUID(),
      status: eligible ? "Queued" : "Skipped",
      ...(eligible
        ? {}
        : {
            reason:
              "The registered recipient or receipt is no longer eligible.",
          }),
    },
    events,
  );
}
const recipients = new Map<string, { contact: string; version: string }>();
export function deliveryVersion(year: Year, ref: string) {
  const { student: s } = findPayment(year, ref),
    key = schoolId + "/" + year + "/" + s.id,
    contact = JSON.stringify([s.guardian, s.whatsapp, s.receiptConsent]);
  const old = recipients.get(key);
  if (old?.contact === contact) return old.version;
  const version = crypto.randomUUID();
  recipients.set(key, { contact, version });
  return version;
}
