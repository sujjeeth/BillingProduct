"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { configuredClasses } from "@/config/settings";
import { money } from "@/lib/finance";
import {
  summarizeFees,
  type FeeRow,
  type feePosition,
} from "@/services/reports";
import { useWorkspace } from "@/components/providers";
export function LedgerLink({ href = "/fee-ledger" }: { href?: string }) {
  return (
    <Link className="text-link" href={href}>
      View ledger <ArrowUpRight size={14} />
    </Link>
  );
}
export function Collection({
  position,
  bankReceipts,
  netFeeMovement,
}: {
  position: ReturnType<typeof feePosition>;
  bankReceipts: number;
  netFeeMovement: number;
}) {
  const { year } = useWorkspace(),
    t = position.totals,
    chart = [
      {
        name: "Collected",
        value: t.collected,
        color: "var(--chart-collected)",
      },
      { name: "Outstanding", value: t.outstanding, color: "var(--track)" },
    ];
  return (
    <section className="panel financial">
      <div className="card-heading">
        <div>
          <h2>Fee collection summary</h2>
          <p>Academic year {year}</p>
        </div>
        <LedgerLink />
      </div>
      <div className="collection-body">
        <div
          className="collection-ring"
          role="img"
          aria-label={"Collected share of net payable: " + t.rate}
        >
          <PieChart width={168} height={168}>
            <Pie
              data={chart}
              dataKey="value"
              cx="50%"
              cy="50%"
              startAngle={90}
              endAngle={-270}
              innerRadius={63}
              outerRadius={81}
              stroke="none"
              isAnimationActive={false}
            >
              {chart.map((s) => (
                <Cell key={s.name} fill={s.color} />
              ))}
            </Pie>
          </PieChart>
          <div className="ring-label">
            <b>{t.rate}</b>
            <small>Collected</small>
          </div>
        </div>
        <dl className="fee-list">
          <div className="assigned-row">
            <dt>Gross assigned fees</dt>
            <dd>{money(t.gross)}</dd>
          </div>
          <div>
            <dt>
              <i className="dot teal-dot" />
              Settled allocations
            </dt>
            <dd>{money(t.collected)}</dd>
          </div>
          <div>
            <dt>
              <i className="dot gray-dot" />
              Current-year outstanding
            </dt>
            <dd>{money(t.outstanding)}</dd>
          </div>
          <div>
            <dt>Net payable fees</dt>
            <dd>{money(t.payable)}</dd>
          </div>
        </dl>
      </div>
      <details className="fee-summary-details">
        <summary>Fee adjustments and arrears</summary>
        <dl className="fee-list">
          {[
            ["Approved concessions", t.concession],
            ["Other fee adjustments", t.adjustment],
            ["Previous-year arrears", position.arrears],
            ["Combined outstanding", position.combined],
            ["Overdue outstanding", position.overdue],
            ["Gross bank fee receipts this month", bankReceipts],
            ["Net recorded fee cash movement this month", netFeeMovement],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(Number(value))}</dd>
            </div>
          ))}
        </dl>
        <p>
          Collection rate is settled allocations divided by net payable for the
          selected academic year.
        </p>
      </details>
    </section>
  );
}
export function ClassChart({ rows }: { rows: FeeRow[] }) {
  const router = useRouter(),
    t = summarizeFees(rows),
    { year } = useWorkspace(),
    data = [
      ...new Set([...configuredClasses(), ...rows.map((r) => r.grade)]),
    ].map((grade) => ({
      grade,
      ...summarizeFees(rows.filter((s) => s.grade === grade)),
    }));
  const open = (grade: string) => router.push("/students?class=" + grade);
  return (
    <section className="panel class-chart">
      <div className="card-heading">
        <div>
          <h2>Class-wise fee overview</h2>
          <p>Assigned and outstanding fees · AY {year}</p>
        </div>
      </div>
      <div className="chart-legend">
        <span>
          <i className="dot blue-dot" />
          Assigned
        </span>
        <span>
          <i className="dot amber-dot" />
          Outstanding
        </span>
      </div>
      <div
        className="bars"
        role="group"
        aria-label="Assigned and outstanding fees by class"
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={180}
        >
          <BarChart
            data={data}
            margin={{ top: 7, left: -4, right: 8, bottom: 0 }}
            barGap={2}
            barCategoryGap="20%"
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--line)"
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="grade"
              interval={0}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickMargin={9}
            />
            <YAxis
              width={49}
              tickFormatter={(n) => (n === 0 ? "₹0" : "₹" + n / 10000000 + "L")}
              tick={{ fill: "var(--muted)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                background: "var(--surface)",
                borderColor: "var(--line)",
                borderRadius: 8,
                color: "var(--ink)",
              }}
              itemStyle={{ color: "var(--ink)" }}
              cursor={{ fill: "var(--blue-pale)" }}
              formatter={(v) => money(Number(v))}
              labelFormatter={(v) => "Class " + v}
            />
            {(["gross", "outstanding"] as const).map((key, i) => (
              <Bar
                key={key}
                dataKey={key}
                name={i ? "Outstanding" : "Assigned"}
                fill={i ? "var(--amber-chart)" : "var(--chart-assigned)"}
                maxBarSize={15}
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
                onClick={(entry) => {
                  if (entry.payload) open(entry.payload.grade);
                }}
                style={{ cursor: "pointer" }}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="sr-data">
        <summary>View class data and student links</summary>
        {data.map((d) => (
          <Link key={d.grade} href={"/students?class=" + d.grade}>
            Class {d.grade} · {money(d.gross)} assigned · {money(d.outstanding)}{" "}
            outstanding
          </Link>
        ))}
      </details>
      <div className="chart-footer">
        {[
          ["Gross assigned", money(t.gross)],
          ["Total outstanding", money(t.outstanding)],
          ["Collection rate", t.rate],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
