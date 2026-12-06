import { z } from "zod";
import {
  schoolConfig,
  publishConfig,
  profileSchema,
  docSchema,
  notifySchema,
  methods,
  docTypes,
  type Profile,
  type Format,
  type Doc,
  type ListKind,
  type Notifications,
  type Classification,
  type AcademicYear,
} from "@/config/settings";
import { actorId, permitted } from "./staff-access";
import { appendStaffAudit, auditSchool } from "./audit-store";
import { records, schoolId } from "./workspace";
import { balance } from "@/lib/finance";
import { getCatalog } from "./fees";
export const settingsKey = [schoolId, "settings"] as const;
export function readSettings(school = schoolId) {
  if (school !== auditSchool || !permitted("staff.manage"))
    throw Error("School configuration access denied.");
  return schoolConfig();
}
function save(
  key: string,
  patch: Parameters<typeof publishConfig>[0],
  version: number,
  changes: { field: string; before: string | null; after: string | null }[],
) {
  readSettings();
  publishConfig(patch, version);
  appendStaffAudit({
    module: "settings",
    category: "Configuration",
    type: "SETTING_CHANGED",
    title: key + " updated",
    ref: key,
    entity: "School setting",
    changes,
  });
}
function diffs(a: object, b: object) {
  return Object.entries(b)
    .filter(([k, v]) => v !== a[k as keyof typeof a])
    .map(([field, value]) => ({
      field,
      before:
        field === "logo"
          ? a[field as keyof typeof a]
            ? "Logo present"
            : "No logo"
          : String(a[field as keyof typeof a] ?? ""),
      after:
        field === "logo" ? (value ? "Logo present" : "No logo") : String(value),
    }));
}
export function saveProfile(raw: Profile, version: number) {
  const s = readSettings(),
    p = profileSchema.parse(raw);
  if (p.name !== s.profile.name)
    throw Error(
      "Official school name changes require independent authorization.",
    );
  save("School Profile", { profile: p }, version, diffs(s.profile, p));
}
export function saveFormat(doc: Doc, raw: Format, version: number) {
  const s = readSettings(),
    f = docSchema.parse(raw);
  if (!docTypes.includes(doc) || (doc !== "Fee receipt" && f.paper !== "A4"))
    throw Error("This template requires A4 paper.");
  save(
    "Receipts & Documents",
    { documents: { ...s.documents, [doc]: f } },
    version,
    diffs(s.documents[doc], f),
  );
}
export function saveMethods(values: string[], version: number) {
  const s = readSettings();
  if (!values.length || values.some((v) => !methods.some((m) => m === v)))
    throw Error("Enable at least one supported payment method.");
  save(
    "Financial Configuration",
    { paymentMethods: [...new Set(values)] },
    version,
    [
      {
        field: "Enabled methods",
        before: s.paymentMethods.join(", "),
        after: values.join(", "),
      },
    ],
  );
}
export function saveNotifications(raw: Notifications, version: number) {
  const s = readSettings(),
    v = notifySchema.parse(raw);
  save(
    "Notifications",
    { notifications: v },
    version,
    diffs(s.notifications, v),
  );
}
export function saveYear(input: AcademicYear, version: number) {
  const s = readSettings(),
    old = s.academic.find((y) => y.id === input.id);
  if (old && old.status !== "Draft")
    throw Error("Only a draft year can be edited.");
  const name = input.name.trim();
  if (
    !name ||
    !z.iso.date().safeParse(input.start).success ||
    !z.iso.date().safeParse(input.end).success ||
    input.start >= input.end
  )
    throw Error("Enter a name and valid start and end dates.");
  if (
    s.academic.some(
      (y) =>
        y.id !== input.id &&
        (y.name.toLowerCase() === name.toLowerCase() ||
          (input.start <= y.end && input.end >= y.start)),
    )
  )
    throw Error(
      "The year name or date range conflicts with another academic year.",
    );
  const y: AcademicYear = {
    ...input,
    name,
    id: old?.id || input.start.slice(0, 4) + "–" + input.end.slice(2, 4),
    status: "Draft",
  };
  if (!old && s.academic.some((x) => x.id === y.id))
    throw Error("The academic year identifier already exists.");
  save(
    "Academic Configuration",
    { academic: [...s.academic.filter((x) => x.id !== y.id), y] },
    version,
    [
      {
        field: "Academic year draft",
        before: old?.name || null,
        after: y.name + " · " + y.start + " – " + y.end,
      },
    ],
  );
}
export function transitionFacts(id: string) {
  const current = readSettings().academic.find((y) => y.status === "Active")!,
    rows = records(current.id);
  return {
    current: current.name,
    count: rows.length,
    outstanding: rows.reduce((n, s) => n + balance(s), 0),
    structures: getCatalog().structures.filter(
      (s) => s.year === id && s.status === "Active",
    ).length,
  };
}
export function classUsage(grade: string, section?: string) {
  return schoolConfig()
    .academic.flatMap((y) => records(y.id))
    .filter((s) => s.grade === grade && (!section || s.section === section))
    .length;
}
export function saveClasses(rows: Classification[], version: number) {
  const s = readSettings();
  const norm = (a: string) => a.trim().toLowerCase();
  if (
    rows.some(
      (c) =>
        !c.name.trim() ||
        !c.sections.length ||
        c.sections.some((x) => !x.trim()) ||
        new Set(c.sections.map(norm)).size !== c.sections.length,
    ) ||
    new Set(rows.map((c) => norm(c.name))).size !== rows.length
  )
    throw Error("Use unique, nonempty class and section names.");
  for (const c of s.classes) {
    const next = rows.find((x) => x.id === c.id);
    if (
      !next ||
      ((classUsage(c.name) ||
        getCatalog().structures.some((s) => s.grades.includes(c.name))) &&
        (next.name !== c.name || !next.active)) ||
      c.sections.some(
        (sec) => !next.sections.includes(sec) && classUsage(c.name, sec),
      )
    )
      throw Error(
        "Referenced classes and sections must retain their historical classification.",
      );
  }
  save("Academic Configuration", { classes: rows }, version, [
    {
      field: "Class directory",
      before: s.classes
        .map((x) => x.name + " " + x.sections.join("/"))
        .join(", "),
      after: rows
        .map(
          (x) =>
            x.name +
            " " +
            x.sections.join("/") +
            (x.active ? "" : " (archived)"),
        )
        .join(", "),
    },
  ]);
}
export function saveList(
  kind: ListKind,
  rows: ReturnType<typeof schoolConfig>["lists"][ListKind],
  version: number,
) {
  const s = readSettings();
  if (
    rows.some((x) => !x.name.trim()) ||
    new Set(rows.map((x) => x.name.trim().toLowerCase())).size !== rows.length
  )
    throw Error("Use unique category names within this scope.");
  save(
    "Financial Configuration",
    { lists: { ...s.lists, [kind]: rows } },
    version,
    [
      {
        field: kind,
        before: s.lists[kind].map((x) => x.name).join(", "),
        after: rows
          .map((x) => x.name + (x.active ? "" : " (inactive)"))
          .join(", "),
      },
    ],
  );
}
export const prefSchema = z.object({
  density: z.enum(["Comfortable", "Compact"]),
  date: z.enum(["School default", "DD/MM/YYYY", "YYYY-MM-DD"]),
  size: z.enum(["8", "15", "30", "50"]),
  reduce: z.boolean(),
});
export type Preferences = z.infer<typeof prefSchema>;
export const prefDefaults: Preferences = {
  density: "Comfortable",
  date: "School default",
  size: "8",
  reduce: false,
};
export function personal() {
  try {
    const r = prefSchema.safeParse(
      JSON.parse(
        localStorage.getItem("gw-prefs-" + schoolId + "-" + actorId) || "null",
      ),
    );
    return r.success ? r.data : prefDefaults;
  } catch {
    return prefDefaults;
  }
}
export function applyPersonal() {
  const p = personal();
  document.documentElement.dataset.density = p.density;
  document.documentElement.dataset.reduce = String(p.reduce);
  document.documentElement.dataset.dateFormat = p.date;
}
export function savePersonal(raw: Preferences) {
  const p = prefSchema.parse(raw);
  localStorage.setItem(
    "gw-prefs-" + schoolId + "-" + actorId,
    JSON.stringify(p),
  );
  applyPersonal();
  window.dispatchEvent(new Event("gw-preferences"));
}
