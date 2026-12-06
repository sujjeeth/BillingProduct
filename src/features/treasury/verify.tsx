"use client";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { Frame } from "@/features/payables/forms";
import { Field, message } from "@/features/fees/shared";
import { paise } from "@/features/employees/model";
import { money } from "@/lib/finance";
import { history, position, stamp, verify } from "@/services/treasury";
import { day, treasurySnapshot } from "@/services/treasury-store";
import { toast } from "sonner";
function cutoff() {
  const rows = history();
  return treasurySnapshot()
    .accounts.filter((a) => a.active && a.configured)
    .map((a) => ({ a, p: position(a, day, rows), at: stamp() }));
}
export function Verification({
  id,
  close,
}: {
  id?: string;
  close: () => void;
}) {
  const [snaps, setSnaps] = useState(cutoff),
    [selected, select] = useState<string[]>(
      id ? [id] : snaps.map((s) => s.a.id),
    ),
    [values, setValues] = useState<Record<string, string>>({}),
    [count, setCount] = useState(""),
    [error, err] = useState("");
  const set = (key: string, v: string) =>
    setValues((prev) => ({ ...prev, [key]: v }));
  function submit() {
    try {
      verify(
        snaps
          .filter((s) => selected.includes(s.a.id))
          .map(({ a, p, at }) => ({
            account: a.id,
            at,
            expected: p.running,
            actual: paise(values[a.id] || ""),
            reason: values[a.id + "reason"] || "",
            reference: values[a.id + "ref"] || "",
            source:
              values[a.id + "source"] ||
              (a.kind === "cash" ? "Physical Cash Count" : "Bank Statement"),
            version: p.version,
          })),
      );
      toast.success("Balance verification recorded.");
      close();
    } catch (e) {
      err(message(e));
    }
  }
  return (
    <Frame
      title="Verify Balances"
      close={close}
      drawer
      error={error}
      footer={
        <Button variant="default" onClick={submit}>
          Record Verification
        </Button>
      }
    >
      <p>
        Enter observations at the displayed financial cutoff in India Standard
        Time.
      </p>
      {snaps.map(({ a, p, at }) => {
        const val = values[a.id] || "";
        let difference;
        try {
          difference = paise(val) - p.running;
        } catch {}
        return (
          <section key={a.id} className="cb-form-card">
            <label>
              <input
                type="checkbox"
                checked={selected.includes(a.id)}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...selected, a.id]
                      : selected.filter((x) => x !== a.id),
                  )
                }
              />{" "}
              <strong>{a.name}</strong>
            </label>
            {selected.includes(a.id) && (
              <>
                <p>
                  Expected <b>{money(p.running)}</b> · {at.replace("T", " ")}{" "}
                  IST
                </p>
                <Field title="Actual observed balance (₹)">
                  <input
                    inputMode="decimal"
                    value={val}
                    onChange={(e) => set(a.id, e.target.value)}
                  />
                </Field>
                <Field title="Verification source">
                  <select
                    value={
                      values[a.id + "source"] ||
                      (a.kind === "cash"
                        ? "Physical Cash Count"
                        : "Bank Statement")
                    }
                    onChange={(e) => set(a.id + "source", e.target.value)}
                  >
                    {(a.kind === "cash"
                      ? ["Physical Cash Count", "Other Authorized Source"]
                      : [
                          "Bank Statement",
                          "Bank Balance Observation",
                          "Other Authorized Source",
                        ]
                    ).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
                {a.kind === "cash" && (
                  <Button onClick={() => setCount(a.id)}>Count Cash</Button>
                )}
                {difference !== undefined && (
                  <p className={difference ? "cb-loss" : "cb-gain"}>
                    {difference
                      ? a.kind === "cash"
                        ? difference < 0
                          ? "Cash shortage"
                          : "Cash surplus"
                        : "Balance difference"
                      : "Matched at verification"}{" "}
                    · {money(difference)}
                  </p>
                )}
                {!!difference && (
                  <Field title="Possible explanation">
                    <input
                      value={values[a.id + "reason"] || ""}
                      onChange={(e) => set(a.id + "reason", e.target.value)}
                    />
                  </Field>
                )}
                <Field title="Supporting reference (optional)">
                  <input
                    value={values[a.id + "ref"] || ""}
                    onChange={(e) => set(a.id + "ref", e.target.value)}
                  />
                </Field>
              </>
            )}
          </section>
        );
      })}
      <Button
        onClick={() => {
          setSnaps(cutoff());
          err("");
        }}
      >
        Refresh Cutoff
      </Button>
      {count && (
        <Counter
          close={() => setCount("")}
          use={(v) => {
            set(count, v);
            setCount("");
            toast.success("Cash count applied.");
          }}
        />
      )}
    </Frame>
  );
}
function Counter({
  close,
  use,
}: {
  close: () => void;
  use: (v: string) => void;
}) {
  const [counts, set] = useState<Record<number, string>>({}),
    [extra, more] = useState(""),
    [denoms, den] = useState([500, 200, 100, 50, 20, 10, 5, 2, 1]);
  const valid = Object.values(counts).every((v) => /^\d{0,6}$/.test(v)),
    sum = denoms.reduce((n, d) => n + d * Number(counts[d] || 0), 0);
  return (
    <Frame
      title="Count Cash"
      close={close}
      footer={
        <Button
          variant="default"
          disabled={!valid}
          onClick={() => use(String(sum))}
        >
          Use Counted Amount
        </Button>
      }
    >
      {denoms.map((d) => (
        <label className="cb-count" key={d}>
          <b>{money(d * 100)}</b>
          <input
            aria-label={d + " rupee quantity"}
            inputMode="numeric"
            value={counts[d] || ""}
            placeholder="0"
            onChange={(e) => set({ ...counts, [d]: e.target.value })}
          />
          <span>{valid ? money(d * Number(counts[d] || 0) * 100) : "—"}</span>
        </label>
      ))}
      <Field title="Additional denomination (₹)">
        <input value={extra} onChange={(e) => more(e.target.value)} />
      </Field>
      <Button
        disabled={
          !/^[1-9]\d{0,3}$/.test(extra) || denoms.includes(Number(extra))
        }
        onClick={() => {
          den([...denoms, Number(extra)]);
          more("");
        }}
      >
        Add denomination
      </Button>
      <strong>
        {valid
          ? "Total " + money(sum * 100)
          : "Enter non-negative whole quantities of up to six digits."}
      </strong>
      <Button onClick={() => set({})}>Reset Count</Button>
    </Frame>
  );
}
