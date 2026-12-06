import "./fee-review-environment";
import { access } from "../src/services/staff-access";
import { issue, decide } from "../src/features/management/review";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  annualRange,
  blank,
  copyToYear,
  mandatory,
  optional,
  splitSchedule,
  validate,
} from "../src/features/fees/model";
import {
  applyRevision,
  activeFor,
  obligation,
  assignStudents,
  saveStructure,
  getCatalog,
  archiveStructure,
  copyDrafts,
  saveCategory,
  getStructure,
} from "../src/services/fees";
import { records, saveStudents } from "../src/services/workspace";
import { years, paid, overdueAmount } from "../src/lib/finance";
const year = years[0];
test("Drafts, assignments and revisions preserve student obligations", async () => {
  const config = blank(year, "XI");
  config.name = "Senior fees";
  config.components = [
    { category: "tuition", amount: 4800001, optional: false, due: "" },
    {
      category: "transport",
      amount: 1200000,
      optional: true,
      due: "2026-12-10",
    },
  ];
  const original = records(year),
    student = original.find((r) => r.grade === "XI" && !r.assigned)!;
  const draft = saveStructure(config, false);
  assert.equal(records(year), original);
  assert.throws(
    () => saveStructure(draft, true, draft.id),
    /installment|schedule/i,
  );
  config.schedule = splitSchedule(mandatory(config), draft.schedule);
  assert.equal(
    config.schedule.reduce((n, r) => n + r.amount, 0),
    4800001,
  );
  const active = saveStructure(config, true, draft.id);
  assert.equal(records(year), original);
  assert.equal(optional(active), 1200000);
  assert.throws(() => saveStructure(config, true), /active structure/i);
  const first = original.find((r) => r.grade === "XI" && r.assigned)!;
  assert.throws(
    () =>
      assignStudents(
        active.id,
        new Map([
          [student.id, []],
          [first.id, []],
        ]),
      ),
    /existing obligations/,
  );
  assert.equal(records(year), original);
  const updated = assignStudents(
      active.id,
      new Map([[student.id, ["transport"]]]),
    ),
    assigned = updated.find((r) => r.id === student.id)!;
  assert.equal(assigned.assigned, 6000001);
  assert.equal(paid(assigned), 0);
  assert.equal(assigned.feeVersion, active.id);
  assert.equal(assigned.feeSchedule!.length, 4);
  assert.equal(overdueAmount(assigned, "2026-04-01"), 0);
  assert.throws(
    () => assignStudents(active.id, new Map([[student.id, []]])),
    /existing obligations/,
  );
  const revision = saveStructure(
    { ...active, name: "Revised senior fees", reason: "New intake" },
    false,
    undefined,
    active.id,
  );
  const ref = submit(revision.id);
  authorize(ref);
  applyRevision(revision.id, ref);
  assert.equal(revision.version, 2);
  assert.equal(getStructure(active.id).status, "Archived");
  assert.equal(
    records(year).find((r) => r.id === student.id),
    assigned,
  );
  await assert.rejects(
    saveStudents(year, [student], student.id),
    /already has financial obligations/,
  );
  archiveStructure(revision.id);
  assert.equal(
    records(year).find((r) => r.id === student.id),
    assigned,
  );
});
test("Copying years shifts schedules and creates drafts atomically", () => {
  const previous = getCatalog().structures.find(
      (s) => s.year === years[1] && s.status === "Active",
    )!,
    copy = copyToYear(previous, year),
    before = records(year);
  assert.ok(
    copy.schedule.every(
      (s) => s.due >= annualRange(year)[0] && s.due <= annualRange(year)[1],
    ),
  );
  const length = getCatalog().structures.length;
  assert.throws(() => copyDrafts([copy, { ...copy, schedule: [] }]));
  assert.equal(getCatalog().structures.length, length);
  const [draft] = copyDrafts([copy]);
  assert.equal(draft.status, "Draft");
  assert.notEqual(draft.family, previous.family);
  assert.equal(records(year), before);
});
test("Category uniqueness, invalid amounts and duplicate components", () => {
  assert.throws(
    () =>
      saveCategory({
        id: "",
        name: " tuition fee ",
        description: "",
        active: true,
      }),
    /already exists/,
  );
  const s = getCatalog().structures.find((x) => x.status === "Active")!,
    cats = getCatalog().categories;
  assert.throws(
    () =>
      validate(
        { ...s, components: [...s.components, s.components[0]] },
        cats,
        2,
      ),
    /only once/,
  );
  assert.throws(
    () =>
      validate(
        { ...s, components: [{ ...s.components[0], amount: -1 }] },
        cats,
        2,
      ),
    /positive/,
  );
  assert.throws(
    () =>
      validate(
        {
          ...s,
          schedule: [
            { name: "Annual", amount: mandatory(s), due: "2026-02-30" },
          ],
        },
        cats,
        2,
      ),
    /due date/,
  );
});

