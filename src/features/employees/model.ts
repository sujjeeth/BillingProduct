import { z } from "zod";
export const departments = [
  "Mathematics",
  "Science",
  "Languages",
  "Humanities",
  "Arts",
  "Physical Education",
  "Administration",
  "Accounts",
  "Transport",
  "Library",
  "Facilities",
] as const;
export const categories = ["Teaching", "Non-Teaching"] as const;
export const types = ["Full-time", "Part-time", "Contract"] as const;
export const documentCategories = [
  "Appointment letter",
  "Salary configuration letter",
  "Salary revision letter",
  "Bank verification",
  "Financial supporting document",
] as const;
export function schoolDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
  .refine(
    (s) =>
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
    "Use a valid calendar date.",
  );
export const profileSchema = z.object({
  id: z
    .string()
    .trim()
    .toUpperCase()
    .max(32)
    .regex(/^(?:[A-Z0-9][A-Z0-9-]*)?$/, "Use letters, numbers or hyphens."),
  name: z.string().trim().min(2, "Enter the employee’s full name.").max(100),
  designation: z.string().trim().min(2, "Enter a designation.").max(80),
  department: z.enum(departments),
  category: z.enum(categories),
  type: z.enum(types),
  joined: dateSchema,
  mobile: z
    .string()
    .trim()
    .regex(/^(?:\+91[ -]?)?[6-9]\d{9}$/, "Enter a valid Indian mobile number."),
  email: z.union([z.literal(""), z.email()]),
  notes: z.string().trim().max(500),
});
export type Profile = z.infer<typeof profileSchema>;
export type Component = { name: string; amount: number };
export type Salary = {
  id: string;
  effective: string;
  earnings: Component[];
  deductions: Component[];
  reason: string;
  operator: string;
};
export type Preference =
  | { method: "Cash" }
  | { method: "Bank Transfer"; holder: string; bank: string; last4: string };
export type SalaryRecord = {
  branding?: import("@/config/settings").Branding;
  accountId?: string;
  accountName?: string;
  transaction?: string;
  notes?: string;
  operator?: string;
  key?: string;
  payload?: string;
  journal?: import("@/features/salary/model").Entry[];
  employeeName: string;
  month: string;
  date: string;
  ref: string;
  amount: number;
  method: string;
  status: string;
  finalizedThrough: string;
};
export type Activity = {
  detail?: string;
  at: string;
  operator: string;
  label: string;
  ref: string;
};
export type EmploymentChange = {
  date: string;
  active: boolean;
  reason: string;
  notes: string;
};
export type Employee = Profile & {
  monthlySalaries?: import("@/features/salary/model").Slip[];
  version: number;
  salaries: Salary[];
  employment: EmploymentChange[];
  payments: SalaryRecord[];
  finalizedThrough?: string;
  preference?: Preference;
  documents: {
    id: string;
    name: string;
    category: (typeof documentCategories)[number];
    at: string;
  }[];
  activity: Activity[];
};
export const total = (rows: Component[]) =>
  rows.reduce((n, r) => n + r.amount, 0);
