import {
  schoolConfig,
  configuredClasses,
  configuredYears,
} from "@/config/settings";
import { z } from "zod";
import { money, type Year, type Student } from "@/lib/finance";
export type Lifecycle = "Draft" | "Active" | "Archived";
export type Plan =
  "Annual payment" | "Term-wise payment" | "Custom installments";
export interface Category {
  id: string;
  name: string;
  description: string;
  active: boolean;
}
export interface ComponentFee {
  category: string;
  amount: number;
  optional: boolean;
  due: string;
}
export interface Installment {
  name: string;
  amount: number;
  due: string;
}
export interface Configuration {
  year: Year;
  name: string;
  grades: string[];
  description: string;
  components: ComponentFee[];
  plan: Plan;
  schedule: Installment[];
  effective: string;
  reason: string;
}
export interface Structure extends Configuration {
  id: string;
  family: string;
  version: number;
  status: Lifecycle;
  updated: string;
  author: string;
  parent?: string;
  generation?: string;
  appliedRequest?: string;
  applicationFailure?: string;
  supersededBy?: string;
  retiredActive?: boolean;
}
export const schoolDate = (year: Year) => year.slice(0, 4) + "-10-31";
export const className = (grade: string) =>
  ["LKG", "UKG"].includes(grade) ? grade : "Class " + grade;
export const total = (items: { amount: number }[]) =>
  items.reduce((sum, row) => sum + row.amount, 0);
export const mandatory = (s: Configuration) =>
  total(s.components.filter((c) => !c.optional));
export const optional = (s: Configuration) =>
  total(s.components.filter((c) => c.optional));
