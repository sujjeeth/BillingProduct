import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
const load = createRequire(import.meta.url);
test("Independent request binding, replacement verification and communication snapshots", () => {
  Object.assign(process.env, {
    NODE_ENV: "development",
    NEXT_PUBLIC_DEMO_STAFF_ID: "GW-U002",
    NEXT_PUBLIC_MANAGEMENT_REVIEW_REF: "AC-00001",
    NEXT_PUBLIC_MANAGEMENT_REVIEW_FIXTURE: "principal-change",
  });
  const { readReview, issue, decide } = load(
    "../src/features/management/review.ts",
  ) as typeof import("../src/features/management/review");
  const { access } = load(
    "../src/services/staff-access.ts",
  ) as typeof import("../src/services/staff-access");
  const { snapshot, preference, queue, delivery } = load(
    "../src/features/management/store.ts",
  ) as typeof import("../src/features/management/store");
  const ref = "AC-00001";
  assert.equal(readReview("other"), null);
  assert.equal(readReview(ref)?.status, "Pending");
  const old = snapshot().contacts.Principal.email;
  assert.throws(() => snapshot("other"));
  assert.throws(() =>
    preference("Authorization OTP", {
      Principal: true,
      Correspondent: false,
      channels: ["Email"],
    }),
  );
  const first = queue(
    "Daily financial report",
    "TEST",
    "Approved daily slip",
    "Sample summary",
    { channels: ["Email"] },
  );
  assert.equal(first.length, 2);
  assert.equal(
    queue(
      "Daily financial report",
      "TEST",
      "Approved daily slip",
      "Sample summary",
      { channels: ["Email"] },
    ).length,
    0,
  );
  delivery(first[1].id, "failure");
  delivery(first[1].id, "retry");
  assert.throws(() => delivery(first[1].id, "retry"));
  delivery(first[0].id, "unknown");
  assert.throws(() => delivery(first[0].id, "retry"));
  issue(ref, "Approve");
  assert.throws(() =>
    decide(ref, "Reject", "123456", "invalid decision binding"),
  );
  assert.throws(() => issue(ref, "Approve", true));
  assert.throws(() =>
    access.command("GW-U001", { action: "decide", id: ref, approve: true }),
  );
  assert.equal(
    decide(ref, "Approve", "123456", "")?.application,
    "Not Applied",
  );
  assert.equal(snapshot().contacts.Principal.email, old);
  assert.throws(() => decide(ref, "Approve", "123456", ""));
  access.command("GW-U002", { action: "verifyDestination", id: ref });
  assert.notEqual(snapshot().contacts.Principal.email, old);
  assert.equal(readReview(ref)?.application, "Applied");
  assert.equal(first[0].destination, old);
  const { closingNotice, openingNotice } = load(
    "../src/features/management/financial.ts",
  ) as typeof import("../src/features/management/financial");
  const { getDay } = load(
    "../src/services/daily-closing.ts",
  ) as typeof import("../src/services/daily-closing");
  const closed = getDay("2026-10-30").versions[0];
  closingNotice(closed);
  closingNotice(closed);
  const mail = snapshot().events.filter(
    (e) => e.ref === closed.id && e.channel === "Email",
  );
  assert.equal(mail.length, 2);
  assert.equal(mail[0].attachment?.type, "daily");
  openingNotice(
    "OPEN",
    "2026-10-31",
    "09:00",
    [
      {
        name: "Cash",
        id: "cash",
        kind: "cash",
        expected: 10000,
        observed: 10100,
      },
    ],
    "Count confirmed",
  );
  assert.equal(snapshot().events.filter((e) => e.ref === "OPEN").length, 4);
  const submit = () => {
    access.command("GW-U001", {
      action: "destination",
      recipient: "Principal",
      field: "mobile",
      value: "+919000000028",
      reason: "Update registered destination",
    });
    const id = access.snapshot().requests[0].id;
    process.env.NEXT_PUBLIC_MANAGEMENT_REVIEW_REF = id;
    return id;
  };
  const stale = submit();
  issue(stale, "Approve");
  const current = snapshot().contacts.Principal;
  const { profile } = load(
    "../src/features/management/store.ts",
  ) as typeof import("../src/features/management/store");
  profile(
    "Principal",
    current.name,
    current.designation,
    current.active,
    current.version,
  );
  assert.throws(() => decide(stale, "Approve", "123456", ""));
  issue(stale, "Reject");
  assert.equal(
    decide(stale, "Reject", "123456", "Please confirm the destination")?.status,
    "Rejected",
  );
  const expired = submit();
  const clock = Date.now;
  try {
    Date.now = () => clock() + 8 * 86400000;
    assert.equal(readReview(expired)?.status, "Expired");
    assert.throws(() => issue(expired, "Approve"));
  } finally {
    Date.now = clock;
  }
});
