"use client";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Ellipsis,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Badge, Menu, Select, State } from "@/components/ui/primitives";
import { money, displayDate, initials } from "@/lib/finance";
import { labelTone, type StudentRow, type Entry } from "./model";
import { type RegisterQuery } from "@/services/ledger";
type GridProps = {
  q: RegisterQuery;
  sort: (key: string) => void;
  active: string;
};
export type Action =
  | "ledger"
  | "payments"
  | "collect"
  | "profile"
  | "export"
  | "transaction"
  | "receipt"
  | "download"
  | "Refund"
  | "Payment Reversal"
  | "approval";
export function Grid<T>({
  label,
  rows,
  columns,
  q,
  sort,
  active,
  id,
  open,
  selected,
  empty,
}: {
  rows: T[];
  label: string;
  columns: ColumnDef<T>[];
  id: (r: T) => string;
  open: (r: T) => void;
  empty: string;
  selected?: (r: T) => boolean;
} & Omit<GridProps, "q"> & { q: Pick<RegisterQuery, "order" | "descending"> }) {
  // TanStack Table owns its row model and uses mutable instance methods.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: id,
    manualSorting: true,
    manualPagination: true,
  });
  return (
    <div className="table-scroll ledger-grid">
      <table aria-label={label}>
        <thead>
          {table.getHeaderGroups().map((g) => (
            <tr key={g.id}>
              {g.headers.map((h) => (
                <th
                  key={h.id}
                  scope="col"
                  className={
                    ["assigned", "paid", "balance", "amount"].includes(h.id)
                      ? "amount"
                      : ""
                  }
                  aria-sort={
                    q.order === h.id
                      ? q.descending
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                >
                  {h.column.columnDef.enableSorting === false ? (
                    flexRender(h.column.columnDef.header, h.getContext())
                  ) : (
                    <button onClick={() => sort(h.id)}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {q.order === h.id ? (
                        q.descending ? (
                          <ArrowDown size={12} />
                        ) : (
                          <ArrowUp size={12} />
                        )
                      ) : (
                        <ArrowDownUp size={11} />
                      )}
                    </button>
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
              className={
                active === r.id || selected?.(r.original) ? "selected" : ""
              }
              onClick={(e) => {
                if (
                  !(e.target as Element).closest(
                    "button,input,a,[role=menuitem]",
                  )
                )
                  open(r.original);
              }}
            >
              {r.getVisibleCells().map((c) => (
                <td
                  key={c.id}
                  className={
                    ["assigned", "paid", "balance", "amount"].includes(
                      c.column.id,
                    )
                      ? "amount"
                      : ""
                  }
                >
                  {flexRender(c.column.columnDef.cell, c.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <State title={empty}>Try another search or adjust the filters.</State>
      )}
    </div>
  );
}
export function StudentLedgerTable({
  rows,
  ids,
  toggle,
  togglePage,
  action,
  openDay,
  ...grid
}: {
  rows: StudentRow[];
  ids: string[];
  toggle: (id: string) => void;
  togglePage: () => void;
  openDay: boolean;
  action: (a: Action, id: string) => void;
} & GridProps) {
  const columns: ColumnDef<StudentRow>[] = [
    {
      id: "check",
      enableSorting: false,
      header: () => (
        <input
          type="checkbox"
          aria-label="Select students on this page"
          checked={!!rows.length && rows.every((r) => ids.includes(r.id))}
          onChange={togglePage}
        />
      ),
      cell: ({ row }) => (
        <input
          aria-label={"Select " + row.original.name}
          type="checkbox"
          checked={ids.includes(row.original.id)}
          onChange={() => toggle(row.original.id)}
        />
      ),
    },
    { accessorKey: "admission", header: "Admission no." },
    {
      accessorKey: "name",
      header: "Student name",
      cell: ({ row }) => (
        <button
          className="ledger-name"
          onClick={() => action("ledger", row.original.id)}
        >
          <span className="avatar">{initials(row.original.name)}</span>
          <b>{row.original.name}</b>
        </button>
      ),
    },
    {
      id: "classRank",
      header: "Class & section",
      cell: ({ row }) => row.original.grade + " – " + row.original.section,
    },
    ...(["assigned", "paid", "balance"] as const).map((key, i) => ({
      accessorKey: key,
      header: ["Net assigned", "Paid amount", "Outstanding"][i],
      cell: ({ row }: { row: { original: StudentRow } }) =>
        row.original.gross ? (
          <>
            <b
              className={
                key === "balance" && row.original.balance > 0
                  ? "ledger-due"
                  : ""
              }
            >
              {money(row.original[key])}
            </b>
            {key === "balance" && row.original.overdue > 0 && (
              <small className="ledger-overdue">
                {money(row.original.overdue)} overdue
              </small>
            )}
          </>
        ) : (
          "—"
        ),
    })),
    {
      accessorKey: "status",
      header: "Financial status",
      cell: ({ row }) => (
        <Badge tone={labelTone(row.original.status)}>
          {row.original.status}
        </Badge>
      ),
    },
    {
      id: "actions",
      enableSorting: false,
      header: "Actions",
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div className="row-actions">
            <button
              className="icon-btn"
              aria-label={"View ledger for " + r.name}
              onClick={() => action("ledger", r.id)}
            >
              <Eye size={15} />
            </button>
            <Menu
              label={"Actions for " + r.name}
              trigger={<Ellipsis size={16} />}
              items={[
                { label: "View Ledger", action: () => action("ledger", r.id) },
                ...(openDay && r.collectible
                  ? [
                      {
                        label: "Collect Fees",
                        action: () => action("collect", r.id),
                      },
                    ]
                  : []),
                {
                  label: "View Payment History",
                  action: () => action("payments", r.id),
                },
                {
                  label: "Export Student Statement",
                  action: () => action("export", r.id),
                },
                {
                  label: "View Student Profile",
                  action: () => action("profile", r.id),
                },
              ]}
            />
          </div>
        );
      },
    },
  ];
  return (
    <Grid
      label="Student fee ledger"
      {...grid}
      columns={columns}
      rows={rows}
      id={(r) => r.id}
      selected={(r) => ids.includes(r.id)}
      open={(r) => action("ledger", r.id)}
      empty={
        grid.q.filters.tab === "Overdue"
          ? "No overdue students"
          : grid.q.filters.tab === "Outstanding"
            ? "No outstanding fees"
            : "No matching student fee records"
      }
    />
  );
}
export function FeeTransactionTable({
  rows,
  action,
  openDay,
  pending,
  ...grid
}: {
  rows: Entry[];
  action: (a: Action, e: Entry) => void;
  openDay: boolean;
  pending: string[];
} & GridProps) {
  const columns: ColumnDef<Entry>[] = [
    {
      accessorKey: "date",
      header: "Financial date",
      cell: ({ row }) => (
        <>
          {displayDate(row.original.date)}
          {row.original.recordedAt && (
            <small>
              {new Date(row.original.recordedAt).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </small>
          )}
        </>
      ),
    },
    {
      accessorKey: "ref",
      header: "Transaction reference",
      cell: ({ row }) => (
        <button
          className="ledger-link"
          onClick={() => action("transaction", row.original)}
        >
          {row.original.ref}
        </button>
      ),
    },
    {
      accessorKey: "name",
      header: "Student",
      cell: ({ row }) => (
        <>
          <b>{row.original.name}</b>
          <small>{row.original.admission}</small>
        </>
      ),
    },
    { accessorKey: "type", header: "Transaction type" },
    {
      accessorKey: "method",
      header: "Method",
      cell: ({ row }) => row.original.method ?? "—",
    },
    {
      accessorKey: "amount",
      header: "Amount",
      cell: ({ row }) => <b>{money(row.original.amount)}</b>,
    },
    {
      accessorKey: "state",
      header: "Status",
      cell: ({ row }) => (
        <Badge tone={labelTone(row.original.state)}>{row.original.state}</Badge>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => {
        const e = row.original,
          items: { label: string; action: () => void }[] = [];
        function item(label: string, key: Action) {
          items.push({ label, action: () => action(key, e) });
        }
        item("View Details", "transaction");
        if (e.type === "Fee Payment") {
          item(
            e.state === "Pending Clearance"
              ? "View Acknowledgement"
              : "View Receipt",
            "receipt",
          );
          item("Download Document", "download");
          if (pending.includes(e.ref))
            item("View Related Approval Request", "approval");
          else if (
            openDay &&
            ["Settled", "Partially Refunded"].includes(e.state)
          ) {
            item("Request Refund", "Refund");
            if (e.state === "Settled")
              item("Request Reversal", "Payment Reversal");
          }
        }
        return (
          <Menu
            trigger={<Ellipsis size={16} />}
            label={"Actions for " + e.ref}
            items={items}
          />
        );
      },
    },
  ];
  return (
    <Grid
      label="Fee transactions"
      {...grid}
      rows={rows}
      columns={columns}
      id={(r) => r.ref}
      open={(r) => action("transaction", r)}
      empty="No matching transactions"
    />
  );
}
export function Pager({
  count,
  page,
  size,
  change,
  resize,
  selection,
}: {
  count: number;
  page: number;
  size: number;
  change: (p: number) => void;
  resize: (n: number) => void;
  selection: number;
}) {
  const pages = Math.max(1, Math.ceil(count / size));
  return (
    <footer className="pagination">
      <small>
        {selection ? selection + " selected · " : ""}
        {count
          ? page * size + 1 + "–" + Math.min((page + 1) * size, count)
          : "0"}{" "}
        of {count.toLocaleString("en-IN")} records
      </small>
      <div>
        <Select
          label="Rows per page"
          value={size}
          onChange={(e) => resize(Number(e.target.value))}
        >
          {[8, 15, 30, 50].map((n) => (
            <option key={n} value={n}>
              {n} per page
            </option>
          ))}
        </Select>
        <button
          aria-label="Previous page"
          disabled={!page}
          onClick={() => change(page - 1)}
        >
          <ChevronLeft size={15} />
        </button>
        <span>
          Page {page + 1} of {pages}
        </span>
        <button
          aria-label="Next page"
          disabled={page + 1 >= pages}
          onClick={() => change(page + 1)}
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </footer>
  );
}
