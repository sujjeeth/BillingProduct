import test from "node:test";
import assert from "node:assert/strict";
import {
  directory,
  emptyFilters,
  effective,
  employment,
  netSalary,
  total,
  paise,
  schoolDate,
  validateSalary,
  type SalaryRecord,
  type Profile,
} from "../src/features/employees/model";
import {
  employeeList,
  employeeById,
  createEmployees,
  updateProfile,
  saveSalary,
  savePreference,
  changeEmployment,
  exportDirectory,
  employeeSession,
  uploadDocument,
  privateDocument,
  postedSalaryExpenses,
} from "../src/services/employees";
const profile = (id: string): Profile => ({
  id,
  name: "Employee Example",
  category: "Teaching",
  designation: "Teacher",
  department: "Science",
  type: "Full-time",
  joined: "2024-01-01",
  mobile: "9876500123",
  email: "",
  notes: "",
});
const structure = (date: string) => ({
  effective: date,
  earnings: [
    { name: "Basic salary", amount: paise("25000.55") },
    { name: "Allowance", amount: paise("7000.11") },
  ],
  deductions: [{ name: "Authorized deduction", amount: paise("2000.10") }],
  reason: "",
});
test("School-specific IDs, atomic imports, profile references and stale mutations", () => {
  const before = employeeList().length;
  assert.throws(
    () => createEmployees([profile("E-BATCH"), profile("emp-004")]),
    /already exists/,
  );
  assert.equal(employeeList().length, before);
  const [e] = createEmployees([profile("")]);
  assert.match(e.id, /^EMP-/);
  assert.equal(e.payments.length, 0);
  const updated = updateProfile(e.id, e.version, {
    ...e,
    designation: "Senior Teacher",
  });
  assert.equal(updated.id, e.id);
  assert.equal(updated.activity[0].label, "Employee information updated");
  assert.throws(() => updateProfile(e.id, e.version, e), /changed/);
  assert.throws(
    () => updateProfile(e.id, updated.version, { ...e, id: "NEW" }),
    /permanent/,
  );
});
test("Effective salary versions use integer paise, preserve finalized periods and never post payments", () => {
  const [e] = createEmployees([profile("E-SAL")]),
    base = structure("2024-01-01"),
    a = saveSalary(e.id, e.version, base);
  assert.equal(total(effective(a)!.earnings), 3200066);
  assert.equal(netSalary(effective(a)!), 3000056);
  assert.throws(
    () =>
      validateSalary(a, {
        ...base,
        effective: "2025-01-01",
        reason: "Raise",
        earnings: [...base.earnings, ...base.earnings],
      }),
    /unique/,
  );
  assert.throws(
    () =>
      validateSalary(a, {
        ...base,
        effective: "2025-01-01",
        reason: "Raise",
        deductions: [{ name: "Charge", amount: 5000000 }],
      }),
    /cover/,
  );
  for (const invalid of ["-1", "0.123", "1e6", ""])
    assert.throws(() => paise(invalid));
  const p: SalaryRecord = {
    employeeName: e.name,
    ref: "FINAL-1",
    month: "2024-01",
    amount: 3000056,
    date: "2024-01-31",
    method: "Cash",
    status: "Paid",
    finalizedThrough: "2024-01-31",
  };
  assert.throws(
    () =>
      validateSalary(
        { ...a, payments: [p] },
        { ...base, effective: "2024-01-15", reason: "Change" },
      ),
    /adjustment/,
  );
  assert.throws(
    () =>
      validateSalary(
        { ...a, finalizedThrough: "2024-06-30" },
        { ...base, effective: "2024-06-01", reason: "Revision" },
      ),
    /adjustment/,
  );
  const b = saveSalary(a.id, a.version, {
    ...base,
    effective: "2090-01-01",
    reason: "Future revision",
    deductions: [],
  });
  assert.equal(effective(b)?.id, a.salaries[0].id);
  assert.equal(b.salaries.length, 2);
  assert.equal(netSalary(effective(b, "2090-01-01")!), 3200066);
  assert.equal(b.payments.length, 0);
  assert.deepEqual(postedSalaryExpenses([b]), []);
});
test("Directory counts, filters and incomplete gross estimates use active effective structures", () => {
  const src = employeeList(),
    all = directory(src, emptyFilters, "All Employees", "amount", true);
  const gross = src
    .filter((e) => employment(e) === "Active")
    .reduce(
      (n, e) => n + (effective(e) ? total(effective(e)!.earnings) : 0),
      0,
    );
  assert.equal(all.stats.payroll, gross);
  assert.equal(all.stats.total, src.length);
  assert.equal(all.rows.at(-1)?.amount, null);
  const r = directory(
    src,
    {
      ...emptyFilters,
      department: "Science",
      search: "emp-002",
      status: "Active",
      type: "Full-time",
    },
    "Teaching",
    "name",
    false,
  );
  assert.equal(r.rows[0]?.e.name, "Karthik Kumar");
  assert.equal(r.rows.length, 1);
  assert.equal(all.counts[1] + all.counts[2], src.length);
});
test("Sensitive preferences are masked, audited and independent of employment history", () => {
  const [e] = createEmployees([profile("E-STATUS")]),
    raw = "123456789012345";
  const a = savePreference(e.id, e.version, {
    method: "Bank Transfer",
    holder: e.name,
    bank: "Demo Bank",
    account: raw,
    ifsc: "ABCD0123456",
  });
  assert.ok(!JSON.stringify(a).includes(raw));
  assert.ok(!JSON.stringify(exportDirectory([a.id], true)).includes(raw));
  assert.equal(
    a.preference?.method === "Bank Transfer" && a.preference.last4,
    "2345",
  );
  const b = changeEmployment(
    a.id,
    a.version,
    false,
    "2025-01-31",
    "Resignation",
    "",
  );
  assert.equal(employment(b), "Inactive");
  assert.deepEqual(b.payments, e.payments);
  const c = changeEmployment(
    b.id,
    b.version,
    true,
    "2025-02-02",
    "Rejoined",
    "",
  );
  assert.equal(employment(c), "Active");
  assert.equal(employment(c, "2025-02-01"), "Inactive");
  assert.equal(c.employment.length, 2);
  assert.equal(c.activity.length, 4);
});
test("Document retrieval is restricted to its employee; school and operation permissions are enforced", async () => {
  const [e] = createEmployees([profile("E-DOC")]);
  await assert.rejects(
    uploadDocument(
      e.id,
      e.version,
      new File(["invalid"], "x.pdf"),
      "Appointment letter",
    ),
    /contents/,
  );
  const updated = await uploadDocument(
      e.id,
      e.version,
      new File(["%PDF-1.7 demo"], "letter.pdf"),
      "Appointment letter",
    ),
    id = updated.documents[0].id;
  assert.equal(await privateDocument(e.id, id).text(), "%PDF-1.7 demo");
  assert.throws(() => privateDocument("EMP-004", id), /unavailable/);
  employeeSession.grants.delete("documents");
  try {
    assert.throws(() => privateDocument(e.id, id), /restricted/);
  } finally {
    employeeSession.grants.add("documents");
  }
  const school = employeeSession.school;
  employeeSession.school = "other";
  try {
    assert.throws(() => employeeById(e.id), /restricted/);
  } finally {
    employeeSession.school = school;
  }
  assert.match(schoolDate(), /^\d{4}-\d{2}-\d{2}$/);
});
