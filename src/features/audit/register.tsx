"use client";
import { personal } from "@/services/settings";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Activity,
  CalendarDays,
  Download,
  Eye,
  FileClock,
  Filter,
  History,
  Search,
  ShieldCheck,
  WalletCards,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Loading,
  Modal,
  Select,
  Stat,
  State,
} from "@/components/ui/primitives";
import { Grid, Pager } from "@/features/ledger/table";
import { Field } from "@/features/fees/shared";
import { Restricted, useAccess } from "@/features/access/shared";
import { permitted } from "@/services/staff-access";
import {
  auditKey,
  authorizedAudit,
  canExportAudit,
  loadHistory,
} from "@/services/audit";
import { revision, subscribeAudit } from "@/services/audit-store";
import {
  categories,
  dayAt,
  displayTime,
  emptyFilters,
  matches,
  modules,
  presets,
  rangeFor,
  titleOf,
  type Entry,
  type Filters,
} from "./model";
import { Drawer, Missing, Outcome } from "./details";
import {
  exportAudit,
  exportRows,
  scopes,
  type ExportSpec,
  type Scope,
} from "./export";
const keys: Record<keyof Filters, string> = {
  category: "Category",
  module: "Module",
  actor: "Performed by",
  type: "Action type",
  outcome: "Outcome",
  actorType: "Actor type",
  entity: "Record type",
  sensitive: "Classification",
  approval: "Approval reference",
  search: "Search",
  target: "Record reference",
};
type Period = { from: string; to: string };
function RangeDialog({
  period,
  preset,
  apply,
  close,
}: {
  period: Period;
  preset: string;
  apply: (name: string, p: Period) => void;
  close: () => void;
}) {
  const [name, N] = useState(preset),
    [r, R] = useState(period),
    [err, E] = useState("");
  return (
    <Modal
      title="Reporting period"
      description="Event dates in Asia/Kolkata"
      onClose={close}
    >
      <form
        className="dialog-body sa-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!r.from || !r.to || r.from > r.to) {
            E("Choose a valid start and end date.");
            return;
          }
          apply(name, r);
        }}
      >
        <Field title="Date range">
          <select
            aria-label="Date range"
            value={name}
            onChange={(e) => {
              N(e.target.value);
              if (e.target.value !== "Custom Range")
                R(rangeFor(e.target.value));
            }}
          >
            {presets.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <div className="au-pair">
          {(["from", "to"] as const).map((k, i) => (
            <Field key={k} title={i ? "End date" : "Start date"}>
              <input
                type="date"
                required
                value={r[k]}
                onChange={(e) => {
                  N("Custom Range");
                  R({ ...r, [k]: e.target.value });
                }}
              />
            </Field>
          ))}
        </div>
        {err && <p role="alert">{err}</p>}
        <Button type="submit" variant="default">
          Apply Period
        </Button>
      </form>
    </Modal>
  );
}
function ExportDialog({
  spec,
  all,
  close,
}: {
  spec: ExportSpec;
  all: Entry[];
  close: () => void;
}) {
  const [scope, S] = useState<Scope>(spec.scope),
    [format, F] = useState(spec.format),
    [record, R] = useState(spec.record),
    [busy, B] = useState(false),
    [error, E] = useState("");
  const options = useMemo(
      () => [...new Map(all.map((e) => [e.correlation, e])).values()],
      [all],
    ),
    current = { ...spec, scope, format, record },
    count = exportRows(all, current).length;
  return (
    <Modal
      title="Export Audit Logs"
      description="Greenwood School · Authorized activity history"
      onClose={close}
    >
      <form
        className="dialog-body sa-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          B(true);
          E("");
          try {
            const n = await exportAudit(current);
            toast.success(n + " audit events exported.");
            close();
          } catch (x) {
            E((x as Error).message);
          } finally {
            B(false);
          }
        }}
      >
        <Field title="Export scope">
          <select
            aria-label="Export scope"
            value={scope}
            onChange={(e) => S(e.target.value as Scope)}
          >
            {scopes.map((s) => (
              <option
                key={s}
                disabled={s === "Selected events" && !spec.selected.length}
              >
                {s}
              </option>
            ))}
          </select>
        </Field>
        {scope === "Individual record history" && (
          <Field title="Related record">
            <select
              aria-label="Related record"
              value={record}
              onChange={(e) => R(e.target.value)}
            >
              <option value="">Choose record</option>
              {options.map((e) => (
                <option key={e.correlation} value={e.correlation}>
                  {e.entity} · {e.ref}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field title="File format">
          <select
            aria-label="File format"
            value={format}
            onChange={(e) => F(e.target.value as ExportSpec["format"])}
          >
            {["Excel", "CSV", "PDF"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <div className="sa-note">
          <b>{count.toLocaleString("en-IN")} authorized events</b>
          <p>
            {scope === "Individual record history"
              ? "All available dates for the selected record"
              : spec.from + " – " + spec.to}{" "}
            · IST
          </p>
        </div>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="default" disabled={!count || busy}>
          {busy ? "Preparing file…" : "Download " + format}
        </Button>
      </form>
    </Modal>
  );
}
export function AuditLogsPage() {
  const params = useSearchParams(),
    session = useAccess(),
    version = useSyncExternalStore(subscribeAudit, revision, revision);
  const init = useQuery({
    queryKey: auditKey,
    queryFn: async () => {
      if (!permitted("audit.view")) throw Error("Audit access denied.");
      loadHistory();
      return true;
    },
  });
  const target = params.get("target") || "",
    [f, F] = useState<Filters>({ ...emptyFilters, target }),
    [chosenPeriod, P] = useState<Period | null>(null),
    [preset, N] = useState(target ? "Custom Range" : "Last 7 Days"),
    [page, Q] = useState(0),
    [size, Z] = useState(() => Number(personal().size)),
    [sort, O] = useState({ order: "when", descending: true }),
    [selected, S] = useState<string[]>([]),
    [id, I] = useState(""),
    [panel, D] = useState(""),
    [record, R] = useState(""),
    [draft, G] = useState(f);
  const trigger = useRef<HTMLElement | null>(null);
  const originSelector = useRef<string | null>(null);
  function capture() {
    const el = document.activeElement;
    const attribute = el?.hasAttribute("data-audit-event")
      ? "data-audit-event"
      : "aria-label";
    const value = el?.getAttribute(attribute);
    originSelector.current = value
      ? "[" + attribute + '="' + CSS.escape(value) + '"]'
      : null;
    if (document.activeElement instanceof HTMLElement)
      trigger.current = document.activeElement;
  }
  function close() {
    D("");
    I("");
    requestAnimationFrame(() => {
      const origin = trigger.current?.isConnected
        ? trigger.current
        : originSelector.current
          ? document.querySelector<HTMLElement>(originSelector.current)
          : null;
      origin?.focus();
    });
  }
  const all = useMemo(
    () =>
      init.data &&
      version >= 0 &&
      session.members.length &&
      permitted("audit.view")
        ? authorizedAudit()
        : [],
    [init.data, version, session],
  );
  const period = useMemo(() => {
    if (chosenPeriod) return chosenPeriod;
    const ds = target
      ? all
          .filter((e) => e.ref === target)
          .map((e) => dayAt(e.occurredAt))
          .sort()
      : [];
    return ds.length
      ? { from: ds[0], to: ds[ds.length - 1] }
      : rangeFor("Last 7 Days");
  }, [chosenPeriod, target, all]);
  const dates = useMemo(
    () =>
      all.filter((e) => {
        const d = dayAt(e.occurredAt);
        return d >= period.from && d <= period.to;
      }),
    [period, all],
  );
  const sorted = useMemo(
    () =>
      dates
        .filter((e) => matches(e, f))
        .sort((a, b) => {
          const key = (e: Entry) =>
            sort.order === "title"
              ? titleOf(e)
              : sort.order === "actor"
                ? e.actor
                : sort.order === "module"
                  ? modules[e.module]
                  : e.outcome;
          const cmp =
            sort.order === "when"
              ? Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
              : key(a).localeCompare(key(b));
          return (sort.descending ? -1 : 1) * (cmp || a.sequence - b.sequence);
        }),
    [dates, f, sort],
  );
  const currentPage = Math.min(
      page,
      Math.max(0, Math.ceil(sorted.length / size) - 1),
    ),
    rows = sorted.slice(currentPage * size, (currentPage + 1) * size),
    entry = all.find((x) => x.eventId === id);
  function filter(k: keyof Filters, v: string) {
    F({ ...f, [k]: v });
    Q(0);
    S([]);
  }
  function open(e: Entry) {
    capture();
    I(e.eventId);
  }
  function pop(s: string) {
    capture();
    D(s);
  }
  const cols: ColumnDef<Entry>[] = [
    {
      id: "pick",
      header: "Select",
      enableSorting: false,
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label={"Select " + row.original.eventId}
          checked={selected.includes(row.original.eventId)}
          onChange={(ev) =>
            S(
              ev.target.checked
                ? [...selected, row.original.eventId]
                : selected.filter((x) => x !== row.original.eventId),
            )
          }
        />
      ),
    },
    {
      id: "when",
      header: "Date & Time",
      cell: ({ row }) => (
        <span className="au-time">{displayTime(row.original.occurredAt)}</span>
      ),
    },
    {
      id: "title",
      header: "Activity / Reference",
      cell: ({ row }) => (
        <button
          className="au-title"
          data-audit-event={row.original.eventId}
          onClick={() => open(row.original)}
        >
          <strong>{titleOf(row.original)}</strong>
          <small>
            {row.original.ref} · {row.original.eventId}
          </small>
        </button>
      ),
    },
    {
      id: "actor",
      header: "Performed By",
      cell: ({ row }) => row.original.actor,
    },
    {
      id: "module",
      header: "Module",
      cell: ({ row }) => modules[row.original.module],
    },
    {
      id: "outcome",
      header: "Outcome",
      cell: ({ row }) => <Outcome value={row.original.outcome} />,
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          aria-label={"Inspect " + row.original.eventId}
          variant="ghost"
          onClick={() => open(row.original)}
        >
          <Eye size={16} />
        </Button>
      ),
    },
  ];
  if (!permitted("audit.view")) return <Restricted />;
  if (init.isPending) return <Loading />;
  if (init.isError)
    return (
      <State
        title="Unable to retrieve audit history"
        error={init.error}
        retry={init.refetch}
      />
    );
  const options = (k: keyof Filters) => {
    if (k === "type") return [...new Set(dates.map(titleOf))].sort();
    if (k === "category") return [...categories];
    if (k === "sensitive") return ["Sensitive", "Standard"];
    return [...new Set(dates.map((e) => String(e[k as "type"] ?? "")))]
      .filter(Boolean)
      .sort();
  };
  function select(
    k: keyof Filters,
    value: string,
    onSelect: (s: string) => void,
  ) {
    return (
      <Select
        label={keys[k]}
        value={value}
        onChange={(e) => onSelect(e.target.value)}
      >
        <option value="">
          {k === "module"
            ? "All modules"
            : k === "actor"
              ? "All actors"
              : "Any " + keys[k].toLowerCase()}
        </option>
        {options(k).map((v) => (
          <option key={v} value={v}>
            {k === "module" ? modules[v as keyof typeof modules] : v}
          </option>
        ))}
      </Select>
    );
  }
  const summary = [
    { label: "Total Activities", cat: "", icon: Activity, tone: "blue" },
    {
      label: "Financial Changes",
      cat: "Financial",
      icon: WalletCards,
      tone: "green",
    },
    {
      label: "Approval Events",
      cat: "Approvals",
      icon: FileClock,
      tone: "amber",
    },
    {
      label: "Security Events",
      cat: "Security",
      icon: ShieldCheck,
      tone: "purple",
    },
  ];
  const chips = Object.entries(f).filter(([, v]) => !!v);
  return (
    <div className="sa-page au-page">
      <div className="page-head">
        <div>
          <h1>Audit Logs</h1>
          <p>
            Track important financial changes, approvals and security activity.
          </p>
        </div>
        <div className="actions">
          <Button onClick={() => pop("range")}>
            <CalendarDays size={16} />
            {preset}
          </Button>
          {canExportAudit() && (
            <Button
              variant="default"
              onClick={() => {
                R("");
                pop("export");
              }}
            >
              <Download size={16} />
              Export Audit Logs
            </Button>
          )}
        </div>
      </div>
      <section className="sa-stats">
        {summary.map((c) => (
          <Stat
            key={c.label}
            label={c.label}
            value={String(
              c.cat
                ? dates.filter((e) => e.category === c.cat).length
                : dates.length,
            )}
            icon={c.icon}
            tone={c.tone}
            onClick={() => filter("category", c.cat)}
          />
        ))}
      </section>
      <aside className="panel au-strip" aria-label="Activity history guidance">
        <span className="icon-tile blue">
          <History size={19} />
        </span>
        <div>
          <strong>Read-only Activity History</strong>
          <p>
            Review financial changes, authorizations and their original records.
          </p>
        </div>
        <Badge>Demo history</Badge>
      </aside>
      <section className="panel sa-panel">
        <div className="sa-tabs">
          {["", ...categories].map((cat) => (
            <button
              key={cat}
              aria-pressed={f.category === cat}
              onClick={() => filter("category", cat)}
            >
              {cat || "All Activities"}
              {f.category === cat && (
                <motion.span
                  className="sa-indicator"
                  layoutId="audit-category"
                  transition={{ duration: 0.19 }}
                />
              )}
            </button>
          ))}
        </div>
        <header className="sa-section-head">
          <div>
            <h2>Activity Register</h2>
            <p>
              {sorted.length.toLocaleString("en-IN")} matching events ·{" "}
              {period.from} – {period.to} · IST
            </p>
          </div>
        </header>
        <div className="sa-toolbar">
          <label className="sa-search">
            <Search size={16} />
            <input
              aria-label="Search audit history"
              placeholder="Search activity, person or reference…"
              value={f.search}
              onChange={(e) => filter("search", e.target.value)}
            />
          </label>
          {select("module", f.module, (v) => filter("module", v))}
          {select("actor", f.actor, (v) => filter("actor", v))}
          <Button
            onClick={() => {
              G(f);
              pop("filters");
            }}
          >
            <Filter size={15} />
            Advanced filters
          </Button>
        </div>
        {!!chips.length && (
          <div className="au-chips">
            {chips.map(([k, v]) => (
              <button key={k} onClick={() => filter(k as keyof Filters, "")}>
                {keys[k as keyof Filters]} ·{" "}
                {k === "module" ? modules[v as keyof typeof modules] : v}
                <X size={12} />
              </button>
            ))}
            <button
              onClick={() => {
                F(emptyFilters);
                Q(0);
                S([]);
              }}
            >
              Clear Filters
            </button>
          </div>
        )}
        <div className="au-mobile-order">
          <Select
            label="Sort activities"
            value={sort.order + (sort.descending ? "-desc" : "-asc")}
            onChange={(e) => {
              const [order, dir] = e.target.value.split("-");
              O({ order, descending: dir === "desc" });
              Q(0);
            }}
          >
            {["when", "title", "actor", "module", "outcome"].flatMap((k) =>
              ["asc", "desc"].map((d) => (
                <option value={k + "-" + d} key={k + d}>
                  {k === "when" ? "Date" : k} ·{" "}
                  {d === "desc" ? "descending" : "ascending"}
                </option>
              )),
            )}
          </Select>
        </div>
        <div className="au-grid au-reveal" key={f.category}>
          <Grid
            label="Activity Register"
            rows={rows}
            columns={cols}
            q={sort}
            sort={(k) => {
              O({
                order: k,
                descending: sort.order === k ? !sort.descending : k === "when",
              });
              Q(0);
            }}
            active={id}
            selected={(e) => selected.includes(e.eventId)}
            id={(e) => e.eventId}
            open={open}
            empty={
              dates.length
                ? "No matching activities"
                : "No audit activities recorded in this period"
            }
          />
        </div>
        <Pager
          count={sorted.length}
          page={currentPage}
          size={size}
          change={Q}
          resize={(n) => {
            Z(n);
            Q(0);
          }}
          selection={selected.length}
        />
      </section>
      {preset !== "October demo archive" && (
        <button
          className="text-link au-archive"
          onClick={() => {
            P(rangeFor("October demo archive"));
            N("October demo archive");
            Q(0);
            S([]);
          }}
        >
          Review October financial demo archive →
        </button>
      )}
      {panel === "range" && (
        <RangeDialog
          period={period}
          preset={preset}
          close={close}
          apply={(n, p) => {
            N(n);
            P(p);
            Q(0);
            S([]);
            close();
          }}
        />
      )}
      {panel === "filters" && (
        <Modal title="Advanced audit filters" onClose={close}>
          <form
            className="dialog-body sa-form"
            onSubmit={(e) => {
              e.preventDefault();
              F(draft);
              Q(0);
              S([]);
              close();
            }}
          >
            {(
              [
                "category",
                "type",
                "outcome",
                "actorType",
                "entity",
                "sensitive",
              ] as const
            ).map((k) => (
              <div key={k}>
                <strong>{keys[k]}</strong>
                {select(k, draft[k], (v) => G({ ...draft, [k]: v }))}
              </div>
            ))}
            <Field title="Authorization reference">
              <input
                value={draft.approval}
                onChange={(e) => G({ ...draft, approval: e.target.value })}
              />
            </Field>
            <Button type="submit" variant="default">
              Apply Filters
            </Button>
          </form>
        </Modal>
      )}
      {id &&
        !panel &&
        (entry ? (
          <Drawer
            key={id}
            event={entry}
            all={all}
            inspect={I}
            close={close}
            historyExport={() => {
              R(entry.correlation);
              D("export");
            }}
          />
        ) : (
          <Missing close={close} />
        ))}
      {panel === "export" && (
        <ExportDialog
          spec={{
            ...period,
            filters: f,
            scope: record
              ? "Individual record history"
              : selected.length
                ? "Selected events"
                : "Current filtered records",
            format: "Excel",
            record,
            selected,
          }}
          all={all}
          close={() => {
            if (id) D("");
            else close();
          }}
        />
      )}
    </div>
  );
}
