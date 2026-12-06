import test from "node:test";
import assert from "node:assert/strict";
import { records } from "../src/services/workspace";
import { years, balance } from "../src/lib/finance";
import {
  filtersBlank,
  register,
  exportRows,
  type ReceiptQuery,
} from "../src/services/receipts";
import {
  findPayment,
  prepareOne,
  retryPdf,
  getPdf,
  receiptDetail,
  requestDelivery,
  deliveryVersion,
  unavailable,
} from "../src/services/receipt-documents";
const year = years[0],
  q: ReceiptQuery = {
    year,
    f: filtersBlank,
    tab: "All Receipts",
    page: 0,
    size: 8,
    order: "",
    desc: true,
  };
test("Register identity, period filters, correction classification, summary scope and year isolation", () => {
  const all = exportRows(q, "all", []),
    ids = new Set(all.map((r) => r.ref));
  assert.equal(ids.size, records(year).flatMap((s) => s.payments).length);
  const t = register({
    ...q,
    f: {
      ...filtersBlank,
      search: "GW-RC-2026-4200",
      from: "2026-10-01",
      through: "2026-10-31",
      method: "UPI",
      grade: "VIII",
      section: "A",
    },
  });
  assert.equal(t.count, 1);
  assert.equal(t.rows[0].ref, "RC-2026-4200");
  assert.equal(register({ ...q, tab: "Reversed / Refunded" }).count, 3);
  assert.deepEqual(t.stats, register(q).stats);
  assert.equal(
    t.stats.failed,
    all.filter((r) => r.delivery === "Failed").length,
  );
  assert.equal(exportRows(q, "selected", [t.rows[0].ref]).length, 1);
  assert.throws(() => findPayment(years[1], "RC-2026-4200"), /unavailable/);
  assert.throws(
    () => receiptDetail(year, "RC-2026-4200", "GW001235"),
    /unavailable/,
  );
});
test("Failed PDF retry coalesces jobs and produces stable original bytes under the existing receipt number", async () => {
  const ref = "RC-2026-4225",
    { student: s } = findPayment(year, ref),
    before = balance(s),
    count = s.payments.length;
  assert.equal(receiptDetail(year, ref).pdf, "Failed");
  await assert.rejects(getPdf(year, ref), /not ready/);
  await Promise.all([retryPdf(year, ref), retryPdf(year, ref)]);
  const first = await getPdf(year, ref);
  assert.equal(await first.slice(0, 5).text(), "%PDF-");
  assert.equal(first, await getPdf(year, ref));
  assert.equal(receiptDetail(year, ref).pdf, "Ready");
  assert.equal(balance(s), before);
  assert.equal(s.payments.length, count);
  await assert.rejects(retryPdf(year, ref), /Only a failed/);
});
test("Reversed payment retains an original PDF and has a separate marked current copy", async () => {
  const ref = "RC-2026-H44";
  await prepareOne(year, ref);
  const d = receiptDetail(year, ref);
  assert.equal(d.r.currentStatus, "Reversed");
  assert.equal(d.original.currentStatus, undefined);
  assert.equal(d.r.amount, d.original.amount);
  assert.equal(d.corrections[0].amount, d.original.amount);
  const bytes = await getPdf(year, ref, "original");
  assert.equal(bytes, await getPdf(year, ref, "original"));
  assert.notDeepEqual(
    await bytes.arrayBuffer(),
    await (await getPdf(year, ref)).arrayBuffer(),
  );
  assert.match(unavailable(d), /correction/);
});
test("WhatsApp retries require confirmation, consent, ready PDF and unchanged recipient; acceptance is only queued", async () => {
  const ref = "RC-2026-4200";
  await prepareOne(year, ref);
  const version = deliveryVersion(year, ref),
    before = receiptDetail(year, ref);
  assert.equal(before.delivery, "Failed");
  assert.equal(before.events.length, 2);
  assert.match(before.masked, /••••/);
  assert.throws(
    () => requestDelivery(year, ref, 1, true, "outdated"),
    /changed/,
  );
  assert.throws(() => requestDelivery(year, ref, 1, false, version), /changed/);
  requestDelivery(year, ref, 1, true, version);
  const after = receiptDetail(year, ref);
  assert.equal(after.delivery, "Queued");
  assert.equal(after.events.length, 3);
  assert.equal(after.events.at(-1)?.attempt, 2);
  assert.throws(
    () => requestDelivery(year, ref, 2, true, version),
    /already queued/,
  );
  assert.ok(
    unavailable(receiptDetail(year, "RC-2026-4202")).includes("consent"),
  );
  assert.equal(after.r.amount, before.r.amount);
  assert.ok(
    !JSON.stringify(after.events).includes(
      findPayment(year, ref).student.whatsapp,
    ),
  );
});
