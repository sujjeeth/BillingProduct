"use client";
import { Concessions } from "@/features/operations/concessions";
import { configuredClasses, configuredYears } from "@/config/settings";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  CheckCheck,
  Clock3,
  Copy,
  Ellipsis,
  History,
  Layers3,
  Plus,
  Search,
  Settings2,
  UsersRound,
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
import { useWorkspace, useStudents } from "@/components/providers";
import { displayDate, money, type Student, type Year } from "@/lib/finance";
import { useAccess } from "@/features/access/shared";
import {
  revisionParent,
  applyRevision,
  archiveStructure,
} from "@/services/fees";
import { Editor, type EditorRequest } from "./editor";
import { Assignment } from "./assignment";
import { Categories, CopyYear } from "./management";
import {
  Breakdown,
  OptionalDates,
  Schedule,
  Totals,
  message,
  useCatalog,
} from "./shared";
import {
  assignmentState,
  blank,
  changeSummary,
  className,
  eligible,
  mandatory,
  optional,
  schoolDate,
  type Structure,
} from "./model";
const lifecycleTone = (status: string) =>
  status === "Active" ? "green" : status === "Draft" ? "blue" : "gray";
export function FeeStructurePage() {
  const classes = configuredClasses(),
    years = configuredYears();
  const { year, setYear } = useWorkspace(),
    query = useStudents(),
    { structures, categories } = useCatalog(),
    students = query.data ?? [];
  const requests = useAccess().requests;
  const requested = useSearchParams().get("assignClass") ?? "",
    targetClass = classes.includes(requested) ? requested : "",
    target = structures.find(
      (s) =>
        s.year === year &&
        s.status === "Active" &&
        s.grades.includes(targetClass),
    );
  const [tab, setTab] = useState("All classes"),
    [search, setSearch] = useState(""),
    [grade, setGrade] = useState(targetClass),
    [status, setStatus] = useState(""),
    [dialog, setDialog] = useState(target ? "assign" : ""),
    [editor, edit] = useState<EditorRequest | null>(null),
    [selected, select] = useState(target?.id ?? "");
  const items = structures.filter((s) => s.year === year),
    active = items.filter((s) => s.status === "Active"),
    configured = new Set(active.flatMap((s) => s.grades)),
    s = items.find((s) => s.id === selected);
  function reset() {
    setGrade("");
    setSearch("");
    setStatus("");
    setTab("All classes");
  }
  function open(id: string, mode: string) {
    select(id);
    setDialog(mode);
  }
  function draft(s: Structure, mode: "edit" | "duplicate" | "revise") {
    const parent =
      mode === "revise"
        ? s
        : mode === "edit"
          ? items.find((v) => v.id === s.parent)
          : undefined;
    edit({
      initial: {
        ...structuredClone(s),
        name: s.name + (mode === "duplicate" ? " (copy)" : ""),
        reason: mode === "revise" ? "" : s.reason,
        effective: mode === "revise" ? schoolDate(year) : s.effective,
      },
      editId: mode === "edit" ? s.id : undefined,
      parent,
      title:
        mode === "edit"
          ? "Edit draft"
          : mode === "duplicate"
            ? "Duplicate structure"
            : "Create revision",
    });
    setDialog("");
  }
  const rows = classes.flatMap((g) => {
    if (
      (grade && g !== grade) ||
      (tab === "Configured" && !configured.has(g)) ||
      (tab === "Setup pending" && configured.has(g))
    )
      return [];
    const matched = items.filter(
      (s) =>
        s.grades.includes(g) &&
        (status ? s.status === status : s.status !== "Archived"),
    );
    const base: { g: string; s?: Structure }[] = matched.map((s) => ({ g, s }));
    if (!matched.length && !configured.has(g) && !status) base.push({ g });
    return base.filter((r) =>
      (className(g) + " " + (r.s?.name ?? "Not configured"))
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    );
  });
  const create = (g?: string) =>
    edit({ initial: blank(year, g), title: "Create fee structure" });
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Fee Structure</h1>
          <p>Configure class-wise fees, installments and payment due dates.</p>
        </div>
        <div className="actions">
          <Concessions year={year}/>
          <Select
            label="Academic year"
            value={year}
            onChange={(e) => setYear(e.target.value as Year)}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                AY {y}
              </option>
            ))}
          </Select>
          <Button variant="default" onClick={() => create()}>
            <Plus size={16} />
            Create Fee Structure
          </Button>
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <State
          title="Unable to load student assignments"
          retry={query.refetch}
        />
      ) : (
        <>
          <div className="stats fee-stats">
            <Stat
              icon={BookOpen}
              tone="blue"
              label="Total classes"
              value={String(classes.length)}
            />
            <Stat
              icon={CheckCheck}
              tone="green"
              label="Fees configured"
              value={configured.size + " / " + classes.length}
            />
            <Stat
              icon={Clock3}
              tone="amber"
              label="Setup pending"
              value={String(classes.length - configured.size)}
            />
            <Stat
              icon={Layers3}
              tone="purple"
              label="Fee categories"
              value={String(categories.length)}
            />
          </div>
          <section className="panel fee-directory">
            <div className="card-heading">
              <div>
                <h2>Class-wise Fee Structures</h2>
                <p>
                  Manage fee configuration for each class and academic year.
                </p>
              </div>
              <div className="actions">
                <Button onClick={() => setDialog("copy")}>
                  <Copy size={15} />
                  Copy previous year
                </Button>
                <Button onClick={() => setDialog("categories")}>
                  <Settings2 size={15} />
                  Manage Categories
                </Button>
              </div>
            </div>
            <div className="tabs">
              {["All classes", "Configured", "Setup pending"].map((v, i) => (
                <button
                  key={v}
                  aria-pressed={v === tab}
                  onClick={() => setTab(v)}
                >
                  {v}
                  <span>
                    {
                      [
                        classes.length,
                        configured.size,
                        classes.length - configured.size,
                      ][i]
                    }
                  </span>
                </button>
              ))}
            </div>
            <div className="table-toolbar">
              <label className="table-search">
                <Search size={15} />
                <input
                  aria-label="Search fee structures"
                  placeholder="Search class or fee structure…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <Select
                label="Class filter"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
              >
                <option value="">All classes</option>
                {classes.map((g) => (
                  <option key={g} value={g}>
                    {className(g)}
                  </option>
                ))}
              </Select>
              <Select
                label="Structure status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Current structures</option>
                {["Active", "Draft", "Archived"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
              {(grade || search || status || tab !== "All classes") && (
                <button onClick={reset} className="text-link">
                  Reset filters
                </button>
              )}
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Class",
                      "Fee structure name",
                      "Annual fee",
                      "Installments",
                      "Students assigned",
                      "Status",
                      "Actions",
                    ].map((h) => (
                      <th
                        key={h}
                        className={h === "Annual fee" ? "amount" : ""}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ g, s }) => {
                    const roster = students.filter(
                        (r) => r.enrollment === "Active" && r.grade === g,
                      ),
                      assigned = s
                        ? roster.filter((r) => r.feeVersion === s.id).length
                        : 0,
                      coverage = roster.length ? assigned / roster.length : 0;
                    return (
                      <tr
                        key={g + (s?.id ?? "")}
                        className={s?.id === selected ? "selected" : ""}
                      >
                        <td>
                          <b>{className(g)}</b>
                        </td>
                        <td>
                          {s ? (
                            <button
                              className="fee-name"
                              onClick={() => open(s.id, "details")}
                            >
                              {s.name}
                            </button>
                          ) : (
                            <span className="muted">Not configured</span>
                          )}
                        </td>
                        <td className="amount">
                          {s ? money(mandatory(s)) : "—"}
                        </td>
                        <td>
                          {s
                            ? s.schedule.length +
                              (s.plan === "Term-wise payment"
                                ? " terms"
                                : " installment(s)")
                            : "—"}
                        </td>
                        <td>
                          <span
                            className="coverage"
                            title={
                              s?.status === "Active" && assigned < roster.length
                                ? "Assignment pending"
                                : "Assignment coverage"
                            }
                          >
                            {assigned} / {roster.length}
                            <i>
                              <em style={{ width: coverage * 100 + "%" }} />
                            </i>
                          </span>
                        </td>
                        <td>
                          <Badge tone={s ? lifecycleTone(s.status) : "amber"}>
                            {s?.supersededBy
                              ? "Superseded"
                              : (s?.status ?? "Setup pending")}
                          </Badge>
                          {s?.status === "Draft" && s.parent && (
                            <small>
                              {
                                requests.find(
                                  (r) => r.target === s.id && r.revision,
                                )?.status
                              }
                            </small>
                          )}
                        </td>
                        <td>
                          {s ? (
                            <Menu
                              label={"Actions for " + s.name}
                              trigger={<Ellipsis size={17} />}
                              items={[
                                {
                                  label: "View details",
                                  action: () => open(s.id, "details"),
                                },
                                ...(s.status === "Draft"
                                  ? [
                                      {
                                        label: "Edit draft",
                                        action: () => draft(s, "edit"),
                                      },
                                    ]
                                  : s.status === "Active"
                                    ? [
                                        {
                                          label: "Create revision",
                                          action: () => draft(s, "revise"),
                                        },
                                        {
                                          label: "Assign students",
                                          action: () => open(s.id, "assign"),
                                        },
                                      ]
                                    : []),
                                {
                                  label: "Duplicate structure",
                                  action: () => draft(s, "duplicate"),
                                },
                                {
                                  label: "View version history",
                                  action: () => open(s.id, "history"),
                                },
                                ...(s.status !== "Archived"
                                  ? [
                                      {
                                        label: "Archive structure",
                                        action: () => open(s.id, "archive"),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          ) : (
                            <button
                              className="text-link"
                              onClick={() => create(g)}
                            >
                              Configure fees
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <State title="No matching fee structures">
                <Button onClick={reset}>Reset filters</Button>
              </State>
            )}
            <footer className="fee-table-foot">
              <span>{rows.length} class configuration rows</span>
              <span>Greenwood demo workspace</span>
            </footer>
          </section>
        </>
      )}
      {editor && (
        <Editor
          request={editor}
          students={students}
          close={() => edit(null)}
          onSaved={(record) => {
            edit(null);
            if (record.year !== year) setYear(record.year);
            open(record.id, "details");
          }}
        />
      )}
      {dialog === "categories" && <Categories close={() => setDialog("")} />}{" "}
      {dialog === "copy" && (
        <CopyYear
          year={year}
          close={() => setDialog("")}
          onSaved={(y) => {
            setDialog("");
            reset();
            setYear(y);
          }}
        />
      )}
      {s && dialog === "assign" && (
        <Assignment
          s={s}
          students={students}
          close={() => setDialog("details")}
        />
      )}
      {s && dialog === "details" && (
        <Details
          s={s}
          students={students}
          close={() => setDialog("")}
          assign={() => setDialog("assign")}
          history={() => setDialog("history")}
          edit={() =>
            draft(
              s,
              revisionParent(s)
                ? "revise"
                : s.status === "Draft"
                  ? "edit"
                  : "duplicate",
            )
          }
          duplicate={() => draft(s, "duplicate")}
        />
      )}
      {s && dialog === "history" && (
        <Modal
          title="Version history"
          description={s.name + " · AY " + s.year}
          onClose={() => setDialog("details")}
        >
          <div className="dialog-body">
            {items
              .filter((v) => v.family === s.family)
              .sort((a, b) => b.version - a.version)
              .map((v) => (
                <article className="fee-inset fee-stack" key={v.id}>
                  <div className="fee-line">
                    <b>Version {v.version}</b>
                    <Badge tone={lifecycleTone(v.status)}>
                      {v.supersededBy ? "Superseded" : v.status}
                    </Badge>
                  </div>
                  <p>
                    Effective {displayDate(v.effective)} · {v.author}
                  </p>
                  <p>{v.reason || "Initial configuration"}</p>
                  {v.parent &&
                    items.find((x) => x.id === v.parent) &&
                    changeSummary(
                      items.find((x) => x.id === v.parent)!,
                      v,
                    ).map((t) => <small key={t}>{t}</small>)}
                </article>
              ))}
          </div>
        </Modal>
      )}
      {s && dialog === "archive" && (
        <Modal title="Archive fee structure?" onClose={() => setDialog("")}>
          <div className="dialog-body">
            <p>
              {s.name} will close to new assignments. Students already assigned
              retain their balances and schedules.
            </p>
            <div className="actions">
              <Button onClick={() => setDialog("")}>Cancel</Button>
              <Button
                variant="default"
                onClick={() => {
                  try {
                    archiveStructure(s.id);
                    setDialog("");
                    toast.success("Fee structure archived.");
                  } catch (e) {
                    toast.error(message(e));
                  }
                }}
              >
                Archive structure
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
function Details({
  s,
  students,
  close,
  assign,
  history,
  edit,
  duplicate,
}: {
  s: Structure;
  students: Student[];
  close: () => void;
  assign: () => void;
  history: () => void;
  edit: () => void;
  duplicate: () => void;
}) {
  const [tab, setTab] = useState("Overview"),
    [q, setQ] = useState(""),
    [filter, setFilter] = useState("");
  const request = useAccess().requests.find(
    (r) => r.revision && r.target === s.id,
  );
  const roster = eligible(s, students),
    assigned = students.filter((r) => r.feeVersion === s.id),
    list = [
      ...new Map([...assigned, ...roster].map((r) => [r.id, r])).values(),
    ].filter(
      (r) =>
        (r.name + " " + r.admission + " " + r.grade + " " + r.section)
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (!filter || assignmentState(s, r) === filter),
    );
  return (
    <Modal
      kind="form-drawer fee-drawer"
      title={s.name}
      description={s.grades.map(className).join(", ") + " · AY " + s.year}
      onClose={close}
    >
      <div className="fee-meta">
        <Badge tone={lifecycleTone(s.status)}>{s.status}</Badge>
        <small>
          Version {s.version}
          {s.supersededBy ? " · Superseded" : ""}
        </small>
        {request && (
          <Badge>
            {request.id} ·{" "}
            {s.appliedRequest === request.id
              ? "Applied"
              : request.status === "Approved" &&
                  s.applicationFailure === request.id
                ? "Application failed"
                : request.status === "Approved"
                  ? "Approved · awaiting application"
                  : request.status}
          </Badge>
        )}
        {s.status === "Draft" && request?.status === "Approved" && (
          <Button
            onClick={() => {
              try {
                applyRevision(s.id, request.id);
                toast.success("Authorized version activated.");
              } catch (error) {
                toast.error(message(error));
              }
            }}
          >
            Apply authorized revision
          </Button>
        )}
        <button className="text-link" onClick={history}>
          <History size={14} />
          Version history
        </button>
      </div>
      <div className="tabs">
        {["Overview", "Payment schedule", "Assigned students"].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="fee-scroll fee-stack" key={tab}>
        {tab === "Overview" ? (
          <>
            <Totals
              items={[
                ["Mandatory annual fee", money(mandatory(s))],
                ["Available optional fees", money(optional(s))],
                ["Fee components", String(s.components.length)],
                ["Students assigned", String(assigned.length)],
                ["Last updated", displayDate(s.updated)],
              ]}
            />
            {s.description && <p>{s.description}</p>}
            <h3>Fee breakdown</h3>
            <Breakdown c={s} />
          </>
        ) : tab === "Payment schedule" ? (
          <>
            <h3>{s.plan}</h3>
            <Schedule c={s} />
            <OptionalDates c={s} />
          </>
        ) : (
          <>
            <div className="fee-filters">
              <input
                aria-label="Search assignment roster"
                placeholder="Name or admission number"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <Select
                label="Assignment status"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {["Assigned", "Unassigned", "Review required"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
            </div>
            {list.map((r) => (
              <div key={r.id} className="fee-line">
                <span>
                  <b>{r.name}</b>
                  <small>
                    {r.admission} · {r.grade} – {r.section}
                  </small>
                </span>
                <Badge tone={r.feeVersion === s.id ? "green" : "gray"}>
                  {assignmentState(s, r)}
                </Badge>
              </div>
            ))}
            {!list.length && <State title="No matching students" />}
          </>
        )}
      </div>
      <footer className="form-footer">
        {s.status !== "Archived" && (
          <Button onClick={duplicate}>Duplicate</Button>
        )}
        <Button onClick={edit}>
          {s.status === "Draft"
            ? "Edit draft"
            : revisionParent(s)
              ? "Create revision"
              : "Duplicate structure"}
        </Button>
        {s.status === "Active" &&
          roster.some((r) => assignmentState(s, r) === "Unassigned") && (
            <Button variant="default" onClick={assign}>
              <UsersRound size={15} />
              Assign students
            </Button>
          )}
      </footer>
    </Modal>
  );
}
