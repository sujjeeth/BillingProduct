"use client";
import { configuredClasses, configuredYears } from "@/config/settings";
import { useState } from "react";
import { useForm, useWatch, type UseFormSetValue } from "react-hook-form";
import { motion } from "motion/react";
import { Plus, Trash2, Check } from "lucide-react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { records } from "@/services/workspace";
import { requestRevision, saveStructure } from "@/services/fees";
import { money, type Student } from "@/lib/finance";
import {
  annualRange,
  blank,
  changeSummary,
  copyToYear,
  makeSchedule,
  monthlySchedule,
  mandatory,
  optional,
  splitSchedule,
  total,
  validate,
  type Configuration,
  type Plan,
  type Structure,
} from "./model";
import {
  AmountInput,
  Field,
  Breakdown,
  Schedule,
  Review,
  Totals,
  message,
  useCatalog,
} from "./shared";
const steps = [
  "Basic details",
  "Fee components",
  "Payment schedule",
  "Review & confirm",
];
export interface EditorRequest {
  initial: Configuration;
  editId?: string;
  parent?: Structure;
  title: string;
}
export function Editor({
  request,
  students,
  close,
  onSaved,
}: {
  request: EditorRequest;
  students: Student[];
  close: () => void;
  onSaved: (s: Structure) => void;
}) {
  const classes = configuredClasses(),
    years = configuredYears();
  const { categories } = useCatalog(),
    [step, setStep] = useState(0),
    [error, setError] = useState(""),
    [discard, setDiscard] = useState(false);
  const form = useForm<Configuration>({
      defaultValues: structuredClone(request.initial),
    }),
    c = useWatch({
      control: form.control,
      defaultValue: request.initial,
    }) as Configuration,
    set: UseFormSetValue<Configuration> = (key, value) =>
      form.setValue(key, value, { shouldDirty: true });
  const { isDirty } = form.formState;
  const annual = mandatory(c),
    scheduled = total(c.schedule),
    revision = request.parent;
  function dismiss() {
    if (isDirty) setDiscard(true);
    else close();
  }
  function next() {
    try {
      validate(c, categories, step, !!revision);
      setError("");
      setStep(step + 1);
    } catch (e) {
      setError(message(e));
    }
  }
  function save(active: boolean) {
    try {
      const saved = saveStructure(
        c,
        active && !revision,
        request.editId,
        revision?.id,
      );
      const authorization =
        active && revision ? requestRevision(saved.id) : undefined;
      toast.success(
        authorization
          ? "Submitted for independent review · " + authorization.id
          : active
            ? "Fee structure activated."
            : "Fee structure saved as draft.",
      );
      onSaved(saved);
    } catch (e) {
      setError(message(e));
    }
  }
  function resize(count: number, plan: Plan) {
    const rows = makeSchedule(c.year, count, annual, plan);
    set("plan", plan);
    set("schedule", rows);
  }
  const setComponent = (
    i: number,
    patch: Partial<Configuration["components"][number]>,
  ) =>
    set(
      "components",
      c.components.map((r, n) => (n === i ? { ...r, ...patch } : r)),
    );
  return (
    <Modal
      kind="form-drawer fee-drawer"
      title={request.title}
      description={"Academic year " + c.year}
      onClose={dismiss}
    >
      <div className="fee-steps">
        {steps.map((s, i) => (
          <span key={s} aria-current={i === step ? "step" : undefined}>
            <i>{i < step ? <Check size={12} /> : i + 1}</i>
            {s}
          </span>
        ))}
      </div>
      <div className="fee-scroll">
        <motion.div
          key={step}
          initial={{ opacity: 0.65, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18 }}
          className="fee-stack"
        >
          {step === 0 && (
            <>
              <h3>Basic details</h3>
              <Field title="Academic year">
                <select
                  aria-label="Structure academic year"
                  disabled={!!revision || !!request.editId}
                  value={c.year}
                  onChange={(e) => {
                    const y = years.find((v) => v === e.target.value)!;
                    form.reset(copyToYear(c, y), { keepDefaultValues: true });
                  }}
                >
                  {years.map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
              </Field>
              <Field title="Fee structure name">
                <input
                  {...form.register("name")}
                  placeholder="e.g. Senior school annual fees"
                  maxLength={100}
                />
              </Field>
              <fieldset>
                <legend>Applicable classes</legend>
                <div className="grade-choices">
                  {classes.map((g) => (
                    <label key={g}>
                      <input
                        type="checkbox"
                        disabled={!!revision}
                        checked={c.grades.includes(g)}
                        onChange={(e) =>
                          set(
                            "grades",
                            e.target.checked
                              ? [...c.grades, g]
                              : c.grades.filter((x) => x !== g),
                          )
                        }
                      />
                      {g}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field title="Internal description (optional)">
                <textarea rows={2} {...form.register("description")} />
              </Field>
              <Field title="Effective date">
                <input
                  type="date"
                  min={annualRange(c.year)[0]}
                  max={annualRange(c.year)[1]}
                  {...form.register("effective")}
                />
              </Field>
              {revision && (
                <>
                  <Field title="Revision reason">
                    <input {...form.register("reason")} />
                  </Field>
                  <Field title="Applicable scope">
                    <select aria-label="Applicable scope">
                      <option>New assignments only</option>
                    </select>
                  </Field>
                  <p>
                    Previously assigned students keep their original fees and
                    installments.
                  </p>
                </>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <h3>Fee components</h3>
              {c.components.map((f, i) => (
                <motion.div
                  layout="position"
                  initial={{ opacity: 0.6 }}
                  animate={{ opacity: 1 }}
                  key={i}
                  className="fee-edit-row"
                >
                  <Field title="Category">
                    <select
                      aria-label={"Component " + (i + 1) + " category"}
                      value={f.category}
                      onChange={(e) =>
                        setComponent(i, { category: e.target.value })
                      }
                    >
                      <option value="">Choose category</option>
                      {categories
                        .filter((cat) => cat.active || cat.id === f.category)
                        .map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field title="Amount (₹)">
                    <AmountInput
                      label={"Component " + (i + 1) + " amount"}
                      value={f.amount}
                      onChange={(amount) => setComponent(i, { amount })}
                    />
                  </Field>
                  <Field title="Fee type">
                    <select
                      aria-label={"Component " + (i + 1) + " type"}
                      value={f.optional ? "Optional" : "Mandatory"}
                      onChange={(e) =>
                        setComponent(i, {
                          optional: e.target.value === "Optional",
                          due: f.due || c.effective,
                        })
                      }
                    >
                      <option>Mandatory</option>
                      <option>Optional</option>
                    </select>
                  </Field>
                  <button
                    className="icon-btn"
                    aria-label={"Remove component " + (i + 1)}
                    onClick={() =>
                      set(
                        "components",
                        c.components.filter((_, n) => n !== i),
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                  {f.optional && (
                    <Field title="Optional service due date">
                      <input
                        type="date"
                        value={f.due}
                        onChange={(e) =>
                          setComponent(i, { due: e.target.value })
                        }
                      />
                    </Field>
                  )}
                </motion.div>
              ))}
              <Button
                onClick={() =>
                  set("components", [
                    ...c.components,
                    {
                      category:
                        categories.find(
                          (cat) =>
                            cat.active &&
                            !c.components.some((f) => f.category === cat.id),
                        )?.id ?? "",
                      amount: 0,
                      optional: false,
                      due: "",
                    },
                  ])
                }
              >
                <Plus size={15} />
                Add fee component
              </Button>
              <Totals
                items={[
                  ["Mandatory annual fee", money(annual || 0)],
                  ["Available optional fees", money(optional(c) || 0)],
                  [
                    "Maximum including options",
                    money(annual + optional(c) || 0),
                  ],
                ]}
              />
            </>
          )}
          {step === 2 && (
            <>
              <h3>Payment schedule</h3>
              <div className="fee-plan">
                <Button
                  onClick={() => {
                    set("plan", "Custom installments");
                    set("schedule", monthlySchedule(c.year, annual));
                  }}
                >
                  Generate monthly installments
                </Button>
                {(
                  [
                    "Annual payment",
                    "Term-wise payment",
                    "Custom installments",
                  ] as const
                ).map((p) => (
                  <Button
                    key={p}
                    aria-pressed={p === c.plan}
                    onClick={() => resize(p === "Annual payment" ? 1 : 3, p)}
                  >
                    {p}
                  </Button>
                ))}
              </div>
              <div className="fee-inline">
                {c.plan !== "Annual payment" && (
                  <Field title="Number of installments">
                    <select
                      value={c.schedule.length}
                      onChange={(e) => resize(Number(e.target.value), c.plan)}
                    >
                      {Array.from({ length: 24 }, (_, i) => (
                        <option key={i}>{i + 1}</option>
                      ))}
                    </select>
                  </Field>
                )}
                <Button
                  onClick={() =>
                    set("schedule", splitSchedule(annual, c.schedule))
                  }
                >
                  Split equally
                </Button>
              </div>
              {c.schedule.map((r, i) => (
                <div className="fee-installment" key={i}>
                  <Field title="Installment name">
                    <input
                      value={r.name}
                      onChange={(e) =>
                        set(
                          "schedule",
                          c.schedule.map((row, n) =>
                            n === i ? { ...row, name: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field title="Amount (₹)">
                    <AmountInput
                      label={"Installment " + (i + 1) + " amount"}
                      value={r.amount}
                      onChange={(amount) =>
                        set(
                          "schedule",
                          c.schedule.map((row, n) =>
                            n === i ? { ...row, amount } : row,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field title="Due date">
                    <input
                      type="date"
                      value={r.due}
                      onChange={(e) =>
                        set(
                          "schedule",
                          c.schedule.map((row, n) =>
                            n === i ? { ...row, due: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </Field>
                </div>
              ))}
              <Totals
                items={[
                  ["Mandatory fee", money(annual)],
                  ["Scheduled", money(scheduled || 0)],
                  ["Remaining", money(annual - (scheduled || 0))],
                ]}
              />
              {annual !== scheduled && (
                <p className="error">
                  Allocate the full mandatory fee before continuing.
                </p>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <Review
                c={c}
                count={
                  (c.year === request.initial.year
                    ? students
                    : records(c.year)
                  ).filter(
                    (s) =>
                      s.year === c.year &&
                      s.enrollment === "Active" &&
                      !s.assigned &&
                      !s.feeVersion &&
                      !s.payments.length &&
                      c.grades.includes(s.grade),
                  ).length
                }
              />
              {revision && (
                <>
                  <details open>
                    <summary>
                      Current active version · {money(mandatory(revision))}
                    </summary>
                    <Breakdown c={revision} />
                    <Schedule c={revision} />
                  </details>
                  <h3>Proposed changes · {money(annual)}</h3>
                  <ul>
                    {changeSummary(revision, c).map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <p>
                    {c.reason} · Effective {c.effective} · New assignments
                    only
                  </p>
                </>
              )}
              <p className="fee-note">
                {revision
                  ? "The active version stays available while the correspondent reviews this request. Existing student obligations retain their assigned schedule."
                  : "Activation makes this structure available for new assignments."}
              </p>
            </>
          )}
        </motion.div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <Button onClick={() => save(false)}>Save as draft</Button>
        {step > 0 && (
          <Button
            onClick={() => {
              setStep(step - 1);
              setError("");
            }}
          >
            Back
          </Button>
        )}
        <Button
          variant="default"
          onClick={() => (step === 3 ? save(true) : next())}
        >
          {step === 3
            ? revision
              ? "Submit for authorization"
              : "Create & activate"
            : "Continue"}
        </Button>
      </footer>
      {discard && (
        <Modal
          title="Discard fee structure changes?"
          onClose={() => setDiscard(false)}
        >
          <div className="dialog-body actions">
            <Button onClick={() => setDiscard(false)}>Keep editing</Button>
            <Button onClick={close}>Discard changes</Button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
export { blank };