function submit(target: string) {
  access.command("GW-U001", { action: "feeRevision", target });
  const id = access.snapshot().requests.find((r) => r.target === target)!.id;
  process.env.NEXT_PUBLIC_MANAGEMENT_REVIEW_REF = id;
  return id;
}
function authorize(ref: string, decision: "Approve" | "Reject" = "Approve") {
  issue(ref, decision);
  return decide(
    ref,
    decision,
    "123456",
    decision === "Reject" ? "Schedule needs correction" : "",
  );
}
function propose(grade: string, effective?: string) {
  const parent = activeFor(year, grade)!;
  return saveStructure(
    {
      ...parent,
      reason: "Review next intake fees",
      effective: effective || parent.effective,
    },
    false,
    undefined,
    parent.id,
  );
}
test("Draft, pending, rejected and approved-unapplied revisions cannot create new obligations", async () => {
  const draft = propose("III"),
    parent = getStructure(draft.parent!);
  const student = records(year).find((s) => s.grade === "III" && !s.assigned)!;
  const unavailable = async () => {
    assert.throws(() => assignStudents(draft.id, new Map([[student.id, []]])));
    assert.throws(() => obligation({ ...draft, status: "Active" }, []));
    await assert.rejects(
      saveStudents(
        year,
        [{ ...student, ...obligation(parent, []), feeVersion: draft.id }],
        student.id,
      ),
    );
    assert.equal(activeFor(year, "III")?.id, parent.id);
  };
  await unavailable();
  assert.throws(() => saveStructure(draft, true, draft.id), /independent/i);
  const first = submit(draft.id);
  assert.equal(submit(draft.id), first);
  assert.ok(Object.isFrozen(getStructure(draft.id).components[0]));
  assert.ok(
    Object.isFrozen(
      access.snapshot().requests.find((r) => r.id === first)?.revision,
    ),
  );
  assert.throws(() =>
    access.command("GW-U001", { action: "decide", id: first, approve: true }),
  );
  assert.throws(() =>
    access.command("GW-U002", { action: "decide", id: first, approve: true }),
  );
  await unavailable();
  assert.equal(authorize(first, "Reject")?.status, "Rejected");
  assert.throws(() => applyRevision(draft.id, first));
  await unavailable();
  const second = submit(draft.id);
  assert.equal(authorize(second)?.application, "Not Applied");
  await unavailable();
  assert.throws(() => applyRevision(propose("IV").id, second));
  const applied = applyRevision(draft.id, second);
  assert.equal(applyRevision(draft.id, second), applied);
  assert.equal(
    getCatalog().structures.filter(
      (s) => s.family === draft.family && s.status === "Active",
    ).length,
    1,
  );
  assert.equal(
    assignStudents(draft.id, new Map([[student.id, []]])).find(
      (s) => s.id === student.id,
    )?.feeVersion,
    draft.id,
  );
});
test("Editing the reviewed draft invalidates authorization, even after restoring its previous values", () => {
  const draft = propose("V"),
    ref = submit(draft.id);
  authorize(ref);
  saveStructure(
    { ...draft, description: "Different proposal" },
    false,
    draft.id,
  );
  saveStructure(draft, false, draft.id);
  assert.equal(
    access.snapshot().requests.find((r) => r.id === ref)?.status,
    "Cancelled",
  );
  assert.throws(() => applyRevision(draft.id, ref));
  assert.equal(activeFor(year, "V")?.id, draft.parent);
});
test("Expiry after approval prevents activation", (t) => {
  const draft = propose("VI"),
    ref = submit(draft.id);
  authorize(ref);
  const later = Date.now() + 8 * 86400000;
  t.mock.method(Date, "now", () => later);
  assert.throws(() => applyRevision(draft.id, ref), /expired/i);
  access.expire();
  assert.equal(
    access.snapshot().requests.find((r) => r.id === ref)?.status,
    "Expired",
  );
  assert.equal(activeFor(year, "VI")?.id, draft.parent);
});
test("Failed application preserves the parent and records the failure for the reviewed version", () => {
  const draft = propose("VII", "2026-12-01"),
    ref = submit(draft.id);
  authorize(ref);
  assert.throws(() => applyRevision(draft.id, ref), /effective date/i);
  assert.equal(getStructure(draft.id).applicationFailure, ref);
  assert.equal(activeFor(year, "VII")?.id, draft.parent);
  assert.throws(() => obligation(draft, []));
});
