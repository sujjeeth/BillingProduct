import {expenseSnapshot,changeExpenses} from "../src/services/expense-store";
import test from "node:test";
import assert from "node:assert/strict";
import {
  snapshot,
  getDay,
  acknowledge,
  readiness,
  submit,
  simulateDecision,
  withdraw,
  mail,
  reopen,
  canReopen,
  retryFinalization,
} from "../src/services/daily-closing";
import {
  day,
  treasurySnapshot,
  postingAllowed,
  commit,
} from "../src/services/treasury-store";
import {
  history,
  position,
  verify,
  stamp,
  preview,
  post,
} from "../src/services/treasury";
import { financialDay } from "../src/services/collections";
import { years } from "../src/lib/finance";
import { finalize, postingDay } from "../src/services/salary-ledger";
import { expenseDay } from "../src/services/expenditures";
function match(offsets: number[] = []) {
  const h = history();
  verify(
    treasurySnapshot().accounts.map((a, i) => {
      const p = position(a, day, h);
      return {
        account: a.id,
        expected: p.running,
        actual: p.running + (offsets[i] || 0),
        reason: "Closing observation",
        reference: "Statement",
        source: a.kind === "cash" ? "Physical Cash Count" : "Bank Statement",
        at: stamp(),
        version: p.version,
      };
    }),
  );
}
const ready = () => {
  const s = snapshot(day);
  acknowledge(day, s.reviewKey);
  return submit(day, s.version, "Daily close");
};
test("Closing snapshot authorization, locking, recovery, notifications and historical versions", () => {
  const initial = snapshot(day);
  assert.equal(initial.expected, 2124860000);
  assert.equal(initial.movements.length, 0);
  assert.equal(initial.opening, initial.expected);
  assert.equal(initial.accounts.filter((a) => a.observation).length, 2);
  assert.equal(readiness(initial, getDay(day)).filter((c) => !c.ok).length, 3);
  assert.throws(() => submit(day, initial.version, ""));
  assert.equal(canReopen("2026-10-30"), false);
  match([-50000, 50000, 0]);
  const mismatch = readiness(snapshot(day), getDay(day)).at(-1)!;
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.detail, /2 account/);
  match();
  const id = ready();
  assert.equal(getDay(day).state, "Closing Approval Pending");
  assert.equal(financialDay(years[0]).open, false);
  assert.equal(postingDay().open, false);
  assert.equal(expenseDay().open, false);
  assert.throws(() => finalize("2026-10", []), /locked/);
  assert.throws(() => match(), /locked/);
  assert.throws(() => submit(day, snapshot(day).version, ""));
  assert.throws(() => simulateDecision(day, id, "Approve", false, ""));
  assert.ok(treasurySnapshot().requests.some((r) => r.id === id));
  withdraw(day, id);
  assert.equal(postingAllowed(), true);
  const rejected = ready();
  simulateDecision(day, rejected, "Reject", true, "Please recount");
  assert.equal(getDay(day).state, "Closing Rejected");
  assert.match(getDay(day).requests.at(-1)!.events.at(-1)!.label, /recount/);
  const expired = ready();
  simulateDecision(day, expired, "Expire", false, "");
  assert.equal(getDay(day).requests.at(-1)!.status, "Expired");
  const stale = ready();
  const old = treasurySnapshot().checks;
  commit(
    { checks: [...old, { ...old.at(-1)!, id: "NEW-OBS" }] },
    "Concurrent observation",
    "test",
  );
  assert.throws(
    () => simulateDecision(day, stale, "Approve", true, ""),
    /changed/,
  );
  assert.equal(getDay(day).requests.at(-1)!.status, "Superseded");
  const failed = ready();
  simulateDecision(day, failed, "Approve", true, "", true);
  assert.equal(getDay(day).state, "Finalization Failed");
  assert.equal(getDay(day).versions.length, 0);
  assert.equal(postingAllowed(), false);
  retryFinalization(day);
  assert.equal(getDay(day).state, "Closed");
  const original = getDay(day).versions[0],
    serialized = JSON.stringify(original);
  assert.equal(original.snapshot.movements.length, 0);
  assert.ok(Object.isFrozen(original.snapshot));
  assert.equal(getDay(day).closingMail, "Queued");
  mail(day, "closingMail", "Failed");
  assert.equal(getDay(day).state, "Closed");
  mail(day, "closingMail", "Queued");
  mail(day, "closingMail", "Submitted to Email Provider");
  mail(day, "closingMail", "Delivered");
  assert.equal(getDay(day).versions.length, 1);
  assert.throws(() => simulateDecision(day, failed, "Approve", true, ""));
  const rr = reopen(
    day,
    "Late entry",
    "Record income",
    "Confirm against statement",
    "EV-1",
  );
  assert.equal(postingAllowed(), false);
  simulateDecision(day, rr, "Approve", true, "");
  assert.equal(getDay(day).state, "Reopened");
  assert.equal(readiness(snapshot(day), getDay(day))[2].ok, false);
  const entry = {
    account: "cash",
    destination: "federal",
    date: day,
    amount: "15.25",
    reference: "DC-FLOW-1",
    method: "Cash",
    status: "Settled",
    category: "Donations",
    payer: "Trust",
    description: "Books",
  };
  post(entry, false, preview(entry, false).version);
  const tf = { ...entry, reference: "DC-TRANSFER" };
  post(tf, true, preview(tf, true).version);
  const now = snapshot(day);
  assert.equal(now.received, 1525);
  assert.equal(now.paid, 0);
  assert.equal(now.expected, now.opening! + 1525);
  assert.equal(now.movements.length, 2);
  assert.ok(now.accounts.find((a) => a.id === "cash")!.stale);
  const expenses=expenseSnapshot(),originalExpense=expenses.rows.find(e=>e.movements.length)!;
  changeExpenses({...expenses,rows:expenses.rows.map(e=>e===originalExpense?{...e,movements:[...e.movements,{date:day,account:"cash",amount:225}]}:e)});
  const updated=snapshot(day);assert.equal(updated.paid,225);assert.equal(updated.expected,updated.opening!+updated.received-updated.paid);
  match();
  const last = ready();
  simulateDecision(day, last, "Approve", true, "");
  assert.equal(getDay(day).versions.length, 2);
  assert.equal(JSON.stringify(getDay(day).versions[0]), serialized);
  assert.equal(
    getDay(day).versions[1].snapshot.expected,
    initial.expected! + 1525 - 225,
  );
  assert.equal(
    treasurySnapshot().requests.filter((r) => r.kind === "Closing approval")
      .length,
    0,
  );
});
