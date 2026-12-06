import assert from "node:assert/strict";
import test from "node:test";
import {
  messageRegister,
  getMessage,
  messagingHealth,
  blank,
  type MessageQuery,
} from "../src/services/whatsapp-logs";
import {
  deliveryVersion,
  findPayment,
  prepareOne,
  requestDelivery,
  receiptDetail,
} from "../src/services/receipt-documents";
import { records, updateStudentRecords } from "../src/services/workspace";
import { latest, eventGroups, demoTime } from "../src/lib/messaging";
import { balance, years, type DeliveryEvent } from "../src/lib/finance";
const year = years[0],
  q: MessageQuery = {
    year,
    f: blank,
    period: "This Month",
    tab: "All Messages",
    page: 0,
    size: 500,
    order: "at",
    descending: true,
  };
test("Original request dates, status groups, pagination and masked lookup reconcile with receipt events", () => {
  const r = messageRegister(q);
  assert.ok(r.count > 8);
  assert.equal(r.count, r.stats["All Messages"]);
  assert.equal(
    r.stats.Delivered,
    r.rows.filter((m) => ["Delivered", "Read"].includes(m.status)).length,
  );
  assert.equal(
    r.stats["In Progress"],
    r.rows.filter((m) =>
      ["Sent", "Processing", "Queued", "Waiting for Document"].includes(
        m.status,
      ),
    ).length,
  );
  assert.equal(new Set(r.rows.map((m) => m.id)).size, r.count);
  const first = r.rows[0],
    s = findPayment(year, first.ref).student;
  for (const search of [
    s.name,
    s.admission,
    s.whatsapp,
    "+91 " + s.whatsapp,
    s.whatsapp.slice(-4),
    first.ref,
    first.id,
  ]) {
    assert.ok(
      messageRegister({
        ...q,
        f: {
          ...blank,
          search,
          grade: first.grade,
          section: first.section,
          status: first.status,
        },
      }).rows.some((m) => m.id === first.id),
    );
  }
  assert.ok(!JSON.stringify(first).includes(s.whatsapp));
  assert.ok(
    messageRegister({ ...q, period: "Previous Month" }).rows.every((m) =>
      m.day.startsWith("2026-09"),
    ),
  );
  assert.equal(
    messageRegister({ ...q, size: 8, page: 1 }).rows[0].id,
    r.rows[8].id,
  );
  assert.equal(
    messageRegister({
      ...q,
      f: { ...blank, ref: first.ref, student: "outside-school" },
    }).count,
    0,
  );
  assert.throws(
    () => getMessage(years[1], first.id, s.id, first.ref),
    /unavailable/,
  );
});
test("Retry preserves original content, target and payment, coalesces duplicate confirmation and changes the latest receipt state", async () => {
  const ref = "RC-2026-4200";
  await prepareOne(year, ref);
  const s = findPayment(year, ref).student,
    d = receiptDetail(year, ref),
    id = d.events[0].messageId!,
    row = getMessage(year, id, s.id, ref),
    before = messageRegister(q),
    balanceBefore = balance(s),
    version = deliveryVersion(year, ref);
  assert.equal(row.retryReason, "");
  requestDelivery(year, ref, 1, true, version, "retry", id);
  assert.throws(
    () => requestDelivery(year, ref, 1, true, version, "retry", id),
    /already queued/,
  );
  const after = getMessage(year, id, s.id, ref);
  assert.deepEqual(
    after.timeline.map((e) => e.status),
    ["Queued", "Failed", "Queued"],
  );
  assert.equal(after.attempts, 2);
  assert.equal(after.mode, "Retry");
  assert.equal(after.body, row.body);
  assert.equal(after.at, row.at);
  assert.equal(messageRegister(q).count, before.count);
  assert.equal(messageRegister(q).stats.Failed, before.stats.Failed - 1);
  assert.equal(receiptDetail(year, ref).delivery, after.status);
  assert.equal(balance(findPayment(year, ref).student), balanceBefore);
  assert.equal(
    findPayment(year, ref).student.payments.length,
    s.payments.length,
  );
});
test("A confirmed resend has its own logical identity and preserves the earlier successful notification", async () => {
  const m = messageRegister({ ...q, tab: "Delivered" }).rows[0];
  await prepareOne(year, m.ref);
  const before = receiptDetail(year, m.ref);
  requestDelivery(
    year,
    m.ref,
    1,
    true,
    deliveryVersion(year, m.ref),
    "resend",
    m.id,
  );
  const after = messageRegister({ ...q, f: { ...blank, ref: m.ref } });
  assert.equal(after.count, 2);
  assert.equal(after.rows.find((v) => v.id === m.id)?.status, m.status);
  const copy = after.rows.find((v) => v.id !== m.id)!;
  assert.equal(copy.status, "Queued");
  assert.equal(copy.mode, "Manual Resend");
  assert.equal(copy.attempts, 1);
  assert.deepEqual(receiptDetail(year, m.ref).original, before.original);
});
test("Permanent failures require verified contact correction and a new authorization", async () => {
  const m = messageRegister({
    ...q,
    tab: "Failed",
    f: { ...blank, category: "Recipient verification" },
  }).rows[0];
  assert.ok(m);
  await prepareOne(year, m.ref);
  const s = findPayment(year, m.ref).student,
    old = deliveryVersion(year, m.ref);
  assert.throws(
    () => requestDelivery(year, m.ref, 1, true, old, "retry", m.id),
    /Review/,
  );
  assert.throws(
    () => requestDelivery(year, m.ref, 1, true, old, "resend", m.id),
    /correct/,
  );
  updateStudentRecords(
    year,
    records(year).map((r) =>
      r.id === s.id
        ? { ...r, whatsapp: "9876512345", guardian: "Updated guardian" }
        : r,
    ),
  );
  assert.throws(
    () => requestDelivery(year, m.ref, 1, true, old, "resend", m.id),
    /changed/,
  );
  requestDelivery(
    year,
    m.ref,
    1,
    true,
    deliveryVersion(year, m.ref),
    "resend",
    m.id,
  );
  const history = messageRegister({ ...q, f: { ...blank, ref: m.ref } });
  assert.equal(history.rows.length, 2);
  assert.equal(history.rows.find((r) => r.id === m.id)?.guardian, m.guardian);
  assert.equal(history.rows.find((r) => r.id !== m.id)?.recipient, "•••• 2345");
});
test("Replayed and out-of-order events retain confirmed delivery, and health reflects the local adapter", async () => {
  const event = (
    status: DeliveryEvent["status"],
    eventId: string,
    attempt = 1,
  ): DeliveryEvent => ({
    status,
    eventId,
    attempt,
    messageId: "test",
    at: "2026-10-20T10:00:00Z",
    recipient: "•••• 0000",
  });
  const read = event("Read", "4"),
    events = [
      read,
      event("Delivered", "3"),
      event("Sent", "2"),
      read,
      event("Queued", "1"),
      event("Failed", "5", 2),
    ];
  const deduped = eventGroups(events, "receipt").get("test")!;
  assert.equal(deduped.length, 5);
  assert.equal(latest(deduped)?.status, "Read");
  assert.equal((await messagingHealth()).status, "Configuration Required");
});

