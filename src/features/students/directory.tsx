"use client";
import { personal } from "@/services/settings";
import { schoolConfig } from "@/config/settings";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Ellipsis,
  Eye,
  FileDown,
  FileUp,
  Hourglass,
  Plus,
  Search,
  SlidersHorizontal,
  UserCheck,
  UsersRound,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Loading,
  Menu,
  Modal,
  Select,
  State,
  Stat,
} from "@/components/ui/primitives";
import { useStudents, useWorkspace } from "@/components/providers";
import {
  balance,
  money,
  number,
  paid,
  status,
  type Student,
  type Year,
} from "@/lib/finance";
import { saveStudents, studentKey } from "@/services/workspace";
import { Detail, tone, subscribeWide, wideSnapshot } from "./detail";
import { csv, ImportStudents, StudentForm } from "./forms";
const tabs = [
  "All Students",
  "With Outstanding",
  "Fully Paid",
  "Fee Setup Pending",
];
export function Students() {
  const params = useSearchParams(),
    { year } = useWorkspace();
  return (
    <Directory
      key={year + params.toString()}
      initialId={params.get("student")}
      initialGrade={params.get("class") || ""}
      initialStatus={params.get("status") || ""}
    />
  );
}
function Directory({
  initialId,
  initialGrade,
  initialStatus,
}: {
  initialId: string | null;
  initialGrade: string;
  initialStatus: string;
}) {
  const config = schoolConfig();
  const classes = useMemo(
    () => config.classes.filter((x) => x.active).map((x) => x.name),
    [config],
  );
  const { year, setYear } = useWorkspace(),
    query = useStudents(),
    rows = useMemo(() => query.data ?? [], [query.data]),
    asOf = year.slice(0, 4) + "-10-31",
    router = useRouter(),
    client = useQueryClient();
  const wide = useSyncExternalStore(subscribeWide, wideSnapshot, () => false);
  const [selection, select] = useState<string | null | undefined>(
      initialId ?? undefined,
    ),
    [tab, setTab] = useState(tabs[0]),
    [q, search] = useState(""),
    [grade, setGrade] = useState(initialGrade),
    [section, setSection] = useState(""),
    [enroll, setEnroll] = useState(""),
    [financial, setFinancial] = useState(initialStatus),
    [minimum, setMinimum] = useState(""),
    [maximum, setMaximum] = useState(""),
    [advanced, setAdvanced] = useState(false),
    [form, setForm] = useState<Student | "new" | null>(null),
    [imp, setImp] = useState(false),
    [archive, setArchive] = useState<Student | null>(null),
    [saving, setSaving] = useState(false),
    [sorting, setSorting] = useState<SortingState>([]),
    [pagination, setPagination] = useState(() => ({
      pageIndex: 0,
      pageSize: Number(personal().size),
    }));
  function reset() {
    search("");
    setGrade("");
    setSection("");
    setEnroll("");
    setFinancial("");
    setMinimum("");
    setMaximum("");
    setTab(tabs[0]);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }
  const selected =
    selection === undefined && wide
      ? rows.find(
          (s) =>
            (!initialGrade || s.grade === initialGrade) &&
            (!initialStatus || status(s, asOf) === initialStatus),
        )?.id
      : selection;
  const active = rows.find((s) => s.id === selected),
    outstanding = rows.filter((s) => balance(s) > 0).length,
    fully = rows.filter((s) => status(s, asOf) === "Fully Paid").length,
    pending = rows.filter((s) => !s.assigned).length;
  const filtered = useMemo(
    () =>
      rows.filter((s) => {
        const state = status(s, asOf),
          due = balance(s);
        return (
          (!grade || s.grade === grade) &&
          (!section || s.section === section) &&
          (!enroll ||
            (enroll === "Nonactive"
              ? s.enrollment !== "Active"
              : s.enrollment === enroll)) &&
          (!financial || state === financial) &&
          (!minimum || due >= Number(minimum) * 100) &&
          (!maximum || due <= Number(maximum) * 100) &&
          (s.name + " " + s.admission)
            .toLowerCase()
            .includes(q.trim().toLowerCase()) &&
          (tab === tabs[0] || (tab === tabs[1] ? due > 0 : state === tab))
        );
      }),
    [rows, grade, section, enroll, financial, minimum, maximum, q, tab, asOf],
  );
  const columns = useMemo<ColumnDef<Student>[]>(
    () => [
      { accessorKey: "admission", header: "Admission no." },
      {
        accessorKey: "name",
        header: "Student name",
        cell: (c) => <b>{c.row.original.name}</b>,
      },
      {
        id: "class",
        header: "Class",
        accessorFn: (s) =>
          classes.indexOf(s.grade) * 3 + ["A", "B", "C"].indexOf(s.section),
        cell: (c) => c.row.original.grade + " – " + c.row.original.section,
      },
      {
        accessorKey: "assigned",
        header: "Assigned fee",
        cell: (c) => money(c.row.original.assigned),
      },
      {
        id: "paid",
        header: "Paid",
        accessorFn: paid,
        cell: (c) => money(paid(c.row.original)),
      },
      {
        id: "due",
        header: "Current-year outstanding",
        accessorFn: balance,
        cell: (c) => (
          <span className={balance(c.row.original) > 0 ? "due" : ""}>
            {money(balance(c.row.original))}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (s) => status(s, asOf),
        cell: (c) => (
          <Badge tone={tone(String(c.getValue()))}>
            {String(c.getValue())}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row: { original: s } }) => (
          <div className="row-actions" onClick={(e) => e.stopPropagation()}>
            <button aria-label={"View " + s.name} onClick={() => select(s.id)}>
              <Eye size={15} />
            </button>
            <Menu
              label={"Actions for " + s.name}
              trigger={<Ellipsis size={16} />}
              items={[
                { label: "View Student", action: () => select(s.id) },
                { label: "Edit Student", action: () => setForm(s) },
                ...[
                  ["Collect Fees", "collect-fees"],
                  ["View Fee Ledger", "fee-ledger"],
                  ["View Receipts", "receipts"],
                ].map(([label, route]) => ({
                  label,
                  action: () => router.push("/" + route + "?student=" + s.id),
                })),
                ...(s.enrollment === "Active"
                  ? [{ label: "Archive Student", action: () => setArchive(s) }]
                  : []),
              ]}
            />
          </div>
        ),
      },
    ],
    [asOf, router, classes],
  );
  // The table instance is used only in this render. Its getters must read current filter state.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, pagination },
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (s) => s.id,
  });
  const dirty = !!(
      q ||
      grade ||
      section ||
      enroll ||
      financial ||
      minimum ||
      maximum ||
      tab !== tabs[0]
    ),
    count = table.getPageCount();
  function statFilter(type: string) {
    reset();
    if (type === "Overdue") setFinancial(type);
    else if (type === tabs[3]) setTab(type);
    else setEnroll(type);
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Students</h1>
          <p>Manage student records, fee assignments and financial details.</p>
        </div>
        <Select
          label="Academic year"
          value={year}
          onChange={(e) => setYear(e.target.value as Year)}
        >
          {schoolConfig()
            .academic.filter((y) => y.status !== "Draft")
            .map((y) => y.id)
            .map((y) => (
              <option key={y} value={y}>
                AY {y}
              </option>
            ))}
        </Select>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <State
          title="Unable to load student records"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : (
        <>
          <div className="stats student-stats">
            {[
              {
                label: "Total students",
                n: rows.length,
                icon: UsersRound,
                tone: "blue",
                f: "",
              },
              {
                label: "Active students",
                n: rows.filter((s) => s.enrollment === "Active").length,
                icon: UserCheck,
                tone: "green",
                f: "Active",
              },
              {
                label: "Overdue students",
                n: rows.filter((s) => status(s, asOf) === "Overdue").length,
                icon: CircleAlert,
                tone: "red",
                f: "Overdue",
              },
              {
                label: "Fee setup pending",
                n: pending,
                icon: Hourglass,
                tone: "amber",
                f: tabs[3],
              },
              {
                label: "Transferred / inactive",
                n: rows.filter((s) => s.enrollment !== "Active").length,
                icon: UserMinus,
                tone: "purple",
                f: "Nonactive",
              },
            ].map((k) => (
              <Stat
                key={k.label}
                label={k.label}
                value={number(k.n)}
                icon={k.icon}
                tone={k.tone}
                onClick={() => statFilter(k.f)}
              />
            ))}
          </div>
          <div className="directory-title">
            <h2>Student directory</h2>
            <div className="actions">
              <Button onClick={() => setImp(true)}>
                <FileUp size={16} />
                Import students
              </Button>
              <Button
                disabled={!filtered.length}
                onClick={() =>
                  csv(
                    "greenwood-students.csv",
                    table.getSortedRowModel().rows.map(({ original: s }) => ({
                      admission: s.admission,
                      name: s.name,
                      grade: s.grade,
                      section: s.section,
                      assigned_INR: s.assigned / 100,
                      paid_INR: paid(s) / 100,
                      outstanding_INR: balance(s) / 100,
                      status: status(s, asOf),
                    })),
                  )
                }
              >
                <FileDown size={16} />
                Export
              </Button>
              <Button variant="default" onClick={() => setForm("new")}>
                <Plus size={17} />
                Add student
              </Button>
            </div>
          </div>
          <div className={"directory " + (active ? "split" : "")}>
            <section className="panel directory-panel">
              <div className="tabs">
                {tabs.map((t, i) => (
                  <button
                    key={t}
                    aria-pressed={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {t}
                    <span>{[rows.length, outstanding, fully, pending][i]}</span>
                  </button>
                ))}
              </div>
              <div className="table-toolbar">
                <label className="table-search">
                  <Search size={15} />
                  <input
                    aria-label="Search students"
                    placeholder="Name or admission no."
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                {[
                  {
                    label: "Class",
                    value: grade,
                    change: setGrade,
                    options: classes,
                  },
                  {
                    label: "Section",
                    value: section,
                    change: setSection,
                    options: [
                      ...new Set(
                        schoolConfig()
                          .classes.filter((c) => !grade || c.name === grade)
                          .flatMap((c) => c.sections),
                      ),
                    ],
                  },
                  {
                    label: "Enrollment",
                    value: enroll,
                    change: setEnroll,
                    options: ["Active", "Transferred", "Inactive", "Nonactive"],
                  },
                ].map((f) => (
                  <Select
                    key={f.label}
                    label={f.label + " filter"}
                    value={f.value}
                    onChange={(e) => f.change(e.target.value)}
                  >
                    <option value="">{f.label}: All</option>
                    {f.options.map((o) => (
                      <option key={o} value={o}>
                        {o === "Nonactive" ? "Transferred / inactive" : o}
                      </option>
                    ))}
                  </Select>
                ))}
                <button
                  className={"icon-btn filter " + (advanced ? "on" : "")}
                  aria-label="Advanced filters"
                  aria-expanded={advanced}
                  onClick={() => setAdvanced(!advanced)}
                >
                  <SlidersHorizontal size={16} />
                </button>
                {dirty && (
                  <button className="text-link" onClick={reset}>
                    Reset
                  </button>
                )}
              </div>
              {advanced && (
                <div className="advanced">
                  <label>
                    Financial status
                    <Select
                      label="Financial status"
                      value={financial}
                      onChange={(e) => setFinancial(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      {[
                        "Outstanding",
                        "Fully Paid",
                        "Fee Setup Pending",
                        "Overdue",
                      ].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </Select>
                  </label>
                  {[
                    {
                      value: minimum,
                      change: setMinimum,
                      label: "Minimum due",
                    },
                    {
                      value: maximum,
                      change: setMaximum,
                      label: "Maximum due",
                    },
                  ].map(({ value, change, label }) => (
                    <label key={label}>
                      {label} (₹)
                      <input
                        type="number"
                        min="0"
                        value={value}
                        onChange={(e) => change(e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              )}
              <p id="student-scroll-help" className="student-scroll-help">Scroll horizontally to see all fee columns and actions.</p>
              <div
                className="table-scroll"
                tabIndex={0}
                aria-label="Student records table"
                aria-describedby="student-scroll-help"
              >
                <table>
                  <thead>
                    {table.getHeaderGroups().map((g) => (
                      <tr key={g.id}>
                        {g.headers.map((h) => (
                          <th
                            key={h.id}
                            className={"col-" + h.id}
                            aria-sort={
                              h.column.getIsSorted() === "asc"
                                ? "ascending"
                                : h.column.getIsSorted() === "desc"
                                  ? "descending"
                                  : undefined
                            }
                          >
                            {h.column.getCanSort() ? (
                              <button
                                onClick={h.column.getToggleSortingHandler()}
                              >
                                {String(h.column.columnDef.header)}
                                <ArrowDownUp size={11} />
                              </button>
                            ) : (
                              String(h.column.columnDef.header)
                            )}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((r) => (
                      <tr
                        key={r.id}
                        className={selected === r.id ? "selected" : ""}
                        tabIndex={0}
                        aria-label={"Open " + r.original.name}
                        onClick={() => select(r.id)}
                        onKeyDown={(e) => {
                          if (
                            e.target === e.currentTarget &&
                            (e.key === "Enter" || e.key === " ")
                          ) {
                            e.preventDefault();
                            select(r.id);
                          }
                        }}
                      >
                        {r.getVisibleCells().map((c) => (
                          <td key={c.id} className={"col-" + c.column.id}>
                            {flexRender(
                              c.column.columnDef.cell,
                              c.getContext(),
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!filtered.length && (
                <State
                  title={dirty ? "No matching students" : "No students yet"}
                >
                  {dirty ? (
                    <Button onClick={reset}>Clear filters</Button>
                  ) : (
                    "Add a student to begin."
                  )}
                </State>
              )}
              <footer className="pagination">
                <small>
                  {filtered.length
                    ? "Showing " +
                      (pagination.pageIndex * pagination.pageSize + 1) +
                      "–" +
                      Math.min(
                        (pagination.pageIndex + 1) * pagination.pageSize,
                        filtered.length,
                      ) +
                      " of " +
                      number(filtered.length)
                    : "0"}{" "}
                  students
                </small>
                <div>
                  <button
                    aria-label="Previous page"
                    disabled={!table.getCanPreviousPage()}
                    onClick={() => table.previousPage()}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <b>
                    {pagination.pageIndex + 1} / {Math.max(1, count)}
                  </b>
                  <button
                    aria-label="Next page"
                    disabled={!table.getCanNextPage()}
                    onClick={() => table.nextPage()}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
                <Select
                  label="Rows per page"
                  value={pagination.pageSize}
                  onChange={(e) => table.setPageSize(Number(e.target.value))}
                >
                  {[8, 15, 25, 50].map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </Select>
              </footer>
            </section>
            {active && (
              <Detail key={active.id} s={active} close={() => select(null)} />
            )}
          </div>
        </>
      )}
      {form && (
        <StudentForm
          student={form === "new" ? undefined : form}
          close={() => setForm(null)}
          onSaved={(id) => {
            setForm(null);
            reset();
            select(id);
          }}
        />
      )}
      {imp && <ImportStudents close={() => setImp(false)} />}{" "}
      {archive && (
        <Modal
          title="Archive student?"
          onClose={() => {
            if (!saving) setArchive(null);
          }}
        >
          <div className="dialog-body">
            <p>
              {archive.name} will be marked inactive. Their payment history and
              outstanding balance will remain on record.
            </p>
            <div className="actions">
              <Button disabled={saving} onClick={() => setArchive(null)}>
                Cancel
              </Button>
              <Button
                variant="default"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    const record = {
                      ...archive,
                      enrollment: "Inactive" as const,
                      activity: [
                        ...archive.activity,
                        { date: asOf, label: "Student archived" },
                      ],
                    };
                    client.setQueryData(
                      studentKey(year),
                      await saveStudents(year, [record], archive.id),
                    );
                    toast.success("Student archived.");
                    setArchive(null);
                  } catch (e) {
                    toast.error(
                      e instanceof Error
                        ? e.message
                        : "Unable to archive student.",
                    );
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                Archive student
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
