"use client";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { getCatalog, subscribeCatalog } from "@/services/fees";
import { money } from "@/lib/finance";
import {
  className,
  mandatory,
  optional,
  total,
  type Configuration,
} from "./model";
export const useCatalog = () =>
  useSyncExternalStore(subscribeCatalog, getCatalog, getCatalog);
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "The change could not be saved.";
export function AmountInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className="fee-amount"
      value={draft ?? (Number.isFinite(value) ? String(value / 100) : "")}
      onFocus={(e) => setDraft(e.target.value)}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        if (!/^\d{1,10}(?:\.\d{0,2})?$/.test(text)) {
          onChange(NaN);
          return;
        }
        const [rs, ps = ""] = text.split(".");
        onChange(Number(rs) * 100 + Number(ps.padEnd(2, "0")));
      }}
    />
  );
}
export function Field({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <label className="fee-field">
      <span>{title}</span>
      {children}
    </label>
  );
}
export function Totals({ items }: { items: [string, string][] }) {
  return (
    <dl className="fee-totals">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Breakdown({ c }: { c: Configuration }) {
  const { categories } = useCatalog();
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Fee category</th>
            <th>Type</th>
            <th className="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          {c.components.map((f, i) => (
            <tr key={i}>
              <td>{categories.find((cat) => cat.id === f.category)?.name}</td>
              <td>{f.optional ? "Optional" : "Mandatory"}</td>
              <td className="amount">{money(f.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Schedule({ c }: { c: Configuration }) {
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Installment</th>
              <th>Due date</th>
              <th className="amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            {c.schedule.map((r, i) => (
              <tr key={i}>
                <td>{r.name}</td>
                <td>{r.due}</td>
                <td className="amount">{money(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Totals items={[["Mandatory scheduled", money(total(c.schedule))]]} />
    </>
  );
}
export function Review({ c, count }: { c: Configuration; count: number }) {
  return (
    <>
      <h3>{c.name}</h3>
      <p>
        {c.grades.map(className).join(", ")} · AY {c.year} · {count} eligible
        students
      </p>
      <Breakdown c={c} />
      <Totals
        items={[
          ["Mandatory annual fee", money(mandatory(c))],
          ["Available optional fees", money(optional(c))],
        ]}
      />
      <h3>Payment schedule</h3>
      <Schedule c={c} />
      <OptionalDates c={c} />
    </>
  );
}
export function OptionalDates({ c }: { c: Configuration }) {
  const { categories } = useCatalog();
  return c.components.some((f) => f.optional) ? (
    <>
      <h3>Optional service dues</h3>
      <Totals
        items={c.components
          .filter((f) => f.optional)
          .map((f) => [
            categories.find((cat) => cat.id === f.category)?.name ??
              "Optional service",
            money(f.amount) + " · " + f.due,
          ])}
      />
    </>
  ) : null;
}
