"use client";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { Grid } from "@/features/ledger/table";
import { Frame } from "@/features/payables/forms";
import { Button } from "@/components/ui/primitives";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { useReducedMotion } from "motion/react";
import { useWorkspace } from "@/components/providers";
import { money, years } from "@/lib/finance";
import { label, type Schedule } from "./schedules";
export function Table({
  s,
  open,
  size = 8,
}: {
  s: Schedule;
  open?: (index: number) => void;
  size?: number;
}) {
  const [page, P] = useState(0),
    [order, O] = useState(-1),
    [desc, D] = useState(false);
  const workspace = useWorkspace();
  const rows = s.rows.map((row, i) => ({ row, i }));
  if (order >= 0)
    rows.sort((a, b) => {
      const x = a.row[order],
        y = b.row[order];
      return (
        (desc ? -1 : 1) *
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x ?? "").localeCompare(String(y ?? "")))
      );
    });
  const p = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1));
  return (
    <>
      <Grid
        label={s.title}
        rows={rows.slice(p * size, (p + 1) * size)}
        columns={s.columns.map<ColumnDef<(typeof rows)[number]>>((c, j) => ({
          id: String(j),
          header: c,
          cell: ({ row: { original: r } }) =>
            j === 0 && open ? (
              <button className="text-link" onClick={() => open(r.i)}>
                {label(s, r.row, j)}
              </button>
            ) : j === 0 && s.links?.[r.i] ? (
              <Link
                href={s.links[r.i]}
                onClick={() => {
                  const url = new URL(s.links![r.i], window.location.origin),
                    year = years.find((y) => y === url.searchParams.get("ay"));
                  if (year && year !== workspace.year) workspace.setYear(year);
                }}
              >
                {label(s, r.row, j)}
              </Link>
            ) : (
              label(s, r.row, j)
            ),
        }))}
        q={{ order: String(order), descending: desc }}
        sort={(k) => {
          D(Number(k) === order ? !desc : false);
          O(Number(k));
          P(0);
        }}
        active=""
        id={(r) => String(r.i)}
        open={(r) => open?.(r.i)}
        empty="No matching records in this scope."
      />
      {rows.length > size && (
        <div className="rp-pager">
          <small>
            {rows.length} records · Page {p + 1} of{" "}
            {Math.ceil(rows.length / size)}
          </small>
          <Button disabled={!p} onClick={() => P(p - 1)}>
            Previous
          </Button>
          <Button
            disabled={(p + 1) * size >= rows.length}
            onClick={() => P(p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}
export function Drill({
  s,
  scope,
  close,
}: {
  s: Schedule;
  scope: string;
  close: () => void;
}) {
  return (
    <Frame title={s.title} drawer close={close}>
      <small>{scope}</small>
      <Table s={s} size={12} />
    </Frame>
  );
}
export function Card({
  title,
  sub,
  action,
  children,
}: {
  title: string;
  sub?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel rp-card">
      <header>
        <div>
          <h2>{title}</h2>
          {sub && <small>{sub}</small>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Chart({
  data,
  keys,
  horizontal = false,
  onPick,
}: {
  data: Record<string, string | number>[];
  keys: { key: string; name: string; color: string }[];
  horizontal?: boolean;
  onPick: (i: number) => void;
}) {
  const reduce = useReducedMotion();
  if (!data.length) return <p>No recorded activity for this chart.</p>;
  const compact = (v: number) =>
    Math.abs(v) >= 10000000
      ? (v / 10000000).toFixed(1) + "L"
      : Math.abs(v) >= 100000
        ? (v / 100000).toFixed(0) + "k"
        : String(v / 100);
  return (
    <>
      <div
        className="rp-chart"
        role="group"
        aria-label={
          keys.map((k) => k.name).join(" and ") + " chart in Indian rupees"
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ top: 6, right: 10, left: 0, bottom: 0 }}
          >
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
            <XAxis
              type={horizontal ? "number" : "category"}
              dataKey={horizontal ? undefined : "name"}
              tickFormatter={horizontal ? compact : undefined}
              tick={{ fill: "var(--secondary)", fontSize: 10 }}
            />
            <YAxis
              type={horizontal ? "category" : "number"}
              dataKey={horizontal ? "name" : undefined}
              width={horizontal ? 74 : 44}
              tickFormatter={horizontal ? undefined : compact}
              tick={{ fill: "var(--secondary)", fontSize: 10 }}
            />
            <Tooltip
              formatter={(v) => money(Number(v))}
              contentStyle={{
                background: "var(--surface)",
                borderColor: "var(--line)",
                fontSize: 12,
              }}
            />
            {keys.map((k) => (
              <Bar
                key={k.key}
                dataKey={k.key}
                name={k.name}
                fill={k.color}
                maxBarSize={18}
                animationDuration={320}
                isAnimationActive={!reduce}
                onClick={(_, index) => onPick(index)}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="rp-legend">
        {keys.map((k) => (
          <span key={k.key}>
            <i style={{ background: k.color }} />
            {k.name}
          </span>
        ))}
      </div>
      <details>
        <summary>Chart data</summary>
        {data.map((d, i) => (
          <button className="rp-row" key={i} onClick={() => onPick(i)}>
            {d.name}
            <span>{keys.map((k) => money(Number(d[k.key]))).join(" / ")}</span>
          </button>
        ))}
      </details>
    </>
  );
}
