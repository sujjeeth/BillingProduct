import { appendStaffAudit as appendAudit, auditSchool } from "./audit-store";
import { seedStudents } from "@/mocks/workspace";
import { validateAssignment } from "./fees";
import {
  effectiveSchoolDate,
  years,
  net,
  paid,
  type Year,
  type Student,
} from "@/lib/finance";
const data = new Map<string, Student[]>();
export const schoolId = auditSchool;
export const studentKey = (year: Year) => [schoolId, "students", year] as const;
const pause = () => new Promise((resolve) => setTimeout(resolve, 120));
export function records(year: Year) {
  if (!data.has(year))
    data.set(year, years.some((y) => y === year) ? seedStudents(year) : []);
  return data.get(year)!;
}
export async function listStudents(year: Year) {
  await pause();
  return records(year);
}
export function updateStudentRecords(year: Year, rows: Student[]) {
  const originals = new Map(records(year).map((s) => [s.id, s]));
  for (const row of rows) {
    const old = originals.get(row.id);
    if (old === row) continue;
    if (row.year !== year)
      throw Error("Student year differs from the register.");
    if (old?.assigned) {
      if (assignmentSnapshot(row) !== assignmentSnapshot(old))
        throw Error(
          "Existing student obligations require a separate authorized adjustment.",
        );
    } else if (row.assigned || row.feeVersion) validateAssignment(row);
  }
  data.set(year, rows);
  return rows;
}
function assignmentSnapshot(s: Student) {
  return JSON.stringify([
    s.assigned,
    s.feeVersion,
    s.feeItems,
    s.feeSchedule,
    s.due,
    s.assignedOn,
  ]);
}
export async function saveStudents(
  year: Year,
  items: Student[],
  editId?: string,
) {
  await pause();
  const current = records(year),
    admissions = new Set(
      current
        .filter((s) => s.id !== editId)
        .map((s) => s.admission.toUpperCase()),
    );
  if (editId && !current.some((s) => s.id === editId))
    throw Error("The student record could not be found.");
  const ids = new Set(current.filter((s) => s.id !== editId).map((s) => s.id));
  for (const s of items) {
    if (ids.has(s.id) || (editId && s.id !== editId))
      throw Error("Duplicate student record.");
    ids.add(s.id);
    const original = editId ? current.find((r) => r.id === editId) : undefined;
    if (
      original &&
      JSON.stringify(original.payments) !== JSON.stringify(s.payments)
    )
      throw Error(
        "Payment history changed. Reopen the student record before saving.",
      );
    if (
      original?.assigned &&
      (original.assigned !== s.assigned ||
        original.feeVersion !== s.feeVersion ||
        original.concession !== s.concession ||
        JSON.stringify(original.adjustments) !==
          JSON.stringify(s.adjustments) ||
        JSON.stringify(original.concessionRecord) !==
          JSON.stringify(s.concessionRecord))
    )
      throw Error(
        "This student already has financial obligations. Reopen the record to see the latest assignment.",
      );
    if (
      original?.assigned &&
      (JSON.stringify(original.feeItems) !== JSON.stringify(s.feeItems) ||
        JSON.stringify(original.feeSchedule) !==
          JSON.stringify(s.feeSchedule) ||
        original.due !== s.due ||
        original.assignedOn !== s.assignedOn)
    )
      throw Error(
        "This student already has financial obligations. Preserve their assigned schedule.",
      );
    if (!original?.assigned && (s.assigned || s.feeVersion))
      validateAssignment(s);
    if (s.year !== year || admissions.has(s.admission.toUpperCase()))
      throw Error("Admission number already exists in this academic year.");
    if (net(s) < paid(s))
      throw Error("Assigned fees must cover existing payments.");
    admissions.add(s.admission.toUpperCase());
  }
  items = items.map((s) => {
    const old = editId ? current.find((r) => r.id === editId) : undefined;
    return !old?.assigned && s.assigned
      ? { ...s, assignedOn: effectiveSchoolDate }
      : s;
  });
  const updated = editId
    ? current.map((s) => (s.id === editId ? items[0] : s))
    : [...items, ...current];
  data.set(year, updated);
  for (const s of items)
    appendAudit({
      module: "students",
      category: "Configuration",
      type: "STUDENT_SAVED",
      entity: "Student",
      ref: s.admission,
      title: editId ? "Student profile updated" : "Student registered",
      href: "/students?student=" + s.id,
      changes: [
        {
          field: "Class",
          before: current.find((x) => x.id === s.id)?.grade ?? null,
          after: s.grade,
        },
      ],
    });
  return updated;
}
