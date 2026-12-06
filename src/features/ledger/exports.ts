import { adjusted, balance, type Student } from "@/lib/finance";
import { obligations } from "@/features/collections/model";
import { emptyFilters, statement } from "./model";
import {
  listApprovals,
  registerData,
  type RegisterQuery,
} from "@/services/ledger";
import { records } from "@/services/workspace";

export type Scope = "filtered" | "selected" | "individual" | "all";
interface Section {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}
export function report(
  q: RegisterQuery,
  scope: Scope,
  ids: string[],
  student?: Student,
) {
  const date = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const sections: Section[] = [];
  const context = [
    "Greenwood School",
    "Academic year " + q.year,
    "Generated " + date,
    "Amounts in INR",
  ];
  if (scope === "individual") {
    const s = records(q.year).find((r) => r.id === student?.id);
    if (!s) throw Error("Student record unavailable.");
    context.push(
      s.name + " · " + s.admission + " · Class " + s.grade + " – " + s.section,
      s.assigned
        ? "Outstanding INR " + (balance(s) / 100).toLocaleString("en-IN")
        : "Fee structure not assigned",
    );
    const entries = statement(s).lines;
    sections.push(
      {
        title: "Financial statement",
        columns: [
          "Date",
          "Description",
          "Reference",
          "Movement",
          "Running balance",
        ],
        rows: entries.map((t) => [
          t.date,
          t.type,
          t.ref,
          t.movement / 100,
          t.running / 100,
        ]),
      },
      {
        title: "Installments",
        columns: [
          "Installment",
          "Due",
          "Assigned",
          "Concession",
          "Paid",
          "Pending clearance",
          "Outstanding",
        ],
        rows: obligations(s).map((r) => [
          r.name,
          r.due,
          r.assigned / 100,
          r.concession / 100,
          r.paid / 100,
          r.reserved / 100,
          r.outstanding / 100,
        ]),
      },
      {
        title: "Adjustments and requests",
        columns: ["Date", "Type", "Reference", "Amount", "Status", "Reason"],
        rows: [
          ...entries
            .filter((t) => !["Fee Assignment", "Fee Payment"].includes(t.type))
            .map((t) => [
              t.date,
              t.type,
              t.ref,
              t.amount / 100,
              t.state,
              t.notes ?? "",
            ]),
          ...listApprovals(q.year)
            .filter((a) => a.studentId === s.id)
            .map((a) => [
              a.date,
              a.type,
              a.id,
              a.amount / 100,
              a.status,
              a.reason,
            ]),
        ],
      },
    );
    return { context, sections, count: 1, file: "Statement-" + s.admission };
  }
  const data = registerData({
    ...q,
    view: scope === "selected" ? "students" : q.view,
    filters: scope === "filtered" ? q.filters : emptyFilters,
    page: 0,
    size: Number.MAX_SAFE_INTEGER,
  });
  if (scope === "selected" || q.view === "students") {
    const selected = new Set(ids),
      rows = data.students.filter(
        (r) => scope !== "selected" || selected.has(r.id),
      );
    const students = new Map(records(q.year).map((s) => [s.id, s]));
    sections.push({
      title: "Student fee ledger",
      columns: [
        "Admission",
        "Student",
        "Class",
        "Gross assigned",
        "Concessions",
        "Adjustments",
        "Net assigned",
        "Net collected",
        "Outstanding",
        "Overdue",
      ],
      rows: rows.map((r) => {
        const s = students.get(r.id)!;
        return [
          r.admission,
          r.name,
          r.grade + " – " + r.section,
          ...(s.assigned
            ? [
                s.assigned,
                s.concession,
                adjusted(s),
                r.assigned,
                r.paid,
                r.balance,
                r.overdue,
              ].map((n) => n / 100)
            : Array<string>(7).fill("Not configured")),
        ];
      }),
    });
  } else {
    sections.push({
      title: "Fee transactions",
      columns: [
        "Financial date",
        "Reference",
        "Student",
        "Admission",
        "Type",
        "Method",
        "Amount",
        "Status",
      ],
      rows: data.transactions.map((t) => [
        t.date,
        t.ref,
        t.name,
        t.admission,
        t.type,
        t.method ?? "—",
        t.amount / 100,
        t.state,
      ]),
    });
  }
  if (scope === "filtered") {
    const labels = filterDescriptions(q);
    if (labels.length) context.push(labels.join(" · "));
  }
  return {
    context,
    sections,
    count: sections[0].rows.length,
    file: "Fee-ledger-" + q.year,
  };
}
export function filterDescriptions(q: RegisterQuery) {
  const f = q.filters,
    common = [
      ["Search", f.search],
      ["Class", f.grade],
      ["Section", f.section],
    ];
  const fields =
    q.view === "students"
      ? [
          ["Status", f.tab === "All Students" ? "" : f.tab],
          ["Minimum INR", f.minimum],
          ["Maximum INR", f.maximum],
          ["Enrollment", f.enrollment],
          ["Category", f.category],
        ]
      : [
          ["From", f.from],
          ["Through", f.until],
          ["Type", f.kind],
          ["Method", f.method],
          ["Status", f.state],
          ["Reference", f.reference],
        ];
  return [...common, ...fields]
    .filter(([, v]) => v)
    .map(([label, v]) => label + " · " + v);
}
export async function downloadReport(
  data: ReturnType<typeof report>,
  format: "Excel" | "PDF",
) {
  if (!data.count) throw Error("There are no records to export.");
  if (format === "Excel") {
    const { default: write } = await import("write-excel-file/browser");
    await write(
      data.sections.map((s) => ({
        sheet: s.title.slice(0, 31),
        data: [
          ...data.context.map((v) => [v]),
          [],
          s.columns.map((value) => ({
            value,
            fontWeight: "bold" as const,
            backgroundColor: "#E9EFF8",
          })),
          ...s.rows,
        ],
        columns: s.columns.map((c, i) => ({
          width: Math.min(
            42,
            Math.max(
              14,
              c.length + 2,
              ...s.rows.map((r) => String(r[i]).length + 1),
            ),
          ),
        })),
      })),
    ).toFile(data.file + ".xlsx");
    return;
  }
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape" });
  for (const [i, s] of data.sections.entries()) {
    if (i) doc.addPage();
    doc.setTextColor(20, 40, 66);
    doc.setFontSize(17);
    doc.text(s.title, 14, 17);
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(
      data.context.join("   |   "),
      265,
    ) as string[];
    doc.text(lines, 14, 25);
    autoTable(doc, {
      startY: 30 + lines.length * 4,
      head: [s.columns],
      body: s.rows.map((row) =>
        row.map((v) =>
          typeof v === "number"
            ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 })
            : v,
        ),
      ),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [27, 56, 99] },
      alternateRowStyles: { fillColor: [245, 248, 252] },
      showHead: "everyPage",
    });
  }
  doc.save(data.file + ".pdf");
}
