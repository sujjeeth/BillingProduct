import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  paid,
  overdueAmount,
  years,
  type Student,
} from "../src/lib/finance";
import {
  allocate,
  checkEntry,
  financialVersion,
  obligations,
  parseAmount,
  type CollectionRequest,
  type Method,
} from "../src/features/collections/model";
import {
  accountBook,
  financialDay,
  recordPayment,
  similarPayment,
  submissionStatus,
  queueReceipt,
  searchStudents,
} from "../src/services/collections";
import { records, saveStudents } from "../src/services/workspace";
import { activeFor, obligation } from "../src/services/fees";
const year = years[0],
  day = financialDay(year);
async function student() {
  const original = records(year)[0],
    structure = activeFor(year, "VIII")!,
    id = crypto.randomUUID();
  const s: Student = {
    ...original,
    ...obligation(structure, []),
    id,
    admission: id,
    name: "Collection test",
    receiptConsent: true,
    concession: 0,
    payments: [],
    activity: [],
  };
  await saveStudents(year, [s]);
  return s;
}
function request(
  s: Student,
  method: Method,
  amount: number,
): CollectionRequest {
  const rows = obligations(s).filter((r) => r.available);
  return {
    year: s.year,
    date: day.date,
    studentId: s.id,
    version: financialVersion(s),
    key: crypto.randomUUID(),
    selected: rows.map((r) => r.id),
    allocations: allocate(rows, amount),
    entry: {
      method,
      amount: String(amount / 100),
      account: method === "Cash" ? "cash" : "federal",
      reference:
        method === "Cheque"
          ? "654321"
          : method === "Cash"
            ? ""
            : "REF-" + crypto.randomUUID(),
      bank: method === "Cheque" ? "Demo Bank" : "",
      chequeDate: method === "Cheque" ? day.date : "",
      notes: "",
      whatsapp: false,
    },
  };
}
const latest = (s: Student) => records(s.year).find((r) => r.id === s.id)!;
test("Cash settlement is atomic, exact and idempotent under concurrent retry", async () => {
  const s = await student(),
    req = request(s, "Cash", 123456),
    opening = accountBook(records(year))[0].expected;
  req.entry.whatsapp = true;
  const [a, b] = await Promise.all([recordPayment(req), recordPayment(req)]);
  assert.equal(a.ref, b.ref);
  const updated = latest(s),
    p = updated.payments[0];
  assert.equal(updated.payments.length, 1);
  assert.equal(balance(updated), balance(s) - 123456);
  assert.equal(accountBook(records(year))[0].expected, opening + 123456);
  assert.equal(
    p.posting!.journal.reduce((sum, line) => sum + line.debit - line.credit, 0),
    0,
  );
  assert.equal(submissionStatus(year, req.key)?.ref, a.ref);
  assert.equal(p.posting!.delivery, "Queued");
  queueReceipt(year, s.id, a.ref);
  assert.equal(latest(s).payments.length, 1);
  await assert.rejects(
    recordPayment({ ...req, entry: { ...req.entry, notes: "changed" } }),
    /submission key/,
  );
  await assert.rejects(saveStudents(year, [s], s.id), /history changed/);
  const dup = request(updated, "Cash", 123456);
  assert.equal(similarPayment(dup)?.exact, false);
  await assert.rejects(recordPayment(dup), /similar payment/);
  await recordPayment({ ...dup, acceptedDuplicate: a.ref });
  assert.equal(latest(s).payments.length, 2);
});
test("Specific installments, UPI and bank settlements honor allocations and reject stale/exact duplicates", async () => {
  const s = await student(),
    rows = obligations(s),
    upi = request(s, "UPI", 12345),
    stale = request(s, "Bank Transfer", 2000),
    before = overdueAmount(s, day.date);
  upi.selected = [rows.at(-1)!.id];
  upi.allocations = [{ id: upi.selected[0], amount: 12345 }];
  await recordPayment(upi);
  const updated = latest(s);
  assert.equal(overdueAmount(updated, day.date), before);
  assert.equal(obligations(updated).at(-1)!.paid, 12345);
  await assert.rejects(recordPayment(stale), /balance changed/);
  const exact = request(updated, "Bank Transfer", 5000);
  exact.entry.reference = upi.entry.reference;
  await assert.rejects(recordPayment(exact), /already been recorded/);
  const bank = request(updated, "Bank Transfer", balance(updated));
  await recordPayment(bank);
  assert.equal(balance(latest(s)), 0);
});
test("An uncleared cheque reserves installments without changing settled balances", async () => {
  const s = await student(),
    req = request(s, "Cheque", 70000),
    before = accountBook(records(year))[1].expected,
    rec = await recordPayment(req),
    updated = latest(s);
  assert.equal(rec.status, "Awaiting clearance");
  assert.equal(balance(updated), balance(s));
  assert.equal(paid(updated), 0);
  assert.equal(accountBook(records(year))[1].expected, before);
  assert.equal(obligations(updated)[0].reserved, 70000);
  assert.equal(updated.payments[0].posting!.journal.length, 0);
  await assert.rejects(
    recordPayment(request(updated, "Cash", balance(s))),
    /exceeds/,
  );
  assert.throws(() => queueReceipt(year, s.id, rec.ref), /unavailable/);
});
test("Day, account, precision, reference, allocation and consent checks reject invalid requests", async () => {
  const s = await student(),
    r = request(s, "Cash", 1000);
  assert.ok(Number.isNaN(parseAmount("1.001")));
  assert.equal(parseAmount("123.01"), 12301);
  for (const bad of [
    { ...r, date: "2026-10-30" },
    { ...r, entry: { ...r.entry, account: "federal" } },
    { ...r, allocations: [{ id: r.selected[0], amount: -1 }] },
    {
      ...r,
      entry: {
        ...r.entry,
        method: "UPI" as const,
        account: "federal",
        reference: "",
      },
    },
  ])
    await assert.rejects(recordPayment(bad));
  const old = records(years[1])[0];
  await assert.rejects(
    recordPayment({
      ...request(old, "Cash", 1000),
      date: financialDay(old.year).date,
    }),
    /unavailable/,
  );
  assert.match(
    checkEntry({ ...s, receiptConsent: false }, day, {
      ...r,
      entry: { ...r.entry, whatsapp: true },
    }),
    /WhatsApp/,
  );
  assert.equal(latest(s).payments.length, 0);
});
test("Search limits responses and supports guardian number, class and section", async () => {
  const s = records(year)[0];
  assert.ok((await searchStudents(year, "", "", "")).length <= 8);
  assert.ok(
    (await searchStudents(year, s.phone, s.grade, s.section)).some(
      (r) => r.id === s.id,
    ),
  );
  assert.equal((await searchStudents(year, "absent-id", "", "")).length, 0);
});
