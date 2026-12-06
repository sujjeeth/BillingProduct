import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type {
  ConcessionInput,
  TransitionInput,
} from "../src/features/operations/model";
Object.assign(process.env, {
  NODE_ENV: "development",
  NEXT_PUBLIC_DEMO_STAFF_ID: "GW-U001",
});
const load = createRequire(import.meta.url);
const ops = load(
  "../src/services/school-operations",
) as typeof import("../src/services/school-operations");
const bank = load(
  "../src/services/bank-connections",
) as typeof import("../src/services/bank-connections");
const { auth, demoAccount } = load("../src/features/auth/service");
before(async () => {
  Object.assign(globalThis, { window: new EventTarget() });
  assert.throws(ops.requireFixture, /Sign in/);
  await auth.signIn(demoAccount.email, demoAccount.password);
});
const year = "2026–27";
function transition(): TransitionInput {
  const c = ops.transitionConfiguration();
  return {
    source: c.source.id,
    destination: c.targets[0].id,
    mappings: c.mappings,
    exceptions: [],
    includeFees: false,
    optional: [],
  };
}
test("year and mapping validation", () => {
  const v = transition();
  assert.throws(() => ops.transitionPreview({ ...v, destination: v.source }));
  assert.throws(() => ops.transitionPreview({ ...v, mappings: [] }));
});
test("unresolved exceptions block authorization", () => {
  const p = ops.transitionPreview(transition());
  assert.ok(p.blockers.length);
  assert.throws(() => ops.submitWorkflow(p, "blocked", "Review"));
});
test("partial processing retries retain their reference", () => {
  const rows = ops.operationHistory("Academic transition", year);
  for (const status of [
    "Failed",
    "Partially completed",
    "Completed",
    "Processing",
  ])
    assert.ok(rows.some((r) => r.execution === status));
  const ref = rows.find((r) => r.retryable)!.id;
  assert.equal(ops.retryTransition(ref, year), ops.retryTransition(ref, year));
});
function concession(): ConcessionInput {
  const o = ops.concessionOptions(year);
  return {
    year,
    scope: "Individual student",
    students: [o.students[0].id],
    components: o.categories.map((c) => c.id),
    group: o.groups[0],
    grade: "",
    section: "",
    category: o.types[0],
    mode: "Fixed amount",
    value: "100",
    reason: "Scholarship review",
    effective: "2026-10-01",
    evidence: "",
  };
}
test("concession selection and amount validation", () => {
  const v = concession();
  for (const change of [
    { students: [] },
    { value: "-1" },
    { components: [] },
    { reason: "" },
    { mode: "Percentage" as const, value: "101" },
  ])
    assert.throws(() => ops.concessionPreview({ ...v, ...change }));
  assert.ok(
    ops.concessionPreview({
      ...v,
      scope: "Approved group",
      mode: "Percentage",
      value: "5",
    }).workflow.subjectIds.length > 1,
  );
});
test("idempotent pending requests preserve arrears and reject altered quotes", () => {
  const v = concession(),
    subject = v.students[0],
    original = ops.arrears(year, subject);
  assert.equal(
    original.combined,
    original.current.outstanding + original.prior,
  );
  const p = ops.concessionPreview(v);
  const submit = () => ops.submitWorkflow(p, "unique-award", v.reason);
  const id = submit();
  assert.equal(submit(), id);
  assert.equal(
    ops
      .operationHistory("Fee concession", year, subject)
      .find((r) => r.id === id)?.approval,
    "Pending",
  );
  p.workflow.facts = [];
  assert.throws(submit);
  assert.deepEqual(ops.arrears(year, subject), original);
});
test("approval and execution are distinct", () => {
  const h = ops.operationHistory("Credit adjustment", year);
  assert.ok(h.some((r) => r.approval === "Rejected"));
  for (const state of ["Applied", "Not applied", "Failed"])
    assert.ok(
      h.some((r) => r.approval === "Approved" && r.execution === state),
    );
});
test("consent and failure protect observed balances", () => {
  const [a, b] = bank.connections();
  assert.throws(() => bank.prepareConnection(b.id, bank.providers()[0], false));
  assert.equal(
    bank.connections("Consent expired")[0].status,
    "Consent expired",
  );
  assert.equal(bank.synchronize(a.id, "failed").reported, a.reported);
});
test("stale reconciliation cannot overwrite review", () => {
  const line = bank.statementLines()[0];
  bank.reconcile(
    line.id,
    line.version,
    "Mark for review",
    "",
    "Unknown deposit",
  );
  assert.throws(() =>
    bank.reconcile(line.id, line.version, "Ignore", "", "Duplicate"),
  );
  assert.equal(bank.statementLines()[0].status, "Requires review");
});
test("production rejects fixture reads", () => {
  Object.assign(process.env, { NODE_ENV: "production" });
  try {
    assert.throws(bank.connections, /unavailable/);
    assert.throws(ops.transitionConfiguration, /unavailable/);
  } finally {
    Object.assign(process.env, { NODE_ENV: "development" });
  }
});

