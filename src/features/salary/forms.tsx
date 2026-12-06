"use client";
import { useApprovalReview } from "@/features/management/request-dialog";
import { useState } from "react";
import { motion } from "motion/react";
import { Button, Modal } from "@/components/ui/primitives";
import { Field, Totals } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { Editor, useSave } from "@/features/employees/dialog-shell";
import { displayDate, money, monthLabel } from "@/lib/finance";
import { total } from "@/features/employees/model";
import { downloadReport } from "@/features/ledger/exports";
import {
  generateMonth,
  generationPlan,
  saveDraft,
  paise,
  finalize,
  requestCorrection,
  exportMonth,
  type ChangeInput,
} from "@/services/salary-ledger";
import { adjustmentTypes, type Row } from "./model";
export function Generate({
  month,
  rows,
  ids,
  close,
}: {
  month: string;
  rows: Row[];
  ids: string[];
  close: () => void;
}) {
  const [scope, setScope] = useState("All eligible employees"),
    [result, setResult] = useState<ReturnType<typeof generateMonth> | null>(
      null,
    ),
    save = useSave();
  const chosen = rows.filter(
      (r) =>
        scope === "All eligible employees" ||
        scope === r.category ||
        (scope === "Selected employees" && ids.includes(r.id)),
    ),
    plan = generationPlan(chosen);
  return (
    <Modal
      title={result ? "Generation Summary" : "Generate Monthly Salaries"}
      kind="ledger-confirm"
      onClose={close}
    >
      <div className="dialog-body">
        <h3>{monthLabel(month)}</h3>
        {result ? (
          <Facts
            items={[
              ["Drafts generated", String(result.generated)],
              ["Skipped existing records", String(result.existing)],
              ["Missing configuration", String(result.missing)],
              ["Special review", String(result.review)],
            ]}
          />
        ) : (
          <>
            {rows.length === 1 ? (
              <p>
                {rows[0].name} · {rows[0].id}
              </p>
            ) : (
              <Field title="Employee scope">
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                >
                  {[
                    "All eligible employees",
                    "Teaching",
                    "Non-Teaching",
                    "Selected employees",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
            )}
            <Facts
              items={[
                ["Eligible employees in scope", String(chosen.length)],
                ["Ready to generate", String(plan.ready.length)],
                ["Already generated", String(plan.existing.length)],
                ["Missing configuration", String(plan.missing.length)],
                ["Special review", String(plan.review.length)],
              ]}
            />
            {plan.review.length > 0 && (
              <p>
                Review employment or salary changes for{" "}
                {plan.review.map((r) => r.name).join(", ")}. Automatic proration
                is unavailable.
              </p>
            )}
            <p>
              Generation creates drafts for review. Finalization establishes the
              monthly obligation.
            </p>
          </>
        )}
        {save.error && <p role="alert">{save.error}</p>}
      </div>
      <footer className="form-footer">
        <Button onClick={close}>{result ? "Done" : "Cancel"}</Button>
        {!result && (
          <Button
            variant="default"
            disabled={!plan.ready.length || save.busy}
            onClick={() =>
              save.run(
                () =>
                  setResult(
                    generateMonth(
                      month,
                      chosen.map((r) => r.id),
                      Object.fromEntries(
                        chosen.map((r) => [r.id, r.e.version]),
                      ),
                    ),
                  ),
                "Monthly salary drafts generated.",
                () => {},
              )
            }
          >
            Generate Drafts
          </Button>
        )}
      </footer>
    </Modal>
  );
}
export function FinalizeDialog({
  rows,
  close,
  done,
}: {
  rows: Row[];
  close: () => void;
  done: () => void;
}) {
  const save = useSave();
  return (
    <Modal title="Review and Finalize" kind="ledger-confirm" onClose={close}>
      <div className="dialog-body">
        <h3>{monthLabel(rows[0].month)}</h3>
        <div className="salary-list">
          {rows.map((r) => (
            <div key={r.id}>
              <b>
                {r.name} · {r.id}
              </b>
              <span>{money(r.net!)}</span>
              {r.slip?.adjustments.map((a, i) => (
                <small key={i}>
                  {a.type} · {a.name} · {money(a.amount)} · {a.reason}
                </small>
              ))}
            </div>
          ))}
        </div>
        <Totals
          items={[
            ["Gross earnings", money(rows.reduce((n, r) => n + r.gross!, 0))],
            [
              "Total deductions",
              money(rows.reduce((n, r) => n + r.deductions!, 0)),
            ],
            ["Net payable", money(rows.reduce((n, r) => n + r.net!, 0))],
          ]}
        />
        <p>
          Confirm these obligations under the demo accountant’s authority.
          Payments are recorded separately.
        </p>
        {save.error && (
          <p className="ledger-error" role="alert">
            {save.error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="default"
          disabled={save.busy}
          onClick={() =>
            save.run(
              () =>
                finalize(
                  rows[0].month,
                  rows.map((r) => ({ id: r.id, version: r.e.version })),
                ),
              "Salary finalized successfully.",
              done,
            )
          }
        >
          Confirm Finalization
        </Button>
      </footer>
    </Modal>
  );
}
type Line = {
  key: string;
  type: ChangeInput["type"];
  name: string;
  value: string;
  reason: string;
  reference: string;
};
export function DraftEditor({
  r,
  close,
  done,
}: {
  r: Row;
  close: () => void;
  done: (review: boolean) => void;
}) {
  const s = r.slip!,
    config = r.period.config ?? s.config,
    save = useSave(),
    [dirty, mark] = useState(false),
    [lines, set] = useState<Line[]>(() =>
      s.adjustments.map((a) => ({
        ...a,
        key: crypto.randomUUID(),
        value: String(a.amount / 100),
      })),
    );
  function update(i: number, patch: Partial<Line>) {
    mark(true);
    set(lines.map((v, n) => (n === i ? { ...v, ...patch } : v)));
  }
  function inputs() {
    return lines.map((a) => ({
      type: a.type,
      name: a.name,
      reason: a.reason,
      reference: a.reference,
      amount: paise(a.value),
    }));
  }
  function submit(next: boolean) {
    return save.run(
      () => saveDraft(r.month, { id: r.id, version: r.e.version }, inputs()),
      "Salary draft updated.",
      () => done(next),
    );
  }
  const earned = total(config.earnings),
    deducted = total(config.deductions);
  let amounts: [number, number] | undefined;
  try {
    const input = inputs();
    amounts = [
      earned + total(input.filter((a) => a.type === "Additional earning")),
      deducted + total(input.filter((a) => a.type === "Monthly deduction")),
    ];
  } catch {}
  return (
    <Editor
      title="Review Salary Draft"
      dirty={dirty}
      label="Save Draft"
      close={close}
      error={save.error}
      busy={save.busy}
      submit={() => submit(false)}
    >
      <h3>
        {r.name} · {monthLabel(r.month)}
      </h3>
      <p className="emp-context">
        {r.id} · {config.id} · Effective {displayDate(config.effective)}
      </p>
      {s.config.id !== config.id && (
        <p>
          Saving refreshes this draft with the applicable salary version shown
          here.
        </p>
      )}
      <details open>
        <summary>Recurring salary components</summary>
        <Facts
          items={[
            ...config.earnings.map(
              (a) => [a.name, money(a.amount)] as [string, string],
            ),
            ...config.deductions.map(
              (a) => [a.name, "−" + money(a.amount)] as [string, string],
            ),
          ]}
        />
      </details>
      <h3>Monthly adjustments</h3>
      {lines.map((a, i) => (
        <motion.section
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18 }}
          className="emp-box"
          key={a.key}
        >
          <Field title="Adjustment type">
            <select
              value={a.type}
              onChange={(e) =>
                update(i, { type: e.target.value as Line["type"] })
              }
            >
              {adjustmentTypes.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Field>
          <div className="emp-fields">
            {(["name", "value", "reason", "reference"] as const).map((k, n) => (
              <Field
                key={k}
                title={
                  [
                    "Description",
                    "Amount (₹)",
                    "Reason",
                    "Supporting reference (optional)",
                  ][n]
                }
              >
                <input
                  required={k !== "reference"}
                  value={a[k]}
                  onChange={(e) => update(i, { [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
          <Button
            onClick={() => {
              mark(true);
              set(lines.filter((_, j) => j !== i));
            }}
          >
            Remove adjustment
          </Button>
        </motion.section>
      ))}
      <Button
        onClick={() => {
          mark(true);
          set([
            ...lines,
            {
              key: crypto.randomUUID(),
              type: "Additional earning",
              name: "",
              value: "",
              reason: "",
              reference: "",
            },
          ]);
        }}
      >
        Add Adjustment
      </Button>
      <p className="emp-context">
        Advance recovery requires a recorded advance and an approved recovery
        policy.
      </p>
      <Totals
        items={[
          ["Gross salary", amounts ? money(amounts[0]) : "—"],
          ["Total deductions", amounts ? money(amounts[1]) : "—"],
          ["Draft net payable", amounts ? money(amounts[0] - amounts[1]) : "—"],
        ]}
      />
      <Button disabled={save.busy} onClick={() => submit(true)}>
        Review and Finalize
      </Button>
    </Editor>
  );
}
export function CorrectionDialog({
  r,
  pay,
  close,
}: {
  r: Row;
  pay: string;
  close: () => void;
}) {
  const approval = useApprovalReview(close);
  const p = r.payments.find((v) => v.ref === pay)!,
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState(""),
    [notes, setNotes] = useState(""),
    save = useSave();
  return (
    <Editor
      drawer={false}
      title="Request Payment Correction"
      dirty={!!(amount || reason || notes)}
      close={close}
      error={save.error}
      busy={save.busy}
      label="Submit Correction Request"
      submit={async () => {
        if (
          !(await approval.review({
            kind: "Salary payment correction",
            record: pay,
            original: money(p.amount),
            proposed: "Reduction · ₹" + amount,
            reason,
            explanation: notes,
          }))
        )
          return;
        return save.run(
          () =>
            requestCorrection(
              r.month,
              { id: r.id, version: r.e.version },
              pay,
              paise(amount),
              reason,
              notes,
            ),
          "Correction approval request submitted.",
          close,
        );
      }}
    >
      {approval.dialog}
      <Facts
        items={[
          ["Employee", r.name],
          ["Original payment", pay],
          ["Amount", money(p.amount)],
          ["Payment date", displayDate(p.date)],
          ["Method", p.method],
        ]}
      />
      <Field title="Proposed reduction (₹)">
        <input
          required
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <Field title="Correction reason">
        <input
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Field title="Supporting explanation">
        <textarea
          required
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <p>
        Proposed impact: reduce the recorded settlement and reopen the same
        amount of outstanding salary. Posting requires verified evidence and
        separate authorization.
      </p>
    </Editor>
  );
}
export function ExportDialog({
  m,
  all,
  filtered,
  ids,
  close,
}: {
  m: string;
  all: Row[];
  filtered: Row[];
  ids: string[];
  close: () => void;
}) {
  const [scope, set] = useState("Filtered records"),
    [fmt, format] = useState<"Excel" | "PDF">("Excel"),
    save = useSave();
  const chosen =
    scope === "Filtered records"
      ? filtered
      : scope === "Selected employees"
        ? all.filter((r) => ids.includes(r.id))
        : scope === "Outstanding obligations"
          ? all.filter((r) => r.balance! > 0)
          : all;
  return (
    <Modal title="Export Salary Register" kind="ledger-confirm" onClose={close}>
      <div className="dialog-body">
        <h3>{monthLabel(m)}</h3>
        <Field title="Export scope">
          <select value={scope} onChange={(e) => set(e.target.value)}>
            {[
              "Filtered records",
              "Selected employees",
              "All authorized rows",
              "Outstanding obligations",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field title="File format">
          <select
            value={fmt}
            onChange={(e) => format(e.target.value as typeof fmt)}
          >
            <option>Excel</option>
            <option>PDF</option>
          </select>
        </Field>
        <p>{chosen.length} records</p>
        {save.error && <p role="alert">{save.error}</p>}
      </div>
      <footer className="form-footer">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="default"
          disabled={!chosen.length || save.busy}
          onClick={() =>
            save.run(
              async () => {
                const section = exportMonth(
                  m,
                  chosen.map((r) => r.id),
                );
                await downloadReport(
                  {
                    file: "Salary-register-" + m,
                    context: ["Greenwood School", monthLabel(m), scope],
                    count: section.rows.length,
                    sections: [section],
                  },
                  fmt,
                );
              },
              "Salary register exported.",
              close,
            )
          }
        >
          Download {fmt}
        </Button>
      </footer>
    </Modal>
  );
}
