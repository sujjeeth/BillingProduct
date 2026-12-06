"use client";
import { Arrears } from "@/features/operations/concessions";
import { schoolConfig } from "@/config/settings";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  Banknote,
  Smartphone,
  Landmark,
  ReceiptText,
  Check,
  CalendarDays,
  WalletCards,
  ArrowUpRight,
} from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { Field, Totals } from "@/features/fees/shared";
import { balance, money, displayDate, type Student } from "@/lib/finance";
import { records, studentKey, schoolId } from "@/services/workspace";
import {
  collectionKey,
  CollectionError,
  recordPayment,
  similarPayment,
  submissionStatus,
} from "@/services/collections";
import { AllocationDialog, ReviewDialog, SuccessDialog } from "./dialogs";
import { SendDialog } from "@/features/receipts/dialogs";
import { receiptDetail } from "@/services/receipt-documents";
import { ReceiptPreview } from "./receipt";
import {
  History,
  StudentOverview,
  Installments,
  selectedTotal,
} from "./student";
import {
  allocate,
  canDeliver,
  checkEntry,
  financialVersion,
  methods,
  obligations,
  parseAmount,
  type Allocation,
  type CollectionRequest,
  type Day,
  type Entry,
  type Receipt,
} from "./model";
import type { PaymentGuard } from "./guard";
const icons = [Banknote, Smartphone, Landmark, ReceiptText];
export function CollectionWorkspace({
  s,
  day,
  guard,
  change,
  next,
}: {
  s: Student;
  day: Day;
  guard: PaymentGuard;
  change: () => void;
  next: () => void;
}) {
  const client = useQueryClient(),
    [ids, setIds] = useState<string[]>([]),
    [manual, setManual] = useState<Allocation[] | null>(null),
    [editing, editAllocation] = useState(false),
    [req, setReq] = useState<CollectionRequest | null>(null),
    [duplicate, setDuplicate] = useState<ReturnType<typeof similarPayment>>(),
    [receipt, showReceipt] = useState<Receipt | null>(null),
    [sendDocument, setSendDocument] = useState(false),
    [success, setSuccess] = useState<Receipt | null>(null),
    [error, setError] = useState(""),
    [posting, setPosting] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const locked = useRef(false),
    input = useRef<HTMLInputElement>(null),
    { setDirty, setBusy } = guard;
  const defaults: Entry = {
    amount: "",
    method: "Cash",
    account: day.accounts.find((a) => a.kind === "cash")?.id ?? "",
    reference: "",
    bank: "",
    chequeDate: "",
    notes: "",
    whatsapp: false,
  };
  const {
      control,
      register,
      setValue,
      reset,
      formState: { isDirty },
    } = useForm<Entry>({ defaultValues: defaults }),
    entry = useWatch({ control }) as Entry,
    amount = parseAmount(entry.amount ?? ""),
    rows = obligations(s),
    selected = rows.filter((r) => ids.includes(r.id)),
    allocation = manual ?? allocate(selected, amount),
    invalid = checkEntry(s, day, {
      entry,
      allocations: allocation,
      selected: ids,
      date: day.date,
    }),
    cheque = entry.method === "Cheque",
    queued =
      s.payments.find((p) => p.ref === success?.ref)?.posting?.delivery ===
      "Queued";
  const accountOptions = day.accounts.filter(
      (a) => a.kind === (entry.method === "Cash" ? "cash" : "bank"),
    ),
    hasChanges = isDirty || ids.length > 0 || manual !== null;
  useEffect(() => {
    setDirty(hasChanges && !success);
    return () => {
      setDirty(false);
    };
  }, [hasChanges, success, setDirty]);
  function select(ids: string[]) {
    setIds(ids);
    setManual(null);
    setValue(
      "amount",
      ids.length ? String(selectedTotal(rows, ids) / 100) : "",
      { shouldDirty: true },
    );
  }
  function custom() {
    if (!ids.length)
      setIds(rows.filter((r) => r.available > 0).map((r) => r.id));
    setManual(null);
    input.current?.focus();
    input.current?.select();
  }
  function resetForm() {
    reset(defaults);
    setIds([]);
    setManual(null);
    setError("");
    setDirty(false);
  }
  function changeMethod(m: Entry["method"]) {
    if (m === entry.method) return;
    setValue("method", m, { shouldDirty: true });
    setValue(
      "account",
      day.accounts.find((a) => a.kind === (m === "Cash" ? "cash" : "bank"))
        ?.id ?? "",
    );
    setValue("reference", "");
    setValue("bank", "");
    setValue("chequeDate", m === "Cheque" ? day.date : "");
    if (m === "Cheque") setValue("whatsapp", false);
  }
  function review() {
    if (invalid) return;
    const request: CollectionRequest = {
      year: s.year,
      studentId: s.id,
      date: day.date,
      key: crypto.randomUUID(),
      version: financialVersion(s),
      entry: { ...entry },
      selected: [...ids],
      allocations: allocation.map((a) => ({ ...a })),
    };
    setError("");
    setUncertain(false);
    setReq(request);
    setDuplicate(similarPayment(request));
  }
  function sync() {
    const latest = records(s.year);
    client.setQueryData(studentKey(s.year), latest);
    client.setQueryData(
      collectionKey(s.year, s.id),
      latest.find((r) => r.id === s.id),
    );
    void client.invalidateQueries({
      queryKey: [schoolId, "collect-search", s.year],
    });
  }
  function done(r: Receipt) {
    sync();
    setSuccess(r);
    setReq(null);
    setDuplicate(undefined);
    setUncertain(false);
    setDirty(false);
    toast.success(
      r.status === "Settled"
        ? "Payment recorded successfully."
        : "Cheque recorded — awaiting clearance.",
    );
  }
  async function submit() {
    if (!req || locked.current) return;
    locked.current = true;
    setBusy(true);
    setPosting(true);
    setError("");
    try {
      if (uncertain) {
        const existing = await submissionStatus(req.year, req.key);
        if (existing) {
          done(existing);
          return;
        }
        setUncertain(false);
        setError(
          "No committed payment was found. Confirm again to retry the original submission.",
        );
        return;
      }
      done(await recordPayment(req));
    } catch (e) {
      if (e instanceof CollectionError && e.code !== "AMBIGUOUS") {
        setError(e.message);
        if (e.code === "STALE") sync();
        if (e.code === "DUPLICATE" && e.previous)
          setDuplicate({
            exact: !!similarPayment(req)?.exact,
            receipt: e.previous,
          });
      } else {
        setUncertain(true);
        setError(
          "The result is uncertain. Check this submission before retrying.",
        );
      }
    } finally {
      locked.current = false;
      setBusy(false);
      setPosting(false);
    }
  }
  const cannotCollect =
    !day.open ||
    !s.assigned ||
    s.enrollment !== "Active" ||
    !rows.some((r) => r.available > 0);
  return (
    <motion.div
      className="collection-workspace"
      initial={{ opacity: 0.7, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
    >
      <div className="collection-left">
        <Arrears s={s}/>
        <StudentOverview s={s} date={day.date} change={change} />
        {s.assigned > 0 ? (
          <Installments s={s} date={day.date} selected={ids} choose={select} />
        ) : (
          <section className="panel collect-section">
            <h2>Fee setup pending</h2>
            <p>Assign a fee structure before recording a payment.</p>
            <Link
              className="text-link"
              href={"/fee-structure?assignClass=" + encodeURIComponent(s.grade)}
            >
              Open fee assignment <ArrowUpRight size={14} />
            </Link>
          </section>
        )}
        <History s={s} preview={showReceipt} />
      </div>
      <section className="panel payment-entry">
        <div className="card-heading">
          <div>
            <h2>Payment Details</h2>
            <p>
              <CalendarDays size={13} />
              {displayDate(day.date)}
            </p>
          </div>
          <span className="icon-tile blue">
            <WalletCards size={18} />
          </span>
        </div>
        {cannotCollect ? (
          <div className="collect-section">
            <p>
              {!day.open
                ? "The financial day is closed."
                : !s.assigned
                  ? "A fee assignment is required."
                  : s.enrollment !== "Active"
                    ? "This enrollment is inactive."
                    : balance(s)
                      ? "The remaining outstanding balance is reserved by pending cheques."
                      : "All assigned fees are fully paid."}
            </p>
          </div>
        ) : (
          <div className="entry-body">
            <div>
              <label htmlFor="amount-received">Amount received</label>
              <div className="currency-input">
                <span>₹</span>
                <input
                  id="amount-received"
                  ref={input}
                  inputMode="decimal"
                  placeholder="0.00"
                  value={entry.amount ?? ""}
                  onChange={(e) => {
                    if (!ids.length)
                      setIds(
                        rows.filter((r) => r.available > 0).map((r) => r.id),
                      );
                    setManual(null);
                    setValue("amount", e.target.value, { shouldDirty: true });
                  }}
                />
              </div>
              <div className="quick-options">
                <button
                  disabled={
                    !rows.some((r) => r.due < day.date && r.available > 0)
                  }
                  onClick={() =>
                    select(
                      rows
                        .filter((r) => r.due < day.date && r.available > 0)
                        .map((r) => r.id),
                    )
                  }
                >
                  Pay overdue
                </button>
                <button
                  onClick={() =>
                    select(rows.filter((r) => r.available > 0).map((r) => r.id))
                  }
                >
                  Pay full balance
                </button>
                <button onClick={custom}>Custom amount</button>
              </div>
            </div>
            <fieldset>
              <legend>Payment method</legend>
              <div className="method-grid">
                {methods.map((m, i) => {
                  const Icon = icons[i];
                  return (
                    <button
                      key={m}
                      disabled={!schoolConfig().paymentMethods.includes(m)}
                      aria-pressed={entry.method === m}
                      onClick={() => changeMethod(m)}
                    >
                      <Icon size={17} />
                      {m}
                      {entry.method === m && <Check size={13} />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <motion.div
              className="method-fields"
              key={entry.method}
              initial={{ opacity: 0.65 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
            >
              <Field title="Receiving account">
                <select {...register("account")}>
                  {accountOptions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.kind === "bank"
                        ? " · " + a.hint.split(" · ").at(-1)
                        : ""}
                    </option>
                  ))}
                </select>
              </Field>
              {entry.method !== "Cash" && (
                <Field
                  title={
                    entry.method === "UPI"
                      ? "UPI transaction reference"
                      : cheque
                        ? "Cheque number"
                        : "Transaction reference / UTR"
                  }
                >
                  <input
                    {...register("reference")}
                    maxLength={cheque ? 6 : 80}
                    autoComplete="off"
                  />
                </Field>
              )}
              {cheque && (
                <>
                  <Field title="Cheque date">
                    <input
                      type="date"
                      {...register("chequeDate")}
                      max={day.date}
                    />
                  </Field>
                  <Field title="Issuing bank">
                    <input {...register("bank")} />
                  </Field>
                  <p className="payment-note">
                    Cheque amounts remain outstanding until clearance.
                  </p>
                </>
              )}
            </motion.div>
            <Field title="Notes (optional)">
              <textarea
                {...register("notes")}
                rows={2}
                maxLength={500}
                placeholder="Add any payment-related information..."
              />
            </Field>
            <div className="allocation-label">
              <h3>Payment summary</h3>
              <button
                className="text-link"
                disabled={
                  !Number.isSafeInteger(amount) ||
                  amount <= 0 ||
                  !selected.length
                }
                onClick={() => editAllocation(true)}
              >
                Edit allocation
              </button>
            </div>
            <Totals
              items={[
                ["Current outstanding", money(balance(s))],
                ["Selected obligations", String(ids.length)],
                [
                  cheque
                    ? "Projected after clearance"
                    : "Remaining after settlement",
                  Number.isSafeInteger(amount) &&
                  amount <= selectedTotal(rows, ids)
                    ? money(balance(s) - amount)
                    : "—",
                ],
              ]}
            />
            <div className="payment-total">
              <b>Total payment</b>
              <strong>
                {Number.isSafeInteger(amount)
                  ? money(amount)
                  : entry.amount
                    ? "—"
                    : money(0)}
              </strong>
            </div>
            <label className="send-option">
              <input
                type="checkbox"
                {...register("whatsapp")}
                disabled={
                  !schoolConfig().notifications.receipt ||
                  !canDeliver(s) ||
                  cheque
                }
              />
              Send receipt through WhatsApp
            </label>
            {(!canDeliver(s) || cheque) && (
              <small>
                {cheque
                  ? "Receipt delivery becomes available after clearance."
                  : "Registered consent and a valid WhatsApp number are required."}
              </small>
            )}
            {invalid && hasChanges && (
              <p className="error" role="status">
                {invalid}
              </p>
            )}
            <Button
              variant="default"
              disabled={!!invalid || posting}
              onClick={review}
            >
              Review Payment
            </Button>
            {hasChanges && (
              <button
                className="text-link reset-payment"
                onClick={() => guard.attempt(resetForm)}
              >
                Reset payment
              </button>
            )}
          </div>
        )}
      </section>
      {editing && (
        <AllocationDialog
          rows={selected}
          amount={amount}
          current={allocation}
          close={() => editAllocation(false)}
          save={(a) => {
            setManual(a);
            editAllocation(false);
          }}
        />
      )}
      {req && !duplicate && (
        <ReviewDialog
          s={s}
          day={day}
          req={req}
          rows={rows}
          close={() => setReq(null)}
          confirm={submit}
          posting={posting}
          error={error}
          ambiguous={uncertain}
        />
      )}
      {duplicate && req && (
        <Modal
          title={
            duplicate.exact
              ? "Transaction reference already recorded"
              : "Possible duplicate payment"
          }
          onClose={() => {
            setDuplicate(undefined);
            setReq(null);
          }}
        >
          <div className="dialog-body">
            <p>
              {duplicate.exact
                ? "This reference is associated with an existing document."
                : "A payment with the same student, date, method and amount was recently recorded."}
            </p>
            <Totals
              items={[
                ["Document", duplicate.receipt.ref],
                ["Student", duplicate.receipt.name],
                ["Method", duplicate.receipt.method],
                ["Date", displayDate(duplicate.receipt.date)],
                ["Amount", money(duplicate.receipt.amount)],
              ]}
            />
            <Button onClick={() => showReceipt(duplicate.receipt)}>
              Inspect existing document
            </Button>
            <div className="actions">
              <Button
                onClick={() => {
                  setDuplicate(undefined);
                  setReq(null);
                }}
              >
                Back to edit
              </Button>
              {!duplicate.exact && (
                <Button
                  variant="default"
                  onClick={() => {
                    setReq({
                      ...req,
                      acceptedDuplicate: duplicate.receipt.ref,
                    });
                    setDuplicate(undefined);
                  }}
                >
                  Review separate payment
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
      {success && (
        <SuccessDialog
          s={s}
          r={success}
          next={next}
          view={() => showReceipt(success)}
          queued={queued}
          send={() => setSendDocument(true)}
        />
      )}
      {success && sendDocument && (
        <SendDialog
          source="Collect Fees"
          d={receiptDetail(s.year, success.ref)}
          close={() => {
            setSendDocument(false);
            sync();
          }}
        />
      )}
      {receipt && (
        <ReceiptPreview r={receipt} close={() => showReceipt(null)} />
      )}
    </motion.div>
  );
}
