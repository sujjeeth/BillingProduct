import { employeeSession } from "../src/services/employees";
import test from "node:test";
import assert from "node:assert/strict";
import {
  appendAudit,
  readAudit,
  revision,
  auditSchool,
} from "../src/services/audit-store";
import { authorizedAudit, recordExport } from "../src/services/audit";
import { accessAudit, closingAudit } from "../src/services/audit-adapters";
import { access, actorId } from "../src/services/staff-access";
import { expenseSnapshot } from "../src/services/expense-store";
import { saveCategory } from "../src/services/fees";
import { getDay } from "../src/services/daily-closing";
import {
  emptyFilters,
  matches,
  rangeFor,
  dayAt,
  type Input,
} from "../src/features/audit/model";
import { exportRows, type ExportSpec } from "../src/features/audit/export";
test("School archive, category totals, historical approval steps and idempotent imports", () => {
  const events = authorizedAudit();
  const count = revision();
  authorizedAudit();
  assert.equal(revision(), count);
  assert.equal(new Set(events.map((e) => e.eventId)).size, events.length);
  const chain = events
    .filter((e) => e.approval === "CA-1030")
    .sort((a, b) => a.sequence - b.sequence);
  assert.deepEqual(
    chain.map((x) => x.outcome),
    ["Requested", "Approved", "Recorded"],
  );
  assert.equal(chain[2].actorType, "System");
  assert.equal(chain[1].actorType, "Correspondent");
  assert.equal(chain[0].outcome, "Requested");
  assert.equal(
    events.filter((x) =>
      ["Financial", "Approvals", "Configuration", "Security"].includes(
        x.category,
      ),
    ).length,
    events.length,
  );
  employeeSession.grants.delete("salary");
  try {
    assert.ok(
      authorizedAudit().every(
        (e) => !["employees", "salary-ledger"].includes(e.module),
      ),
    );
  } finally {
    employeeSession.grants.add("salary");
  }
  assert.throws(() => authorizedAudit("outside"));
  assert.ok(events.some((e) => e.type === "REFUND"));
  assert.ok(events.some((e) => e.type === "REVERSAL"));
  assert.ok(
    events.some(
      (e) => e.type === "FEE_STRUCTURE_UPDATED" && e.changes.length > 0,
    ),
  );
  assert.ok(expenseSnapshot().rows.length);
});
test("Write-on-success, role snapshots, redaction and independent school reads", () => {
  const input: Input = {
    module: "expenditure",
    type: "EXPENSE_ACTIVITY",
    category: "Financial",
    entity: "Voucher",
    ref: "TEST-V",
    actor: "Old name",
    financialDate: "2025-03-12",
    occurredAt: "2026-12-03T00:30:00+05:30",
    amount: 0,
    reason: "OTP 123456",
    changes: [
      { field: "Category", before: "Old", after: "New" },
      {
        field: "Account number",
        before: "123456789012",
        after: "987654321000",
      },
    ],
  };
  appendAudit(input, "test");
  appendAudit(input, "test");
  input.actor = "Another name";
  appendAudit({ ...input, schoolId: "outside" }, "test");
  const all = authorizedAudit();
  const hits = all.filter((e) => e.ref === "TEST-V");
  assert.equal(hits.length, 1);
  const e = hits[0];
  assert.equal(e.actor, "Old name");
  assert.equal(e.amount, 0);
  assert.equal(e.changes.length, 1);
  assert.doesNotMatch(JSON.stringify(e), /123456|987654/);
  assert.equal(dayAt(e.occurredAt), "2026-12-03");
  assert.equal(e.financialDate, "2025-03-12");
  assert.equal(
    readAudit(auditSchool, (x) => x.module !== "expenditure").some(
      (x) => x.ref === "TEST-V",
    ),
    false,
  );
  const before = revision();
  assert.throws(() =>
    saveCategory({ id: "", name: "", description: "", active: true }),
  );
  assert.equal(revision(), before);
  saveCategory({
    id: "audit-cat",
    name: "Audit category",
    description: "",
    active: true,
  });
  assert.equal(
    authorizedAudit().find((x) => x.ref === "audit-cat")?.actor,
    access.member(actorId)?.name,
  );
});
test("Role decision and applied capabilities stay linked and distinct", () => {
  const reason = "Reviewed finance duties";
  access.command(actorId, {
    action: "role",
    target: "GW-U005",
    role: "Accountant",
    reason,
  });
  const r = access.snapshot().requests[0];
  access.command("GW-U002", { action: "decide", id: r.id, approve: true });
  const events = authorizedAudit().filter((e) => e.approval === r.id);
  assert.ok(events.some((e) => e.outcome === "Requested"));
  assert.ok(events.some((e) => e.outcome === "Approved"));
  const applied = events.find((e) => e.type === "ROLE_APPLIED");
  assert.ok(applied);
  assert.ok(applied.granted?.includes("salary.view"));
  assert.equal(applied.authorizedBy, "Meera Rao");
  assert.equal(applied.actorType, "System");
  const close = getDay("2026-10-30").requests[0];
  closingAudit(
    "2026-10-29",
    {
      ...close,
      id: "reject-test",
      events: [
        { at: "2026-10-29T16:30", label: "Rejected by demo correspondent" },
      ],
    },
    0,
    true,
  );
  assert.equal(
    authorizedAudit().find((e) => e.approval === "reject-test")?.outcome,
    "Rejected",
  );
});
test("Filtering, export scopes and generated audit evidence", () => {
  const all = authorizedAudit(),
    e = all.find((x) => x.approval === "CA-1030")!;
  assert.ok(matches(e, { ...emptyFilters, search: e.eventId }));
  const spec: ExportSpec = {
    ...rangeFor("October demo archive"),
    filters: { ...emptyFilters, module: "daily-closing" },
    scope: "Current filtered records",
    selected: [e.eventId],
    record: e.correlation,
    format: "CSV",
  };
  assert.ok(exportRows(all, spec).every((x) => x.module === "daily-closing"));
  assert.equal(
    exportRows(all, { ...spec, scope: "Selected events" }).length,
    1,
  );
  assert.ok(
    exportRows(all, { ...spec, scope: "Individual record history" }).every(
      (x) => x.correlation === e.correlation,
    ),
  );
  assert.ok(
    exportRows(all, { ...spec, scope: "All authorized events in period" })
      .length > 3,
  );
  recordExport(3, "PDF");
  assert.ok(authorizedAudit().some((x) => x.type === "AUDIT_EXPORTED"));
  assert.deepEqual(rangeFor("Last 7 Days", "2026-12-03"), {
    from: "2026-11-27",
    to: "2026-12-03",
  });
});
