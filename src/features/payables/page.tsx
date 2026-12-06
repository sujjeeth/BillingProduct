"use client";
import { useRef, useState, useSyncExternalStore, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Wallet,
  CalendarClock,
  Clock3,
  Banknote,
  Plus,
  Download,
  Building2,
  Search,
  SlidersHorizontal,
  Ellipsis,
  ChevronRight,
  FileWarning,
  ClipboardCheck,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Stat,
  Badge,
  Button,
  Select,
  State,
  Loading,
  Menu,
} from "@/components/ui/primitives";
import { Grid, Pager } from "@/features/ledger/table";
import { Field } from "@/features/fees/shared";
import { money, displayDate } from "@/lib/finance";
import { readBook, today } from "@/services/payables";
import { vendorSnapshot, subscribeVendors } from "@/services/vendor-store";
import { expenseSnapshot } from "@/services/expense-store";
import { invoiceRow, buckets, type InvoiceRow } from "./model";
import {
  Frame,
  VendorForm,
  InvoiceForm,
  VendorSettings,
  ChangeForm,
  PayForm,
  type View,
} from "./forms";
import { Details, ExportDialog, Voucher } from "./details";
const initialFilters = {
  search: "",
  category: "",
  vendor: "",
  bucket: "",
  status: "",
  from: "",
  to: "",
  dueFrom: "",
  dueTo: "",
  approval: "",
  document: "",
  tab: "All",
  page: 0,
  size: 8,
  sort: "name",
  desc: false,
};
type Row = {
  id: string;
  name: string;
  category: string;
  secondary: string;
  due: string;
  total: number;
  paid: number;
  balance: number;
  overdue: number;
  state: string;
  status: string;
  bucket: string;
  phone: string;
  source?: InvoiceRow;
};
export function VendorsPage() {
  const params = useSearchParams(),
    ref = params.get("ref"),
    direct = expenseSnapshot().rows.find((e) => e.ref === ref),
    originVendor = vendorSnapshot().vendors.find(
      (v) => v.name === direct?.vendor,
    );
  const [directory, switchView] = useState(false),
    [inf, setI] = useState(initialFilters),
    [vf, setV] = useState(initialFilters),
    f = directory ? vf : inf,
    write = directory ? setV : setI;
  const [overlay, show] = useState<View | null>(
      params.get("payment")
        ? { kind: "voucher", id: params.get("payment")! }
        : params.get("invoice")
          ? { kind: "invoice", id: params.get("invoice")! }
          : params.get("vendor") || originVendor
            ? { kind: "vendor", id: params.get("vendor") ?? originVendor?.id }
            : null,
    ),
    [advanced, more] = useState(false),
    opener = useRef<HTMLElement | null>(null),
    popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!advanced) return;
    const close = (e: PointerEvent) => {
        if (!popup.current?.contains(e.target as Node)) more(false);
      },
      esc = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          more(false);
          popup.current?.querySelector("button")?.focus();
        }
      };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [advanced]);
  const b = useSyncExternalStore(
      subscribeVendors,
      vendorSnapshot,
      vendorSnapshot,
    ),
    query = useQuery({
      queryKey: ["greenwood-demo", "vendor-book"],
      queryFn: () => {
        readBook();
        return true;
      },
    }),
    day = today(),
    all = b.invoices.map((i) => invoiceRow(b, i, day)),
    sums = buckets.map((k) =>
      all.filter((i) => i.bucket === k).reduce((n, i) => n + i.balance, 0),
    ),
    paidMonth = b.payments
      .filter(
        (p) =>
          p.settlement === "Settled" && p.settled.startsWith(day.slice(0, 7)),
      )
      .reduce((n, p) => n + p.amount, 0),
    total = sums.reduce((s, n) => s + n, 0);
  function open(kind: string, id?: string, tab?: string) {
    if (!overlay) opener.current = document.activeElement as HTMLElement;
    show({ kind, id, tab });
  }
  function close() {
    show(null);
    requestAnimationFrame(() => {
      const e = opener.current;
      if (e?.isConnected) e.focus({ preventScroll: true });
      else
        document
          .querySelector<HTMLElement>('[aria-label="Search register"]')
          ?.focus({ preventScroll: true });
    });
  }
  function change(k: keyof typeof f, v: string | number | boolean) {
    write({ ...f, page: 0, [k]: v });
  }
  function apply(k: keyof typeof f, v: string) {
    switchView(false);
    setI({ ...initialFilters, [k]: v });
    more(false);
  }
  function pending(id: string) {
    return b.requests.some(
      (r) =>
        r.status === "Pending" &&
        (r.target === id ||
          b.payments.some(
            (p) =>
              p.id === r.target && p.allocations.some((a) => a.invoice === id),
          )),
    );
  }
  function invoices() {
    const q = inf.search.trim().toLowerCase();
    return all.filter(
      (i) =>
        [
          i.name,
          i.vendor,
          i.id,
          i.number,
          ...i.payments.flatMap((p) => [p.reference, p.id]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q) &&
        (!inf.vendor || i.vendor === inf.vendor) &&
        (!inf.category || i.category === inf.category) &&
        (!inf.bucket || i.bucket === inf.bucket) &&
        (!inf.from || i.date >= inf.from) &&
        (!inf.to || i.date <= inf.to) &&
        (!inf.dueFrom || i.due >= inf.dueFrom) &&
        (!inf.dueTo || (!!i.due && i.due <= inf.dueTo)) &&
        (!inf.status ||
          i.payStatus === inf.status ||
          i.state === inf.status ||
          (inf.status === "Pending Clearance" && i.reserved > 0)) &&
        (!inf.approval || pending(i.id)) &&
        (!inf.document ||
          (inf.document === "Attached"
            ? !!i.bill
            : !i.bill &&
              (inf.document !== "Required missing" || i.requiresBill))) &&
        (inf.tab === "All" ||
          (inf.tab === "Outstanding" && i.balance > 0) ||
          (inf.tab === "Overdue" && i.bucket === "Overdue") ||
          (inf.tab === "Paid" && i.payStatus === "Paid") ||
          (inf.tab === "Drafts" && i.state === "Draft")),
    );
  }
  const inv = invoices(),
    vs = b.vendors
      .map((v) => {
        const invoices = all.filter((i) => i.vendor === v.id);
        return {
          ...v,
          balance: invoices.reduce((n, i) => n + i.balance, 0),
          overdue: invoices
            .filter((i) => i.bucket === "Overdue")
            .reduce((n, i) => n + i.balance, 0),
        };
      })
      .filter(
        (v) =>
          (v.name + v.id + v.contact + v.phone + v.email)
            .toLowerCase()
            .includes(vf.search.trim().toLowerCase()) &&
          (!vf.category || v.category === vf.category) &&
          (vf.tab === "All" ||
            (vf.tab === "Active" && v.active) ||
            (vf.tab === "Inactive" && !v.active) ||
            (vf.tab === "With Outstanding Balance" && v.balance > 0)),
      );
  const rows: Row[] = directory
    ? vs.map((v) => ({
        ...v,
        secondary: v.id,
        due: "",
        total: 0,
        paid: 0,
        state: v.active ? "Active" : "Inactive",
        status: "",
        bucket: "",
      }))
    : inv.map((i) => ({
        ...i,
        secondary: i.number,
        overdue: i.bucket === "Overdue" ? i.balance : 0,
        status: i.payStatus,
        phone: "",
        source: i,
      }));
  rows.sort((a, c) => {
    const x = a[f.sort as keyof Row],
      y = c[f.sort as keyof Row];
    return (
      (typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y))) * (f.desc ? -1 : 1)
    );
  });
  const pg = Math.min(f.page, Math.max(0, Math.ceil(rows.length / f.size) - 1)),
    visible = rows.slice(pg * f.size, (pg + 1) * f.size);
  const actions = (r: Row) => {
    const items: [string, string, string?][] = directory
      ? [
          ["View Vendor", "vendor"],
          ["Edit Vendor", "editVendor"],
          ["View Vendor Ledger", "vendor", "Ledger"],
          ["Manage Payment Details", "bank"],
          ["Export Statement", "export"],
          [
            r.state === "Active" ? "Mark Inactive" : "Reactivate Vendor",
            "status",
          ],
          ...(r.state === "Active"
            ? ([["Record Invoice", "newInvoice"]] as [string, string][])
            : []),
        ]
      : [
          ["View Invoice", "invoice"],
          ...(r.source!.available > 0
            ? ([
                ["Record Payment", "payment"],
                ["Supplier Credit Note", "credit"],
              ] as [string, string][])
            : []),
          ...(r.state === "Draft"
            ? ([["Edit Draft", "editInvoice"]] as [string, string][])
            : []),
        ];
    return items.map(([label, k, t]) => ({
      label,
      action: () => open(k, r.id, t),
    }));
  };
  const amount = (
    key: "total" | "paid" | "balance" | "overdue",
    title: string,
  ): ColumnDef<Row> => ({
    accessorKey: key,
    header: title,
    cell: ({ row }) => (
      <b className="vp-amount">
        {key === "balance" && row.original.state === "Draft"
          ? "—"
          : money(row.original[key])}
      </b>
    ),
  });
  const columns: ColumnDef<Row>[] = [
    {
      accessorKey: "name",
      header: directory ? "Vendor Name / ID" : "Vendor / Invoice Reference",
      cell: ({ row: { original: r } }) => (
        <button
          className="vp-name"
          data-vp={r.id}
          onClick={() => open(directory ? "vendor" : "invoice", r.id)}
        >
          {directory && <Building2 size={15} />}
          <span>
            <b>{r.name}</b>
            <small>{r.secondary}</small>
          </span>
        </button>
      ),
    },
    ...(directory
      ? ([
          { accessorKey: "category", header: "Category" },
          {
            accessorKey: "phone",
            header: "Contact",
            cell: ({ row }) =>
              row.original.phone ? "•••• " + row.original.phone.slice(-4) : "—",
          },
          amount("balance", "Outstanding"),
          amount("overdue", "Overdue"),
        ] as ColumnDef<Row>[])
      : ([
          {
            accessorKey: "due",
            header: "Due Date",
            cell: ({ row }) => (
              <>
                {row.original.due
                  ? displayDate(row.original.due)
                  : "No due date"}
                {row.original.bucket === "Overdue" && (
                  <small className="ledger-overdue">Overdue</small>
                )}
              </>
            ),
          },
          amount("total", "Invoice Total"),
          amount("paid", "Paid Amount"),
          amount("balance", "Outstanding"),
        ] as ColumnDef<Row>[])),
    {
      accessorKey: directory ? "state" : "status",
      header: "Status",
      cell: ({ row: { original: r } }) => (
        <Badge
          tone={
            r.state === "Draft" || r.state === "Inactive"
              ? "gray"
              : r.status === "Paid" || r.state === "Active"
                ? "green"
                : "amber"
          }
        >
          {directory ? r.state : r.state === "Posted" ? r.status : r.state}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => (
        <Menu
          label={"Actions for " + row.original.id}
          trigger={<Ellipsis size={16} />}
          items={actions(row.original)}
        />
      ),
    },
  ];
  const counts = [
      all.filter((i) => i.bucket === buckets[0]).length,
      all.filter((i) => i.bucket === buckets[1]).length,
      b.requests.filter((r) => r.status === "Pending").length,
      b.payments.filter((p) => p.settlement === "Pending Clearance").length,
      all.filter((i) => i.requiresBill && !i.bill).length,
    ],
    issues = [
      "Overdue invoices",
      "Due within 7 days",
      "Pending requests",
      "Uncleared cheques",
      "Required documents missing",
    ];
  const sel = (
      k: "vendor" | "bucket" | "category" | "approval" | "status" | "document",
      label: string,
      choices: { id: string; name: string }[],
    ) => (
      <Select
        label={label}
        value={String(f[k])}
        onChange={(e) => change(k, e.target.value)}
      >
        <option value="">{label} · All</option>
        {choices.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </Select>
    ),
    opts = (s: string[]) => s.map((id) => ({ id, name: id }));
  const oi = all.find((i) => i.id === overlay?.id),
    op = b.payments.find((p) => p.id === overlay?.id),
    ov = b.vendors.find(
      (x) => x.id === (oi?.vendor ?? op?.vendor ?? overlay?.id),
    ),
    kind = overlay?.kind;
  return (
    <div className="ledger-page emp-page exp-page vp-page">
      <div className="page-head">
        <div>
          <h1>Vendors &amp; Payables</h1>
          <p>Manage suppliers, invoices and outstanding payments.</p>
        </div>
        <div className="actions">
          <Button onClick={() => open("export")}>
            <Download size={15} />
            Export
          </Button>
          <Button
            variant={directory ? "default" : "outline"}
            onClick={() => open("newVendor")}
          >
            <Plus size={15} />
            Add Vendor
          </Button>
          <Button
            variant={directory ? "outline" : "default"}
            onClick={() => open("newInvoice")}
          >
            <Plus size={15} />
            Record Invoice
          </Button>
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <State
          title="Unable to load supplier records"
          error={query.error}
          retry={query.refetch}
        />
      ) : (
        <>
          <div className="ledger-stats emp-stats">
            {(
              [
                [
                  "Outstanding Payables",
                  total,
                  Wallet,
                  "blue",
                  "All posted invoices",
                ],
                [
                  "Overdue Payables",
                  sums[0],
                  Clock3,
                  "red",
                  "Past due as of " + displayDate(day),
                ],
                [
                  "Due Within 7 Days",
                  sums[1],
                  CalendarClock,
                  "amber",
                  "Today through 7 Nov 2026",
                ],
                [
                  "Paid This Month",
                  paidMonth,
                  Banknote,
                  "green",
                  "Settled · October 2026",
                ],
              ] as const
            ).map(([label, n, icon, tone, caption]) => (
              <Stat
                key={label}
                label={label}
                value={money(n)}
                icon={icon}
                tone={tone}
                caption={caption}
              />
            ))}
          </div>
          <div className="exp-insights">
            <section className="panel exp-card">
              <header>
                <h2>Outstanding payment schedule</h2>
              </header>
              <small>As of {displayDate(day)}</small>
              <div className="vp-track">
                {buckets.map(
                  (k, n) =>
                    sums[n] > 0 && (
                      <button
                        key={k}
                        aria-label={k + " · " + money(sums[n])}
                        title={k + " · " + money(sums[n])}
                        style={{ width: (100 * sums[n]) / total + "%" }}
                        onClick={() => apply("bucket", k)}
                        data-segment={n}
                      />
                    ),
                )}
              </div>
              <div className="vp-legend">
                {buckets.map((k, n) => (
                  <button key={k} onClick={() => apply("bucket", k)}>
                    <i data-segment={n} />
                    {k}
                    <b>{money(sums[n])}</b>
                  </button>
                ))}
              </div>
              {!total && <p>No outstanding payables.</p>}
            </section>
            <section className="panel exp-card">
              <h2>Needs attention</h2>
              <div className="exp-issues">
                {issues.map(
                  (s, n) =>
                    counts[n] > 0 && (
                      <button
                        key={s}
                        onClick={() =>
                          n < 2
                            ? apply("bucket", buckets[n])
                            : n === 2
                              ? apply("approval", "Pending")
                              : n === 3
                                ? apply("status", "Pending Clearance")
                                : apply("document", "Required missing")
                        }
                      >
                        <span
                          className={"icon-tile " + (n === 0 ? "red" : "amber")}
                        >
                          {n === 0 ? (
                            <Clock3 size={15} />
                          ) : n === 4 ? (
                            <FileWarning size={15} />
                          ) : (
                            <ClipboardCheck size={15} />
                          )}
                        </span>
                        <b>{s}</b>
                        <span className="exp-count">{counts[n]}</span>
                        <ChevronRight size={15} />
                      </button>
                    ),
                )}
                {counts.every((x) => !x) && <p>All clear</p>}
              </div>
            </section>
          </div>
          <section className="panel ledger-register exp-register">
            <header className="ledger-register-title">
              <div>
                <h2>{directory ? "Vendor Directory" : "Supplier Invoices"}</h2>
                <p>
                  {directory
                    ? b.vendors.filter((v) => v.active).length +
                      " active · " +
                      b.vendors.filter((v) => !v.active).length +
                      " inactive"
                    : "School-wide register · Demo workspace"}
                </p>
              </div>
              <div className="ledger-segment">
                {["Payables", "Vendors"].map((s, n) => (
                  <button
                    key={s}
                    aria-pressed={directory === !!n}
                    onClick={() => {
                      switchView(!!n);
                      more(false);
                    }}
                  >
                    {directory === !!n && (
                      <motion.span
                        layoutId="supplier-view"
                        transition={{ duration: 0.18 }}
                      />
                    )}
                    <b>{s}</b>
                  </button>
                ))}
              </div>
            </header>
            <div className="tabs ledger-tabs">
              {(directory
                ? ["All", "Active", "Inactive", "With Outstanding Balance"]
                : ["All", "Outstanding", "Overdue", "Paid", "Drafts"]
              ).map((t) => (
                <button
                  key={t}
                  aria-pressed={f.tab === t}
                  onClick={() => change("tab", t)}
                >
                  {t === "All"
                    ? directory
                      ? "All Vendors"
                      : "All Invoices"
                    : t}
                </button>
              ))}
            </div>
            <div className="exp-tools">
              <label className="table-search">
                <Search size={15} />
                <input
                  aria-label="Search register"
                  placeholder={
                    directory
                      ? "Search vendor, ID or contact…"
                      : "Search vendor, invoice or payment…"
                  }
                  value={f.search}
                  onChange={(e) => change("search", e.target.value)}
                />
              </label>
              {!directory && sel("vendor", "Vendor", b.vendors)}
              {sel(
                "category",
                "Category",
                opts([
                  ...new Set([
                    ...expenseSnapshot().categories.map((c) => c.name),
                    ...b.vendors.map((v) => v.category),
                    ...all.map((i) => i.category),
                  ]),
                ]),
              )}
              {!directory && (
                <div className="ledger-filter-wrap" ref={popup}>
                  <Button
                    aria-expanded={advanced}
                    onClick={() => more(!advanced)}
                  >
                    <SlidersHorizontal size={14} />
                    More filters
                  </Button>
                  {advanced && (
                    <div className="ledger-pop">
                      {sel("bucket", "Due condition", opts([...buckets]))}
                      {sel(
                        "status",
                        "Status",
                        opts([
                          "Unpaid",
                          "Partially Paid",
                          "Paid",
                          "Pending Clearance",
                          "Pending Approval",
                          "Cancelled",
                        ]),
                      )}
                      {sel("approval", "Approval", opts(["Pending"]))}
                      {sel(
                        "document",
                        "Document",
                        opts(["Attached", "Missing", "Required missing"]),
                      )}
                      <div className="exp-fields">
                        {(["from", "to", "dueFrom", "dueTo"] as const).map(
                          (k, n) => (
                            <Field
                              key={k}
                              title={
                                [
                                  "Invoice from",
                                  "Invoice through",
                                  "Due from",
                                  "Due through",
                                ][n]
                              }
                            >
                              <input
                                type="date"
                                value={f[k]}
                                onChange={(e) => change(k, e.target.value)}
                              />
                            </Field>
                          ),
                        )}
                      </div>
                      <Button onClick={() => more(false)}>Done</Button>
                    </div>
                  )}
                </div>
              )}
            </div>
            {Object.entries(initialFilters).some(
              ([k, v]) =>
                !["page", "size", "sort", "desc"].includes(k) &&
                f[k as keyof typeof f] !== v,
            ) && (
              <div className="ledger-chips">
                {Object.entries(f)
                  .filter(
                    ([k, v]) =>
                      !["page", "size", "sort", "desc"].includes(k) &&
                      v &&
                      v !== "All",
                  )
                  .map(([k, v]) => (
                    <button
                      key={k}
                      onClick={() =>
                        change(k as keyof typeof f, k === "tab" ? "All" : "")
                      }
                    >
                      {String(v)} ×
                    </button>
                  ))}
                <Button onClick={() => write(initialFilters)}>
                  Clear Filters
                </Button>
              </div>
            )}
            <Grid
              label={directory ? "Vendor directory" : "Supplier invoices"}
              rows={visible}
              columns={columns}
              id={(r) => r.id}
              active={overlay?.id ?? ""}
              open={(r) => open(directory ? "vendor" : "invoice", r.id)}
              q={{ order: f.sort, descending: f.desc }}
              sort={(sort) =>
                write({ ...f, sort, desc: f.sort === sort ? !f.desc : false })
              }
              empty={"No matching " + (directory ? "vendors" : "invoices")}
            />
            <Pager
              count={rows.length}
              page={pg}
              size={f.size}
              change={(n) => write({ ...f, page: n })}
              resize={(n) => change("size", n)}
              selection={0}
            />
          </section>
          <button
            className="text-link back-link"
            onClick={() => open("opening")}
          >
            Historical opening payables
          </button>
        </>
      )}
      {kind === "opening" && (
        <Frame title="Historical Opening Payables" close={close}>
          <p>
            Opening balance migration requires an authorized cutoff, verified
            supplier balances and accounting mappings. Import is unavailable in
            the frontend demo.
          </p>
        </Frame>
      )}
      {(kind === "newVendor" || kind === "editVendor") && (
        <VendorForm v={ov} close={close} open={open} />
      )}
      {(kind === "newInvoice" || kind === "editInvoice") && (
        <InvoiceForm
          b={b}
          original={oi}
          vendor={ov?.id}
          close={close}
          open={open}
        />
      )}
      {(kind === "vendor" || kind === "invoice") && ov && (
        <Details
          key={overlay?.id + String(overlay?.tab)}
          b={b}
          invoice={oi}
          vendor={ov}
          initial={overlay?.tab}
          open={open}
          close={close}
        />
      )}
      {(kind === "bank" || kind === "status") && ov && (
        <VendorSettings
          v={ov}
          bank={kind === "bank"}
          balance={all
            .filter((i) => i.vendor === ov.id)
            .reduce((n, i) => n + i.balance, 0)}
          close={close}
        />
      )}
      {(kind === "pay" || kind === "payment") && ov && (
        <PayForm
          key={overlay?.id + String(overlay?.tab)}
          b={b}
          invoice={oi?.id}
          vendor={ov.id}
          open={open}
          close={close}
        />
      )}
      {kind === "voucher" && op && (
        <Voucher b={b} p={op} open={open} close={close} />
      )}
      {(kind === "credit" || kind === "correction") && overlay?.id && (
        <ChangeForm
          b={b}
          target={overlay.id}
          credit={kind === "credit"}
          close={close}
        />
      )}
      {kind === "export" && (
        <ExportDialog
          b={b}
          rows={inv}
          directory={vs}
          vendor={ov?.id}
          close={close}
        />
      )}
    </div>
  );
}