test("selecting every section covers the same eligible students as the class", () => {
  const students = ops.concessionOptions(year).students;
  const grade = students[0].grade;
  const sections = [
    ...new Set(students.filter((s) => s.grade === grade).map((s) => s.section)),
  ];
  const base = { ...concession(), grade };
  assert.deepEqual(
    ops.concessionPreview({ ...base, scope: "Selected section", sections })
      .workflow.subjectIds,
    ops.concessionPreview({ ...base, scope: "Entire class" }).workflow
      .subjectIds,
  );
  assert.throws(() =>
    ops.concessionPreview({ ...base, scope: "Selected section", sections: [] }),
  );
});

test("monthly draft follows academic dates and conserves minor units", () => {
  const { monthlySchedule, annualRange } = load(
    "../src/features/fees/model",
  ) as typeof import("../src/features/fees/model");
  const schedule = monthlySchedule(year, 10001);
  assert.equal(schedule.length, 12);
  assert.equal(
    schedule.reduce((sum, row) => sum + row.amount, 0),
    10001,
  );
  assert.equal(schedule[0].due, annualRange(year)[0]);
  assert.equal(new Set(schedule.map((row) => row.due.slice(0, 7))).size, 12);
});
test("graduation mapping and repeat exceptions agree across preview and table", () => {
  const { transitionRows } = load(
    "../src/features/operations/model",
  ) as typeof import("../src/features/operations/model");
  const config = ops.transitionConfiguration();
  const v = transition();
  const s = config.roster.find((r) => r.outcome === "Promote")!;
  v.mappings = v.mappings.map((m) =>
    m.from === s.grade ? { ...m, to: "Graduated", section: "" } : m,
  );
  const rows = transitionRows(config.roster, v);
  assert.equal(rows.find((r) => r.id === s.id)?.outcome, "Graduate");
  assert.equal(
    Number(
      ops
        .transitionPreview(v)
        .workflow.facts.find((f) => f[0] === "Graduating")![1],
    ),
    rows.filter((r) => r.outcome === "Graduate").length,
  );
  v.exceptions = [
    { id: s.id, to: s.grade, section: "", outcome: "Repeat current class" },
  ];
  assert.equal(
    transitionRows(config.roster, v).find((r) => r.id === s.id)?.to,
    s.grade,
  );
});
test("vendor refund validates invoice year and original account without posting", () => {
  const { vendorSnapshot } = load(
    "../src/services/vendor-store",
  ) as typeof import("../src/services/vendor-store");
  const kind = "Vendor refund";
  const original = structuredClone(vendorSnapshot());
  const source = original.invoices
    .filter(
      (i) =>
        i.state === "Posted" &&
        i.date >= "2026-04-01" &&
        i.date <= "2027-03-31",
    )
    .map((i) => ops.correctionSource(kind, year, i.vendor, i.id))
    .find((i) => i.eligible >= 100)!;
  assert.ok(source);
  assert.throws(() =>
    ops.correctionSource(kind, "wrong", source.subject, source.ref),
  );
  const input = {
    amount: "1",
    reason: "Return of excess",
    evidence: "Case",
    account: source.account,
    obligation: source.ref,
  };
  assert.throws(() =>
    ops.correctionPreview(source, kind, { ...input, account: "other" }),
  );
  const preview = ops.correctionPreview(source, kind, input);
  const id = ops.submitWorkflow(preview, "refund-once", input.reason);
  assert.equal(ops.submitWorkflow(preview, "refund-once", input.reason), id);
  assert.deepEqual(vendorSnapshot(), original);
});

test("shared facts preserve labels, theme class and escaped values", () => {
  const { Facts } = load(
    "../src/components/ui/facts",
  ) as typeof import("../src/components/ui/facts");
  const { renderToStaticMarkup } = load(
    "react-dom/server",
  ) as typeof import("react-dom/server");
  assert.match(
    renderToStaticMarkup(
      Facts({ items: [["Record", "<script>"]], className: "wf-values" }),
    ),
    /<dl class="wf-values"><div><dt>Record<\/dt><dd>&lt;script&gt;/,
  );
});