export const annualRange = (year: Year) => {
  const y = schoolConfig().academic.find((x) => x.id === year);
  return y
    ? [y.start, y.end]
    : [
        year.slice(0, 4) + "-04-01",
        String(Number(year.slice(0, 4)) + 1) + "-03-31",
      ];
};
export function validDate(value: string, year: Year) {
  const [a, b] = annualRange(year);
  return z.iso.date().safeParse(value).success && value >= a && value <= b;
}
export function splitSchedule(sum: number, rows: Installment[]) {
  return rows.map((r, i) => ({
    ...r,
    amount: Math.floor(sum / rows.length) + (i < sum % rows.length ? 1 : 0),
  }));
}
export function monthlySchedule(year: Year, sum: number) {
  const [start, end] = annualRange(year);
  const [y, m, day] = start.split("-").map(Number);
  const rows = [];
  for (let offset = 0; offset < 24; offset++) {
    const last = new Date(Date.UTC(y, m + offset, 0)).getUTCDate();
    const due = new Date(Date.UTC(y, m - 1 + offset, Math.min(day, last)))
      .toISOString()
      .slice(0, 10);
    if (due > end) break;
    rows.push({ name: "Month " + (offset + 1), due, amount: 0 });
  }
  return splitSchedule(sum, rows);
}
export function makeSchedule(
  year: Year,
  count: number,
  sum: number,
  plan: Plan,
) {
  const start = Number(year.slice(0, 4));
  return splitSchedule(
    sum,
    Array.from({ length: count }, (_, i) => {
      const date =
        count === 3
          ? Date.UTC(start, [5, 9, 12][i], 10)
          : Date.UTC(start, 5, 10 + Math.floor((i * 285) / count));
      return {
        name:
          plan === "Annual payment"
            ? "Annual payment"
            : (plan === "Term-wise payment" ? "Term " : "Installment ") +
              (i + 1),
        due: new Date(date).toISOString().slice(0, 10),
        amount: 0,
      };
    }),
  );
}
export function blank(year: Year, grade?: string): Configuration {
  return {
    year,
    name: "",
    grades: grade ? [grade] : [],
    description: "",
    components: [{ category: "tuition", amount: 0, optional: false, due: "" }],
    plan: "Term-wise payment",
    schedule: makeSchedule(year, 3, 0, "Term-wise payment"),
    effective: schoolDate(year),
    reason: "",
  };
}
export const basicSchema = z.object({
  name: z.string().trim().min(2).max(100),
  year: z.string().refine((y) => configuredYears().includes(y)),
  grades: z
    .array(z.string().refine((c) => configuredClasses().includes(c)))
    .min(1),
});
export function validate(
  c: Configuration,
  categories: Category[],
  stage: number,
  revision = false,
) {
  if (
    !basicSchema.safeParse(c).success ||
    new Set(c.grades).size !== c.grades.length
  )
    throw Error("Enter a structure name and select at least one class.");
  if (!validDate(c.effective, c.year))
    throw Error("Choose an effective date within the academic year.");
  if (revision && !c.reason.trim())
    throw Error("Enter a reason for this revision.");
  if (stage < 1) return;
  const used = new Set<string>();
  for (const f of c.components) {
    if (!categories.some((cat) => cat.id === f.category && cat.active))
      throw Error("Choose an active category for every component.");
    if (used.has(f.category))
      throw Error("Each fee category may appear only once.");
    used.add(f.category);
    if (!Number.isSafeInteger(f.amount) || f.amount <= 0 || f.amount > 1e11)
      throw Error("Enter a positive fee amount with up to two decimal places.");
    if (f.optional && !validDate(f.due, c.year))
      throw Error("Choose an optional fee due date within the academic year.");
  }
  if (!mandatory(c)) throw Error("Add at least one mandatory fee component.");
  if (stage < 2) return;
  if (
    !c.schedule.length ||
    c.schedule.length > 24 ||
    (c.plan === "Annual payment" && c.schedule.length !== 1)
  )
    throw Error("Choose a valid number of installments.");
  if (
    c.schedule.some(
      (r, i) =>
        !r.name.trim() ||
        !Number.isSafeInteger(r.amount) ||
        r.amount <= 0 ||
        !validDate(r.due, c.year) ||
        (i > 0 && r.due <= c.schedule[i - 1].due),
    )
  )
    throw Error(
      "Each installment needs a name, a positive amount and an increasing due date within the academic year.",
    );
  if (total(c.schedule) !== mandatory(c))
    throw Error("Payment schedule must match the mandatory annual fee.");
}
export function changeSummary(prior: Configuration, next: Configuration) {
  const result: string[] = [];
  if (prior.name !== next.name) result.push("Name changed to " + next.name);
  if (prior.description !== next.description)
    result.push("Internal description updated");
  if (JSON.stringify(prior.components) !== JSON.stringify(next.components))
    result.push(
      "Fee components updated · mandatory " +
        money(mandatory(prior)) +
        " → " +
        money(mandatory(next)) +
        ", optional " +
        money(optional(prior)) +
        " → " +
        money(optional(next)),
    );
  if (
    JSON.stringify(prior.schedule) !== JSON.stringify(next.schedule) ||
    prior.plan !== next.plan
  )
    result.push("Payment schedule updated");
  if (prior.effective !== next.effective)
    result.push("Effective date changed to " + next.effective);
  return result;
}
export function eligible(s: Structure, students: Student[]) {
  return students.filter(
    (r) =>
      r.year === s.year &&
      r.enrollment === "Active" &&
      s.grades.includes(r.grade),
  );
}
export function assignmentState(s: Structure, r: Student) {
  if (r.feeVersion === s.id) return "Assigned";
  if (r.assigned || r.payments.length || r.feeVersion || r.concession)
    return "Review required";
  return "Unassigned";
}
export function copyToYear(s: Configuration, year: Year): Configuration {
  const shift = Number(year.slice(0, 4)) - Number(s.year.slice(0, 4));
  const date = (d: string) =>
    d ? String(Number(d.slice(0, 4)) + shift) + d.slice(4) : "";
  return {
    ...structuredClone(s),
    year,
    effective: annualRange(year)[0],
    reason: "",
    components: s.components.map((c) => ({ ...c, due: date(c.due) })),
    schedule: s.schedule.map((r) => ({ ...r, due: date(r.due) })),
  };
}
