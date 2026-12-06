"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Search,
  SlidersHorizontal,
  Plus,
  Download,
  ArrowUpRight,
} from "lucide-react";
import { Grid } from "@/features/ledger/table";
import { Button, Badge } from "@/components/ui/primitives";
import { Field } from "@/features/fees/shared";
import { money, displayDate } from "@/lib/finance";
import { Frame } from "@/features/payables/forms";
import {
  postingAllowed,
  treasurySnapshot,
  type Movement,
} from "@/services/treasury-store";
import type { Open } from "./forms";
import { ExportStatement } from "./statement";
const blank = {
  search: "",
  from: "",
  until: "",
  account: "",
  type: "",
  source: "",
  method: "",
  status: "",
  min: "",
  max: "",
};
export function Register({
  rows,
  date,
  open,
}: {
  rows: Movement[];
  date: string;
  open: Open;
}) {
  const [f, set] = useState({ ...blank, until: date }),
    [extra, show] = useState(false),
    [all, expand] = useState(false),
    [page, go] = useState(0),
    [order, sort] = useState("date"),
    [desc, reverse] = useState(true),
    [exp, exporting] = useState(false);
  const accounts = treasurySnapshot().accounts,
    name = (id: string) => accounts.find((a) => a.id === id)?.name || id;
  function update(k: keyof typeof f, v: string) {
    set({ ...f, [k]: v });
    go(0);
  }
  const filtered = rows
    .filter(
      (m) =>
        m.date <= date &&
        (!f.from || m.date >= f.from) &&
        (!f.until || m.date <= f.until) &&
        (!f.account ||
          m.account === f.account ||
          m.destination === f.account) &&
        (!f.type || m.type === f.type) &&
        (!f.source || m.source === f.source) &&
        (!f.method || m.method === f.method) &&
        (!f.status || m.status === f.status) &&
        (!f.min || m.amount >= Number(f.min) * 100) &&
        (!f.max || m.amount <= Number(f.max) * 100) &&
        [m.description, m.id, m.reference, m.source]
          .join(" ")
          .toLowerCase()
          .includes(f.search.toLowerCase()),
    )
    .sort((a, b) => {
      const value = (m: Movement) =>
        order === "date"
          ? m.date + (m.time || "")
          : order === "account"
            ? name(m.account)
            : String(m[order as keyof Movement] || "");
      return (
        (desc ? -1 : 1) *
        (order === "amount"
          ? a.amount - b.amount
          : value(a).localeCompare(value(b)))
      );
    });
  const options = (
    k: "type" | "source" | "method" | "status",
    title: string,
  ) => (
    <select
      aria-label={title}
      value={f[k]}
      onChange={(e) => update(k, e.target.value)}
    >
      <option value="">All {title.toLowerCase()}s</option>
      {[...new Set(rows.map((m) => m[k]).filter(Boolean))].sort().map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
  return (
    <section className="panel cb-register">
      <div className="cb-heading">
        <h2>{all ? "All Account Transactions" : "Recent Account Movements"}</h2>
        <div className="actions">
          <Button
            disabled={!postingAllowed(date)}
            onClick={() => open("income")}
          >
            <Plus size={14} />
            Other Income
          </Button>
          <Button onClick={() => exporting(true)}>
            <Download size={14} />
            Export Statement
          </Button>
        </div>
      </div>
      <div className="cb-tools">
        <label className="cb-search">
          <Search size={15} />
          <input
            aria-label="Search transactions"
            placeholder="Search description or reference"
            value={f.search}
            onChange={(e) => update("search", e.target.value)}
          />
        </label>
        <input
          aria-label="From date"
          type="date"
          value={f.from}
          onChange={(e) => update("from", e.target.value)}
        />
        <input
          aria-label="Through date"
          type="date"
          value={f.until}
          onChange={(e) => update("until", e.target.value)}
        />
        <select
          aria-label="Filter by account"
          value={f.account}
          onChange={(e) => update("account", e.target.value)}
        >
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        {options("type", "Movement type")}
        <Button onClick={() => show(true)}>
          <SlidersHorizontal size={15} />
          Filters
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            set({ ...blank, until: date });
            go(0);
          }}
        >
          Clear
        </Button>
      </div>
      <Grid
        label="Account movements"
        active=""
        q={{ order, descending: desc }}
        sort={(s) => {
          reverse(order === s ? !desc : true);
          sort(s);
          go(0);
        }}
        id={(m) => m.id}
        open={(m) => open("movement", m.id)}
        empty="No matching account movements. Adjust the dates or clear filters."
        rows={filtered.slice(all ? page * 10 : 0, all ? page * 10 + 10 : 6)}
        columns={[
          {
            accessorKey: "date",
            header: "Date & time",
            cell: ({ row: { original: m } }) => (
              <>
                {displayDate(m.date)}
                <small>{m.time || "Time unavailable"}</small>
              </>
            ),
          },
          {
            accessorKey: "description",
            header: "Description",
            cell: ({ row: { original: m } }) => (
              <>
                <b>{m.description}</b>
                <small>{m.source}</small>
              </>
            ),
          },
          {
            accessorKey: "id",
            header: "Reference",
            cell: ({ row: { original: m } }) =>
              m.href ? (
                <Link href={m.href} onClick={(e) => e.stopPropagation()}>
                  {m.id}
                </Link>
              ) : (
                m.id
              ),
          },
          {
            accessorKey: "account",
            header: "Account",
            cell: ({ row: { original: m } }) =>
              name(m.account) +
              (m.destination ? " → " + name(m.destination) : ""),
          },
          {
            accessorKey: "amount",
            header: "Amount",
            cell: ({ row: { original: m } }) => (
              <b
                className={
                  m.type === "External Inflow"
                    ? "cb-gain"
                    : m.type === "Internal Transfer"
                      ? ""
                      : "cb-loss"
                }
              >
                {m.type === "External Inflow"
                  ? "+"
                  : m.type === "Internal Transfer"
                    ? ""
                    : "−"}
                {money(m.amount)}
              </b>
            ),
          },
          {
            accessorKey: "type",
            header: "Movement type",
            cell: ({ row: { original: m } }) => (
              <Badge tone={m.type === "Internal Transfer" ? "blue" : "gray"}>
                {m.type}
              </Badge>
            ),
          },
          {
            id: "actions",
            header: "Actions",
            enableSorting: false,
            cell: ({ row: { original: m } }) => (
              <Button
                aria-label={"View " + m.id}
                variant="ghost"
                onClick={() => open("movement", m.id)}
              >
                <ArrowUpRight size={15} />
              </Button>
            ),
          },
        ]}
      />
      <div className="cb-heading">
        <small>
          {filtered.length.toLocaleString("en-IN")} matching movements
        </small>
        {all ? (
          <div className="actions">
            <Button disabled={!page} onClick={() => go(page - 1)}>
              Previous
            </Button>
            <span>Page {page + 1}</span>
            <Button
              disabled={(page + 1) * 10 >= filtered.length}
              onClick={() => go(page + 1)}
            >
              Next
            </Button>
          </div>
        ) : (
          <Button onClick={() => expand(true)}>View All Transactions</Button>
        )}
      </div>
      {extra && (
        <Frame title="Additional filters" close={() => show(false)}>
          {options("source", "Source")}
          {options("method", "Method")}
          {options("status", "Settlement status")}
          <Field title="Minimum amount (₹)">
            <input
              type="number"
              min="0"
              value={f.min}
              onChange={(e) => update("min", e.target.value)}
            />
          </Field>
          <Field title="Maximum amount (₹)">
            <input
              type="number"
              min="0"
              value={f.max}
              onChange={(e) => update("max", e.target.value)}
            />
          </Field>
        </Frame>
      )}
      {exp && (
        <ExportStatement
          rows={rows}
          filtered={filtered}
          date={f.until && f.until < date ? f.until : date}
          from={f.from}
          close={() => exporting(false)}
        />
      )}
    </section>
  );
}
