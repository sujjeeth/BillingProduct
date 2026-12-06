"use client";
import { personal } from "@/services/settings";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Download,
  Plus,
  Search,
  SlidersHorizontal,
  Ellipsis,
  Wallet,
  Coins,
  Clock3,
  UsersRound,
} from "lucide-react";
import { Grid, Pager } from "@/features/ledger/table";
import {
  Badge,
  Button,
  Loading,
  Select,
  Stat,
  State,
} from "@/components/ui/primitives";
import { initials, money, monthLabel } from "@/lib/finance";
import { departments, categories } from "@/features/employees/model";
import {
  allowed,
  employeeSnapshot,
  subscribeEmployees,
} from "@/services/employees";
import { getRow, listMonth, postingDay } from "@/services/salary-ledger";
import { schoolId } from "@/services/workspace";
import { Menu } from "@/components/ui/primitives";
import {
  tabs,
  blankFilters,
  register,
  monthRows,
  type Filters,
  type Row,
} from "./model";
import { Detail, Status, type Act, type Action } from "./detail";
import {
  Generate,
  DraftEditor,
  FinalizeDialog,
  CorrectionDialog,
  ExportDialog,
} from "./forms";
import { PaymentDialog } from "./payment";
import { SalaryDocument } from "./documents";

type Operation = {
  kind:
    | "generate"
    | "edit"
    | "finalize"
    | "pay"
    | "correct"
    | "document"
    | "export";
  rows: Row[];
  ref?: string;
};
type Controls = { ids: string[]; toggle: (id: string) => void; act: Act };
const Context = createContext<Controls | null>(null);
function Identity({ r }: { r: Row }) {
  const c = useContext(Context)!;
  return (
    <div className="emp-identity">
      <input
        type="checkbox"
        aria-label={"Select " + r.id}
        checked={c.ids.includes(r.id)}
        onChange={() => c.toggle(r.id)}
      />
      <span className="avatar" aria-hidden="true">
        {initials(r.name)}
      </span>
      <button
        className="emp-name"
        title={r.name}
        data-salary={r.id}
        onClick={() => c.act("view", r)}
      >
        <b>{r.name}</b>
        <small>
          {r.id} · {r.designation}
        </small>
      </button>
    </div>
  );
}
function Actions({ r }: { r: Row }) {
  const { act } = useContext(Context)!,
    items: { label: string; action: () => void }[] = [];
  function add(label: string, a: Action) {
    items.push({ label, action: () => act(a, r) });
  }
  add("View Salary Record", "view");
  if (r.state === "Draft") {
    add("Edit Draft", "edit");
    add("Review and Finalize", "finalize");
  } else if (r.state === "Finalized") {
    if (r.balance! > 0 && allowed("bank")) add("Record Payment", "pay");
    add("Salary Statement", "document");
    add("Payment History", "payment");
  } else if (r.period.config && !r.period.review)
    add("Generate Salary", "generate");
  add("View Employee", "employee");
  return (
    <Menu
      label={"Salary actions for " + r.id}
      trigger={<Ellipsis size={16} />}
      items={items}
    />
  );
}
const numberCols = [
  ["gross", "Gross Salary"],
  ["deductions", "Deductions"],
  ["net", "Net Payable"],
  ["paid", "Paid"],
  ["balance", "Balance"],
] as const;
const columns: ColumnDef<Row>[] = [
  {
    accessorKey: "name",
    header: "Employee",
    cell: ({ row }) => <Identity r={row.original} />,
  },
  ...numberCols.map(([k, title]): ColumnDef<Row> => ({
    accessorKey: k,
    header: title,
    cell: ({ row }) => {
      const v = row.original[k];
      return (
        <span
          title={
            row.original.state === "Draft" ? "Draft salary estimate" : title
          }
        >
          {v === null ? "—" : money(v)}
        </span>
      );
    },
  })),
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <Status s={row.original.status} />,
  },
  {
    id: "actions",
    header: "Actions",
    enableSorting: false,
    cell: ({ row }) => <Actions r={row.original} />,
  },
];
export function SalaryLedgerPage() {
  const params = useSearchParams(),
    m = params.get("month"),
    initial =
      m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)
        ? m
        : postingDay().date.slice(0, 7);
  return (
    <Workspace
      key={params.toString()}
      initial={initial}
      employee={params.get("employee") ?? ""}
      initialTab={
        params.get("tab") === "adjustments" ? "Adjustments" : "Breakdown"
      }
    />
  );
}
function Workspace({
  initial,
  employee,
  initialTab,
}: {
  initial: string;
  employee: string;
  initialTab: string;
}) {
  const [month, setMonth] = useState(initial);
  return (
    <Register
      key={month}
      month={month}
      setMonth={setMonth}
      employee={employee}
      initialTab={initialTab}
    />
  );
}
function Register({
  month,
  setMonth,
  employee,
  initialTab,
}: {
  month: string;
  setMonth: (s: string) => void;
  employee: string;
  initialTab: string;
}) {
  const router = useRouter(),
    [f, setF] = useState<Filters>({ ...blankFilters, search: employee }),
    [tab, setTab] = useState("All Employees"),
    [page, setPage] = useState(0),
    [size, setSize] = useState(() => Number(personal().size)),
    [sort, order] = useState({ order: "id", descending: false }),
    [ids, setIds] = useState<string[]>([]),
    [panel, open] = useState(employee),
    [pane, setPane] = useState(initialTab),
    [op, setOp] = useState<Operation | null>(null),
    [advanced, more] = useState(false);
  const opener = useRef<HTMLElement | null>(null),
    pop = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!advanced) return;
    function outside(e: PointerEvent) {
      if (!pop.current?.contains(e.target as Node)) more(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        more(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [advanced]);
  const source = useSyncExternalStore(
    subscribeEmployees,
    employeeSnapshot,
    employeeSnapshot,
  );
  const query = useQuery({
      queryKey: [schoolId, "salary-month", month],
      queryFn: () => {
        listMonth(month);
        return true;
      },
      staleTime: 0,
    }),
    all = allowed("salary") ? monthRows(source, month) : [],
    { rows, counts, stats } = register(
      all,
      f,
      tab,
      sort.order,
      sort.descending,
    ),
    n = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1)),
    visible = rows.slice(n * size, (n + 1) * size),
    selected = all.filter((r) => ids.includes(r.id)),
    drafts = selected.filter((r) => r.state === "Draft"),
    payable = selected.filter((r) => r.balance! > 0),
    r = all.find((r) => r.id === panel);
  function restore() {
    requestAnimationFrame(() => {
      const el = opener.current?.isConnected
        ? opener.current
        : document.querySelector<HTMLInputElement>(
            '[aria-label="Search salary records"]',
          );
      el?.focus({ preventScroll: true });
    });
  }
  function openPanel(id: string, t = "Breakdown") {
    setOp(null);
    setPane(t);
    open(id);
  }
  function close() {
    setOp(null);
    if (!panel) restore();
  }
  function act(a: Action, r: Row, ref?: string) {
    if (!panel && !op)
      opener.current = document.querySelector(
        '[data-salary="' + CSS.escape(r.id) + '"]',
      );
    if (a === "employee") {
      router.push("/employees?employee=" + encodeURIComponent(r.id));
      return;
    }
    if (["view", "payment", "adjustments"].includes(a)) {
      openPanel(
        r.id,
        a === "payment"
          ? "Payments"
          : a === "adjustments"
            ? "Adjustments"
            : "Breakdown",
      );
      return;
    }
    setOp({ kind: a as Operation["kind"], rows: [r], ref });
  }
  function top(kind: Operation["kind"], group = all) {
    opener.current = document.activeElement as HTMLElement;
    setOp({ kind, rows: group });
  }
  function update(k: keyof Filters, v: string) {
    setF((x) => ({ ...x, [k]: v }));
    setPage(0);
  }
  function choose(t: string) {
    setTab(t);
    setPage(0);
  }
  function field(k: keyof Filters, label: string, items: readonly string[]) {
    return (
      <Select
        label={label}
        value={f[k]}
        onChange={(e) => update(k, e.target.value)}
      >
        <option value="">{label} · All</option>
        {items.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </Select>
    );
  }
  const selectedKeys = (Object.keys(f) as (keyof Filters)[]).filter(
      (k) => f[k],
    ),
    percent = stats.net ? (100 * stats.paid) / stats.net : null;
  return (
    <div className="ledger-page emp-page salary-page">
      <div className="page-head">
        <div>
          <h1>Salary Ledger</h1>
          <p>Manage monthly salaries, payments and outstanding balances.</p>
        </div>
        <div className="actions">
          <label className="salary-month">
            Salary month
            <input
              aria-label="Salary month"
              type="month"
              value={month}
              onChange={(e) => {
                if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))
                  setMonth(e.target.value);
              }}
            />
          </label>
          <Button
            disabled={!allowed("export") || !all.length}
            onClick={() => top("export")}
          >
            <Download size={15} />
            Export
          </Button>
          <Button
            variant="default"
            disabled={!all.length || !allowed("salary")}
            onClick={() => top("generate")}
          >
            <Plus size={15} />
            Generate Salaries
          </Button>
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError || !allowed("salary") ? (
        <State
          title="Salary records unavailable"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : (
        <>
          <div className="ledger-stats emp-stats">
            <Stat
              icon={Wallet}
              label="Total Net Payable"
              value={money(stats.net)}
              caption="Finalized obligations"
            />
            <Stat
              icon={Coins}
              tone="green"
              label="Salary Paid"
              value={money(stats.paid)}
              caption="Settled payments"
            />
            <Stat
              icon={Clock3}
              tone="amber"
              label="Outstanding Salary"
              value={money(stats.balance)}
              caption="Finalized unpaid balance"
            />
            <Stat
              icon={UsersRound}
              tone="purple"
              label="Salary Setup Pending"
              value={String(stats.missing)}
              onClick={() => choose("Setup Pending")}
            />
          </div>
          <section className="panel salary-progress">
            <div>
              <b>
                {percent === null
                  ? stats.final
                    ? "No positive net payable"
                    : stats.drafts
                      ? "Awaiting finalization"
                      : "Not Generated"
                  : percent.toLocaleString("en-IN", {
                      maximumFractionDigits: 1,
                    }) + "% settled"}
              </b>
              <small>
                {stats.fully} paid · {stats.pending} pending or partial ·{" "}
                {stats.drafts} drafts · {stats.missing} setup pending
              </small>
            </div>
            <progress
              aria-label="Finalized salary paid"
              max={100}
              value={percent ?? 0}
            />
            {stats.incomplete > 0 && (
              <small>
                {stats.final + stats.drafts === 0
                  ? "No salaries generated for this month. Generate drafts to begin."
                  : `Month incomplete · ${stats.incomplete} employee records await setup, review or finalization.`}
              </small>
            )}
          </section>
          <section className="panel ledger-register salary-register">
            <header className="ledger-register-title">
              <div>
                <h2>Monthly Salary Register</h2>
                <p>
                  {monthLabel(month)}
                  {employee &&
                  f.search === employee &&
                  source.some((e) => e.id === employee)
                    ? " · " +
                      source.find((e) => e.id === employee)!.name +
                      " · " +
                      employee
                    : ""}
                </p>
              </div>
              <Badge>Demo workspace</Badge>
            </header>
            <div className="tabs ledger-tabs">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => choose(t)}
                >
                  {t}
                  <span>{counts[i]}</span>
                </button>
              ))}
            </div>
            <div className="receipt-tools emp-tools">
              <label className="table-search">
                <Search size={16} />
                <input
                  aria-label="Search salary records"
                  placeholder="Search employee name or ID…"
                  value={f.search}
                  onChange={(e) => update("search", e.target.value)}
                />
              </label>
              {field("department", "Department", departments)}
              {field("category", "Staff category", categories)}
              <div ref={pop} className="ledger-filter-wrap">
                <button
                  className="btn btn-outline"
                  ref={trigger}
                  aria-expanded={advanced}
                  onClick={() => more(!advanced)}
                >
                  <SlidersHorizontal size={15} />
                  More filters
                </button>
                {advanced && (
                  <div className="ledger-pop">
                    {field("payment", "Payment status", [
                      "Unpaid",
                      "Partially Paid",
                      "Paid",
                      "Not applicable",
                    ])}
                    {field("state", "Record status", [
                      "Not Generated",
                      "Draft",
                      "Finalized",
                    ])}
                    <Button
                      onClick={() => {
                        more(false);
                        trigger.current?.focus();
                      }}
                    >
                      Done
                    </Button>
                  </div>
                )}
              </div>
            </div>
            {(selectedKeys.length > 0 || tab !== "All Employees") && (
              <div className="receipt-chips">
                {selectedKeys.map((k) => (
                  <button
                    className="badge blue"
                    key={k}
                    onClick={() => update(k, "")}
                  >
                    {f[k]} ×
                  </button>
                ))}
                <button
                  className="text-link"
                  onClick={() => {
                    setF(blankFilters);
                    choose("All Employees");
                  }}
                >
                  Clear Filters
                </button>
              </div>
            )}
            <div className="salary-selection">
              <label>
                <input
                  aria-label="Select salary page"
                  type="checkbox"
                  checked={
                    !!visible.length && visible.every((r) => ids.includes(r.id))
                  }
                  onChange={(e) =>
                    setIds(
                      e.target.checked
                        ? [...new Set([...ids, ...visible.map((r) => r.id)])]
                        : ids.filter((id) => !visible.some((r) => r.id === id)),
                    )
                  }
                />{" "}
                Select page
              </label>
              {selected.length > 0 && (
                <>
                  <b>{selected.length} selected</b>
                  {drafts.length > 0 && (
                    <Button
                      disabled={drafts.length !== selected.length}
                      onClick={() => top("finalize", drafts)}
                    >
                      Finalize Selected Drafts
                    </Button>
                  )}
                  {payable.length > 0 && allowed("bank") && (
                    <Button onClick={() => top("pay", payable)}>
                      Record Multiple Payments ({payable.length})
                    </Button>
                  )}
                  <button className="text-link" onClick={() => setIds([])}>
                    Clear selection
                  </button>
                </>
              )}
            </div>
            <Context.Provider
              value={{
                ids,
                toggle: (id) =>
                  setIds((v) =>
                    v.includes(id) ? v.filter((x) => x !== id) : [...v, id],
                  ),
                act,
              }}
            >
              <Grid
                label="Monthly salary register"
                rows={visible}
                columns={columns}
                id={(r) => r.id}
                open={(r) => act("view", r)}
                empty={
                  !all.length
                    ? "No eligible employees"
                    : tab === "Pending" && !stats.balance
                      ? "No outstanding salaries"
                      : "No matching salary records"
                }
                q={sort}
                sort={(k) => {
                  order({
                    order: k,
                    descending: k === sort.order ? !sort.descending : false,
                  });
                  setPage(0);
                }}
                selected={(r) => ids.includes(r.id)}
                active={panel}
              />
            </Context.Provider>
            <Pager
              count={rows.length}
              page={n}
              size={size}
              selection={ids.length}
              change={setPage}
              resize={(s) => {
                setSize(s);
                setPage(0);
              }}
            />
          </section>
        </>
      )}
      {r && (
        <Detail
          key={r.id + pane}
          r={r}
          initial={pane}
          act={act}
          close={() => {
            open("");
            restore();
          }}
        />
      )}
      {op?.kind === "generate" && (
        <Generate month={month} rows={op.rows} ids={ids} close={close} />
      )}
      {op?.kind === "edit" && (
        <DraftEditor
          r={op.rows[0]}
          close={close}
          done={(review) => {
            const r = getRow(op.rows[0].id, month);
            if (review) setOp({ kind: "finalize", rows: [r] });
            else openPanel(r.id);
          }}
        />
      )}
      {op?.kind === "finalize" && (
        <FinalizeDialog
          rows={op.rows}
          close={close}
          done={() => {
            close();
            setIds([]);
          }}
        />
      )}
      {op?.kind === "pay" && (
        <PaymentDialog
          rows={op.rows}
          close={close}
          view={(id) => openPanel(id, "Payments")}
          another={() => {
            setOp(null);
            open("");
            setIds([]);
            setF(blankFilters);
            choose("All Employees");
            restore();
          }}
        />
      )}
      {op?.kind === "document" && (
        <SalaryDocument r={op.rows[0]} payment={op.ref} close={close} />
      )}
      {op?.kind === "correct" && (
        <CorrectionDialog r={op.rows[0]} pay={op.ref!} close={close} />
      )}
      {op?.kind === "export" && (
        <ExportDialog
          m={month}
          all={all}
          filtered={rows}
          ids={ids}
          close={close}
        />
      )}
    </div>
  );
}
