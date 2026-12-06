"use client";
import { schoolConfig } from "@/config/settings";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { Field, Totals } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { money, displayDate } from "@/lib/finance";
import {
  categories,
  departments,
  types,
  effective,
  employment,
  paise,
  profileSchema,
  schoolDate,
  total,
  type Employee,
  type Profile,
  type Salary,
} from "./model";
import {
  createEmployees,
  updateProfile,
  saveSalary,
  savePreference,
  changeEmployment,
} from "@/services/employees";
import { Editor, useSave } from "./dialog-shell";

export function ProfileForm({
  employee: e,
  close,
  done,
}: {
  employee?: Employee;
  close: () => void;
  done: (id: string) => void;
}) {
  const form = useForm<Profile>({
      resolver: zodResolver(profileSchema),
      defaultValues: e ?? {
        id: "",
        name: "",
        designation: "",
        department: "Mathematics",
        category: "Teaching",
        type: "Full-time",
        joined: schoolDate(),
        mobile: "",
        email: "",
        notes: "",
      },
    }),
    save = useSave();
  function field(
    k: keyof Profile,
    label: string,
    options?: readonly string[],
    type = "text",
  ) {
    const error = form.formState.errors[k]?.message;
    return (
      <Field title={label} key={k}>
        {options ? (
          <select {...form.register(k)}>
            {options.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : k === "notes" ? (
          <textarea {...form.register(k)} rows={3} />
        ) : (
          <input
            type={type}
            readOnly={k === "id" && !!e}
            placeholder={
              k === "id" && !e ? "Generated if left blank" : undefined
            }
            aria-invalid={!!error}
            {...form.register(k)}
          />
        )}
        {error && (
          <small className="ledger-error" role="alert">
            {error}
          </small>
        )}
      </Field>
    );
  }
  return (
    <Editor
      title={e ? "Edit Employee" : "Add Employee"}
      dirty={form.formState.isDirty}
      busy={save.busy}
      close={close}
      label="Save Employee"
      error={save.error}
      submit={form.handleSubmit((p) => {
        let id = e?.id ?? "";
        return save.run(
          () => {
            id = (
              e ? updateProfile(e.id, e.version, p) : createEmployees([p])[0]
            ).id;
          },
          e ? "Employee updated." : "Employee registered.",
          () => done(id),
        );
      })}
    >
      <h3>Basic information</h3>
      <div className="emp-fields">
        {field("name", "Full name *")}
        {field("id", e ? "Employee ID" : "Employee ID (optional)")}
      </div>
      <h3>Employment</h3>
      <div className="emp-fields">
        {field("category", "Staff category *", categories)}
        {field("designation", "Designation *")}
        {field("department", "Department *", departments)}
        {field("type", "Employment type *", types)}
        {field("joined", "Joining date *", undefined, "date")}
      </div>
      <h3>Contact information</h3>
      <div className="emp-fields">
        {field("mobile", "Mobile number *", undefined, "tel")}
        {field("email", "Email (optional)", undefined, "email")}
      </div>
      {field("notes", "Notes (optional)")}
    </Editor>
  );
}
type DraftLine = { key: string; name: string; value: string };
const line = (name = "", value = ""): DraftLine => ({
  key: crypto.randomUUID(),
  name,
  value,
});
function ComponentList({
  rows,
  set,
  earn,
}: {
  rows: DraftLine[];
  set: (r: DraftLine[]) => void;
  earn: boolean;
}) {
  const label = earn ? "earning" : "deduction";
  function change(i: number, patch: Partial<DraftLine>) {
    set(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  }
  return (
    <section className="emp-components">
      <datalist id={"templates-" + label}>
        {schoolConfig()
          .lists[earn ? "Salary earnings" : "Salary deductions"].filter(
            (x) => x.active,
          )
          .map((x) => (
            <option key={x.id} value={x.name} />
          ))}
      </datalist>
      <div className="emp-section-head">
        <h3>{earn ? "Recurring earnings" : "Recurring deductions"}</h3>
        <Button
          type="button"
          onClick={() => set([...rows, line()])}
          aria-label={"Add " + label + " component"}
        >
          <Plus size={14} />
          Add component
        </Button>
      </div>
      {rows.length > 0 && (
        <div className="emp-line emp-line-label">
          <span>Component</span>
          <span>Monthly amount (₹)</span>
        </div>
      )}
      <AnimatePresence initial={false}>
        {rows.map((r, i) => (
          <motion.div
            key={r.key}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="emp-line">
              <input
                list={"templates-" + label}
                aria-label={label + " name " + (i + 1)}
                required
                value={r.name}
                readOnly={earn && i === 0}
                onChange={(e) => change(i, { name: e.target.value })}
              />
              <input
                aria-label={label + " amount " + (i + 1)}
                required
                inputMode="decimal"
                placeholder="0.00"
                value={r.value}
                onChange={(e) => change(i, { value: e.target.value })}
              />
              {!(earn && i === 0) && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={"Remove " + label + " " + (i + 1)}
                  onClick={() => set(rows.filter((v) => v.key !== r.key))}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {!rows.length && <small>No recurring deductions configured.</small>}
    </section>
  );
}
export function SalaryForm({
  e,
  close,
  done,
}: {
  e: Employee;
  close: () => void;
  done: () => void;
}) {
  const current = effective(e),
    base = current ?? e.salaries.at(-1),
    revision = !!base;
  const [date, setDate] = useState(schoolDate()),
    [reason, setReason] = useState(""),
    [dirty, mark] = useState(false),
    save = useSave();
  const [earn, setEarn] = useState(() =>
      base
        ? base.earnings.map((v) => line(v.name, String(v.amount / 100)))
        : [line("Basic salary")],
    ),
    [ded, setDed] = useState(
      () =>
        base?.deductions.map((v) => line(v.name, String(v.amount / 100))) ?? [],
    );
  const convert = (r: DraftLine[]) =>
    r.map((v) => ({ name: v.name.trim(), amount: paise(v.value) }));
  function sum(r: DraftLine[]) {
    try {
      return total(convert(r));
    } catch {
      return null;
    }
  }
  const gross = sum(earn),
    deductions = sum(ded),
    net = gross !== null && deductions !== null ? gross - deductions : null;
  const prev = current ? total(current.earnings) : null;
  return (
    <Editor
      title={revision ? "Revise Salary" : "Configure Salary"}
      dirty={dirty}
      busy={save.busy}
      close={close}
      error={save.error}
      label={revision ? "Save Salary Revision" : "Save Salary Configuration"}
      submit={() =>
        save.run(
          () =>
            saveSalary(e.id, e.version, {
              effective: date,
              reason,
              earnings: convert(earn),
              deductions: convert(ded),
            }),
          "Salary configuration saved.",
          done,
        )
      }
    >
      <p className="emp-context">
        {e.name} · {e.id}
      </p>
      {current && (
        <details className="emp-box">
          <summary>Current configuration · {money(prev!)}</summary>
          <SalaryBreakdown salary={current} />
        </details>
      )}
      <Field title="Effective from *">
        <input
          required
          type="date"
          min={e.joined}
          value={date}
          onChange={(x) => {
            mark(true);
            setDate(x.target.value);
          }}
        />
      </Field>
      <ComponentList
        rows={earn}
        set={(r) => {
          mark(true);
          setEarn(r);
        }}
        earn
      />
      <ComponentList
        rows={ded}
        set={(r) => {
          mark(true);
          setDed(r);
        }}
        earn={false}
      />
      <Totals
        items={[
          ["Proposed monthly gross", gross === null ? "—" : money(gross)],
          ...(prev !== null && gross !== null
            ? [["Gross salary change", money(gross - prev)] as [string, string]]
            : []),
          ["Estimated configured net", net === null ? "—" : money(net)],
        ]}
      />
      {revision && (
        <Field title="Reason for revision *">
          <textarea
            required
            value={reason}
            onChange={(x) => {
              mark(true);
              setReason(x.target.value);
            }}
          />
        </Field>
      )}
      <small>
        Applies to recurring salary from the effective date. Monthly adjustments
        are recorded in Salary Ledger.
      </small>
    </Editor>
  );
}
export function SalaryBreakdown({ salary: s }: { salary: Salary }) {
  return (
    <>
      <p className="emp-context">Effective {displayDate(s.effective)}</p>
      <Facts
        items={[
          ...s.earnings.map(
            (v) => [v.name, money(v.amount)] as [string, string],
          ),
          ["Gross salary", money(total(s.earnings))],
          ...s.deductions.map(
            (v) => [v.name, "−" + money(v.amount)] as [string, string],
          ),
          ["Recurring deductions", money(total(s.deductions))],
          ["Estimated net", money(total(s.earnings) - total(s.deductions))],
        ]}
      />
    </>
  );
}
export function PaymentForm({ e, close }: { e: Employee; close: () => void }) {
  const [method, methodChange] = useState<"Cash" | "Bank Transfer">(
      e.preference?.method ?? "Bank Transfer",
    ),
    [dirty, mark] = useState(false),
    [values, set] = useState({
      holder:
        e.preference?.method === "Bank Transfer" ? e.preference.holder : e.name,
      bank: e.preference?.method === "Bank Transfer" ? e.preference.bank : "",
      account: "",
      ifsc: "",
    }),
    save = useSave();
  return (
    <Editor
      drawer={false}
      title="Manage Payment Details"
      close={close}
      dirty={dirty}
      busy={save.busy}
      error={save.error}
      label="Save Payment Details"
      submit={() =>
        save.run(
          () =>
            savePreference(
              e.id,
              e.version,
              method === "Cash" ? { method } : { method, ...values },
            ),
          "Payment preferences saved.",
          close,
        )
      }
    >
      <p className="emp-context">
        {e.name} · {e.id}
      </p>
      <Field title="Preferred payment method">
        <select
          value={method}
          onChange={(x) => {
            mark(true);
            methodChange(x.target.value as typeof method);
          }}
        >
          <option>Bank Transfer</option>
          <option>Cash</option>
        </select>
      </Field>
      {method === "Bank Transfer" && (
        <>
          <div className="emp-fields">
            {(
              [
                ["holder", "Account holder name"],
                ["bank", "Bank name"],
                ["account", "Bank account number"],
                ["ifsc", "IFSC code"],
              ] as const
            ).map(([k, label]) => (
              <Field title={label + " *"} key={k}>
                <input
                  autoComplete="off"
                  required
                  type={k === "account" ? "password" : "text"}
                  inputMode={k === "account" ? "numeric" : "text"}
                  pattern={
                    k === "account"
                      ? "[0-9]{9,18}"
                      : k === "ifsc"
                        ? "[A-Za-z]{4}0[A-Za-z0-9]{6}"
                        : undefined
                  }
                  value={values[k]}
                  onChange={(x) => {
                    mark(true);
                    set({ ...values, [k]: x.target.value });
                  }}
                />
              </Field>
            ))}
          </div>
          {e.preference?.method === "Bank Transfer" && (
            <small>
              Current account ends in {e.preference.last4}. Enter the full
              replacement details to save.
            </small>
          )}
        </>
      )}
      <small>
        Demo payment preferences. Changes are audited in the employee’s activity
        history.
      </small>
    </Editor>
  );
}
export function StatusForm({ e, close }: { e: Employee; close: () => void }) {
  const active = employment(e) === "Inactive",
    [date, setDate] = useState(schoolDate()),
    [reason, setReason] = useState(active ? "Rejoined" : "Resignation"),
    [notes, setNotes] = useState(""),
    [dirty, mark] = useState(false),
    save = useSave();
  return (
    <Editor
      drawer={false}
      title={active ? "Reactivate Employee" : "Mark Employee Inactive"}
      label={active ? "Reactivate Employee" : "Mark Inactive"}
      close={close}
      dirty={dirty}
      busy={save.busy}
      error={save.error}
      submit={() =>
        save.run(
          () => changeEmployment(e.id, e.version, active, date, reason, notes),
          active ? "Employee reactivated." : "Employee marked inactive.",
          close,
        )
      }
    >
      <Facts
        items={[
          ["Employee", e.name],
          ["Employee ID", e.id],
          ["Employment status", employment(e)],
        ]}
      />
      <Field title={active ? "Reactivation date *" : "Last working date *"}>
        <input
          type="date"
          required
          min={e.joined}
          max={schoolDate()}
          value={date}
          onChange={(x) => {
            mark(true);
            setDate(x.target.value);
          }}
        />
      </Field>
      <Field title="Reason *">
        <select
          value={reason}
          onChange={(x) => {
            mark(true);
            setReason(x.target.value);
          }}
        >
          {(active
            ? ["Rejoined", "Contract renewed", "Other"]
            : ["Resignation", "Retirement", "Contract completed", "Other"]
          ).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </Field>
      <Field title="Explanation (optional)">
        <textarea
          value={notes}
          onChange={(x) => {
            mark(true);
            setNotes(x.target.value);
          }}
        />
      </Field>
      <p>
        {active
          ? "Routine salary eligibility resumes from the reactivation date."
          : "Routine salary generation ends after the last working date. Salary history, outstanding obligations and authorized final settlement remain available."}
      </p>
    </Editor>
  );
}
