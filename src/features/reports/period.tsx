"use client";
import { schoolConfig } from "@/config/settings";
import { useState } from "react";
import { Frame } from "@/features/payables/forms";
import { Field, message } from "@/features/fees/shared";
import { Button } from "@/components/ui/primitives";
import { monthEnd, money } from "@/lib/finance";
import { day } from "@/services/treasury-store";
import { daysAfter } from "@/features/payables/model";
import {
  cash,
  validate,
  rate,
  type Filters,
  type Range,
} from "@/services/reports";
export function Period({
  f,
  close,
  apply,
}: {
  f: Range;
  close: () => void;
  apply: (r: Range) => void;
}) {
  const [r, R] = useState(f),
    [error, E] = useState("");
  const startMonth = schoolConfig().financialMonth;
  const fiscalStart =
    String(
      Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < startMonth ? 1 : 0),
    ) +
    "-" +
    String(startMonth).padStart(2, "0") +
    "-01";
  function month(v: string) {
    if (v) R({ from: v + "-01", to: monthEnd(v) });
  }
  return (
    <Frame
      title="Reporting Period"
      close={close}
      error={error}
      footer={
        <Button
          variant="default"
          onClick={() => {
            try {
              validate(r);
              apply(r);
              close();
            } catch (e) {
              E(message(e));
            }
          }}
        >
          Apply Period
        </Button>
      }
    >
      <div className="actions">
        {[
          "Today",
          "Yesterday",
          "This month",
          "Previous month",
          "Current financial year",
        ].map((n, i) => (
          <Button
            key={n}
            onClick={() => {
              if (i === 2 || i === 3)
                month(
                  i === 2
                    ? day.slice(0, 7)
                    : daysAfter(day.slice(0, 7) + "-01", -1).slice(0, 7),
                );
              else
                R(
                  i === 4
                    ? { from: fiscalStart, to: day }
                    : { from: daysAfter(day, -i), to: daysAfter(day, -i) },
                );
            }}
          >
            {n}
          </Button>
        ))}
      </div>
      <Field title="Month">
        <input
          type="month"
          value={r.from.slice(0, 7)}
          onChange={(e) => month(e.target.value)}
        />
      </Field>
      <div className="exp-fields">
        <Field title="Start date">
          <input
            type="date"
            value={r.from}
            onChange={(e) => R({ ...r, from: e.target.value })}
          />
        </Field>
        <Field title="End date">
          <input
            type="date"
            value={r.to}
            onChange={(e) => R({ ...r, to: e.target.value })}
          />
        </Field>
      </div>
    </Frame>
  );
}
export function Compare({ f, close }: { f: Filters; close: () => void }) {
  const end = daysAfter(f.from, -1),
    days = Math.round((Date.parse(f.to) - Date.parse(f.from)) / 86400000);
  const [r, R] = useState({ from: daysAfter(end, -days), to: end }),
    [mode, M] = useState("Previous equivalent period");
  let error = "",
    other;
  try {
    other = cash(r, f.account);
  } catch (e) {
    error = message(e);
  }
  const current = cash(f, f.account);
  return (
    <Frame title="Compare Periods" drawer close={close} error={error}>
      <strong>
        Selected period · {f.from} – {f.to}
      </strong>
      <Field title="Comparison period">
        <select
          aria-label="Comparison period"
          value={mode}
          onChange={(e) => {
            M(e.target.value);
            if (e.target.value === "Previous month") {
              const m = daysAfter(f.from.slice(0, 7) + "-01", -1);
              R({ from: m.slice(0, 7) + "-01", to: m });
            } else if (e.target.value.startsWith("Previous"))
              R({ from: daysAfter(end, -days), to: end });
          }}
        >
          {["Previous equivalent period", "Previous month", "Custom"].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      </Field>
      <Field title="Comparison start">
        <input
          disabled={mode !== "Custom"}
          type="date"
          value={r.from}
          onChange={(e) => R({ ...r, from: e.target.value })}
        />
      </Field>
      <Field title="Comparison end">
        <input
          disabled={mode !== "Custom"}
          type="date"
          value={r.to}
          onChange={(e) => R({ ...r, to: e.target.value })}
        />
      </Field>
      {other &&
        (["received", "spent", "net", "closing"] as const).map((k, i) => {
          const a = current[k],
            b = other[k];
          return (
            <section className="cb-form-card" key={k}>
              <strong>
                {
                  [
                    "Money received",
                    "Money paid",
                    "Net cash movement",
                    "Period-end balance",
                  ][i]
                }
              </strong>
              <p>
                Selected {a === null ? "Unavailable" : money(a)} · Comparison{" "}
                {b === null ? "Unavailable" : money(b)}
              </p>
              <p>
                Difference ·{" "}
                {a === null || b === null
                  ? "Unavailable"
                  : money(a - b) + " · " + rate(a - b, Math.abs(b))}
              </p>
            </section>
          );
        })}
    </Frame>
  );
}
