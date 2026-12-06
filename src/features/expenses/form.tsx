"use client";
import { schoolConfig } from "@/config/settings";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  Banknote,
  Smartphone,
  Landmark,
  ReceiptText,
  Check,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { toast } from "sonner";
import { Modal, Button } from "@/components/ui/primitives";
import { Field, message } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { usePaymentGuard } from "@/features/collections/guard";
import {
  accountName,
  expenseDay,
  saveExpense,
  verifyInput,
  duplicateOf,
  vendorNames,
} from "@/services/expenditures";
import { displayDate, money } from "@/lib/finance";
import { BillField, voucherPdf } from "./documents";
import {
  methods,
  intents,
  amountOf,
  hasVoucher,
  type Input,
  type Expense,
  type Category,
  type Bill,
} from "./model";
const icons = [Banknote, Smartphone, Landmark, ReceiptText];
function defaults(e?: Expense): Input {
  return {
    description: e?.description ?? "",
    category: e?.category ?? "",
    date: e?.date ?? expenseDay().date,
    vendor: e?.vendor ?? "",
    invoice: e?.invoice ?? "",
    amount: e?.amount ? String(e.amount / 100) : "",
    method: e?.method ?? "Cash",
    account: e?.account ?? "cash",
    reference: e?.reference ?? "",
    chequeDate: e?.chequeDate || expenseDay().date,
    notes: e?.notes ?? "",
    intent: e?.intent ?? "Payment made",
  };
}
export function ExpenseForm({
  original,
  categories,
  close,
  view,
}: {
  original?: Expense;
  categories: Category[];
  close: () => void;
  view: (e: Expense) => void;
}) {
  const {
      register,
      control,
      getValues,
      setValue,
      reset,
      setFocus,
      formState: { isDirty },
    } = useForm<Input>({ defaultValues: defaults(original) }),
    data = useWatch({ control }),
    method = data.method!,
    intent = data.intent!,
    cat = categories.find((c) => c.id === data.category);
  const [bill, setBill] = useState<Bill | undefined>(original?.bill),
    [review, setReview] = useState<Input | null>(null),
    [dupe, setDupe] = useState<ReturnType<typeof duplicateOf>>(null),
    [similar, allowSimilar] = useState(false),
    [posted, setPosted] = useState<Expense | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(""),
    lock = useRef(false),
    [editing, setEditing] = useState(original),
    [readingFile, setReadingFile] = useState(false),
    guard = usePaymentGuard(),
    dirty = isDirty || bill?.id !== editing?.bill?.id;
  const { setDirty, setBusy: guardBusy } = guard;
  useEffect(() => {
    setDirty(!posted && dirty);
    guardBusy(busy);
  }, [setDirty, guardBusy, dirty, posted, busy]);
  useEffect(() => {
    setFocus("description");
  }, [setFocus]);
  const total = (() => {
    try {
      return money(amountOf(data.amount ?? ""));
    } catch {
      return "—";
    }
  })();
  const refLabel =
    method === "Cheque"
      ? "Cheque number"
      : method === "UPI"
        ? "UPI transaction reference"
        : "UTR / transaction reference";
  function start() {
    if (readingFile) return;
    setError("");
    allowSimilar(false);
    try {
      const f = getValues();
      verifyInput(f, bill);
      const found = duplicateOf(f, editing?.ref);
      if (found) {
        setDupe(found);
        return;
      }
      setReview(f);
    } catch (e) {
      setError(message(e));
    }
  }
  async function commit(draft = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const raw = review ?? getValues();
      if (!key.current) key.current = crypto.randomUUID();
      await new Promise((res) => setTimeout(res, 90));
      const prev = editing,
        e = saveExpense(raw, {
          key: key.current,
          draft,
          bill,
          previous: prev && { ref: prev.ref, version: prev.version },
          allowSimilar: similar,
        });
      setDirty(false);
      setReview(null);
      if (draft) {
        toast.success("Expense saved as draft.");
        view(e);
      } else {
        setPosted(e);
        toast.success(
          e.approval === "Pending"
            ? "Approval request submitted."
            : e.settlement === "Pending Clearance"
              ? "Cheque recorded · awaiting clearance."
              : "Expense recorded successfully.",
        );
      }
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function another() {
    setPosted(null);
    setEditing(undefined);
    key.current = "";
    setError("");
    allowSimilar(false);
    setBill(undefined);
    reset(defaults());
    requestAnimationFrame(() => setFocus("description"));
  }
  const closeForm = () => guard.attempt(close);
  if (posted)
    return (
      <Modal
        title={
          posted.approval === "Pending"
            ? "Approval Requested"
            : posted.settlement === "Pending Clearance"
              ? "Cheque Recorded"
              : "Expense Recorded"
        }
        onClose={close}
        kind="ledger-confirm"
      >
        <div className="dialog-body">
          <motion.div
            className="exp-result"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.26 }}
          >
            <CheckCircle2 size={22} />
            <strong>{posted.description}</strong>
          </motion.div>
          <Facts
            items={[
              ["Reference", posted.ref],
              ["Amount", money(posted.amount!)],
              ["Category", posted.categoryName],
              ["Payment method", posted.method],
              ["Paying account", accountName(posted.account)],
              ["Financial date", displayDate(posted.date)],
              ["Settlement", posted.settlement],
            ]}
          />
        </div>
        <footer className="form-footer">
          <Button onClick={another}>Record Another Expense</Button>
          {hasVoucher(posted) && (
            <Button
              onClick={() =>
                voucherPdf(posted.ref).catch((e) => toast.error(message(e)))
              }
            >
              Download Voucher
            </Button>
          )}
          <Button variant="default" onClick={() => view(posted)}>
            View Expense
          </Button>
        </footer>
      </Modal>
    );
  return (
    <>
      <Modal
        title={editing ? "Edit Expense Draft" : "Record Expense"}
        kind="student-sheet ledger-sheet exp-form-sheet"
        onClose={closeForm}
      >
        <form
          className="emp-form"
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <div className="emp-scroll exp-form">
            <section>
              <h3>Expense information</h3>
              <Field title="Expense description">
                <input
                  autoFocus
                  maxLength={180}
                  placeholder="What was the expense for?"
                  {...register("description")}
                />
              </Field>
              <div className="exp-fields">
                <Field title="Expense category">
                  <select
                    aria-label="Expense category"
                    {...register("category")}
                  >
                    <option value="">Select category</option>
                    {categories
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field title="Financial date">
                  <input type="date" {...register("date")} />
                </Field>
                <Field title="Vendor / payee">
                  <input
                    list="expense-vendors"
                    placeholder="Select or type a payee"
                    aria-label="Vendor / payee"
                    {...register("vendor")}
                  />
                  <datalist id="expense-vendors">
                    {vendorNames().map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </datalist>
                </Field>
                <Field title="Invoice / bill number">
                  <input {...register("invoice")} />
                </Field>
              </div>
              <Link className="text-link" href="/vendors">
                Existing supplier invoice? View Vendors &amp; Payables{" "}
                <ChevronRight size={13} />
              </Link>
            </section>
            <section>
              <h3>Payment information</h3>
              <div className="exp-fields">
                <Field title="Amount (₹)">
                  <input
                    inputMode="decimal"
                    placeholder="0.00"
                    {...register("amount")}
                  />
                </Field>
                <Field title="Recording purpose">
                  <select
                    aria-label="Recording purpose"
                    {...register("intent")}
                  >
                    {intents.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <fieldset className="exp-methods">
                <legend>Payment method</legend>
                {methods.map((m, i) => {
                  const Icon = icons[i];
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!schoolConfig().paymentMethods.includes(m)}
                      aria-pressed={method === m}
                      onClick={() => {
                        if (method === m) return;
                        setValue("method", m, { shouldDirty: true });
                        setValue("account", m === "Cash" ? "cash" : "federal");
                        setValue("reference", "");
                      }}
                    >
                      <Icon size={17} />
                      {m}
                      {m === method && <Check size={11} />}
                    </button>
                  );
                })}
              </fieldset>
              <motion.div
                className="exp-fields"
                key={method}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.18 }}
                layout
              >
                <Field title="Paying account">
                  <select aria-label="Paying account" {...register("account")}>
                    {expenseDay()
                      .accounts.filter(
                        (a) => a.kind === (method === "Cash" ? "cash" : "bank"),
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </Field>
                {method !== "Cash" && (
                  <Field title={refLabel}>
                    <input {...register("reference")} />
                  </Field>
                )}
                {method === "Cheque" && (
                  <Field title="Cheque date">
                    <input type="date" {...register("chequeDate")} />
                  </Field>
                )}
              </motion.div>
              {intent !== "Payment made" || method === "Cheque" ? (
                <p className="exp-note">
                  {intent === "Prior authorization"
                    ? "The correspondent will review this proposal before payment."
                    : intent === "Payment reported for review"
                      ? "The external payment will be flagged for reconciliation."
                      : "Settlement awaits confirmation from the bank."}
                </p>
              ) : (
                <small>
                  Record a payment already made outside this application.
                </small>
              )}
            </section>
            <section>
              <h3>Supporting information</h3>
              <span className="exp-label">
                {cat?.billRequired
                  ? "Supporting bill required"
                  : "Supporting bill (optional)"}
              </span>
              <BillField
                bill={bill}
                change={setBill}
                pending={setReadingFile}
              />
              <Field title="Notes">
                <textarea rows={2} {...register("notes")} />
              </Field>
            </section>
            {error && !review && (
              <p role="alert" className="ledger-error">
                {error}
              </p>
            )}
          </div>
          <footer className="form-footer exp-form-footer">
            <div>
              <small>Total expense</small>
              <b>{total}</b>
            </div>
            <Button disabled={busy || readingFile} onClick={closeForm}>
              Cancel
            </Button>
            <Button disabled={busy || readingFile} onClick={() => commit(true)}>
              Save Draft
            </Button>
            <Button
              disabled={busy || readingFile}
              variant="default"
              type="submit"
            >
              Review Expense
            </Button>
          </footer>
        </form>
      </Modal>
      {dupe && (
        <Modal title="Possible Duplicate Expense" onClose={() => setDupe(null)}>
          <div className="dialog-body">
            <p>
              {dupe.exact
                ? "The invoice or payment reference already exists."
                : "A similar expense has the same date, amount and description."}
            </p>
            <Facts
              items={[
                ["Expense", dupe.record.description],
                ["Reference", dupe.record.ref],
                ["Amount", money(dupe.record.amount!)],
              ]}
            />
          </div>
          <footer className="form-footer">
            <Button onClick={() => setDupe(null)}>Back to Edit</Button>
            {!dupe.exact && (
              <Button
                onClick={() => {
                  allowSimilar(true);
                  setDupe(null);
                  setReview(getValues());
                }}
              >
                Separate expense
              </Button>
            )}
            <Button
              variant="default"
              onClick={() => {
                setDirty(false);
                view(dupe.record);
              }}
            >
              Review Existing Expense
            </Button>
          </footer>
        </Modal>
      )}
      {review && (
        <Modal
          title="Confirm Expense"
          onClose={() => {
            if (!busy) setReview(null);
          }}
          kind="ledger-confirm"
        >
          <div className="dialog-body">
            <Facts
              items={[
                ["Expense", review.description],
                ["Category", cat?.name ?? "—"],
                ["Financial date", displayDate(review.date)],
                ["Vendor / payee", review.vendor || "—"],
                ["Invoice", review.invoice || "—"],
                ["Amount", total],
                ["Payment method", method],
                ["Paying account", accountName(review.account)],
                ["Payment reference", review.reference || "—"],
                ...(method === "Cheque"
                  ? [
                      ["Cheque date", displayDate(review.chequeDate)] as [
                        string,
                        string,
                      ],
                    ]
                  : []),
                ["Supporting bill", bill?.name ?? "None"],
                [
                  "Authorization",
                  intent === "Payment made" ? "Not required" : intent,
                ],
              ]}
            />
            {error && (
              <p role="alert" className="ledger-error">
                {error}
              </p>
            )}
          </div>
          <footer className="form-footer">
            <Button
              disabled={busy || readingFile}
              onClick={() => setReview(null)}
            >
              Back to Edit
            </Button>
            <Button
              variant="default"
              disabled={busy || readingFile}
              onClick={() => commit()}
            >
              {busy
                ? "Saving…"
                : intent !== "Payment made"
                  ? "Request Approval"
                  : method === "Cheque"
                    ? "Record Pending Cheque"
                    : "Confirm & Record Expense"}
            </Button>
          </footer>
        </Modal>
      )}
      {guard.asking && (
        <Modal title="Discard unsaved expense?" onClose={guard.cancel}>
          <div className="dialog-body">
            Your expense edits have not been saved.
          </div>
          <footer className="form-footer">
            <Button onClick={guard.cancel}>Keep editing</Button>
            <Button onClick={guard.discard}>Discard changes</Button>
          </footer>
        </Modal>
      )}
    </>
  );
}
