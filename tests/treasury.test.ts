import { test } from "node:test";
import assert from "node:assert/strict";
import { day, treasurySnapshot, leg } from "../src/services/treasury-store";
import {
  history,
  position,
  preview,
  post,
  verify,
  stamp,
  approval,
  saveAccount,
  changeActive,
} from "../src/services/treasury";
import { records } from "../src/services/workspace";
import { accountBook } from "../src/services/collections";
import { years } from "../src/lib/finance";
const summary = () => accountBook(records(years[0])).map((a) => a.expected);
const balance = (id: string) =>
  position(
    treasurySnapshot().accounts.find((a) => a.id === id)!,
    day,
    history(),
  );
function form(
  account: string,
  destination: string,
  ref: string,
  status = "Settled",
) {
  return {
    date: day,
    account,
    destination,
    amount: "50.25",
    reference: ref,
    status,
    method: "Cash",
    payer: "School trust",
    category: "Donations",
    description: "Library donation",
  };
}
test("Treasury historical balances, external income, transfers, pending settlement, stale observations and protected administration", () => {
  assert.deepEqual(summary(), [2500000, 1052360000, 1070000000]);
  for (const a of treasurySnapshot().accounts) {
    assert.equal(balance(a.id).running, a.amount);
    const yesterday = position(a, "2026-10-30", history());
    assert.equal(yesterday.running, balance(a.id).opening);
    assert.equal(
      yesterday.opening + yesterday.daily.reduce((n, l) => n + l.delta, 0),
      yesterday.running,
    );
  }
  const initial = summary().reduce((a, b) => a + b);
  for (const [from, to] of [
    ["cash", "federal"],
    ["federal", "cash"],
    ["federal", "indusind"],
  ]) {
    const f = form(from, to, "test-" + from + to),
      before = balance(from).running,
      ref = post(f, true, preview(f, true).version);
    assert.equal(balance(from).running, before - 5025);
    assert.equal(leg(ref, to), 5025);
    assert.equal(history().filter((m) => m.id === ref.id).length, 1);
    assert.throws(() => preview(f, true), /already exists/);
  }
  assert.equal(
    summary().reduce((a, b) => a + b),
    initial,
  );
  const f = form("cash", "federal", "pending", "Awaiting settlement"),
    before = summary();
  post(f, true, preview(f, true).version);
  assert.deepEqual(summary(), before);
  assert.throws(
    () => preview({ ...f, destination: "cash" }, true),
    /different/,
  );
  assert.throws(() => preview({ ...f, amount: "0.001" }, true));
  assert.throws(
    () => preview({ ...f, amount: "10000000" }, true),
    /Insufficient/,
  );
  assert.throws(() => preview({ ...f, date: "2026-10-30" }, true), /read-only/);
  const p = balance("cash"),
    obs = {
      account: "cash",
      expected: p.running,
      actual: p.running,
      at: stamp(),
      source: "Physical Cash Count",
      reason: "",
      reference: "count",
      version: p.version,
    };
  for (const offset of [0, -50000, 50000])
    verify([
      {
        ...obs,
        actual: p.running + offset,
        reason: offset ? "Recount requested" : "",
      },
    ]);
  assert.deepEqual(summary(), before);
  const bank = balance("indusind");
  verify([
    {
      ...obs,
      account: "indusind",
      expected: bank.running,
      actual: bank.running + 1,
      version: bank.version,
      source: "Bank Statement",
      reason: "Timing under review",
    },
  ]);
  const frozen = treasurySnapshot().checks[0];
  const income = form("cash", "", "income-reference");
  post(income, false, preview(income, false).version);
  assert.equal(balance("cash").running, p.running + 5025);
  assert.equal(treasurySnapshot().checks[0], frozen);
  assert.throws(() => verify([obs]), /changed/);
  approval({
    kind: "Financial correction",
    date: day,
    account: "cash",
    target: frozen.id,
    proposal: "Review bank charge",
    reason: "Account mismatch",
    reference: "Evidence-01",
  });
  assert.equal(balance("cash").running, p.running + 5025);
  assert.throws(
    () => changeActive(treasurySnapshot().accounts[0], "Close"),
    /Resolve/,
  );
  saveAccount({ name: "Library float", kind: "cash", internal: "LIB" });
  const a = treasurySnapshot().accounts.at(-1)!;
  assert.equal(a.configured, false);
  assert.throws(() => preview({ ...f, account: a.id }, true), /opening/);
  changeActive(a, "Unused");
  assert.equal(treasurySnapshot().accounts.at(-1)!.active, false);
  changeActive(treasurySnapshot().accounts.at(-1)!, "Restore");
  assert.equal(treasurySnapshot().accounts.at(-1)!.active, true);
});
