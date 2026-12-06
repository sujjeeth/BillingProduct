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
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  UsersRound,
  UserCheck,
  ClipboardClock,
  Wallet,
  Upload,
  Download,
  Plus,
  Search,
  SlidersHorizontal,
  Ellipsis,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Loading,
  Menu,
  Select,
  State,
  Stat,
} from "@/components/ui/primitives";
import { Grid, Pager } from "@/features/ledger/table";
import { initials, money } from "@/lib/finance";
import {
  allowed,
  employeeSnapshot,
  loadEmployees,
  subscribeEmployees,
} from "@/services/employees";
import { schoolId } from "@/services/workspace";
import {
  directory,
  emptyFilters,
  tabs,
  departments,
  types,
  type DirectoryRow,
  type Tab,
  type Filters,
  type Employee,
} from "./model";
import {
  Detail,
  EmploymentBadge,
  SetupBadge,
  ledgerUrl,
  type Act,
} from "./details";
import { ProfileForm, SalaryForm, StatusForm, PaymentForm } from "./forms";
import { ImportDialog, ExportDialog } from "./transfers";
type Control = {
  act: Act;
  ids: string[];
  toggle: (id: string) => void;
  all: boolean;
  toggleAll: () => void;
};
const TableContext = createContext<Control | null>(null);
function SelectPage() {
  const c = useContext(TableContext)!;
  return (
    <input
      aria-label="Select page"
      type="checkbox"
      checked={c.all}
      onChange={c.toggleAll}
    />
  );
}
function NameCell({ row: r }: { row: DirectoryRow }) {
  const c = useContext(TableContext)!;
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
        data-employee={r.id}
        className="emp-name"
        onClick={() => c.act("view", r.e)}
        title={r.name}
      >
        <b>{r.name}</b>
        <small>{r.id}</small>
      </button>
    </div>
  );
}
function Actions({ r }: { r: DirectoryRow }) {
  const c = useContext(TableContext)!;
  const items: { label: string; action: () => void }[] = [];
  function add(label: string, a: Parameters<Act>[0]) {
    items.push({ label, action: () => c.act(a, r.e) });
  }
  add("View Employee", "view");
  if (allowed("profile")) add("Edit Employee", "edit");
  if (allowed("salary"))
    add(r.e.salaries.length ? "Revise Salary" : "Configure Salary", "salary");
  add("View Salary Ledger", "ledger");
  if (allowed("bank")) add("Manage Payment Details", "bank");
  if (allowed("profile") && r.status !== "Upcoming")
    add(
      r.status === "Inactive" ? "Reactivate Employee" : "Mark Inactive",
      "status",
    );
  return (
    <Menu
      label={"Actions for " + r.id}
      items={items}
      trigger={<Ellipsis size={16} />}
    />
  );
}
const cols: ColumnDef<DirectoryRow>[] = [
  {
    accessorKey: "name",
    header: "Employee",
    cell: ({ row }) => <NameCell row={row.original} />,
  },
  { accessorKey: "designation", header: "Designation" },
  { accessorKey: "department", header: "Department" },
  {
    accessorKey: "amount",
    header: "Monthly Gross Salary",
    cell: ({ row }) =>
      row.original.amount === null ? (
        <span className="emp-muted">Not configured</span>
      ) : (
        <b>{money(row.original.amount)}</b>
      ),
  },
  {
    accessorKey: "setup",
    header: "Salary Setup",
    cell: ({ row }) => (
      <SetupBadge configured={row.original.setup === "Configured"} />
    ),
  },
  {
    accessorKey: "status",
    header: "Employment Status",
    cell: ({ row }) => <EmploymentBadge state={row.original.status} />,
  },
  {
    id: "actions",
    header: "Actions",
    enableSorting: false,
    cell: ({ row }) => <Actions r={row.original} />,
  },
];
const labels: Record<keyof Filters, string> = {
  search: "Search",
  department: "Department",
  type: "Employment type",
  setup: "Salary setup",
  status: "Employment status",
};
type Dialog =
  | { kind: "edit" | "salary" | "status" | "bank"; e: Employee }
  | { kind: "create" | "import" | "export" };
