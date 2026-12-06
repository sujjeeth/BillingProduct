import assert from "node:assert/strict";
import test from "node:test";
import { createAccessService } from "../src/services/staff-access";
import { caps, contact, type InviteInput } from "../src/features/access/model";
import { records } from "../src/services/workspace";
const admin = "GW-U001",
  correspondent = "GW-U002",
  assistant = "GW-U005";
const input: InviteInput = {
  name: "Demo User",
  email: "new@greenwood.example",
  role: "Accounts Assistant",
  notes: "",
  mobile: "",
};
test("Invitation replacement, expiry, cancellation and acceptance preserve one scoped membership", () => {
  const s = createAccessService();
  s.command(admin, { action: "invite", input });
  const m = s.snapshot().members.at(-1)!;
  assert.equal(m.status, "Invited");
  assert.equal(s.can(m.id, "fees.record"), false);
  assert.throws(() => s.command(admin, { action: "invite", input }));
  s.command(admin, { action: "resend", target: m.id });
  assert.throws(() => s.acceptInvitation(m.id, m.invite!.created));
  s.command(admin, { action: "cancel", target: m.id });
  assert.equal(s.member(m.id)?.status, "Archived");
  s.command(admin, { action: "resend", target: m.id });
  s.acceptInvitation(m.id, s.member(m.id)!.invite!.created);
  assert.equal(s.member(m.id)?.mfa, "Enrollment Required");
  assert.equal(s.member(m.id)?.invite?.status, "Accepted");
  const initial = structuredClone(s.snapshot());
  initial.members.find((x) => x.id === "GW-U003")!.invite!.expires =
    "2001-01-01";
  const expired = createAccessService(initial);
  expired.expire();
  assert.equal(expired.member("GW-U003")!.invite!.status, "Expired");
});
test("Independent access decisions preserve current grants while pending and protect essential users", () => {
  const s = createAccessService();
  for (const target of [admin, correspondent])
    assert.throws(() =>
      s.command(admin, {
        action: "suspend",
        target,
        reason: "Protection test",
      }),
    );
  assert.throws(() =>
    s.command(admin, {
      action: "role",
      target: admin,
      role: "Correspondent",
      reason: "Invalid request",
    }),
  );
  s.command(admin, {
    action: "role",
    target: assistant,
    role: "Accountant",
    reason: "Approved duties changed",
  });
  const id = s.snapshot().requests[0].id;
  assert.equal(s.can(assistant, "salary.view"), false);
  assert.throws(() =>
    s.command(admin, { action: "decide", approve: true, id }),
  );
  s.command(correspondent, { action: "decide", approve: true, id });
  assert.equal(s.can(assistant, "salary.view"), true);
  assert.throws(() =>
    s.command(correspondent, { action: "decide", approve: true, id }),
  );
  s.command(admin, {
    action: "invite",
    input: { ...input, role: "Accountant" },
  });
  assert.equal(s.snapshot().members.at(-1)?.invite, undefined);
  s.command(correspondent, {
    action: "decide",
    id: s.snapshot().requests[0].id,
    approve: true,
  });
  assert.equal(s.snapshot().members.at(-1)?.invite?.status, "Pending");
});
test("Suspension, restoration, revoked sessions and correspondent contact changes keep financial history intact", () => {
  const initial = structuredClone(createAccessService().snapshot());
  initial.sessions.push({
    ...initial.sessions[0],
    id: "extra",
    member: assistant,
  });
  const s = createAccessService(initial),
    before = JSON.stringify(records("2026–27"));
  s.command(admin, {
    action: "suspend",
    target: assistant,
    reason: "Review school access",
  });
  assert.equal(s.can(assistant, "fees.record"), false);
  assert.equal(s.snapshot().sessions.at(-1)?.revoked, true);
  s.command(admin, {
    action: "restore",
    target: assistant,
    reason: "Access reviewed",
  });
  assert.equal(s.member(assistant)?.status, "Suspended");
  s.command(correspondent, {
    action: "decide",
    id: s.snapshot().requests[0].id,
    approve: true,
  });
  assert.equal(s.member(assistant)?.status, "Active");
  assert.equal(s.snapshot().sessions.at(-1)?.revoked, true);
  assert.equal(JSON.stringify(records("2026–27")), before);
  s.command(admin, {
    action: "contact",
    target: correspondent,
    value: "9000000001",
    reason: "Change of duty phone",
  });
  const r = s.snapshot().requests[0];
  assert.equal(r.proposal, "•••• 0001");
  s.command(correspondent, { action: "decide", id: r.id, approve: true });
  assert.equal(contact.mobile, "•••• 6208");
  assert.ok(s.snapshot().events.some((e) => e.ref === r.id));
});
test("School scope, least privilege, password recovery and session revocation", () => {
  const s = createAccessService();
  assert.throws(() => s.scoped("outside"));
  assert.throws(() => s.command(admin, { action: "invite", input }, "outside"));
  assert.throws(() => s.command(assistant, { action: "reset", target: admin }));
  assert(!caps("Read-only Reviewer").includes("report.export"));
  assert(!caps("Accounts Assistant").includes("salary.view"));
  assert(!caps("Read-only Reviewer").includes("fees.record"));
  s.command(admin, { action: "reset", target: assistant });
  assert.ok(s.snapshot().events[0].label.includes("recovery"));
  s.command(admin, { action: "revoke", target: admin, value: "others" });
  assert(!s.snapshot().sessions.find((x) => x.id === "desk")!.revoked);
  s.command(admin, { action: "revoke", target: admin, value: "all" });
  assert.throws(() => s.command(admin, { action: "reset", target: admin }));
});
