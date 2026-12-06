"use client";
import { personal } from "@/services/settings";
import {
  useMemo,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { type ColumnDef } from "@tanstack/react-table";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "motion/react";
import {
  Wallet,
  Banknote,
  Landmark,
  ClipboardCheck,
  Download,
  Plus,
  CalendarDays,
  ArrowUpRight,
  ChevronRight,
  FileWarning,
  ReceiptText,
  FilePenLine,
  Tags,
  Search,
  SlidersHorizontal,
  MoreHorizontal,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Menu,
  Modal,
  Select,
  Stat,
  State,
  Loading,
} from "@/components/ui/primitives";
import { Grid, Pager } from "@/features/ledger/table";
import { displayDate, money } from "@/lib/finance";
import { Field, message } from "@/features/fees/shared";
import { dateSchema } from "@/features/employees/model";
import {
  employeeSnapshot,
  subscribeEmployees,
  salaryPayments,
} from "@/services/employees";
import { expenseSnapshot, subscribeExpenses } from "@/services/expense-store";
import { expenseDay, accountName, loadRegister } from "@/services/expenditures";
import {
  methods,
  ranges,
  rangeFor,
  summarize,
  matchesPeriod,
  matches,
  emptyFilters,
  tabs,
  pending,
  billMissing,
  hasVoucher,
  statusOf,
  within,
  type Expense,
  type Range,
} from "./model";
import {
  Categories,
  Detail,
  ExpenseExport,
  Resolution,
  SlidingTab,
  StatusBadge,
  type Action,
} from "./dialogs";
import {
  BillPreview,
  printVoucher,
  voucherPdf,
  VoucherPreview,
} from "./documents";
import { ExpenseForm } from "./form";

const issues = [
  ["Pending approvals", ClipboardCheck, "amber"],
  ["Missing required bills", FileWarning, "red"],
  ["Uncleared cheques", ReceiptText, "blue"],
  ["Correction requests", FilePenLine, "purple"],
] as const;
type Summary = ReturnType<typeof summarize>;
function CategoryBar({
  amount,
  max,
  index,
  name,
}: {
  amount: number;
  max: number;
  index: number;
  name: string;
}) {
  const points = useMemo(() => [{ amount, name }], [amount, name]),
    reduced = useReducedMotion();
  return (
    <ResponsiveContainer width="100%" height={7} minWidth={0}>
      <BarChart
        layout="vertical"
        accessibilityLayer={false}
        data={points}
        margin={{ top: 0, left: 0, right: 0, bottom: 0 }}
      >
        <XAxis type="number" hide domain={[0, max]} />
        <YAxis type="category" dataKey="name" hide />
        <Bar
          dataKey="amount"
          radius={[0, 3, 3, 0]}
          fill={["#335ed1", "#5382df", "#6499df", "#68a2d6", "#84acd8"][index]}
          isAnimationActive={!reduced}
          animationBegin={0}
          animationDuration={320}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
function Insights({
  stats,
  cat,
  counts,
  filter,
  attention,
}: {
  stats: Summary;
  cat: (id: string) => string;
  counts: number[];
  filter: (s: string) => void;
  attention: (s: string) => void;
}) {
  const groups =
    stats.groups.length > 5
      ? [
          ...stats.groups.slice(0, 4),
          {
            id: "other-group",
            amount: stats.groups.slice(4).reduce((s, v) => s + v.amount, 0),
          },
        ]
      : stats.groups;
  const max = Math.max(1, ...groups.map((g) => g.amount));
  return (
    <div className="exp-insights">
      <section className="panel exp-card">
        <header>
          <div>
            <h2>Payments by category</h2>
            <small>Settled direct expenses</small>
          </div>
          <span className="exp-currency">INR</span>
        </header>
        <div className="exp-bars" aria-label="Expenses by category">
          {groups.length ? (
            groups.map((g, i) => {
              const name = g.id === "other-group" ? "Other" : cat(g.id),
                label = name + " · " + money(g.amount);
              return (
                <button
                  type="button"
                  key={g.id}
                  onClick={() => filter(g.id)}
                  aria-label={"Filter " + label}
                  title={label}
                >
                  <span>{name}</span>
                  <b>{money(g.amount)}</b>
                  <span className="exp-track" aria-hidden>
                    <CategoryBar
                      amount={g.amount}
                      max={max}
                      index={i}
                      name={name}
                    />
                  </span>
                </button>
              );
            })
          ) : (
            <p className="exp-note">No settled payments in this period.</p>
          )}
        </div>
      </section>
      <section className="panel exp-card">
        <header>
          <div>
            <h2>Needs attention</h2>
            <small>Items in the selected period</small>
          </div>
        </header>
        <div className="exp-issues">
          {issues.map(
            ([label, Icon, tone], i) =>
              counts[i] > 0 && (
                <button
                  key={label}
                  onClick={() => attention(label)}
                >
                  <span className={"icon-tile " + tone}>
                    <Icon size={16} />
                  </span>
                  <b>{label}</b>
                  <span className="exp-count">{counts[i]}</span>
                  <ChevronRight size={15} />
                </button>
              ),
          )}
          {counts.every((n) => !n) && (
            <p className="exp-result">
              <CheckCircle2 size={17} />
              All clear
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
const labels: Record<keyof typeof emptyFilters, string> = {
  search: "Search",
  category: "Category",
  method: "Method",
  state: "Record status",
  settlement: "Settlement",
  approval: "Approval",
  account: "Paying account",
  document: "Supporting bill",
  attention: "Needs attention",
};
function PeriodDialog({
  initial,
  done,
  close,
}: {
  initial: Range;
  done: (r: Range) => void;
  close: () => void;
}) {
  const [r, set] = useState(initial),
    ok =
      dateSchema.safeParse(r.from).success &&
      dateSchema.safeParse(r.to).success &&
      r.from <= r.to;
  return (
    <Modal title="Custom Date Range" onClose={close}>
      <div className="dialog-body exp-fields">
        <Field title="From">
          <input
            type="date"
            value={r.from}
            onChange={(e) => set({ ...r, from: e.target.value })}
          />
        </Field>
        <Field title="Through">
          <input
            type="date"
            value={r.to}
            min={r.from}
            onChange={(e) => set({ ...r, to: e.target.value })}
          />
        </Field>
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Cancel</Button>
        <Button variant="default" disabled={!ok} onClick={() => done(r)}>
          Apply Range
        </Button>
      </footer>
    </Modal>
  );
}
type Overlay = {
  kind:
    | "new"
    | "edit"
    | "view"
    | "bill"
    | "voucher"
    | "correct"
    | "cheque"
    | "categories"
    | "export"
    | "dates";
  ref?: string;
  version?: number;
};
export function ExpenditureRegisterPage() {
  const params = useSearchParams();
  return (
    <Register key={params.toString()} initialRef={params.get("ref") ?? ""} />
  );
}
function Register({ initialRef }: { initialRef: string }) {
  const day = expenseDay(),
    router = useRouter(),
    [range, setRange] = useState("This Month"),
    [custom, setCustom] = useState(
      rangeFor("This Month", day.date, { from: "", to: "" }),
    ),
    r = rangeFor(range, day.date, custom),
    [overlay, setOverlay] = useState<Overlay | null>(
      initialRef ? { kind: "view", ref: initialRef } : null,
    ),
    [detail, setDetail] = useState(""),
    [f, setF] = useState(emptyFilters),
    [tab, setTab] = useState("All Expenses"),
    [page, setPage] = useState(0),
    [size, setSize] = useState(() => Number(personal().size)),
    [sort, setSort] = useState({ order: "date", descending: true }),
    [ids, setIds] = useState<string[]>([]),
    [advanced, more] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null),
    pop = useRef<HTMLDivElement>(null),
    opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!advanced) return;
    const click = (e: PointerEvent) => {
        if (!pop.current?.contains(e.target as Node)) more(false);
      },
      key = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          more(false);
          trigger.current?.focus();
        }
      };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [advanced]);
  const query = useQuery({
      queryKey: ["greenwood-demo", "expense-register"],
      queryFn: () => {
        loadRegister();
        return true;
      },
    }),
    store = useSyncExternalStore(
      subscribeExpenses,
      expenseSnapshot,
      expenseSnapshot,
    ),
    staff = useSyncExternalStore(
      subscribeEmployees,
      employeeSnapshot,
      employeeSnapshot,
    ),
    period = store.rows.filter((e) => matchesPeriod(e, r)),
    stats = summarize(period, r),
    cat = (id: string) =>
      store.categories.find((c) => c.id === id)?.name ?? "Unassigned",
    other =
      stats.groups.length > 5 ? stats.groups.slice(4).map((g) => g.id) : [],
    filtered = period.filter((e) => matches(e, f, tab, r, other)),
    count = [
      stats.approvals,
      period.filter(billMissing).length,
      period.filter((e) => e.settlement === "Pending Clearance").length,
      period.filter((e) =>
        pending(e).some(
          (a) => a.kind === "Expense correction" && within(a.date, r),
        ),
      ).length,
    ];
  const value = (e: Expense): string | number => {
    switch (sort.order) {
      case "amount":
        return e.amount ?? -1;
      case "status":
        return statusOf(e);
      case "category":
        return cat(e.category);
      case "description":
        return e.description;
      case "method":
        return e.method;
      default:
        return e.date + " " + e.ref;
    }
  };
  filtered.sort((a, b) => {
    const x = value(a),
      y = value(b);
    return (
      (typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "en-IN")) *
      (sort.descending ? -1 : 1)
    );
  });
  const n = Math.min(page, Math.max(0, Math.ceil(filtered.length / size) - 1)),
    visible = filtered.slice(n * size, (n + 1) * size),
    selected = ids.filter((id) => period.some((e) => e.ref === id)),
    current = store.rows.find((e) => e.ref === overlay?.ref),
    selectedDetail = store.rows.find((e) => e.ref === detail),
    salaries = salaryPayments(staff).filter((p) => within(p.date, r));
  function change(k: keyof typeof emptyFilters, v: string) {
    setF({ ...f, [k]: v });
    setPage(0);
  }
  function clear() {
    setF(emptyFilters);
    setPage(0);
    setTab("All Expenses");
  }
  function contextual(k: keyof typeof emptyFilters, v: string) {
    setF({ ...emptyFilters, [k]: v });
    setTab("All Expenses");
    setPage(0);
  }
  function filters(
    k: keyof typeof emptyFilters,
    choices: { id: string; name: string }[],
  ) {
    return (
      <Select
        label={labels[k]}
        value={f[k]}
        onChange={(e) => change(k, e.target.value)}
      >
        <option value="">{labels[k]} · All</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
    );
  }
  function options(k: keyof typeof emptyFilters, choices: readonly string[]) {
    return filters(
      k,
      choices.map((id) => ({ id, name: id })),
    );
  }
  function open(o: Overlay) {
    if (!overlay && !detail)
      opener.current = document.activeElement as HTMLElement;
    setOverlay(o);
  }
  function restore() {
    requestAnimationFrame(() => {
      const original = opener.current,
        ref = original?.dataset.expense;
      const target = original?.isConnected
        ? original
        : ((ref
            ? document.querySelector<HTMLElement>(
                '[data-expense="' + CSS.escape(ref) + '"]',
              )
            : null) ??
          document.querySelector<HTMLElement>(
            '[aria-label="Search expenses"]',
          ));
      target?.focus({ preventScroll: true });
    });
  }
  function close() {
    setOverlay(null);
    if (!detail) restore();
  }
  function details(e: Expense) {
    setDetail(e.ref);
    setOverlay(null);
  }
  function act(a: Action, e: Expense) {
    if (!overlay && !detail)
      opener.current = document.querySelector(
        '[data-expense="' + CSS.escape(e.ref) + '"]',
      );
    if (a === "view") return details(e);
    if (a === "approval") return router.push("/dashboard?review=approvals");
    if (a === "download") {
      void voucherPdf(e.ref).catch((err) => toast.error(message(err)));
      return;
    }
    if (a === "print") {
      try {
        printVoucher(e.ref);
      } catch (err) {
        toast.error(message(err));
      }
      return;
    }
    setOverlay({ kind: a, ref: e.ref, version: e.version });
  }
  function actions(e: Expense) {
    const entries: [string, Action][] = [["View Expense", "view"]];
    if (e.bill) entries.push(["View Supporting Bill", "bill"]);
    if (hasVoucher(e))
      entries.push(
        ["Preview Voucher", "voucher"],
        ["Download Voucher", "download"],
        ["Print Voucher", "print"],
      );
    if (e.state === "Draft") entries.push(["Edit Draft", "edit"]);
    if (pending(e).length) entries.push(["View Approval", "approval"]);
    if (e.settlement === "Pending Clearance")
      entries.push(["Review Cheque Status", "cheque"]);
    if (
      hasVoucher(e) &&
      !pending(e).some((a) => a.kind === "Expense correction")
    )
      entries.push(["Request Financial Correction", "correct"]);
    return entries.map(([label, a]) => ({ label, action: () => act(a, e) }));
  }
  const columns: ColumnDef<Expense>[] = [
    {
      id: "check",
      enableSorting: false,
      header: () => (
        <input
          aria-label="Select expense page"
          type="checkbox"
          checked={
            !!visible.length && visible.every((e) => ids.includes(e.ref))
          }
          onChange={(ev) =>
            setIds(
              ev.target.checked
                ? [...new Set([...ids, ...visible.map((e) => e.ref)])]
                : ids.filter((id) => !visible.some((e) => e.ref === id)),
            )
          }
        />
      ),
      cell: ({ row: { original: e } }) => (
        <input
          aria-label={"Select " + e.ref}
          type="checkbox"
          checked={ids.includes(e.ref)}
          onChange={() =>
            setIds(
              ids.includes(e.ref)
                ? ids.filter((v) => v !== e.ref)
                : [...ids, e.ref],
            )
          }
        />
      ),
    },
    {
      id: "date",
      header: "Voucher & Date",
      cell: ({ row: { original: e } }) => (
        <>
          <button
            className="ledger-link"
            data-expense={e.ref}
            onClick={() => act("view", e)}
          >
            {e.ref}
          </button>
          <small>{displayDate(e.date)}</small>
        </>
      ),
    },
    {
      accessorKey: "description",
      header: "Expense Details",
      cell: ({ row: { original: e } }) => (
        <>
          <b>{e.description}</b>
          <small>{e.vendor || "—"}</small>
        </>
      ),
    },
    {
      id: "category",
      header: "Category",
      cell: ({ row: { original: e } }) => cat(e.category),
    },
    {
      accessorKey: "amount",
      header: "Amount",
      cell: ({ row: { original: e } }) => (
        <b>{e.amount === null ? "—" : money(e.amount)}</b>
      ),
    },
    {
      accessorKey: "method",
      header: "Payment Method",
      cell: ({ row: { original: e } }) =>
        e.intent === "Prior authorization" ? "Proposed " + e.method : e.method,
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row: { original: e } }) => <StatusBadge e={e} />,
    },
    {
      id: "actions",
      enableSorting: false,
      header: "Actions",
      cell: ({ row: { original: e } }) => (
        <Menu
          label={"Actions for " + e.ref}
          trigger={<MoreHorizontal size={16} />}
          items={actions(e)}
        />
      ),
    },
  ];
  const shownDetail = overlay?.kind === "view" ? current : selectedDetail;
  return (
    <div className="ledger-page emp-page exp-page">
      <div className="page-head">
        <div>
          <h1>Expenditure Register</h1>
          <p>Record and track school operating expenses.</p>
        </div>
        <div className="actions">
          <Select
            label="Date range"
            icon={CalendarDays}
            value={range}
            onChange={(e) => {
              if (e.target.value === "Custom Range") open({ kind: "dates" });
              else {
                setRange(e.target.value);
                setIds([]);
                setPage(0);
              }
            }}
          >
            {ranges.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          {range === "Custom Range" && (
            <Button onClick={() => open({ kind: "dates" })}>Edit dates</Button>
          )}
          <Button onClick={() => open({ kind: "export" })}>
            <Download size={15} />
            Export
          </Button>
          <Button variant="default" onClick={() => open({ kind: "new" })}>
            <Plus size={16} />
            Record Expense
          </Button>
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <State
          title="Unable to load expenses"
          error={query.error}
          retry={query.refetch}
        />
      ) : (
        <>
          <div className="ledger-stats emp-stats">
            <Stat
              label="Recorded Expense Payments"
              value={money(stats.total)}
              icon={Wallet}
              tone="blue"
              caption="Settled direct operating expenses"
            />
            <Stat
              label="Cash Payments"
              value={money(stats.cash)}
              icon={Banknote}
              tone="green"
              caption="Paid from cash accounts"
            />
            <Stat
              label="Bank Payments"
              value={money(stats.bank)}
              icon={Landmark}
              tone="purple"
              caption="Settled through school banks"
            />
            <Stat
              label="Pending Approvals"
              value={String(stats.approvals)}
              icon={ClipboardCheck}
              tone="amber"
              caption="Requests made in this period"
              onClick={() => contextual("attention", "Pending approvals")}
            />
          </div>
          <Insights
            stats={stats}
            cat={cat}
            counts={count}
            filter={(v) => contextual("category", v)}
            attention={(v) => contextual("attention", v)}
          />
          <section className="panel ledger-register exp-register">
            <header className="ledger-register-title">
              <div>
                <h2>Expense Register</h2>
                <p>
                  {displayDate(r.from)} – {displayDate(r.to)} · Demo workspace
                </p>
              </div>
              <Button onClick={() => open({ kind: "categories" })}>
                <Tags size={14} />
                Manage Categories
              </Button>
            </header>
            <div className="tabs ledger-tabs exp-tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => {
                    setTab(t);
                    setPage(0);
                  }}
                >
                  {t}
                  <span>
                    {
                      period.filter((e) => matches(e, emptyFilters, t, r))
                        .length
                    }
                  </span>
                  <SlidingTab active={t === tab} id="expense-tabs" />
                </button>
              ))}
            </div>
            <div className="exp-tools">
              <label className="table-search">
                <Search size={15} />
                <input
                  placeholder="Search voucher, expense, payee…"
                  aria-label="Search expenses"
                  value={f.search}
                  onChange={(e) => change("search", e.target.value)}
                />
              </label>
              {filters("category", [
                ...store.categories,
                ...(other.length
                  ? [{ id: "other-group", name: "Other (grouped)" }]
                  : []),
              ])}
              {options("method", methods)}
              <div className="ledger-filter-wrap" ref={pop}>
                <button
                  ref={trigger}
                  className="btn btn-outline"
                  aria-expanded={advanced}
                  onClick={() => more(!advanced)}
                >
                  <SlidersHorizontal size={14} />
                  More filters
                </button>
                {advanced && (
                  <div
                    role="group"
                    aria-label="Additional expense filters"
                    className="ledger-pop"
                  >
                    <h3>More filters</h3>
                    {options("state", [
                      "Draft",
                      "Pending Authorization",
                      "Recorded",
                      "Reversed",
                    ])}
                    {options("settlement", [
                      "Not Paid",
                      "Pending Clearance",
                      "Settled",
                      "Rejected",
                      "Reported externally",
                    ])}
                    {options("approval", [
                      "Not Required",
                      "Pending",
                      "Approved",
                      "Rejected",
                      "Expired",
                    ])}
                    {filters("account", day.accounts)}
                    {options("document", [
                      "Attached",
                      "No attachment",
                      "Required bill missing",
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
            {(Object.values(f).some(Boolean) || tab !== tabs[0]) && (
              <div className="ledger-chips">
                {Object.entries(f)
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <button
                      key={k}
                      onClick={() => change(k as keyof typeof f, "")}
                    >
                      {labels[k as keyof typeof f]} ·{" "}
                      {k === "category"
                        ? v === "other-group"
                          ? "Other"
                          : cat(v)
                        : k === "account"
                          ? accountName(v)
                          : v}{" "}
                      ×
                    </button>
                  ))}
                <Button onClick={clear}>Clear Filters</Button>
              </div>
            )}
            <Grid
              label="Expense register"
              columns={columns}
              rows={visible}
              q={sort}
              sort={(order) =>
                setSort({
                  order,
                  descending: order === sort.order ? !sort.descending : false,
                })
              }
              active={shownDetail?.ref ?? ""}
              id={(e) => e.ref}
              open={(e) => act("view", e)}
              selected={(e) => ids.includes(e.ref)}
              empty={
                tab === "Pending Approval"
                  ? "No pending approvals"
                  : period.length
                    ? "No matching expenses"
                    : "No expenses recorded in this period"
              }
            />
            <Pager
              count={filtered.length}
              page={n}
              size={size}
              change={setPage}
              resize={(v) => {
                setSize(v);
                setPage(0);
              }}
              selection={selected.length}
            />
          </section>
          {salaries.length > 0 && (
            <details className="panel exp-linked">
              <summary>Linked salary payments ({salaries.length})</summary>
              {salaries.map((p) => (
                <Link
                  key={p.ref}
                  href={
                    "/salary-ledger?" +
                    new URLSearchParams({
                      employee: p.employeeId,
                      month: p.month,
                    })
                  }
                >
                  {p.ref}
                  <span>
                    {p.employeeName} · {money(p.amount)}
                  </span>
                  <ArrowUpRight size={14} />
                </Link>
              ))}
            </details>
          )}
        </>
      )}
      {shownDetail && (
        <Detail
          key={shownDetail.ref}
          e={shownDetail}
          close={() => {
            setDetail("");
            setOverlay(null);
            restore();
          }}
          act={act}
        />
      )}
      {overlay?.kind === "view" && !current && (
        <Modal title="Expense unavailable" onClose={close}>
          <div className="dialog-body">
            This reference is unavailable in this demo session.
          </div>
        </Modal>
      )}
      {(overlay?.kind === "new" || overlay?.kind === "edit") && (
        <ExpenseForm
          key={"form-" + (overlay.ref ?? "new")}
          original={overlay.kind === "edit" ? current : undefined}
          categories={store.categories}
          close={close}
          view={details}
        />
      )}
      {overlay?.kind === "categories" && (
        <Categories items={store.categories} close={close} />
      )}
      {overlay?.kind === "export" && (
        <ExpenseExport
          period={period}
          filtered={filtered}
          selected={selected}
          r={r}
          close={close}
        />
      )}
      {overlay?.kind === "dates" && (
        <PeriodDialog
          initial={r}
          done={(v) => {
            setCustom(v);
            setRange("Custom Range");
            setPage(0);
            setIds([]);
            close();
          }}
          close={close}
        />
      )}
      {current && overlay?.kind === "voucher" && (
        <VoucherPreview e={current} close={close} />
      )}
      {current?.bill && overlay?.kind === "bill" && (
        <BillPreview bill={current.bill} close={close} />
      )}
      {current &&
        (overlay?.kind === "correct" || overlay?.kind === "cheque") && (
          <Resolution
            e={{ ...current, version: overlay.version ?? current.version }}
            cheque={overlay.kind === "cheque"}
            close={close}
          />
        )}
    </div>
  );
}
