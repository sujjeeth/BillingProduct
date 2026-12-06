"use client";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { Field, message } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { money, monthLabel, displayDate } from "@/lib/finance";
import {
  recoverPayment,
  getRow,
  paise,
  paymentFields,
  postingDay,
  submitPayment,
  reviewPayment,
  type PaymentRequest,
  type PaymentFields,
} from "@/services/salary-ledger";
import { downloadSalary } from "./documents";
import type { Row } from "./model";
export function PaymentDialog({
  rows,
  close,
  view,
  another,
}: {
  rows: Row[];
  close: () => void;
  view: (id: string) => void;
  another: () => void;
}) {
  const day = postingDay(),
    first = rows[0],
    bulk = rows.length > 1,
    initialMethod = (
      !bulk && first.e.preference?.method === "Cash" ? "Cash" : "Bank Transfer"
    ) as PaymentFields["method"];
  const { register, handleSubmit, control, setValue } = useForm<PaymentFields>({
    resolver: zodResolver(paymentFields),
    defaultValues: {
      date: day.date,
      method: initialMethod,
      account: day.accounts.find(
        (a) => a.kind === (initialMethod === "Cash" ? "cash" : "bank"),
      )!.id,
      notes: "",
    },
  });
  const method = useWatch({ control, name: "method" }),
    [values, setValues] = useState(() =>
      rows.map((r) => ({ amount: String(r.balance! / 100), transaction: "" })),
    ),
    [key] = useState(() => crypto.randomUUID()),
    [request, setRequest] = useState<PaymentRequest | null>(null),
    [posted, setPosted] = useState<ReturnType<typeof recoverPayment>>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  function update(index: number, patch: Partial<(typeof values)[number]>) {
    setValues((a) => a.map((v, i) => (index === i ? { ...v, ...patch } : v)));
  }
  async function confirm() {
    if (!request || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await submitPayment(request);
      setPosted(result);
      toast.success(
        result.length > 1
          ? "Salary payments recorded."
          : "Salary payment recorded.",
      );
    } catch (e) {
      try {
        const original = recoverPayment(request);
        if (original.length) setPosted(original);
        else
          setError(
            [message(e), bulk && "No payments were recorded for this group."]
              .filter(Boolean)
              .join(" "),
          );
      } catch (recoveryError) {
        setError(message(recoveryError));
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function pdf(r: Row, p?: string) {
    try {
      await downloadSalary(r, p);
    } catch (e) {
      setError(message(e));
    }
  }
  const title = posted.length
    ? "Payment Recorded"
    : request
      ? "Review Salary Payment"
      : bulk
        ? "Record Multiple Payments"
        : "Record Salary Payment";
  return (
    <Modal
      title={title}
      kind="ledger-confirm salary-modal"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="dialog-body">
        <p className="emp-context">
          {monthLabel(first.month)} salary ·{" "}
          {bulk ? rows.length + " employees" : first.name + " · " + first.id}
        </p>
        {posted.length > 0 ? (
          <>
            <motion.div
              className="salary-success"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
            >
              <CheckCircle2 size={20} />
              Recorded in the salary ledger
            </motion.div>
            {posted.map((p) => {
              const r = getRow(p.employeeId, p.month);
              return (
                <section className="emp-box" key={p.ref}>
                  <h3>{r.name}</h3>
                  <Facts
                    items={[
                      ["Payment reference", p.ref],
                      ["Amount recorded", money(p.amount)],
                      ["Method", p.method],
                      ["Total salary paid", money(r.paid!)],
                      ["Remaining outstanding", money(r.balance!)],
                      ["Payment status", r.payment],
                    ]}
                  />
                  <div className="actions">
                    <Button onClick={() => view(r.id)}>
                      View Salary Record
                    </Button>
                    <Button onClick={() => pdf(r)}>
                      Download Salary Statement
                    </Button>
                    <Button onClick={() => pdf(r, p.ref)}>
                      Download Payment Acknowledgement
                    </Button>
                  </div>
                </section>
              );
            })}
          </>
        ) : request ? (
          <>
            <Facts
              items={[
                ["Payment date", displayDate(request.date)],
                ["Payment method", request.method],
                [
                  "School paying account",
                  day.accounts.find((a) => a.id === request.account)!.name,
                ],
                [
                  "Total payment",
                  money(request.items.reduce((n, x) => n + x.amount, 0)),
                ],
              ]}
            />
            {rows.map((r, i) => (
              <section className="emp-box" key={r.id}>
                <h3>{r.name}</h3>
                <Facts
                  items={[
                    ["Previously paid", money(r.paid!)],
                    ["Recording", money(request.items[i].amount)],
                    [
                      "Transaction reference",
                      request.items[i].transaction || "Cash",
                    ],
                    [
                      "Expected outstanding",
                      money(r.balance! - request.items[i].amount),
                    ],
                  ]}
                />
              </section>
            ))}
            <p>Confirm that each listed payment was already disbursed.</p>
          </>
        ) : (
          <form
            id="salary-payment-form"
            onSubmit={handleSubmit(
              (f) => {
                try {
                  const p = {
                    ...f,
                    month: first.month,
                    key,
                    items: rows.map((r, i) => ({
                      id: r.id,
                      version: r.e.version,
                      amount: paise(values[i].amount),
                      transaction:
                        f.method === "Cash" ? "" : values[i].transaction,
                    })),
                  };
                  reviewPayment(p);
                  setRequest(p);
                  setError("");
                } catch (e) {
                  setError(message(e));
                }
              },
              () =>
                setError(
                  "Complete the payment date, method and paying account.",
                ),
            )}
          >
            <div className="emp-fields">
              <Field title="Actual payment date">
                <input required type="date" {...register("date")} />
              </Field>
              <Field title="Payment method">
                <select
                  {...register("method", {
                    onChange: (e) =>
                      setValue(
                        "account",
                        day.accounts.find(
                          (a) =>
                            a.kind ===
                            (e.target.value === "Cash" ? "cash" : "bank"),
                        )!.id,
                      ),
                  })}
                >
                  <option>Bank Transfer</option>
                  <option>Cash</option>
                </select>
              </Field>
            </div>
            <Field title="School paying account">
              <select {...register("account")}>
                {day.accounts
                  .filter(
                    (a) => a.kind === (method === "Cash" ? "cash" : "bank"),
                  )
                  .map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
            {rows.map((r, i) => (
              <section className="emp-box" key={r.id}>
                <h3>{r.name}</h3>
                <Facts
                  items={[
                    ["Net payable", money(r.net!)],
                    ["Already paid", money(r.paid!)],
                    ["Outstanding", money(r.balance!)],
                  ]}
                />
                <div className="actions">
                  <Button
                    onClick={() =>
                      update(i, { amount: String(r.balance! / 100) })
                    }
                  >
                    Pay Full Balance
                  </Button>
                  <Button
                    onClick={() => {
                      update(i, { amount: "" });
                      document.getElementById("salary-amount-" + i)?.focus();
                    }}
                  >
                    Enter Partial Payment
                  </Button>
                </div>
                <Field title="Amount paid (₹)">
                  <input
                    id={"salary-amount-" + i}
                    inputMode="decimal"
                    required
                    value={values[i].amount}
                    onChange={(e) => update(i, { amount: e.target.value })}
                  />
                </Field>
                {method === "Bank Transfer" && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.18 }}
                  >
                    <Field title="Bank transaction reference">
                      <input
                        required
                        value={values[i].transaction}
                        onChange={(e) =>
                          update(i, { transaction: e.target.value })
                        }
                      />
                    </Field>
                  </motion.div>
                )}
              </section>
            ))}
            <Field title="Notes (optional)">
              <textarea {...register("notes")} maxLength={500} />
            </Field>
            <small>
              Record payments made outside this application. Open financial day
              · {displayDate(day.date)}.
            </small>
          </form>
        )}
        {error && (
          <p role="alert" className="ledger-error">
            {error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        {posted.length ? (
          <>
            <Button onClick={close}>Done</Button>
            <Button variant="default" onClick={another}>
              Record Another Salary Payment
            </Button>
          </>
        ) : request ? (
          <>
            <Button
              disabled={busy}
              onClick={() => {
                setRequest(null);
                setError("");
              }}
            >
              Back to Edit
            </Button>
            <Button disabled={busy} variant="default" onClick={confirm}>
              {busy ? "Recording…" : "Confirm & Record Payment"}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button type="submit" form="salary-payment-form" variant="default">
              Review Payment
            </Button>
          </>
        )}
      </footer>
    </Modal>
  );
}
