import { employeeAudit } from "./audit-adapters";
import { access, actorId, permitted } from "./staff-access";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { schoolId } from "./workspace";
import { seedEmployees } from "@/mocks/employees";
import {
  effective,
  total,
  netSalary,
  profileSchema,
  dateSchema,
  validateSalary,
  employment,
  schoolDate,
  documentCategories,
  type Employee,
  type Profile,
  type Salary,
  type Preference,
} from "@/features/employees/model";

type Grant = "read" | "profile" | "salary" | "bank" | "documents" | "export";
export const employeeSession = {
  school: schoolId,
  get operator() {
    return access.member(actorId)?.name || "Unknown operator";
  },
  grants: new Set<Grant>([
    "read",
    "profile",
    "salary",
    "bank",
    "documents",
    "export",
  ]),
};
export const allowed = (grant: Grant) =>
  employeeSession.school === schoolId &&
  employeeSession.grants.has(grant) &&
  permitted(
    grant === "export"
      ? "report.export"
      : grant === "read"
        ? "salary.view"
        : "salary.record",
  );
function requireGrant(grant: Grant) {
  if (!allowed(grant))
    throw new ApiError(403, "Employee access is restricted for this school.");
}
let employees = seedEmployees();
const files = new Map<string, Blob>(),
  bankVault = new Map<string, { account: string; ifsc: string }>();