test("Retry policy checks uncertain submission, backoff, attempt limits, consent and current recipient", async () => {
  const m = messageRegister({
    ...q,
    tab: "Failed",
    period: "Previous Month",
    f: { ...blank, category: "Service unavailable" },
  }).rows[0];
  assert.ok(m);
  await prepareOne(year, m.ref);
  const originals = records(year),
    { student, payment } = findPayment(year, m.ref);
  const originalEvents = payment.deliveryHistory!,
    end = originalEvents.at(-1)!;
  function state(
    overrides: Partial<DeliveryEvent> = {},
    consent = true,
    phone = student.whatsapp,
  ) {
    updateStudentRecords(
      year,
      originals.map((s) =>
        s.id !== student.id
          ? s
          : {
              ...s,
              receiptConsent: consent,
              whatsapp: phone,
              payments: s.payments.map((p) =>
                p.ref !== m.ref
                  ? p
                  : {
                      ...p,
                      deliveryHistory: [
                        ...originalEvents.slice(0, -1),
                        { ...end, ...overrides },
                      ],
                    },
              ),
            },
      ),
    );
    return getMessage(year, m.id, student.id, m.ref);
  }
  try {
    assert.match(state({ at: demoTime(year) }).retryReason, /minute/);
    assert.match(state({ attempt: 3 }).retryReason, /limit/);
    assert.match(
      state({ status: "Sent" }).resendReason,
      /awaiting confirmation/,
    );
    assert.match(state({}, false).retryReason, /consent/);
    assert.match(
      state({}, true, "9876598765").retryReason,
      /recipient changed/i,
    );
  } finally {
    updateStudentRecords(year, originals);
  }
});
