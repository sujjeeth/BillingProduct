"use client";
import { createContext, useContext, useState } from "react";
import Link from "next/link";
import type { ColumnDef, CellContext } from "@tanstack/react-table";
import {
  Ellipsis,
  FileText,
  Search,
  SlidersHorizontal,
  X,
  RotateCw,
} from "lucide-react";
import { Select, Menu } from "@/components/ui/primitives";
import { Grid } from "@/features/ledger/table";
import { Status } from "@/features/receipts/detail";
import { classes } from "@/lib/finance";
import { categories, schoolTime, statuses } from "@/lib/messaging";
import {
  blank,
  periods,
  type Message,
  type Filters,
  type MessageQuery,
  type Period,
} from "@/services/whatsapp-logs";

export const receiptUrl = (m: Message) =>
  "/receipts?" + new URLSearchParams({ student: m.student, ref: m.ref });
export const profileUrl = (m: Message) =>
  "/students?" + new URLSearchParams({ student: m.student });
export type Action =
  | "Message"
  | "Delivery Timeline"
  | "Details"
  | "retry"
  | "resend"
  | "failure"
  | "recipient"
  | "receipt"
  | "profile";
export type Act = (a: Action, m: Message) => void;
const Actions = createContext<Act>(() => {});
function RowActions({ row }: { row: Message }) {
  const act = useContext(Actions),
    m = row;
  const items: { label: string; action: () => void }[] = [];
  const add = (label: string, a: Action) =>
    items.push({ label, action: () => act(a, m) });
  add("View Message", "Message");
  add("View Receipt", "receipt");
  add("View Delivery Timeline", "Delivery Timeline");
  if (m.status === "Failed") {
    add("View Failure Details", "failure");
    add("Review Recipient", "recipient");
  }
  if (!m.retryReason) add("Retry Delivery", "retry");
  if (!m.resendReason) add("Resend Receipt", "resend");
  add("View Student Profile", "profile");
  return (
    <div className="msg-row-actions">
      <button
        className="msg-inline"
        aria-label={
          (m.retryReason ? "View message " : "Retry delivery ") + m.id
        }
        data-row={m.id}
        onClick={() => act(m.retryReason ? "Message" : "retry", m)}
      >
        {m.retryReason ? (
          "View"
        ) : (
          <>
            <RotateCw size={12} /> Retry
          </>
        )}
      </button>
      <Menu
        label={"Actions for " + m.id}
        trigger={<Ellipsis size={16} />}
        items={items}
      />
    </div>
  );
}
type Cell = CellContext<Message, unknown>;
const columns: ColumnDef<Message>[] = [
  {
    accessorKey: "name",
    header: "Student / Recipient",
    cell: ({ row }: Cell) => (
      <>
        <b>{row.original.name}</b>
        <small>
          {row.original.grade} – {row.original.section} ·{" "}
          {row.original.recipient}
        </small>
      </>
    ),
  },
  { accessorKey: "type", header: "Message Type", enableSorting: false },
  {
    accessorKey: "ref",
    header: "Receipt Reference",
    cell: ({ row }: Cell) => (
      <Link className="receipt-ref" href={receiptUrl(row.original)}>
        <FileText size={13} />
        {row.original.ref}
      </Link>
    ),
  },
  {
    accessorKey: "at",
    header: "Date & Time",
    cell: ({ row }: Cell) => {
      const s = schoolTime(row.original.at).split(",");
      return (
        <>
          {s[0]}
          <small>{s.slice(1).join(",").trim()} IST</small>
        </>
      );
    },
  },
  {
    accessorKey: "status",
    header: "Delivery Status",
    cell: ({ row }: Cell) => <Status value={row.original.status} />,
  },
  {
    id: "actions",
    header: "Actions",
    enableSorting: false,
    cell: ({ row }: Cell) => <RowActions row={row.original} />,
  },
];
export function MessageTable({
  rows,
  active,
  q,
  sort,
  act,
  empty,
}: {
  rows: Message[];
  active: string;
  q: MessageQuery;
  sort: (s: string) => void;
  act: Act;
  empty: string;
}) {
  return (
    <Actions.Provider value={act}>
      <Grid
        rows={rows}
        active={active}
        label="Message delivery register"
        columns={columns}
        q={q}
        sort={sort}
        id={(r) => r.id}
        open={(r) => act("Message", r)}
        empty={empty}
      />
    </Actions.Provider>
  );
}
const labels: Record<keyof Filters, string> = {
  search: "Search",
  grade: "Class",
  type: "Message type",
  section: "Section",
  status: "Delivery status",
  mode: "Delivery mode",
  category: "Failure category",
  from: "From",
  through: "Through",
  student: "Student",
  ref: "Receipt",
};
export function Toolbar({
  f,
  search,
  setSearch,
  period,
  setPeriod,
  update,
  clear,
}: {
  f: Filters;
  search: string;
  setSearch: (s: string) => void;
  period: Period;
  setPeriod: (p: Period) => void;
  update: (k: keyof Filters, v: string) => void;
  clear: () => void;
}) {
  const [advanced, more] = useState(false);
  function field(k: keyof Filters, items: readonly string[]) {
    return (
      <Select
        label={labels[k]}
        value={f[k]}
        onChange={(e) => update(k, e.target.value)}
      >
        <option value="">{labels[k]} · All</option>
        {items.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </Select>
    );
  }
  const active = (Object.keys(blank) as (keyof Filters)[]).filter((k) => f[k]);
  return (
    <>
      <div className="receipt-tools msg-tools">
        <label className="table-search">
          <Search size={16} />
          <input
            aria-label="Search messages"
            placeholder="Search student, receipt number or mobile number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Select
          label="Date range"
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
        >
          {periods.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
        {field("grade", classes)}
        {field("type", ["Fee Receipt"])}
        <button
          className="btn btn-outline"
          aria-expanded={advanced}
          onClick={() => more(!advanced)}
        >
          <SlidersHorizontal size={15} /> More filters
        </button>
      </div>
      {period === "Custom Range" && (
        <div className="receipt-filter-dates">
          <div className="ledger-dates">
            <label>
              From
              <input
                type="date"
                value={f.from}
                max={f.through || undefined}
                onChange={(e) => update("from", e.target.value)}
              />
            </label>
            <label>
              Through
              <input
                type="date"
                min={f.from || undefined}
                value={f.through}
                onChange={(e) => update("through", e.target.value)}
              />
            </label>
          </div>
          {f.from && f.through && f.from > f.through && (
            <span role="alert">End date must follow the start date.</span>
          )}
        </div>
      )}
      {advanced && (
        <div className="receipt-filter-dates msg-advanced">
          {field("section", ["A", "B", "C"])}
          {field("status", statuses)}
          {field("mode", ["Automatic", "Manual", "Manual Resend", "Retry"])}
          {field("category", categories)}
        </div>
      )}
      {(active.length > 0 || period !== "This Month") && (
        <div className="receipt-chips">
          {period !== "This Month" && (
            <button
              className="badge blue"
              onClick={() => setPeriod("This Month")}
            >
              {period}
              <X size={12} />
            </button>
          )}
          {active.map((k) => (
            <button
              key={k}
              className="badge blue"
              aria-label={"Remove " + labels[k] + " filter"}
              onClick={() => (k === "search" ? setSearch("") : update(k, ""))}
            >
              {labels[k]}
              {k !== "search" && " · " + f[k]}
              <X size={12} />
            </button>
          ))}
          <button className="text-link" onClick={clear}>
            Clear Filters
          </button>
        </div>
      )}
    </>
  );
}
