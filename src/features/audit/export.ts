import {
  authorizedAudit,
  canExportAudit,
  recordExport,
} from "@/services/audit";
import { downloadReport } from "@/features/ledger/exports";
import {
  dayAt,
  displayTime,
  matches,
  modules,
  titleOf,
  type Filters,
  type Entry,
} from "./model";
export const scopes = [
  "Current filtered records",
  "All authorized events in period",
  "Selected events",
  "Individual record history",
] as const;
export type Scope = (typeof scopes)[number];
export type ExportSpec = {
  scope: Scope;
  from: string;
  to: string;
  filters: Filters;
  selected: string[];
  record: string;
  format: "Excel" | "CSV" | "PDF";
};
const safe = (s: string) =>
  /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s;
export function exportRows(rows: Entry[], spec: ExportSpec) {
  return rows
    .filter((e) => {
      const date = dayAt(e.occurredAt);
      if (spec.scope === "Individual record history")
        return !!spec.record && e.correlation === spec.record;
      if (date < spec.from || date > spec.to) return false;
      if (spec.scope === "Selected events")
        return spec.selected.includes(e.eventId);
      return (
        spec.scope === "All authorized events in period" ||
        matches(e, spec.filters)
      );
    })
    .sort(
      (a, b) =>
        Date.parse(b.occurredAt) - Date.parse(a.occurredAt) ||
        b.sequence - a.sequence,
    );
}
export async function exportAudit(spec: ExportSpec) {
  if (!canExportAudit()) throw Error("Audit export permission denied.");
  const events = exportRows(authorizedAudit(), spec);
  if (!events.length)
    throw Error("No authorized events match this export scope.");
  const context = [
    "Greenwood School · Audit Logs",
    spec.scope,
    spec.scope === "Individual record history"
      ? "Record: " + spec.record
      : "Event period: " + spec.from + " to " + spec.to,
    "Generated " + displayTime(new Date().toISOString()) + " · Asia/Kolkata",
    ...(spec.scope === "Current filtered records"
      ? Object.entries(spec.filters)
          .filter(([, v]) => v)
          .map(([k, v]) => k + " = " + v)
      : []),
  ].map(safe);
  const columns = [
    "Audit reference",
    "Event time (IST)",
    "Activity",
    "Module",
    "Performed by",
    "Historical role",
    "Record",
    "Outcome",
    "Changes",
    "Reason",
    "Approval reference",
  ];
  const rows = events.map((e) =>
    [
      e.eventId,
      displayTime(e.occurredAt),
      titleOf(e),
      modules[e.module],
      e.actor,
      e.role || "Unavailable",
      [e.ref, e.relatedRef].filter(Boolean).join(" / "),
      e.outcome,
      [
        ...e.changes
          .filter((x) => x.before !== x.after)
          .map(
            (x) =>
              x.field +
              ": " +
              (x.before ?? "Absent") +
              " → " +
              (x.after ?? "Removed"),
          ),
        ...(e.granted || []).map((x) => "Granted " + x),
        ...(e.removed || []).map((x) => "Removed " + x),
      ].join(" | "),
      e.reason || "",
      e.approval || "",
    ].map(safe),
  );
  const file = "Greenwood-Audit-" + spec.from + "-" + spec.to;
  if (spec.format === "CSV") {
    const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
    const csv = [...context.map((s) => [s]), [], columns, ...rows]
      .map((row) => row.map(quote).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = file + ".csv";
    document.body.appendChild(a);
    try {
      a.click();
    } finally {
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } else {
    const plain = (s: string) =>
      spec.format === "PDF"
        ? s
            .replaceAll("₹", "INR ")
            .replaceAll("→", " to ")
            .replaceAll("·", " / ")
        : s;
    await downloadReport(
      {
        count: rows.length,
        file,
        context: context.map(plain),
        sections: [
          {
            title: "School audit history",
            columns,
            rows: rows.map((r) => r.map(plain)),
          },
        ],
      },
      spec.format,
    );
  }
  recordExport(rows.length, spec.format);
  return rows.length;
}
