"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { CellContext, ColumnDef } from "@tanstack/react-table";
import {
  Download,
  Ellipsis,
  FileText,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Menu, Select } from "@/components/ui/primitives";
import { statuses } from "@/lib/messaging";
import { classes, displayDate, money } from "@/lib/finance";
import { methods } from "@/features/collections/model";
import { Grid } from "@/features/ledger/table";
import {
  filtersBlank,
  type ReceiptRow,
  type ReceiptQuery,
  type ReceiptFilters,
} from "@/services/receipts";
import { Status, type Action } from "./detail";

export const filterLabels: Record<keyof ReceiptFilters, string> = {
  search: "Search",
  from: "From",
  through: "Through",
  grade: "Class",
  method: "Method",
  section: "Section",
  financial: "Financial status",
  pdf: "PDF status",
  delivery: "WhatsApp status",
  student: "Student record",
};
export function ReceiptFiltersBar({
  f,
  search,
  setSearch,
  update,
  clear,
}: {
  f: ReceiptFilters;
  search: string;
  setSearch: (v: string) => void;
  update: (k: keyof ReceiptFilters, v: string) => void;
  clear: () => void;
}) {
  const [open, setOpen] = useState(false),
    root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
        if (!root.current?.contains(e.target as Node)) setOpen(false);
      },
      escape = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function field(k: keyof ReceiptFilters, options: readonly string[]) {
    return (
      <Select
        label={filterLabels[k]}
        value={f[k]}
        onChange={(e) => update(k, e.target.value)}
      >
        <option value="">{filterLabels[k]} · All</option>
        {options.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </Select>
    );
  }
  const active = (Object.keys(filtersBlank) as (keyof ReceiptFilters)[]).filter(
    (k) => f[k],
  );
  return (
    <>
      <div className="receipt-tools">
        <label className="table-search">
          <Search size={16} />
          <input
            aria-label="Search receipts"
            placeholder="Search receipt number, student or admission number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {field("grade", classes)}
        {field("method", [...methods, "Opening record"])}
        <div className="ledger-filter-wrap" ref={root}>
          <button
            className="btn btn-outline"
            aria-expanded={open}
            ref={trigger}
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal size={15} />
            More filters
          </button>
          {open && (
            <div
              className="ledger-pop"
              role="region"
              aria-label="More receipt filters"
            >
              <h3>More filters</h3>
              {field("section", ["A", "B", "C"])}
              {field("financial", [
                "Valid",
                "Partially Refunded",
                "Refunded",
                "Reversed",
                "Pending Clearance",
                "Issued receipt",
              ])}
              {field("pdf", ["Pending", "Generating", "Ready", "Failed"])}
              {field("delivery", ["Not Sent", ...statuses])}
              <button
                className="btn btn-outline"
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="receipt-filter-dates">
        <div className="ledger-dates">
          <span>Payment date</span>
          <label>
            From{" "}
            <input
              type="date"
              value={f.from}
              max={f.through || undefined}
              onChange={(e) => update("from", e.target.value)}
            />
          </label>
          <label>
            Through{" "}
            <input
              type="date"
              min={f.from || undefined}
              value={f.through}
              onChange={(e) => update("through", e.target.value)}
            />
          </label>
        </div>
        {(active.length > 0 || !!search) && (
          <button className="text-link" onClick={clear}>
            Clear Filters
          </button>
        )}
      </div>
      {active.length > 0 && (
        <div className="receipt-chips">
          {active.map((k) => (
            <button
              key={k}
              className="badge blue"
              onClick={() => (k === "search" ? setSearch("") : update(k, ""))}
              aria-label={"Remove " + filterLabels[k] + " filter"}
            >
              {filterLabels[k]} · {f[k]} <X size={12} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
type TableProps = {
  rows: ReceiptRow[];
  q: ReceiptQuery;
  active: string;
  ids: string[];
  toggle: (id: string) => void;
  togglePage: () => void;
  sort: (k: string) => void;
  act: (a: Action, id: string) => void;
  busy: string;
  empty: string;
};
const TableContext = createContext<TableProps | null>(null);
function useTableControls() {
  const value = useContext(TableContext);
  if (!value) throw Error("Receipt table controls unavailable.");
  return value;
}
function SelectPage() {
  const { rows, ids, togglePage } = useTableControls();
  return (
    <input
      type="checkbox"
      aria-label="Select receipts on page"
      onChange={togglePage}
      checked={!!rows.length && rows.every((r) => ids.includes(r.ref))}
    />
  );
}
function SelectReceipt({ row }: CellContext<ReceiptRow, unknown>) {
  const { ids, toggle } = useTableControls();
  return (
    <input
      type="checkbox"
      aria-label={"Select " + row.original.ref}
      checked={ids.includes(row.original.ref)}
      onChange={() => toggle(row.original.ref)}
    />
  );
}
function ReceiptNumber({ row }: CellContext<ReceiptRow, unknown>) {
  const { act } = useTableControls();
  const r = row.original;
  return (
    <>
      <button
        className="receipt-ref"
        data-document={r.ref}
        onClick={() => act("view", r.ref)}
      >
        <FileText size={14} />
        {r.ref}
      </button>
      {r.pdf !== "Ready" && (
        <small className={r.pdf === "Failed" ? "receipt-failure" : ""}>
          PDF {r.pdf.toLowerCase()}
        </small>
      )}
    </>
  );
}
function ReceiptActionsCell({ row }: CellContext<ReceiptRow, unknown>) {
  const { act, busy } = useTableControls();
  const r = row.original,
    items: { label: string; action: () => void }[] = [];
  const item = (label: string, a: Action) =>
    items.push({ label, action: () => act(a, r.ref) });
  item("View Receipt", "view");
  item("View Payment Details", "payment");
  item("Print Receipt", "print");
  if (r.pdf === "Ready") item("Download PDF", "download");
  if (r.financial === "Valid" && r.pdf === "Ready" && r.delivery !== "Queued")
    item(
      r.delivery === "Not Sent" ? "Send WhatsApp" : "Resend WhatsApp",
      "send",
    );
  item("View Fee Ledger", "ledger");
  if (r.pdf === "Failed") item("Retry PDF Generation", "retry");
  if (["Reversed", "Partially Refunded", "Refunded"].includes(r.financial))
    item("View Related Correction", "correction");
  return (
    <div className="row-actions">
      <button
        className="icon-btn"
        title="Print receipt"
        aria-label={"Print " + r.ref}
        onClick={() => act("print", r.ref)}
      >
        <Printer size={15} />
      </button>
      <button
        className="icon-btn"
        title={
          r.pdf === "Ready" ? "Download PDF" : "PDF " + r.pdf.toLowerCase()
        }
        aria-label={"Download " + r.ref}
        disabled={r.pdf !== "Ready" || busy === r.ref}
        onClick={() => act("download", r.ref)}
      >
        <Download size={15} />
      </button>
      <Menu
        label={"Actions for " + r.ref}
        trigger={<Ellipsis size={16} />}
        items={items}
      />
    </div>
  );
}
const columns: ColumnDef<ReceiptRow>[] = [
  {
    id: "select",
    enableSorting: false,
    header: SelectPage,
    cell: SelectReceipt,
  },
  {
    accessorKey: "ref",
    header: "Receipt number",
    cell: ReceiptNumber,
  },
  {
    accessorKey: "name",
    header: "Student",
    cell: ({ row }) => (
      <>
        <b>{row.original.name}</b>
        <small>
          {row.original.grade} – {row.original.section} ·{" "}
          {row.original.admission}
        </small>
      </>
    ),
  },
  {
    accessorKey: "date",
    header: "Payment date",
    cell: ({ row }) => displayDate(row.original.date),
  },
  {
    accessorKey: "amount",
    header: "Amount",
    cell: ({ row }) => <b>{money(row.original.amount)}</b>,
  },
  { accessorKey: "method", header: "Payment method" },
  {
    accessorKey: "financial",
    header: "Receipt status",
    cell: ({ row }) => <Status value={row.original.financial} />,
  },
  {
    accessorKey: "delivery",
    header: "WhatsApp status",
    cell: ({ row }) => <Status value={row.original.delivery} />,
  },
  {
    id: "actions",
    header: "Actions",
    enableSorting: false,
    cell: ReceiptActionsCell,
  },
];
export function ReceiptTable(props: TableProps) {
  const { q, rows, active, act, ids, sort, empty } = props;
  return (
    <TableContext.Provider value={props}>
      <Grid
        label="Receipt register"
        columns={columns}
        rows={rows}
        q={{ order: q.order, descending: q.desc }}
        active={active}
        id={(r) => r.ref}
        open={(r) => act("view", r.ref)}
        selected={(r) => ids.includes(r.ref)}
        sort={sort}
        empty={empty}
      />
    </TableContext.Provider>
  );
}
