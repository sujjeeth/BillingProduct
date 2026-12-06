"use client";
import { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Badge, Button, Select } from "@/components/ui/primitives";
import { Field } from "@/features/fees/shared";
import { classes } from "@/lib/finance";
import { methods } from "@/features/collections/model";
import {
  emptyFilters,
  transactionTypes,
  type Filters,
  type View,
} from "./model";

export function LedgerFilters({
  f,
  view,
  update,
  reset,
  categories,
}: {
  f: Filters;
  view: View;
  update: (k: keyof Filters, v: string) => void;
  reset: () => void;
  categories: string[];
}) {
  const [open, setOpen] = useState(false),
    root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function select(k: keyof Filters, label: string, options: readonly string[]) {
    return (
      <Select
        label={label}
        value={f[k]}
        onChange={(e) => update(k, e.target.value)}
      >
        <option value="">{label} · All</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </Select>
    );
  }
  const advanced: [keyof Filters, string][] = [
    ["minimum", "Min ₹"],
    ["maximum", "Max ₹"],
    ["enrollment", "Enrollment"],
    ["category", "Fee category"],
  ];
  const changed = Object.keys(f).some(
    (key) => f[key as keyof Filters] !== emptyFilters[key as keyof Filters],
  );
  return (
    <>
      <div className="table-toolbar ledger-toolbar">
        <label className="table-search">
          <Search size={15} />
          <input
            aria-label="Search students"
            placeholder="Search name or admission no."
            value={f.search}
            onChange={(e) => update("search", e.target.value)}
          />
        </label>
        {select("grade", "Class", classes)}
        {select("section", "Section", ["A", "B", "C"])}
        {view === "students" ? (
          <div ref={root} className="ledger-filter-wrap">
            <button
              ref={trigger}
              aria-expanded={open}
              className="btn btn-outline"
              onClick={() => setOpen(!open)}
            >
              <SlidersHorizontal size={14} />
              Filters
            </button>
            {open && (
              <div
                role="region"
                aria-label="Advanced filters"
                className="ledger-pop"
              >
                <h3>Advanced filters</h3>
                <div className="ledger-fields">
                  {(
                    [
                      ["minimum", "Minimum outstanding (₹)"],
                      ["maximum", "Maximum outstanding (₹)"],
                    ] as const
                  ).map(([k, v]) => (
                    <Field key={k} title={v}>
                      <input
                        type="number"
                        min="0"
                        step=".01"
                        value={f[k]}
                        onChange={(e) => update(k, e.target.value)}
                      />
                    </Field>
                  ))}
                </div>
                {select("enrollment", "Enrollment", [
                  "Active",
                  "Inactive",
                  "Transferred",
                ])}
                {select("category", "Fee category", categories)}
                <Button
                  onClick={() => {
                    setOpen(false);
                    trigger.current?.focus();
                  }}
                >
                  Done
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            {select("kind", "Transaction type", transactionTypes)}
            {select("method", "Method", [...methods, "Opening record"])}
            {select("state", "Status", [
              "Posted",
              "Settled",
              "Pending Clearance",
              "Reversed",
              "Partially Refunded",
              "Refunded",
            ])}
          </>
        )}
        {changed && (
          <button className="text-link" onClick={reset}>
            Clear filters
          </button>
        )}
      </div>
      {view === "students" && advanced.some(([k]) => f[k]) && (
        <div className="ledger-chips">
          {advanced
            .filter(([k]) => f[k])
            .map(([k, v]) => (
              <button
                aria-label={"Remove " + v + " filter"}
                key={k}
                onClick={() => update(k, "")}
              >
                <Badge tone="blue">
                  {v} {f[k]} <X size={12} />
                </Badge>
              </button>
            ))}
        </div>
      )}
      {view === "transactions" && (
        <div className="ledger-transaction-filters">
          <div className="ledger-dates">
            <span>Financial dates</span>
            <label>
              From{" "}
              <input
                type="date"
                max={f.until || undefined}
                value={f.from}
                onChange={(e) => update("from", e.target.value)}
              />
            </label>
            <label>
              Through{" "}
              <input
                type="date"
                min={f.from || undefined}
                value={f.until}
                onChange={(e) => update("until", e.target.value)}
              />
            </label>
          </div>
          <label className="table-search">
            <Search size={14} />
            <input
              aria-label="Search transaction reference"
              placeholder="Receipt or transaction reference"
              value={f.reference}
              onChange={(e) => update("reference", e.target.value)}
            />
          </label>
        </div>
      )}
    </>
  );
}
