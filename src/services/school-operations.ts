import { transitionRows } from "@/features/operations/model";
import { disconnectionPreview } from "./bank-connections";
import { expiry as accountantExpiry } from "@/features/auth/service";
import { schoolConfig } from "@/config/settings";
import { getCatalog } from "./fees";
import { records, schoolId } from "./workspace";
import { access, actorId, permitted } from "./staff-access";
import { ApiError } from "@/lib/api";
import { effectiveSchoolDate, money } from "@/lib/finance";
import { eligible as paymentEligibility } from "@/features/ledger/model";
import { vendorSnapshot } from "./vendor-store";
import { invoiceRow } from "@/features/payables/model";
import { projectFees, summarizeFees } from "./reports";
import { parseAmount } from "@/features/collections/model";
import type {
  ConcessionInput,
  Mapping,
  Operation,
  OperationRecord,
  Outcome,
  Preview,
  RecordSource,
  TransitionInput,
} from "@/features/operations/model";
import type { QueryClient } from "@tanstack/react-query";
export const operationKey = (area: string, ...parts: string[]) =>
  [schoolId, actorId, "operations", area, ...parts] as const;
export function requireFixture() {
  if (process.env.NODE_ENV !== "development")
    throw new ApiError(503, "Backend integration unavailable.");
  if (!(accountantExpiry() > Date.now()))
    throw new ApiError(401, "Sign in again to continue.");
  if (
    !permitted("staff.manage") ||
    access.member(actorId)?.role !== "Accountant"
  )
    throw new ApiError(403, "Access to this school operation is restricted.");
}
export function requireInput(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ApiError(422, message);
}
export async function refreshSchool(client: QueryClient) {
  await client.invalidateQueries({ queryKey: [schoolId] });
}
export function transitionConfiguration() {
  requireFixture();
  const config = schoolConfig(),
    source = config.academic.find((y) => y.status === "Active")!;
  const sampleTarget = {
    id: "2027–28",
    name: "2027–28",
    start: "2027-04-01",
    end: "2028-03-31",
    status: "Draft" as const,
  };
  const targets = config.academic.filter((y) => y.start > source.end);
  const classes = config.classes.filter((c) => c.active);
  const roster = records(source.id).map((s, i) => ({
    id: s.id,
    name: s.name,
    admission: s.admission,
    grade: s.grade,
    section: s.section,
    outcome: (s.enrollment === "Transferred"
      ? "Withdraw"
      : s.enrollment === "Inactive"
        ? "Not continuing"
        : s.grade === "XII"
          ? "Graduate"
          : i === 1
            ? "Requires review"
            : i === 2
              ? "Repeat current class"
              : "Promote") as Outcome,
  }));
  const mappings: Mapping[] = classes.map((c, i) => ({
    from: c.name,
    to: classes[i + 1]?.name || "Graduated",
    section: "",
  }));
  return {
    source,
    targets: targets.length ? targets : [sampleTarget],
    classes,
    roster,
    mappings,
    last: "TR-DEMO-2025",
    arrears: summarizeFees(projectFees(records(source.id), effectiveSchoolDate))
      .outstanding,
  };
}
export function transitionPreview(input: TransitionInput): Preview {
  const c = transitionConfiguration(),
    target = c.targets.find((y) => y.id === input.destination);
  requireInput(
    input.source === c.source.id && target && target.start > c.source.end,
    "Choose a later destination year.",
  );
  requireInput(
    input.mappings.length === c.classes.length &&
      new Set(input.mappings.map((m) => m.from)).size === c.classes.length &&
      input.mappings.every(
        (m) =>
          c.classes.some((g) => g.name === m.from) &&
          (m.to === "Graduated" ||
            c.classes.some(
              (g) =>
                g.name === m.to &&
                (!m.section || g.sections.includes(m.section)),
            )),
      ),
    "Check the destination classes and sections.",
  );
  const rosterById = new Map(c.roster.map((r) => [r.id, r]));
  requireInput(
    new Set(input.exceptions.map((e) => e.id)).size ===
      input.exceptions.length &&
      input.exceptions.every(
        (e) =>
          rosterById.has(e.id) &&
          (e.outcome !== "Repeat current class" ||
            rosterById.get(e.id)?.grade === e.to) &&
          [
            "Promote",
            "Repeat current class",
            "Withdraw",
            "Graduate",
            "Not continuing",
            "Requires review",
          ].includes(e.outcome) &&
          (e.outcome !== "Promote" || c.classes.some((g) => g.name === e.to)) &&
          (!e.section ||
            c.classes.some(
              (g) => g.name === e.to && g.sections.includes(e.section),
            )),
      ),
    "Review the destination class and section for each exception.",
  );
  const resolved = transitionRows(c.roster, input);
  const structures = targetFees(target.id);
  const covered = new Set(structures.flatMap((s) => s.grades));
  const counts = new Map<Outcome, number>();
  const count = (outcome: Outcome) => counts.get(outcome) ?? 0;
  let assigning = 0;
  for (const row of resolved) {
    counts.set(row.outcome, count(row.outcome) + 1);
    if (
      (row.outcome === "Promote" || row.outcome === "Repeat current class") &&
      covered.has(row.to)
    )
      assigning++;
  }
  return {
    workflow: {
      kind: "Academic transition",
      target: c.source.id + " → " + target.id,
      year: c.source.id,
      reason: "",
      evidence: "",
      subjectIds: [],
      payload: JSON.stringify(input),
      facts: [
        ["Students", String(resolved.length)],
        ["Promoting", String(count("Promote"))],
        ["Repeating", String(count("Repeat current class"))],
        ["Graduating", String(count("Graduate"))],
        ["Leaving", String(count("Withdraw") + count("Not continuing"))],
        ["Unresolved students", String(count("Requires review"))],
        ["Existing arrears", money(c.arrears)],
        ["Eligible for target fees", String(assigning)],
        [
          "Missing target structures",
          String(count("Promote") + count("Repeat current class") - assigning),
        ],
        ["Proposed fee assignments", String(input.includeFees ? assigning : 0)],
      ],
    },
    version: JSON.stringify([
      c.source,
      target,
      c.roster,
      input,
      structures.map((s) => s.id),
    ]),
    warnings: ["Unmapped sections will remain unassigned."],
    blockers: [
      ...(count("Requires review")
        ? ["Resolve the student exceptions before submission."]
        : []),
      ...(input.includeFees && !assigning
        ? ["No eligible target-year fee assignments are available."]
        : []),
    ],
  };
}
export function targetFees(year: string) {
  requireFixture();
  const catalog = getCatalog().structures,
    existing = catalog.filter((s) => s.year === year && s.status === "Active");
  if (existing.length || year !== "2027–28") return existing;
  // Only the preview adapter sees these two sample offers. They cannot create an obligation.
  return catalog
    .filter(
      (s) =>
        s.year === "2026–27" &&
        ["I", "IX"].includes(s.grades[0]) &&
        s.status === "Active",
    )
    .map((s) => ({
      ...s,
      year,
      id: "offer-" + s.id,
      name: "Sample target offer · " + s.name,
    }));
}
export function concessionOptions(year: string) {
  requireFixture();
  return {
    students: records(year),
    categories: getCatalog().categories.filter((c) => c.active),
    groups: ["Scholarship review cohort"],
    types: ["Scholarship", "Sibling", "Hardship", "Other"],
  };
}
export function concessionPreview(v: ConcessionInput): Preview {
  const options = concessionOptions(v.year);
  requireInput(
    v.reason.trim() &&
      v.components.length &&
      v.components.every((id) => options.categories.some((c) => c.id === id)) &&
      options.types.includes(v.category),
    "Choose fee components, category and a reason.",
  );
  requireInput(
    /^\d{4}-\d{2}-\d{2}$/.test(v.effective) &&
      schoolConfig().academic.some(
        (y) =>
          y.id === v.year && v.effective >= y.start && v.effective <= y.end,
      ),
    "Choose an effective date in the academic year.",
  );
  const value = parseAmount(v.value);
  requireInput(
    Number.isSafeInteger(value) &&
      value > 0 &&
      (v.mode !== "Percentage" || value <= 10000),
    "Enter a positive amount or a percentage up to 100.",
  );
  const selected = options.students.filter((s, i) =>
    v.scope === "Entire class"
      ? s.grade === v.grade
      : v.scope === "Selected section"
        ? s.grade === v.grade && (v.sections ?? [v.section]).includes(s.section)
        : v.scope === "Approved group"
          ? v.group === options.groups[0] && i < 6
          : v.students.includes(s.id),
  );
  requireInput(
    selected.length &&
      (v.scope !== "Individual student" || selected.length === 1),
    "Choose eligible students for the requested scope.",
  );
  const names = options.categories
    .filter((c) => v.components.includes(c.id))
    .map((c) => c.name);
  const eligible = selected.filter(
    (s) =>
      s.enrollment === "Active" &&
      s.assigned &&
      s.feeItems?.some((f) => names.includes(f.name)),
  );
  const figures = summarizeFees(projectFees(eligible, effectiveSchoolDate));
  const delta = eligible.reduce((n, s) => {
    const basis = (s.feeItems || [])
      .filter((f) => names.includes(f.name))
      .reduce((a, f) => a + f.amount, 0);
    return (
      n +
      (v.mode === "Fixed amount"
        ? Math.min(basis, value)
        : Number((BigInt(basis) * BigInt(value)) / 10000n))
    );
  }, 0);
  const balance = figures.outstanding - delta;
  const needsCreditReview = eligible.some((s) => {
    const basis = (s.feeItems || [])
      .filter((f) => names.includes(f.name))
      .reduce((a, f) => a + f.amount, 0);
    const requested =
      v.mode === "Fixed amount"
        ? Math.min(basis, value)
        : Number((BigInt(basis) * BigInt(value)) / 10000n);
    return projectFees([s], effectiveSchoolDate)[0]?.outstanding < requested;
  });
  return {
    workflow: {
      kind: "Fee concession",
      target:
        v.scope === "Individual student"
          ? selected[0].admission
          : v.scope +
            " · " +
            (v.scope === "Approved group"
              ? v.group
              : v.scope === "Selected section"
                ? v.grade + " " + (v.sections ?? [v.section]).join(", ")
                : v.scope === "Entire class"
                  ? v.grade
                  : selected.length + " students"),
      year: v.year,
      reason: v.reason,
      evidence: v.evidence,
      subjectIds: selected.map((s) => s.id),
      payload: JSON.stringify(v),
      facts: [
        ["Concession type", v.category + " · " + v.mode],
        ["Gross assigned", money(figures.gross)],
        ["Existing concessions", money(figures.concession)],
        ["Proposed group / individual concession", money(delta)],
        ["Revised net payable", money(figures.payable - delta)],
        ["Already settled", money(figures.collected)],
        ["Remaining outstanding", money(Math.max(0, balance))],
        ["Credit review", needsCreditReview ? "Required" : "None indicated"],
        ["Eligible students", String(eligible.length)],
        [
          "Ineligible students",
          selected
            .filter((s) => !eligible.includes(s))
            .map((s) => s.name)
            .join(", ") || "None",
        ],
      ],
    },
    version: JSON.stringify([v, figures, delta]),
    warnings: [],
    blockers: eligible.length
      ? []
      : ["No selected student has an eligible assigned component."],
  };
}
export function enrollments(id: string, year: string) {
  requireFixture();
  const original = records(year).find((s) => s.id === id);
  requireInput(original, "Student unavailable.");
  return schoolConfig().academic.flatMap((y) =>
    records(y.id)
      .filter((s) => s.admission === original.admission)
      .map((s) => ({
        year: y.name,
        grade: s.grade,
        section: s.section,
        status: s.enrollment,
        graduation: "No finalized outcome supplied",
      })),
  );
}
export function arrears(year: string, student: string) {
  requireFixture();
  const current = records(year).find((s) => s.id === student);
  requireInput(current, "Student unavailable in this academic year.");
  const rows = schoolConfig()
    .academic.filter((y) => y.id <= year)
    .flatMap((y) =>
      projectFees(
        records(y.id).filter((s) => s.admission === current.admission),
        effectiveSchoolDate,
      ).map((r) => ({ ...r, year: y.id })),
    );
  const latest = summarizeFees(rows.filter((r) => r.year === year)),
    prior = summarizeFees(rows.filter((r) => r.year !== year)).outstanding;
  return { rows, current: latest, prior, combined: latest.outstanding + prior };
}
export function correctionSource(
  kind: "Credit adjustment" | "Vendor refund",
  year: string,
  subject: string,
  ref: string,
): RecordSource {
  requireFixture();
  if (kind === "Vendor refund") {
    const book = vendorSnapshot(),
      invoice = book.invoices.find((i) => i.id === ref && i.vendor === subject);
    requireInput(
      invoice && invoice.state === "Posted",
      "Posted invoice unavailable.",
    );
    const row = invoiceRow(book, invoice, effectiveSchoolDate);
    const fiscal = schoolConfig().academic.filter(
      (y) => y.start <= row.date && row.date <= y.end,
    );
    requireInput(
      fiscal.length === 1 && fiscal[0].id === year,
      "Check the academic year configured for this invoice.",
    );
    const accounts = [
      ...new Set(
        row.payments
          .filter((p) => p.settlement === "Settled")
          .map((p) => p.account),
      ),
    ];
    return {
      ref,
      year,
      type: "Vendor invoice",
      date: row.date,
      account: accounts.join(", ") || "Unavailable",
      status: row.payStatus,
      amount: row.total,
      eligible: row.paid,
      subject,
    };
  }
  const student = records(year).find((s) => s.id === subject),
    payment = student?.payments.find((p) => p.ref === ref);
  requireInput(student && payment, "Original payment is unavailable.");
  const receipt = payment.posting?.receipt || payment.importedReceipt;
  return {
    ref,
    year,
    type: "Fee payment",
    date: payment.date,
    account: receipt?.account || "Opening ledger",
    status: receipt?.status || "Settled",
    amount: payment.amount,
    eligible: paymentEligibility(payment).remaining,
    subject,
  };
}
export function correctionPreview(
  source: RecordSource,
  kind: "Credit adjustment" | "Vendor refund",
  input: {
    amount: string;
    reason: string;
    evidence: string;
    account: string;
    obligation: string;
  },
): Preview {
  source = correctionSource(kind, source.year, source.subject, source.ref);
  requireInput(
    input.account === source.account,
    "Original account changed. Refresh this record.",
  );
  const value = parseAmount(input.amount);
  requireInput(
    value > 0 && Number.isSafeInteger(value) && value <= source.eligible,
    "Enter an amount within the returned eligible balance.",
  );
  requireInput(
    input.reason.trim() && input.obligation.trim(),
    "A reason and related obligation are required.",
  );
  return {
    workflow: {
      kind,
      year: source.year,
      target: source.ref,
      subjectIds: [source.subject],
      reason: input.reason,
      evidence: input.evidence,
      payload: JSON.stringify({ source, input }),
      facts: [
        ["Original transaction", source.ref],
        ["Type / status", source.type + " · " + source.status],
        ["Original financial date", source.date],
        ["Original account", source.account],
        ["Original amount", money(source.amount)],
        ["Eligible amount", money(source.eligible)],
        ["Requested amount", money(value)],
        ["Related obligation", input.obligation],
        ["Account", input.account],
        [
          "Cash impact",
          kind === "Credit adjustment"
            ? "No cash movement"
            : "Requires separate confirmed settlement",
        ],
        [
          "Reports and history",
          "Original reference retained. Refresh on confirmed application.",
        ],
      ],
    },
    version: JSON.stringify(source),
    warnings: [],
    blockers: [],
  };
}
export function submitWorkflow(preview: Preview, key: string, reason: string) {
  requireFixture();
  requireInput(
    !preview.blockers.length && reason.trim(),
    "Resolve blocking issues and provide a reason.",
  );
  const w = preview.workflow;
  if (
    w.kind === "Bank disconnection" &&
    JSON.stringify(disconnectionPreview(w.target)) !== JSON.stringify(preview)
  )
    throw new ApiError(409, "Connection changed. Review again.");
  if (w.kind === "Academic transition" || w.kind === "Fee concession") {
    const fresh =
      w.kind === "Academic transition"
        ? transitionPreview(JSON.parse(w.payload))
        : concessionPreview(JSON.parse(w.payload));
    if (
      JSON.stringify(fresh) !== JSON.stringify(preview) ||
      fresh.blockers.length
    )
      throw new ApiError(409, "The preview is stale. Review a fresh preview.");
  }
  if (w.kind === "Vendor refund" || w.kind === "Credit adjustment") {
    const { source, input } = JSON.parse(w.payload) as {
      source: RecordSource;
      input: Parameters<typeof correctionPreview>[2];
    };
    if (
      JSON.stringify(correctionPreview(source, w.kind, input)) !==
      JSON.stringify(preview)
    )
      throw new ApiError(
        409,
        "Financial record changed. Request a new preview.",
      );
  }
  access.command(actorId, { action: "workflow", value: { ...w, reason }, key });
  return access.snapshot().requests.find((r) => r.workflow?.key === key)!.id;
}
export function operationHistory(
  kind: Operation,
  year: string,
  subject?: string,
): OperationRecord[] {
  requireFixture();
  const live = access
    .snapshot()
    .requests.filter(
      (r) =>
        r.workflow &&
        r.kind === kind &&
        r.workflow.year === year &&
        (!subject || r.workflow.subjectIds.includes(subject)),
    )
    .map((r) => ({
      ...r.workflow!,
      id: r.id,
      created: r.created,
      requester: access.member(r.by)?.name || r.by,
      approval: r.status,
      execution: "Not applied" as const,
      activity: access
        .snapshot()
        .events.filter((e) => e.ref === r.id)
        .map((e) => e.at + " · " + e.label),
    }));
  if (kind === "Bank disconnection") return live;
  const invoice =
    kind === "Vendor refund" ? vendorSnapshot().invoices[0] : undefined;
  const student = kind === "Vendor refund" ? undefined : records(year)[0];
  const statuses: OperationRecord["execution"][] =
    kind === "Academic transition"
      ? [
          "Completed",
          "Processing",
          "Partially completed",
          "Failed",
          "Preview ready",
          "Requires review",
          "Draft",
        ]
      : ["Applied", "Not applied", "Failed", "Superseded", "Processing"];
  const examples: OperationRecord[] = statuses.map((execution, i) => ({
    id:
      kind === "Academic transition" && i === 0
        ? "TR-DEMO-2025"
        : "SAMPLE-" + kind.split(" ")[0] + "-" + (i + 1),
    kind,
    year,
    target:
      kind === "Academic transition"
        ? "2025–26 → 2026–27"
        : invoice?.id || student?.admission || "Archived record",
    reason: "Synthetic historical " + kind.toLowerCase(),
    evidence: "Demo case file",
    subjectIds: invoice ? [invoice.vendor] : student ? [student.id] : [],
    payload: "",
    created: "2026-04-01T04:30:00Z",
    requester: "Demo accountant",
    approval: ["Draft", "Requires review", "Preview ready"].includes(execution)
      ? "Draft"
      : "Approved",
    execution,
    retryable: ["Failed", "Partially completed"].includes(execution),
    facts:
      kind === "Academic transition"
        ? [
            [
              "Processed students",
              execution === "Completed"
                ? "24"
                : execution === "Partially completed"
                  ? "20"
                  : "0",
            ],
            [
              "Failed students",
              execution === "Partially completed" ? "4" : "0",
            ],
            ["Completion date", execution === "Completed" ? "2026-04-02" : "—"],
          ]
        : [
            ["Original amount", money(6000000)],
            ["Approved amount", money(500000)],
            [
              "Related record",
              execution === "Applied" ? "DEMO-ADJ-04" : "Awaiting application",
            ],
          ],
    activity: ["2026-04-01 · Requested", "Development response · " + execution],
  }));
  const base = examples[0];
  for (const approval of ["Rejected", "Expired", "Cancelled"] as const)
    examples.push({
      ...base,
      id: base.id + "-" + approval,
      approval,
      execution: "Not applied",
      activity: ["Development response · " + approval],
    });
  return [
    ...live,
    ...examples.filter((r) => !subject || r.subjectIds.includes(subject)),
  ];
}
export function retryTransition(ref: string, year: string) {
  requireFixture();
  requireInput(
    operationHistory("Academic transition", year).some(
      (r) => r.id === ref && r.retryable,
    ),
    "This operation is not retryable.",
  );
  return (
    "Retry requested for " +
    ref +
    " in the development fixture. Awaiting execution status."
  );
}