const listeners = new Set<() => void>();
export const subscribeEmployees = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
export function employeeList() {
  requireGrant("read");
  return employees;
}
const restrictedRows: Employee[] = [];
export function employeeSnapshot() {
  return allowed("read") ? employees : restrictedRows;
}
export async function loadEmployees() {
  return employeeList();
}
export function employeeById(id: string) {
  const e = employeeList().find((v) => v.id === id);
  if (!e) throw new ApiError(404, "Employee record unavailable.");
  return e;
}
function notify(next: Employee[]) {
  const oldRows = new Map(employees.map((e) => [e.id, e]));
  employees = next;
  for (const e of next)
    if (oldRows.get(e.id) !== e) employeeAudit(e, oldRows.get(e.id));
  listeners.forEach((cb) => cb());
}
const entry = (label: string, ref: string) => ({
  at: new Date().toISOString(),
  operator: employeeSession.operator,
  label,
  ref,
});
function current(id: string, version: number, grant: Grant) {
  requireGrant(grant);
  const e = employeeById(id);
  if (e.version !== version)
    throw new ApiError(
      409,
      "This record changed. Reopen it to review the latest version.",
    );
  return e;
}
function save(
  e: Employee,
  patch: Partial<Employee>,
  label: string,
  ref = e.id,
  detail?: string,
) {
  const updated = {
    ...e,
    ...patch,
    version: e.version + 1,
    activity: [{ ...entry(label, ref), detail }, ...e.activity],
  };
  notify(employees.map((r) => (r.id === e.id ? updated : r)));
  return updated;
}
// Validate every version before publishing a single new school snapshot.
export function commitPayroll(
  updates: {
    previous: Employee;
    patch: Pick<
      Partial<Employee>,
      "monthlySalaries" | "payments" | "finalizedThrough"
    >;
    label: string;
    ref: string;
  }[],
  grant: "salary" | "bank",
) {
  requireGrant(grant);
  if (!updates.length) return;
  const changed = new Map<string, Employee>();
  for (const u of updates) {
    const e = current(u.previous.id, u.previous.version, grant);
    if (changed.has(e.id)) throw Error("Select each employee once.");
    changed.set(e.id, {
      ...e,
      ...u.patch,
      version: e.version + 1,
      activity: [entry(u.label, u.ref), ...e.activity],
    });
  }
  notify(employees.map((e) => changed.get(e.id) ?? e));
}
export function createEmployees(profiles: Profile[]) {
  requireGrant("profile");
  if (!profiles.length || profiles.length > 1000)
    throw Error("Include 1–1,000 employees.");
  const ids = new Set(employees.map((e) => e.id));
  const next = profiles.map((raw) => {
    const p = profileSchema.parse(raw),
      id = p.id || "EMP-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    if (ids.has(id)) throw Error("Employee ID " + id + " already exists.");
    ids.add(id);
    return {
      ...p,
      id,
      version: 1,
      salaries: [],
      payments: [],
      employment: [],
      documents: [],
      activity: [entry("Employee registered", id)],
    } satisfies Employee;
  });
  notify([...employees, ...next]);
  return next;
}
export function updateProfile(id: string, version: number, p: Profile) {
  const e = current(id, version, "profile"),
    profile = profileSchema.parse(p);
  if (profile.id !== id) throw Error("The employee ID is permanent.");
  if (
    profile.joined !== e.joined &&
    e.finalizedThrough &&
    (profile.joined <= e.finalizedThrough || e.joined <= e.finalizedThrough)
  )
    throw Error("Joining date is locked by a finalized salary period.");
  if (
    e.salaries.some((s) => s.effective < profile.joined) ||
    e.employment.some((s) => s.date < profile.joined) ||
    e.payments.some((s) => s.finalizedThrough < profile.joined)
  )
    throw Error("Joining date conflicts with existing history.");
  return save(e, profile, "Employee information updated");
}
export function saveSalary(
  id: string,
  version: number,
  input: Pick<Salary, "effective" | "reason" | "earnings" | "deductions">,
) {
  const e = current(id, version, "salary");
  validateSalary(e, input);
  const salary = {
    ...structuredClone(input),
    id: "SAL-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
    operator: employeeSession.operator,
  };
  return save(
    e,
    {
      salaries: [...e.salaries, salary].sort((a, b) =>
        a.effective.localeCompare(b.effective),
      ),
    },
    e.salaries.length
      ? "Salary revision recorded"
      : "Salary structure configured",
    salary.id,
  );
}
export const bankSchema = z.object({
  holder: z.string().trim().min(2).max(100),
  bank: z.string().trim().min(2).max(100),
  account: z.string().regex(/^\d{9,18}$/, "Enter 9–18 account digits."),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter an 11-character IFSC code."),
});
export function savePreference(
  id: string,
  version: number,
  input:
    | { method: "Cash" }
    | ({ method: "Bank Transfer" } & z.infer<typeof bankSchema>),
) {
  const e = current(id, version, "bank");
  let preference: Preference;
  if (input.method === "Bank Transfer") {
    const { holder, bank, account, ifsc } = bankSchema.parse(input);
    bankVault.set(id, { account, ifsc });
    preference = {
      method: input.method,
      holder,
      bank,
      last4: account.slice(-4),
    };
  } else {
    bankVault.delete(id);
    preference = { method: "Cash" };
  }
  return save(e, { preference }, "Payment preferences updated");
}
export function changeEmployment(
  id: string,
  version: number,
  active: boolean,
  date: string,
  reason: string,
  notes: string,
) {
  const e = current(id, version, "profile");
  dateSchema.parse(date);
  if (!reason.trim() || date < e.joined || date > schoolDate())
    throw Error("Enter a reason and a date between joining and today.");
  if (e.finalizedThrough && date <= e.finalizedThrough)
    throw Error(
      "Employment changes within a finalized salary period require an authorized correction.",
    );
  const previous = e.employment.at(-1);
  if (previous && date < previous.date)
    throw Error("Choose a date on or after the previous status change.");
  if ((employment(e) === "Active") === active)
    throw Error("Employment status is already set.");
  return save(
    e,
    {
      employment: [
        ...e.employment,
        { date, active, reason: reason.trim(), notes: notes.trim() },
      ],
    },
    active ? "Employee reactivated" : "Employee marked inactive",
    e.id,
    [date, reason.trim(), notes.trim()].filter(Boolean).join(" · "),
  );
}
export async function uploadDocument(
  id: string,
  version: number,
  file: File,
  category: (typeof documentCategories)[number],
) {
  current(id, version, "documents");
  if (
    !documentCategories.includes(category) ||
    !file.size ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a PDF, PNG or JPEG up to 5 MB.");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer()),
    ext = file.name.split(".").at(-1)?.toLowerCase();
  const valid =
    ext === "pdf" && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
      ? "application/pdf"
      : ext === "png" && bytes.join(",") === "137,80,78,71,13,10,26,10"
        ? "image/png"
        : ["jpg", "jpeg"].includes(ext ?? "") &&
            bytes[0] === 255 &&
            bytes[1] === 216 &&
            bytes[2] === 255
          ? "image/jpeg"
          : "";
  if (!valid) throw Error("The file contents must match a PDF, PNG or JPEG.");
  const e = current(id, version, "documents"),
    doc = {
      id: crypto.randomUUID(),
      name: file.name,
      category,
      at: new Date().toISOString(),
    };
  files.set(doc.id, file.slice(0, file.size, valid));
  return save(
    e,
    { documents: [...e.documents, doc] },
    "Financial document uploaded",
    doc.id,
  );
}
export function privateDocument(id: string, docId: string) {
  requireGrant("documents");
  const e = employeeById(id),
    blob = files.get(docId);
  if (!e.documents.some((d) => d.id === docId) || !blob)
    throw Error("Document is unavailable.");
  return blob;
}
export function exportDirectory(ids: string[], withSalary: boolean) {
  requireGrant("export");
  if (withSalary) requireGrant("salary");
  const wanted = new Set(ids);
  const columns = [
    "Employee ID",
    "Employee name",
    "Designation",
    "Department",
    "Staff category",
    "Employment type",
    "Joining date",
    "Employment status",
    "Salary setup",
    ...(withSalary ? ["Monthly gross (INR)", "Estimated net (INR)"] : []),
  ];
  const rows = employeeList()
    .filter((e) => wanted.has(e.id))
    .map((e) => {
      const salary = effective(e);
      return [
        e.id,
        e.name,
        e.designation,
        e.department,
        e.category,
        e.type,
        e.joined,
        employment(e),
        salary ? "Configured" : "Pending",
        ...(withSalary
          ? [
              salary ? total(salary.earnings) / 100 : "",
              salary ? netSalary(salary) / 100 : "",
            ]
          : []),
      ];
    });
  return { title: "Employee Directory", columns, rows };
}
export function salaryPayments(list = employeeList()) {
  return list.flatMap((e) =>
    e.payments.map((p) => ({ ...p, employeeId: e.id })),
  );
}
export function postedSalaryExpenses(list: Employee[]) {
  return salaryPayments(list)
    .filter((p) => p.status === "Paid")
    .map((p) => ({
      ref: p.ref,
      date: p.date,
      vendor: p.employeeName,
      amount: p.amount,
    }));
}
