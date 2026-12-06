"use client";
import { useMemo, useState } from "react";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Search,
} from "lucide-react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { Button, Menu, Select, State } from "@/components/ui/primitives";
import {
  enrollments,
  invitations,
  memberships,
  roles,
  stamp,
  type Member,
} from "./model";
import { actions, Identity, Status, type Action } from "./shared";
export function Directory({
  members,
  status,
  setStatus,
  inv,
  setInv,
  open,
}: {
  members: Member[];
  status: string;
  setStatus: (s: string) => void;
  inv: string;
  setInv: (s: string) => void;
  open: (m: Member, a: Action) => void;
}) {
  const [search, setSearch] = useState(""),
    [role, setRole] = useState(""),
    [mfa, setMfa] = useState(""),
    [sorting, sort] = useState<SortingState>([]);
  const columns = useMemo<ColumnDef<Member>[]>(
    () =>
      ["name", "role", "mfa", "last", "status"].map((k, i) => ({
        accessorKey: k,
        header: [
          "Staff member",
          "Assigned role",
          "Security status",
          "Last active",
          "Account status",
        ][i],
      })),
    [],
  );
  const rows = useMemo(
    () =>
      members.filter(
        (m) =>
          (!status || m.status === status) &&
          (!role || m.role === role) &&
          (!inv || m.invite?.status === inv) &&
          (!mfa || m.mfa === mfa) &&
          (m.name + " " + m.email)
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      ),
    [members, status, inv, role, mfa, search],
  );
  // TanStack Table maintains a mutable table instance.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: sort,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 8 } },
  });
  function filter(
    label: string,
    value: string,
    options: readonly string[],
    change: (s: string) => void,
  ) {
    return (
      <Select
        label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">{label}</option>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </Select>
    );
  }
  return (
    <>
      <div className="sa-toolbar">
        <label className="sa-search">
          <Search size={16} />
          <input
            aria-label="Search staff"
            placeholder="Search name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {filter("All roles", role, roles, setRole)}
        {filter("Account status", status, memberships, setStatus)}
        {filter("Invitation status", inv, invitations, setInv)}
        {filter("MFA enrollment", mfa, enrollments, setMfa)}
        <div className="sa-mobile-sort">
          <Select
            label="Sort staff"
            value={sorting[0]?.id || ""}
            onChange={(e) =>
              sort(e.target.value ? [{ id: e.target.value, desc: false }] : [])
            }
          >
            <option value="">Sort staff</option>
            {table.getFlatHeaders().map((h) => (
              <option key={h.id} value={h.id}>
                {String(h.column.columnDef.header)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="sa-table">
        <table>
          <thead>
            <tr>
              {table.getFlatHeaders().map((h) => (
                <th
                  key={h.id}
                  aria-sort={
                    h.column.getIsSorted() === "asc"
                      ? "ascending"
                      : h.column.getIsSorted() === "desc"
                        ? "descending"
                        : "none"
                  }
                >
                  <button onClick={h.column.getToggleSortingHandler()}>
                    {String(h.column.columnDef.header)}{" "}
                    <ArrowDownUp size={12} />
                  </button>
                </th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => {
              const m = row.original;
              return (
                <tr key={m.id}>
                  <td>
                    <button
                      className="sa-name"
                      onClick={() => open(m, "View Staff")}
                    >
                      <Identity m={m} />
                    </button>
                  </td>
                  <td data-label="Assigned role">{m.role}</td>
                  <td data-label="Security">
                    <Status value={m.mfa} />
                  </td>
                  <td data-label="Last active">
                    {m.last ? stamp(m.last) : "No activity"}
                  </td>
                  <td data-label="Account">
                    <Status value={m.status} />
                  </td>
                  <td>
                    <Menu
                      label={"Actions for " + m.name}
                      trigger={<Ellipsis size={18} />}
                      items={actions(m).map((a) => ({
                        label: a,
                        action: () => open(m, a),
                      }))}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <State
          title={
            members.length
              ? inv === "Pending"
                ? "No matching pending invitations"
                : "No matching staff records"
              : "No staff members"
          }
        >
          <Button
            onClick={() => {
              setSearch("");
              setRole("");
              setMfa("");
              setStatus("");
              setInv("");
            }}
          >
            Clear filters
          </Button>
        </State>
      )}
      <footer className="sa-foot">
        <small>
          {rows.length} matching {rows.length === 1 ? "member" : "members"}
        </small>
        <div className="actions">
          <Select
            label="Members per page"
            value={table.getState().pagination.pageSize}
            onChange={(e) => table.setPageSize(+e.target.value)}
          >
            {[4, 8, 20].map((n) => (
              <option key={n} value={n}>
                {n} per page
              </option>
            ))}
          </Select>
          <Button
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft size={15} />
          </Button>
          <span>
            {table.getState().pagination.pageIndex + 1} /{" "}
            {Math.max(1, table.getPageCount())}
          </span>
          <Button
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight size={15} />
          </Button>
        </div>
      </footer>
    </>
  );
}
