"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { Check, Clock3, LoaderCircle } from "lucide-react";
import { Button, Modal } from "@/components/ui/primitives";
import { Field, Totals, AmountInput } from "@/features/fees/shared";
import { balance, money, displayDate, type Student } from "@/lib/finance";
import {
  canDeliver,
  parseAmount,
  sumAmount,
  type Allocation,
  type CollectionRequest,
  type Day,
  type Obligation,
  type Receipt,
} from "./model";
import { ReceiptActions, docTitle } from "./receipt";
export function AllocationDialog({
  rows,
  amount,
  current,
  save,
  close,
}: {
  rows: Obligation[];
  amount: number;
  current: Allocation[];
  save: (a: Allocation[]) => void;
  close: () => void;
}) {
  const [values, set] = useState(() =>
      rows.map((r) => ({
        id: r.id,
        amount: current.find((a) => a.id === r.id)?.amount ?? 0,
      })),
    ),
    total = sumAmount(values),
    valid =
      total === amount &&
      values.every(
        (v, i) =>
          Number.isSafeInteger(v.amount) &&
          v.amount >= 0 &&
          v.amount <= rows[i].available,
      );
  return (
    <Modal
      title="Edit allocation"
      description="Distribute this payment among the selected installments."
      onClose={close}
    >
      <div className="dialog-body">
        {rows.map((r, i) => (
          <div className="allocation-line" key={r.id}>
            <div>
              <b>{r.name}</b>
              <small>
                {money(r.available)} available ·{" "}
                {Number.isFinite(values[i].amount)
                  ? money(r.available - values[i].amount)
                  : "—"}{" "}
                remaining
              </small>
            </div>
            <Field title="Allocated (₹)">
              <AmountInput
                label={"Allocate to " + r.name}
                value={values[i].amount}
                onChange={(n) =>
                  set(values.map((v, j) => (i === j ? { ...v, amount: n } : v)))
                }
              />
            </Field>
          </div>
        ))}
        <Totals
          items={[
            ["Payment amount", money(amount)],
            ["Allocated", Number.isFinite(total) ? money(total) : "—"],
            [
              "Unallocated",
              Number.isFinite(total) ? money(amount - total) : "—",
            ],
          ]}
        />
        {!valid && (
          <p role="status" className="error">
            Amounts must fit each installment and add up to the payment.
          </p>
        )}
        <div className="actions">
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="default"
            disabled={!valid}
            onClick={() => save(values.filter((v) => v.amount > 0))}
          >
            Apply allocation
          </Button>
        </div>
      </div>
    </Modal>
  );
}
export function ReviewDialog({
  s,
  day,
  req,
  rows,
  close,
  confirm,
  posting,
  error,
  ambiguous,
}: {
  s: Student;
  day: Day;
  req: CollectionRequest;
  rows: Obligation[];
  close: () => void;
  confirm: () => void;
  posting: boolean;
  error: string;
  ambiguous: boolean;
}) {
  const e = req.entry,
    cheque = e.method === "Cheque",
    amount = parseAmount(e.amount);
  return (
    <Modal
      title="Confirm Fee Payment"
      description="Review the student and payment details before recording this transaction."
      onClose={() => {
        if (!posting && !ambiguous) close();
      }}
    >
      <div className="dialog-body">
        <div>
          <h3>{s.name}</h3>
          <p>
            {s.admission} · Class {s.grade} – {s.section} · AY {s.year}
          </p>
        </div>
        <Totals
          items={[
            ["Financial date", displayDate(req.date)],
            ["Method", e.method],
            [
              "Receiving account",
              day.accounts.find((a) => a.id === e.account)?.name ?? "—",
            ],
            ...(e.method !== "Cash"
              ? [["Reference", e.reference] as [string, string]]
              : []),
            ...(cheque
              ? [
                  ["Issuing bank", e.bank] as [string, string],
                  ["Cheque date", displayDate(e.chequeDate)] as [
                    string,
                    string,
                  ],
                ]
              : []),
            [
              "WhatsApp receipt",
              e.whatsapp ? "Queue on recording" : "Not requested",
            ],
          ]}
        />
        <h3>Fee allocation</h3>
        <Totals
          items={req.allocations.map((a) => [
            rows.find((r) => r.id === a.id)?.name ?? a.id,
            money(a.amount),
          ])}
        />
        <Totals
          items={[
            ["Total payment", money(amount)],
            [
              cheque
                ? "Projected outstanding after clearance"
                : "Outstanding after settlement",
              money(balance(s) - amount),
            ],
          ]}
        />
        {e.notes && <p>Notes · {e.notes}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <Button disabled={posting || ambiguous} onClick={close}>
            Back to edit
          </Button>
          <Button variant="default" disabled={posting} onClick={confirm}>
            {posting ? (
              <>
                <LoaderCircle className="spin" size={15} />
                Recording payment…
              </>
            ) : ambiguous ? (
              "Check submission status"
            ) : cheque ? (
              "Record cheque"
            ) : (
              "Confirm & record payment"
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
export function SuccessDialog({
  s,
  r,
  next,
  view,
  send,
  queued,
}: {
  s: Student;
  r: Receipt;
  next: () => void;
  view: () => void;
  send: () => void;
  queued: boolean;
}) {
  const pending = r.status !== "Settled";
  return (
    <Modal
      title={
        pending
          ? "Cheque recorded — awaiting clearance"
          : "Payment recorded successfully"
      }
      onClose={next}
    >
      <div className="dialog-body">
        <div className="success-total">
          <motion.span
            initial={{ opacity: 0.2, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28 }}
            className={"icon-tile " + (pending ? "amber" : "green")}
          >
            {pending ? <Clock3 size={20} /> : <Check size={20} />}
          </motion.span>
          <div>
            <small>
              {docTitle(r)} · {r.ref}
            </small>
            <h2>{money(r.amount)}</h2>
          </div>
        </div>
        <p>
          {r.name} · {r.admission} · Class {r.grade} – {r.section}
        </p>
        <Totals
          items={[
            ["Payment date", displayDate(r.date)],
            ["Payment method", r.method],
            ...r.lines.map(
              (l) => [l.name, money(l.amount)] as [string, string],
            ),
            ["Remaining outstanding", money(r.remaining ?? 0)],
          ]}
        />
        {pending && <p>The cheque amount is reserved until clearance.</p>}
        <div className="receipt-buttons">
          <ReceiptActions r={r} />
          <Button onClick={view}>
            View {pending ? "acknowledgement" : "receipt"}
          </Button>
          {!pending && (
            <Button disabled={queued || !canDeliver(s)} onClick={send}>
              {queued ? "WhatsApp queued" : "Queue WhatsApp receipt"}
            </Button>
          )}
        </div>
        <Button variant="default" onClick={next}>
          Collect next payment
        </Button>
      </div>
    </Modal>
  );
}