export const netSalary = (s: Salary) => total(s.earnings) - total(s.deductions);
export function effective(e: Employee, day = schoolDate()) {
  return e.salaries
    .filter((s) => s.effective <= day)
    .sort((a, b) => b.effective.localeCompare(a.effective))[0];
}
export function employment(e: Employee, day = schoolDate()) {
  if (e.joined > day) return "Upcoming";
  return e.employment.filter((v) => v.date <= day).at(-1)?.active === false
    ? "Inactive"
    : "Active";
}
export function paise(s: string) {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(s.trim()))
    throw Error("Enter a non-negative amount with up to two decimal places.");
  const [r, p = ""] = s.trim().split(".");
  return Number(r) * 100 + Number(p.padEnd(2, "0"));
}
export function validateSalary(
  e: Employee,
  s: Pick<Salary, "effective" | "earnings" | "deductions" | "reason">,
) {
  dateSchema.parse(s.effective);
  if (s.effective < e.joined || employment(e, s.effective) !== "Active")
    throw Error("Choose an effective date within active employment.");
  if (e.salaries.some((v) => v.effective === s.effective))
    throw Error("A configuration already starts on this date.");
  if (
    (e.finalizedThrough && e.finalizedThrough >= s.effective) ||
    e.payments.some((p) => p.finalizedThrough >= s.effective)
  )
    throw Error("A finalized salary period requires an authorized adjustment.");
  if (e.salaries.length && !s.reason.trim())
    throw Error("Enter a reason for the revision.");
  if (s.earnings[0]?.name !== "Basic salary")
    throw Error("Include basic salary as the first earning.");
  const items = [...s.earnings, ...s.deductions],
    names = items.map((r) => r.name.trim().toLowerCase());
  if (
    items.length > 100 ||
    names.some((n) => !n || n.length > 80) ||
    new Set(names).size !== names.length
  )
    throw Error("Give each component a unique name.");
  if (
    items.some(
      (r) =>
        !Number.isSafeInteger(r.amount) ||
        r.amount < 0 ||
        r.amount > 99999999999,
    )
  )
    throw Error("Invalid component amount.");
  if (total(s.earnings) <= 0 || total(s.deductions) > total(s.earnings))
    throw Error(
      "Gross salary must be positive and cover recurring deductions.",
    );
}
export const emptyFilters = {
  search: "",
  department: "",
  type: "",
  setup: "",
  status: "",
};
export type Filters = typeof emptyFilters;
export const tabs = [
  "All Employees",
  "Teaching",
  "Non-Teaching",
  "Inactive",
] as const;
export type Tab = (typeof tabs)[number];
export function directory(
  employees: Employee[],
  f: Filters,
  tab: Tab,
  order: string,
  desc: boolean,
  day = schoolDate(),
) {
  const rows = employees.map((e) => {
    const salary = effective(e, day);
    return {
      e,
      id: e.id,
      name: e.name,
      department: e.department,
      designation: e.designation,
      amount: salary ? total(salary.earnings) : null,
      setup: salary ? "Configured" : "Pending",
      status: employment(e, day),
    };
  });
  const active = rows.filter((r) => r.status === "Active");
  const stats = {
    total: rows.length,
    active: active.length,
    pending: active.filter((r) => r.amount === null).length,
    payroll: active.reduce((a, r) => a + (r.amount ?? 0), 0),
  };
  const term = f.search.trim().toLowerCase(),
    filtered = rows.filter(
      (r) =>
        (r.name + " " + r.id).toLowerCase().includes(term) &&
        (!f.department || r.department === f.department) &&
        (!f.type || r.e.type === f.type) &&
        (!f.setup || r.setup === f.setup) &&
        (!f.status || r.status === f.status),
    );
  const matches = (r: (typeof rows)[number], t: Tab) =>
    t === "All Employees" ||
    (t === "Inactive" ? r.status === "Inactive" : r.e.category === t);
  const counts = tabs.map((t) => filtered.filter((r) => matches(r, t)).length);
  const sorted = filtered
    .filter((r) => matches(r, tab))
    .sort((a, b) => {
      if (order === "amount" && (a.amount === null || b.amount === null))
        return Number(a.amount === null) - Number(b.amount === null);
      const k = (
        ["name", "department", "designation", "setup", "status"].includes(order)
          ? order
          : "id"
      ) as "name" | "department" | "designation" | "setup" | "status" | "id";
      return (
        ((order === "amount"
          ? (a.amount ?? 0) - (b.amount ?? 0)
          : a[k].localeCompare(b[k], "en", { numeric: true })) ||
          a.id.localeCompare(b.id)) * (desc ? -1 : 1)
      );
    });
  return { stats, counts, rows: sorted };
}
export type DirectoryRow = ReturnType<typeof directory>["rows"][number];