export function EmployeeRegister() {
  const params = useSearchParams();
  return (
    <Register key={params.toString()} initial={params.get("employee") ?? ""} />
  );
}
function Register({ initial }: { initial: string }) {
  const router = useRouter(),
    [f, setF] = useState({ ...emptyFilters }),
    [tab, setTab] = useState<Tab>("All Employees"),
    [page, paginate] = useState(0),
    [size, resize] = useState(() => Number(personal().size)),
    [sort, setSort] = useState({ order: "id", descending: false }),
    [ids, setIds] = useState<string[]>([]),
    [opened, open] = useState(initial),
    [pane, setPane] = useState("Overview"),
    [modal, show] = useState<Dialog | null>(null),
    [advanced, more] = useState(false);
  const filters = useRef<HTMLDivElement>(null),
    filterButton = useRef<HTMLButtonElement>(null),
    opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!advanced) return;
    function outside(e: PointerEvent) {
      if (!filters.current?.contains(e.target as Node)) more(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        more(false);
        filterButton.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [advanced]);
  const query = useQuery({
    queryKey: [schoolId, "employee-directory"],
    queryFn: loadEmployees,
  });
  const source = useSyncExternalStore(
      subscribeEmployees,
      employeeSnapshot,
      employeeSnapshot,
    ),
    { stats, counts, rows } = directory(
      source,
      f,
      tab,
      sort.order,
      sort.descending,
    ),
    num = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1)),
    visible = rows.slice(num * size, (num + 1) * size),
    e = source.find((v) => v.id === opened);
  function update(k: keyof Filters, v: string) {
    setF((o) => ({ ...o, [k]: v }));
    paginate(0);
  }
  function contextual(t: Tab, status = "", setup = "") {
    setF({ ...emptyFilters, status, setup });
    setTab(t);
    paginate(0);
  }
  function restore() {
    requestAnimationFrame(() => {
      (opener.current?.isConnected
        ? opener.current
        : document.querySelector<HTMLButtonElement>(
            '[aria-label="Search employees"]',
          )
      )?.focus({ preventScroll: true });
    });
  }
  function act(a: Parameters<Act>[0], record: Employee) {
    if (!opened)
      opener.current = document.querySelector(
        '[data-employee="' + CSS.escape(record.id) + '"]',
      );
    if (a === "ledger") {
      router.push(ledgerUrl(record.id));
      return;
    }
    if (a === "view") {
      setPane("Overview");
      open(record.id);
    } else show({ kind: a, e: record });
  }
  function close() {
    show(null);
    if (!opened) restore();
  }
  function done(id: string, tab = "Overview") {
    show(null);
    setPane(tab);
    open(id);
  }
  function top(kind: "create" | "import" | "export") {
    opener.current = document.activeElement as HTMLElement;
    show({ kind });
  }
  function select(k: keyof Filters, options: readonly string[]) {
    return (
      <Select
        label={labels[k]}
        value={f[k]}
        onChange={(x) => update(k, x.target.value)}
      >
        <option value="">{labels[k]} · All</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </Select>
    );
  }
  const active = (Object.keys(f) as (keyof Filters)[]).filter((k) => f[k]),
    all = visible.length > 0 && visible.every((r) => ids.includes(r.id));
  return (
    <div className="ledger-page emp-page">
      <div className="page-head">
        <div>
          <h1>Employee Register</h1>
          <p>Manage employee records and salary configurations.</p>
        </div>
        <div className="actions">
          {allowed("profile") && (
            <Button onClick={() => top("import")}>
              <Upload size={15} />
              Import
            </Button>
          )}
          {allowed("export") && (
            <Button onClick={() => top("export")}>
              <Download size={15} />
              Export
            </Button>
          )}
          {allowed("profile") && (
            <Button variant="default" onClick={() => top("create")}>
              <Plus size={16} />
              Add Employee
            </Button>
          )}
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <State
          title="Unable to load employees"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : (
        <>
          <div className="ledger-stats emp-stats">
            <Stat
              label="Total Employees"
              value={String(stats.total)}
              icon={UsersRound}
              onClick={() => contextual("All Employees")}
            />
            <Stat
              label="Active Employees"
              value={String(stats.active)}
              icon={UserCheck}
              tone="green"
              onClick={() => contextual("All Employees", "Active")}
            />
            <Stat
              label="Salary Setup Pending"
              value={String(stats.pending)}
              icon={ClipboardClock}
              tone="amber"
              onClick={() => contextual("All Employees", "Active", "Pending")}
            />
            <Stat
              label="Monthly Fixed Payroll"
              value={
                stats.active > 0 && stats.pending === stats.active
                  ? "Not available"
                  : money(stats.payroll)
              }
              icon={Wallet}
              tone="purple"
              caption={
                stats.pending
                  ? "Estimate excludes " + stats.pending + " pending setups"
                  : "Active recurring gross salary"
              }
            />
          </div>
          <section className="panel ledger-register emp-register">
            <header className="ledger-register-title">
              <div>
                <h2>Employee Directory</h2>
                <p>View and manage school employees.</p>
              </div>
              <Badge>Demo workspace</Badge>
            </header>
            <div className="tabs ledger-tabs">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => {
                    setTab(t);
                    paginate(0);
                  }}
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
                  aria-label="Search employees"
                  placeholder="Search by employee name or ID…"
                  value={f.search}
                  onChange={(x) => update("search", x.target.value)}
                />
              </label>
              {select("department", departments)}
              {select("setup", ["Configured", "Pending"])}
              <div className="ledger-filter-wrap" ref={filters}>
                <button
                  ref={filterButton}
                  className="btn btn-outline"
                  aria-expanded={advanced}
                  onClick={() => more(!advanced)}
                >
                  <SlidersHorizontal size={15} />
                  More filters
                </button>
                {advanced && (
                  <div className="ledger-pop">
                    <h3>More filters</h3>
                    {select("type", types)}
                    {select("status", ["Active", "Inactive", "Upcoming"])}
                    <Button
                      onClick={() => {
                        more(false);
                        filterButton.current?.focus();
                      }}
                    >
                      Done
                    </Button>
                  </div>
                )}
              </div>
            </div>
            {active.length > 0 && (
              <div className="receipt-chips">
                {active.map((k) => (
                  <button
                    className="badge blue"
                    key={k}
                    onClick={() => update(k, "")}
                    aria-label={"Remove " + labels[k] + " filter"}
                  >
                    {labels[k]} · {f[k]}
                    <X size={11} />
                  </button>
                ))}
                <button
                  className="text-link"
                  onClick={() => contextual("All Employees")}
                >
                  Clear Filters
                </button>
              </div>
            )}
            <TableContext.Provider
              value={{
                ids,
                all,
                toggle: (id) =>
                  setIds((v) =>
                    v.includes(id) ? v.filter((x) => x !== id) : [...v, id],
                  ),
                toggleAll: () =>
                  setIds((v) =>
                    all
                      ? v.filter((x) => !visible.some((r) => r.id === x))
                      : [...new Set([...v, ...visible.map((r) => r.id)])],
                  ),
                act,
              }}
            >
              <div className="emp-select">
                <div className="emp-mobile-sort">
                  <Select
                    label="Sort employees by"
                    value={sort.order}
                    onChange={(event) => {
                      setSort({ ...sort, order: event.target.value });
                      paginate(0);
                    }}
                  >
                    {[
                      ["id", "Employee ID"],
                      ["name", "Employee name"],
                      ["designation", "Designation"],
                      ["department", "Department"],
                      ["amount", "Monthly gross"],
                      ["setup", "Salary setup"],
                      ["status", "Employment status"],
                    ].map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                  <button
                    className="text-link"
                    aria-label="Reverse sort direction"
                    onClick={() => {
                      setSort({ ...sort, descending: !sort.descending });
                      paginate(0);
                    }}
                  >
                    {sort.descending ? "Descending" : "Ascending"}
                  </button>
                </div>
                <label>
                  <SelectPage />
                  Select page
                </label>
                {ids.length > 0 && (
                  <button className="text-link" onClick={() => setIds([])}>
                    Clear selection ({ids.length})
                  </button>
                )}
              </div>
              <Grid
                label="Employee directory"
                rows={visible}
                columns={cols}
                id={(r) => r.id}
                open={(r) => act("view", r.e)}
                q={sort}
                sort={(k) => {
                  setSort({
                    order: k,
                    descending: sort.order === k ? !sort.descending : false,
                  });
                  paginate(0);
                }}
                selected={(r) => ids.includes(r.id)}
                active={opened}
                empty={
                  source.length
                    ? "No matching employees"
                    : "No employees registered"
                }
              />
            </TableContext.Provider>
            <Pager
              count={rows.length}
              page={num}
              size={size}
              change={paginate}
              resize={(n) => {
                resize(n);
                paginate(0);
              }}
              selection={ids.length}
            />
          </section>
        </>
      )}
      {opened &&
        (e ? (
          <Detail
            key={opened + pane}
            e={e}
            initial={pane}
            close={() => {
              open("");
              restore();
            }}
            act={act}
          />
        ) : (
          <State title="Employee details unavailable" retry={() => open("")} />
        ))}
      {modal?.kind === "create" && <ProfileForm close={close} done={done} />}
      {modal?.kind === "edit" && (
        <ProfileForm employee={modal.e} close={close} done={done} />
      )}
      {modal?.kind === "salary" && (
        <SalaryForm
          e={modal.e}
          close={close}
          done={() => done(modal.e.id, "Salary")}
        />
      )}
      {modal?.kind === "bank" && <PaymentForm e={modal.e} close={close} />}
      {modal?.kind === "status" && <StatusForm e={modal.e} close={close} />}
      {modal?.kind === "import" && <ImportDialog close={close} />}
      {modal?.kind === "export" && (
        <ExportDialog
          filtered={rows.map((r) => r.id)}
          selected={ids}
          close={close}
        />
      )}
    </div>
  );
}
