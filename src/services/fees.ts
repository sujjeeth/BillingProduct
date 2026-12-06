import { appendStaffAudit as appendAudit } from "./audit-store";
import { freezeSnapshot } from "@/lib/immutable";
import { effectiveSchoolDate, money } from "@/lib/finance";
import { access, actorId } from "./staff-access";
import { change, financialChange } from "@/features/audit/model";
import type { Student, Year } from "@/lib/finance";
import { seedCategories, seedStructures } from "@/mocks/fees";
import {
  assignmentState,
  eligible,
  mandatory,
  schoolDate,
  validate,
  type Category,
  type Configuration,
  type Structure,
} from "@/features/fees/model";
import { records, updateStudentRecords } from "./workspace";
interface Catalog {
  categories: Category[];
  structures: Structure[];
}
let catalog: Catalog = freezeSnapshot({
  categories: seedCategories,
  structures: seedStructures,
});
const listeners = new Set<() => void>();
export const getCatalog = () => catalog;
export const subscribeCatalog = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
function commit(next: Catalog) {
  const old = catalog;
  catalog = freezeSnapshot(next);
  for (const c of next.categories) {
    const prev = old.categories.find((x) => x.id === c.id);
    if (c !== prev)
      appendAudit({
        module: "fee-structure",
        type: "CATEGORY_UPDATED",
        category: "Configuration",
        entity: "Fee category",
        ref: c.id,
        changes: [
          change("Name", prev?.name ?? null, c.name),
          change("Active", prev ? String(prev.active) : null, String(c.active)),
        ],
      });
  }
  for (const s of next.structures) {
    const current = old.structures.find((x) => x.id === s.id);
    if (current === s) continue;
    const prev = current || old.structures.find((x) => x.id === s.parent);
    const ids = new Set(
      [...s.components, ...(prev?.components || [])].map((x) => x.category),
    );
    appendAudit({
      module: "fee-structure",
      type: "FEE_STRUCTURE_UPDATED",
      category: "Configuration",
      entity: "Fee structure",
      ref: s.id,
      actor: s.appliedRequest || s.applicationFailure ? undefined : s.author,
      authorizedBy: s.appliedRequest
        ? access.member(
            access.snapshot().requests.find((r) => r.id === s.appliedRequest)
              ?.revision?.approvedBy || "",
          )?.name
        : undefined,
      financialDate: s.effective,
      correlation: "fee/" + s.family,
      reason: s.reason,
      changes: [
        change("Status", prev?.status ?? null, s.status),
        ...(s.appliedRequest || s.applicationFailure
          ? [
              change(
                "Revision application",
                null,
                (s.appliedRequest ? "Applied · " : "Application failed · ") +
                  (s.appliedRequest || s.applicationFailure),
              ),
            ]
          : []),
        change("Effective date", prev?.effective ?? null, s.effective),
        ...[...ids].map((id) =>
          financialChange(
            next.categories.find((c) => c.id === id)?.name || "Fee component",
            prev?.components.find((c) => c.category === id)?.amount,
            s.components.find((c) => c.category === id)?.amount,
          ),
        ),
      ],
    });
  }
  listeners.forEach((cb) => cb());
}
export function saveCategory(c: Category) {
  const name = c.name.trim();
  if (name.length < 2)
    throw Error("Enter a category name of at least two characters.");
  if (
    catalog.categories.some(
      (x) => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw Error("A category with this name already exists.");
  const row = { ...c, name, id: c.id || crypto.randomUUID() };
  commit({
    ...catalog,
    categories: [...catalog.categories.filter((x) => x.id !== row.id), row],
  });
}
export function activeFor(year: Year, grade: string) {
  return catalog.structures.find(
    (x) => x.year === year && x.status === "Active" && x.grades.includes(grade),
  );
}
export function getStructure(id: string) {
  const row = catalog.structures.find((x) => x.id === id);
  if (!row) throw Error("Fee structure could not be found.");
  return row;
}
export function saveStructure(
  c: Configuration,
  activate: boolean,
  editId?: string,
  parentId?: string,
) {
  const previous = editId ? getStructure(editId) : undefined,
    parent = parentId
      ? getStructure(parentId)
      : previous?.parent
        ? getStructure(previous.parent)
        : undefined;
  if (activate && parent)
    throw Error(
      "Independent authorization is required to activate a fee revision.",
    );
  if (previous?.parent && parent?.id !== previous.parent)
    throw Error("Revision parent cannot change.");
  if (previous && previous.status !== "Draft")
    throw Error("Only drafts can be edited.");
  validate(c, catalog.categories, activate ? 2 : 0, !!parent);
  if (
    c.components.some((f) => f.amount < 0 || !Number.isSafeInteger(f.amount)) ||
    c.schedule.some((r) => r.amount < 0 || !Number.isSafeInteger(r.amount)) ||
    new Set(c.components.map((f) => f.category)).size !== c.components.length
  )
    throw Error(
      "Correct invalid amounts or duplicate fee categories before saving.",
    );
  if (
    parent &&
    (!revisionParent(parent) ||
      c.year !== parent.year ||
      c.grades.join() !== parent.grades.join() ||
      c.effective < parent.effective)
  )
    throw Error(
      "Revisions must retain the active version’s year and classes and a valid effective date.",
    );
  if (activate && c.effective > schoolDate(c.year))
    throw Error(
      "Choose an effective date on or before the demo financial day, or save a draft.",
    );
  if (
    activate &&
    catalog.structures.some(
      (s) =>
        s.id !== parent?.id &&
        (s.status === "Active" || s.retiredActive) &&
        s.year === c.year &&
        s.grades.some((g) => c.grades.includes(g)),
    )
  )
    throw Error(
      "An active structure already covers one of these classes. Create a revision from that structure.",
    );
  const id = previous?.id ?? crypto.randomUUID();
  const s: Structure = {
    ...structuredClone(configuration(c)),
    id,
    family: parent?.family ?? previous?.family ?? id,
    parent: parent?.id,
    version: parent ? parent.version + 1 : 1,
    status: activate ? "Active" : "Draft",
    generation: parent ? crypto.randomUUID() : undefined,
    updated: schoolDate(c.year),
    author: "Arun S",
  };
  if (
    previous?.parent &&
    JSON.stringify(configuration(previous)) === JSON.stringify(configuration(s))
  )
    return previous;
  if (previous?.parent) invalidateRevision(previous.id);
  const structures = catalog.structures.filter((x) => x.id !== id);
  commit({ ...catalog, structures: [s, ...structures] });
  return s;
}
export function revisionParent(s: Structure) {
  return s.status === "Active" || (s.retiredActive === true && !s.supersededBy);
}
function configuration(s: Configuration) {
  const {
    year,
    name,
    grades,
    description,
    components,
    plan,
    schedule,
    effective,
    reason,
  } = s;
  return {
    year,
    name,
    grades,
    description,
    components,
    plan,
    schedule,
    effective,
    reason,
  };
}
export function revisionDetails(id: string) {
  const draft = getStructure(id),
    parent = getStructure(draft.parent || "");
  if (
    draft.status !== "Draft" ||
    !revisionParent(parent) ||
    draft.family !== parent.family ||
    draft.version !== parent.version + 1 ||
    draft.year !== parent.year ||
    draft.grades.join() !== parent.grades.join()
  )
    throw Error(
      "The revision or its active parent has changed. Fresh review required.",
    );
  if (
    catalog.structures.some(
      (s) =>
        s.status === "Active" &&
        s.id !== parent.id &&
        s.year === draft.year &&
        s.grades.some((g) => draft.grades.includes(g)),
    )
  )
    throw Error("Another version already covers these classes.");
  validate(draft, catalog.categories, 2, true);
  const describe = (s: Structure) =>
    [
      s.name + " v" + s.version,
      s.year + " · " + s.grades.join(", "),
      "Effective " + s.effective,
      ...s.components.map(
        (c) =>
          (catalog.categories.find((x) => x.id === c.category)?.name ||
            c.category) +
          " " +
          money(c.amount) +
          (c.optional ? " (optional, due " + c.due + ")" : ""),
      ),
      ...s.schedule.map(
        (i) => i.name + " " + money(i.amount) + " due " + i.due,
      ),
      "Mandatory total " + money(mandatory(s)),
    ].join(" · ");
  const count = eligible(draft, records(draft.year)).filter(
    (r) => assignmentState(draft, r) === "Unassigned",
  ).length;
  return {
    fingerprint: JSON.stringify([
      parent.id,
      parent.version,
      configuration(parent),
      id,
      draft.version,
      draft.generation,
      configuration(draft),
    ]),
    original: describe(parent),
    proposal: describe(draft) + " · " + count + " unassigned eligible students",
    reason: draft.reason,
  };
}
export function requestRevision(id: string) {
  access.command(actorId, { action: "feeRevision", target: id });
  return access
    .snapshot()
    .requests.find(
      (r) => r.kind === "Fee structure revision" && r.target === id,
    )!;
}
function invalidateRevision(id: string) {
  for (const r of access
    .snapshot()
    .requests.filter(
      (r) =>
        r.target === id &&
        r.revision &&
        ["Approved", "Pending"].includes(r.status),
    ))
    access.command(r.by, { action: "invalidateRevision", id: r.id });
}
export function applyRevision(id: string, ref: string) {
  const draft = getStructure(id);
  const r = access
    .snapshot()
    .requests.find((x) => x.id === ref && x.target === id);
  if (
    process.env.NODE_ENV !== "development" ||
    !r?.revision?.approvedBy ||
    r.by === r.revision.approvedBy ||
    r.status !== "Approved"
  )
    throw Error(
      "An independently approved request for this revision is required.",
    );
  if (draft.appliedRequest === ref) return draft;
  if (Date.now() >= Date.parse(r.created) + 7 * 86400000) {
    access.expire();
    throw Error("Authorization expired.");
  }
  try {
    if (
      revisionDetails(id).fingerprint !== r.revision.fingerprint ||
      draft.effective > effectiveSchoolDate
    )
      throw Error("Review the changed proposal or its effective date.");
  } catch (error) {
    if (draft.status === "Draft" && draft.applicationFailure !== ref)
      commit({
        ...catalog,
        structures: catalog.structures.map((x) =>
          x.id === id ? { ...x, applicationFailure: ref } : x,
        ),
      });
    throw error;
  }
  const active: Structure = {
    ...draft,
    status: "Active",
    appliedRequest: ref,
    applicationFailure: undefined,
  };
  commit({
    ...catalog,
    structures: catalog.structures.map((s) =>
      s.id === id
        ? active
        : s.id === draft.parent
          ? { ...s, status: "Archived", supersededBy: id }
          : s,
    ),
  });
  return active;
}
export function archiveStructure(id: string) {
  const s = getStructure(id);
  if (
    s.status === "Active" &&
    catalog.structures.some((x) => x.parent === id && x.status === "Draft")
  )
    throw Error("Archive the outstanding revision draft first.");
  if (s.parent && s.status === "Draft") invalidateRevision(s.id);
  if (s.status === "Archived") throw Error("Already archived.");
  commit({
    ...catalog,
    structures: catalog.structures.map((x) =>
      x.id === id
        ? {
            ...x,
            status: "Archived",
            retiredActive: x.status === "Active",
            updated: schoolDate(x.year),
          }
        : x,
    ),
  });
}
export function copyDrafts(configs: Configuration[]) {
  if (!configs.length) throw Error("Select a structure to copy.");
  const drafts = configs.map((c) => {
    validate(c, catalog.categories, 2);
    const id = crypto.randomUUID();
    return {
      ...structuredClone(configuration(c)),
      id,
      family: id,
      parent: undefined,
      version: 1,
      status: "Draft" as const,
      author: "Arun S",
      updated: schoolDate(c.year),
    };
  });
  commit({ ...catalog, structures: [...drafts, ...catalog.structures] });
  return drafts;
}
export function obligation(s: Structure, options: string[]) {
  s = getStructure(s.id);
  if (s.status !== "Active" || (s.parent && !s.appliedRequest))
    throw Error("Choose an active fee structure.");
  const selected = new Set(options),
    available = s.components.filter((c) => c.optional);
  if (options.some((id) => !available.some((c) => c.category === id)))
    throw Error("Choose optional services from this structure.");
  const items = s.components
    .filter((c) => !c.optional || selected.has(c.category))
    .map((c) => ({
      name: catalog.categories.find((x) => x.id === c.category)!.name,
      amount: c.amount,
      optional: c.optional,
    }));
  const schedule = [
    ...s.schedule.map((r) => ({ ...r })),
    ...available
      .filter((c) => selected.has(c.category))
      .map((c) => ({
        name: catalog.categories.find((x) => x.id === c.category)!.name,
        amount: c.amount,
        due: c.due,
      })),
  ].sort((a, b) => a.due.localeCompare(b.due));
  return {
    assigned:
      mandatory(s) +
      available
        .filter((c) => selected.has(c.category))
        .reduce((n, c) => n + c.amount, 0),
    feeVersion: s.id,
    feeItems: items,
    feeSchedule: schedule,
    due: schedule[0].due,
  };
}
export function validateAssignment(s: Student) {
  const structure = activeFor(s.year, s.grade);
  if (!structure || structure.id !== s.feeVersion || s.enrollment !== "Active")
    throw Error(
      "Select the applicable active fee structure before assigning fees.",
    );
  const options = structure.components.filter(
    (c) =>
      c.optional &&
      s.feeItems?.some(
        (i) =>
          i.optional &&
          i.name ===
            catalog.categories.find((cat) => cat.id === c.category)?.name,
      ),
  );
  const snapshot = obligation(
    structure,
    options.map((c) => c.category),
  );
  if (
    Object.entries(snapshot).some(
      ([k, value]) =>
        JSON.stringify(s[k as keyof Student]) !== JSON.stringify(value),
    )
  )
    throw Error(
      "The fee assignment differs from the active approved schedule.",
    );
}
export function assignStudents(
  id: string,
  selection: ReadonlyMap<string, string[]>,
) {
  const s = getStructure(id);
  if (s.status !== "Active" || !selection.size)
    throw Error("Select unassigned students for an active structure.");
  const current = records(s.year),
    allowed = eligible(s, current),
    updates = new Map<string, Student>();
  for (const [sid, options] of selection) {
    const r = allowed.find((x) => x.id === sid);
    if (!r || assignmentState(s, r) !== "Unassigned")
      throw Error(
        "Selection changed. Review students with existing obligations.",
      );
    updates.set(sid, {
      ...r,
      ...obligation(s, options),
      assignedOn: effectiveSchoolDate,
      activity: [
        ...r.activity,
        {
          date: schoolDate(s.year),
          label: s.name + " v" + s.version + " assigned",
        },
      ],
    });
  }
  const updated = updateStudentRecords(
    s.year,
    current.map((r) => updates.get(r.id) ?? r),
  );
  for (const r of updates.values())
    appendAudit({
      module: "fee-structure",
      category: "Financial",
      type: "FEE_ASSIGNED",
      entity: "Student",
      ref: r.admission,
      amount: r.assigned,
      correlation: "fee/" + s.family,
      href: "/students?student=" + r.id,
      changes: [
        financialChange(
          "Assigned fees",
          current.find((x) => x.id === r.id)?.assigned,
          r.assigned,
        ),
      ],
    });
  return updated;
}
