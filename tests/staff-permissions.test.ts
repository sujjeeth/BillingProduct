import assert from "node:assert/strict";
import test from "node:test";

test("An assistant deep link, export, recording and suspended session use effective school capabilities", async () => {
  process.env.NEXT_PUBLIC_DEMO_STAFF_ID = "GW-U005";
  const { routeAllowed, permitted, access, actorId } =
    await import("../src/services/staff-access");
  const { allowed } = await import("../src/services/employees");
  assert.equal(actorId, "GW-U005");
  const { authorizedAudit, canExportAudit } =
    await import("../src/services/audit");
  assert.throws(() => authorizedAudit());
  assert.equal(canExportAudit(), false);
  assert.equal(routeAllowed("salary-ledger"), false);
  assert.equal(routeAllowed("staff-access"), false);
  assert.equal(routeAllowed("collect-fees"), true);
  assert.equal(permitted("fees.export"), false);
  assert.equal(allowed("salary"), false);
  access.command("GW-U001", {
    action: "suspend",
    target: actorId,
    reason: "Access review",
  });
  assert.equal(routeAllowed("collect-fees"), false);
  assert.equal(routeAllowed("dashboard"), false);
  access.command("GW-U001", {
    action: "restore",
    target: actorId,
    reason: "Review complete",
  });
  access.command("GW-U002", {
    action: "decide",
    approve: true,
    id: access.snapshot().requests[0].id,
  });
  assert.equal(routeAllowed("collect-fees"), false);
});
