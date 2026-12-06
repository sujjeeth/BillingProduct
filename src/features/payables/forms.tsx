"use client";
import { useApprovalReview } from "@/features/management/request-dialog";
import { schoolConfig } from "@/config/settings";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import Link from "next/link";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui/primitives";
import { Field, message } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { BillField } from "@/features/expenses/documents";
import { methods, type Bill } from "@/features/expenses/model";
import { paise } from "@/features/employees/model";
import { money } from "@/lib/finance";
import { expenseDay, accountName } from "@/services/expenditures";
import { expenseSnapshot } from "@/services/expense-store";
import { blankProfile } from "@/services/vendor-store";
import {
  saveVendor,
  saveBank,
  vendorStatus,
  invoiceSave,
  recordPayment,
  checkPayment,
  requestChange,
  today,
  Duplicate,
} from "@/services/payables";
import {
  daysAfter,
  invoiceRow,
  type Book,
  type Vendor,
  type Invoice,
  type PaymentInput,
  type VendorProfile,
  type InvoiceInput,
} from "./model";
export type View = { kind: string; id?: string; tab?: string };
export type Open = (kind: string, id?: string, tab?: string) => void;
const cats = () =>
  expenseSnapshot()
    .categories.filter((c) => c.active)
    .map((c) => c.name);
export function Frame({
  title,
  close,
  children,
  footer,
  drawer = false,
  error,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  drawer?: boolean;
  error?: string;
}) {
  return (
    <Modal
      title={title}
      onClose={close}
      kind={
        drawer ? "student-sheet ledger-sheet exp-form-sheet" : "ledger-confirm"
      }
    >
      <div className={drawer ? "emp-scroll exp-form" : "dialog-body exp-form"}>
        {children}
        {error && (
          <p className="ledger-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <footer className="form-footer payables-footer">
        <Button onClick={close}>{footer ? "Cancel" : "Close"}</Button>
        {footer}
      </footer>
    </Modal>
  );
}
export function VendorForm({
  v,
  close,
  open,
}: {
  v?: Vendor;
  close: () => void;
  open: Open;
}) {
  const { register, getValues } = useForm<VendorProfile>({
      defaultValues: v ?? blankProfile,
    }),
    [error, err] = useState("");
  return (
    <Frame
      title={v ? "Edit Vendor" : "Add Vendor"}
      drawer
      close={close}
      error={error}
      footer={
        <Button
          variant="default"
          onClick={() => {
            try {
              const x = saveVendor(getValues(), v);
              toast.success("Vendor saved.");
              open("vendor", x.id);
            } catch (e) {
              err(message(e));
            }
          }}
        >
          Save Vendor
        </Button>
      }
    >
      <h3>Business information</h3>
      <Field title="Vendor name">
        <input autoFocus {...register("name")} />
      </Field>
      <Field title="Vendor category">
        <select aria-label="Vendor category" {...register("category")}>
          <option value="">Choose category</option>
          {schoolConfig()
            .lists["Vendor classifications"].filter((x) => x.active)
            .map((x) => x.name)
            .map((c) => (
              <option key={c}>{c}</option>
            ))}
        </select>
      </Field>
      <Field title="Business address">
        <input {...register("address")} />
      </Field>
      <h3>Contact and financial information</h3>
      <div className="exp-fields">
        {(["contact", "phone", "email", "gst"] as const).map((k, i) => (
          <Field
            key={k}
            title={
              ["Contact person", "Mobile number", "Email address", "GSTIN"][i]
            }
          >
            <input {...register(k)} />
          </Field>
        ))}
      </div>
      <Field title="Payment terms (days)">
        <input
          list="vendor-terms"
          placeholder="Leave blank for no default due date"
          {...register("terms")}
        />
      </Field>
      <datalist id="vendor-terms">
        {["0", "15", "30", "60"].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </datalist>
      <Field title="Notes">
        <textarea {...register("notes")} />
      </Field>
    </Frame>
  );
}
export function VendorSettings({
  v,
  bank,
  balance,
  close,
}: {
  v: Vendor;
  bank: boolean;
  balance: number;
  close: () => void;
}) {
  const { register, getValues } = useForm({
      defaultValues: {
        reason: "",
        method: v.preferred ?? "Bank Transfer",
        bank: "",
        holder: "",
        account: "",
        ifsc: "",
      },
    }),
    [error, err] = useState("");
  return (
    <Frame
      title={
        bank
          ? "Manage Payment Details"
          : v.active
            ? "Mark Vendor Inactive"
            : "Reactivate Vendor"
      }
      close={close}
      error={error}
      footer={
        <Button
          variant="default"
          onClick={() => {
            try {
              const f = getValues();
              if (bank) saveBank(v.id, v.version, f.method, f);
              else vendorStatus(v.id, v.version, f.reason);
              toast.success("Vendor updated.");
              close();
            } catch (e) {
              err(message(e));
            }
          }}
        >
          Confirm Change
        </Button>
      }
    >
      <h3>
        {v.name} · {v.id}
      </h3>
      {bank ? (
        <>
          <Field title="Preferred payment method">
            <select {...register("method")}>
              {methods
                .filter((m) => schoolConfig().paymentMethods.includes(m))
                .map((m) => (
                  <option key={m}>{m}</option>
                ))}
            </select>
          </Field>
          {(["holder", "bank", "account", "ifsc"] as const).map((k, i) => (
            <Field
              key={k}
              title={
                [
                  "Account holder",
                  "Bank name",
                  "Replacement account number",
                  "IFSC",
                ][i]
              }
            >
              <input
                autoComplete="off"
                type={k === "account" ? "password" : "text"}
                {...register(k)}
              />
            </Field>
          ))}
        </>
      ) : (
        <>
          <p>
            Outstanding liabilities of {money(balance)} and all financial
            history are retained. Existing invoices can still be settled.
          </p>
          <Field title="Reason">
            <input {...register("reason")} />
          </Field>
        </>
      )}
    </Frame>
  );
}
export function InvoiceForm({
  b,
  original,
  vendor,
  close,
  open,
}: {
  b: Book;
  original?: Invoice;
  vendor?: string;
  close: () => void;
  open: Open;
}) {
  const v =
      b.vendors.find((x) => x.id === (original?.vendor ?? vendor)) ??
      b.vendors.find((x) => x.active),
    suggest = (v: Vendor | undefined, date: string) =>
      v?.terms && date ? daysAfter(date, Number(v.terms)) : "";
  const [f, set] = useState({
      vendor: v?.id ?? "",
      number: original?.number ?? "",
      date: original?.date ?? today(),
      due: original?.due ?? suggest(v, today()),
      description: original?.description ?? "",
      category: original?.category ?? v?.category ?? "",
      amount: original ? String(original.total / 100) : "",
      reference: original?.reference ?? "",
      notes: original?.notes ?? "",
    }),
    [lines, line] = useState(
      (original?.items ?? []).map((i) => ({
        description: i.description,
        quantity: String(i.quantity),
        unit: String(i.unit / 100),
        discount: String(i.discount / 100),
        tax: String(i.tax / 100),
      })),
    ),
    [bill, file] = useState(original?.bill),
    [reading, read] = useState(false),
    [approve, approval] = useState(false),
    [review, show] = useState<InvoiceInput | null>(null),
    [error, err] = useState(""),
    [dupe, match] = useState<Duplicate | null>(null),
    [similar, allow] = useState(false),
    [key] = useState(() => crypto.randomUUID());
  const selected = b.vendors.find((x) => x.id === f.vendor);
  function save(state: Invoice["state"] | "Review") {
    try {
      err("");
      const input: InvoiceInput = {
        ...f,
        total: paise(f.amount || "0"),
        bill,
        items: lines.map((l) => ({
          ...l,
          quantity: Number(l.quantity),
          unit: paise(l.unit),
          tax: paise(l.tax || "0"),
          discount: paise(l.discount || "0"),
        })),
      };
      if (state === "Review") {
        if (!input.total || !input.number.trim() || !input.description.trim())
          throw Error(
            "Enter an invoice number, description and positive amount.",
          );
        show(input);
        return;
      }
      const id = invoiceSave(review ?? input, state, key, original, similar);
      toast.success("Invoice " + state.toLowerCase() + ".");
      open("invoice", id);
    } catch (e) {
      if (e instanceof Duplicate) match(e);
      else err(message(e));
    }
  }
  const input = (k: keyof typeof f, label: string, type = "text") => (
    <Field title={label}>
      <input
        type={type}
        value={f[k]}
        onChange={(e) =>
          set({
            ...f,
            [k]: e.target.value,
            ...(k === "date" ? { due: suggest(selected, e.target.value) } : {}),
          })
        }
      />
    </Field>
  );
  if (dupe)
    return (
      <Frame
        title="Possible Duplicate Invoice"
        close={() => match(null)}
        footer={
          <>
            {!dupe.exact && (
              <Button
                onClick={() => {
                  allow(true);
                  match(null);
                }}
              >
                Separate invoice
              </Button>
            )}
            {b.invoices.some((i) => i.id === dupe.target) ? (
              <Button onClick={() => open("invoice", dupe.target)}>
                Review Existing Record
              </Button>
            ) : (
              <Link href={"/expenditure?ref=" + dupe.target}>
                Review Existing Expense
              </Link>
            )}
          </>
        }
      >
        <p>{dupe.message}</p>
      </Frame>
    );
  if (review)
    return (
      <Frame
        title="Review Supplier Invoice"
        close={() => {
          show(null);
          err("");
        }}
        error={error}
        footer={
          <>
            <Button onClick={() => show(null)}>Back to Edit</Button>
            <Button
              variant="default"
              onClick={() => save(approve ? "Pending Approval" : "Posted")}
            >
              {approve ? "Request Approval" : "Confirm & Record Invoice"}
            </Button>
          </>
        }
      >
        <Facts
          items={[
            ["Vendor", selected!.name],
            ["Invoice", f.number],
            ["Invoice date", f.date],
            ["Due date", f.due || "No due date"],
            ["Description", f.description],
            ["Category", f.category],
            ["Invoice total", money(review.total)],
            ["Document", bill?.name ?? "Unavailable"],
            ["Approval", approve ? "Correspondent review" : "Not required"],
          ]}
        />
      </Frame>
    );
  return (
    <Frame
      title={original ? "Edit Invoice Draft" : "Record Supplier Invoice"}
      drawer
      close={close}
      error={error}
      footer={
        <>
          <Button disabled={reading} onClick={() => save("Draft")}>
            Save as Draft
          </Button>
          <Button
            disabled={reading}
            variant="default"
            onClick={() => save("Review")}
          >
            Review Invoice
          </Button>
        </>
      }
    >
      <Field title="Vendor">
        <select
          aria-label="Vendor"
          value={f.vendor}
          onChange={(e) => {
            const v = b.vendors.find((x) => x.id === e.target.value)!;
            set({
              ...f,
              vendor: v.id,
              category: v.category,
              due: suggest(v, f.date),
            });
          }}
        >
          {b.vendors
            .filter((x) => x.active)
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
        </select>
      </Field>
      {input("number", "Supplier invoice number")}
      <div className="exp-fields">
        {input("date", "Invoice date", "date")}
        {input("due", "Due date (optional)", "date")}
      </div>
      <Field title="Expense category">
        <select
          aria-label="Expense category"
          value={f.category}
          onChange={(e) => set({ ...f, category: e.target.value })}
        >
          {cats().map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      {input("description", "Description")}
      {input("amount", "Final amount (₹)")}
      {input("reference", "Optional reference")}
      <details>
        <summary>Itemized breakdown</summary>
        {lines.map((l, n) => (
          <div className="exp-fields" key={n}>
            {(Object.keys(l) as (keyof typeof l)[]).map((k) => (
              <Field title={k} key={k}>
                <input
                  value={l[k]}
                  onChange={(e) =>
                    line(
                      lines.map((v, i) =>
                        i === n ? { ...v, [k]: e.target.value } : v,
                      ),
                    )
                  }
                />
              </Field>
            ))}
            <Button onClick={() => line(lines.filter((_, i) => i !== n))}>
              Remove line
            </Button>
          </div>
        ))}
        <Button
          onClick={() =>
            line([
              ...lines,
              {
                description: "",
                quantity: "1",
                unit: "",
                discount: "0",
                tax: "0",
              },
            ])
          }
        >
          Add line
        </Button>
      </details>
      <BillField bill={bill} change={file} pending={read} />
      {input("notes", "Notes")}
      <label>
        <input
          type="checkbox"
          checked={approve}
          onChange={(e) => approval(e.target.checked)}
        />{" "}
        Request prior authorization
      </label>
    </Frame>
  );
}
export function PayForm({
  b,
  vendor,
  invoice,
  open,
  close,
}: {
  b: Book;
  vendor: string;
  invoice?: string;
  open: Open;
  close: () => void;
}) {
  const v = b.vendors.find((x) => x.id === vendor)!,
    rows = b.invoices
      .filter((i) => i.vendor === vendor)
      .map((i) => invoiceRow(b, i, today()))
      .filter((i) => i.available > 0)
      .sort((a, c) => (a.due || "9999").localeCompare(c.due || "9999")),
    initial = rows.find((i) => i.id === invoice),
    max = rows.reduce((n, i) => n + i.available, 0);
  const [f, set] = useState({
      amount: String((initial?.available ?? max) / 100),
      date: today(),
      method: v.preferred ?? "Bank Transfer",
      account: v.preferred === "Cash" ? "cash" : "federal",
      reference: "",
      chequeDate: today(),
      notes: "",
    }),
    [values, alloc] = useState<Record<string, string>>(() =>
      Object.fromEntries(
        rows.map((i) => [
          i.id,
          String((!initial || i === initial ? i.available : 0) / 100),
        ]),
      ),
    ),
    [bill, file] = useState<Bill>(),
    [reading, read] = useState(false),
    [review, show] = useState<PaymentInput | null>(null),
    [error, err] = useState(""),
    [dupe, match] = useState<Duplicate | null>(null),
    [key] = useState(() => crypto.randomUUID()),
    [saved, done] = useState(""),
    similar = useRef(false);
  function suggest(amount: string) {
    set({ ...f, amount });
    let left = 0;
    try {
      left = paise(amount);
    } catch {}
    alloc(
      Object.fromEntries(
        rows.map((i) => {
          const n = Math.min(left, i.available);
          left -= n;
          return [i.id, String(n / 100)];
        }),
      ),
    );
  }
  function submit() {
    try {
      err("");
      if (review) {
        done(recordPayment(review, key, similar.current));
        toast.success("Supplier payment recorded.");
        return;
      }
      const p = {
        ...f,
        vendor,
        amount: paise(f.amount),
        reference: f.method === "Cash" ? "" : f.reference.trim(),
        bill,
        allocations: rows
          .map((i) => ({
            invoice: i.id,
            version: i.version,
            amount: paise(values[i.id] || "0"),
          }))
          .filter((a) => a.amount),
      };
      checkPayment(p, similar.current);
      show(p);
    } catch (e) {
      if (e instanceof Duplicate) match(e);
      else err(message(e));
    }
  }
  const summary = (p: PaymentInput): [string, string][] => [
    ["Vendor", v.name],
    ["Payment date", p.date],
    ["Method", p.method],
    ["School paying account", accountName(p.account)],
    ["Payment reference", p.reference || "—"],
    ["Amount", money(p.amount)],
    ...p.allocations.map(
      (a) =>
        [
          b.invoices.find((i) => i.id === a.invoice)!.number,
          money(a.amount),
        ] as [string, string],
    ),
  ];
  if (saved && review)
    return (
      <Frame
        title={
          review.method === "Cheque"
            ? "Cheque Recorded · Awaiting Clearance"
            : "Payment Recorded"
        }
        close={close}
        footer={
          <>
            <Button onClick={() => open("pay", vendor, "another" + saved)}>
              Record Another Payment
            </Button>
            <Button variant="default" onClick={() => open("voucher", saved)}>
              View Payment Voucher
            </Button>
          </>
        }
      >
        <Facts
          items={[
            ["Voucher", saved],
            ...summary(review),
            [
              "Remaining vendor payable",
              money(
                b.invoices
                  .filter((i) => i.vendor === vendor)
                  .reduce((n, i) => n + invoiceRow(b, i, today()).balance, 0),
              ),
            ],
            ...review.allocations.map((a) => {
              const i = invoiceRow(
                b,
                b.invoices.find((x) => x.id === a.invoice)!,
                today(),
              );
              return [i.number + " · " + i.payStatus, money(i.balance)] as [
                string,
                string,
              ];
            }),
          ]}
        />
      </Frame>
    );
  if (dupe)
    return (
      <Frame
        title="Possible Duplicate Payment"
        close={() => match(null)}
        footer={
          <>
            {!dupe.exact && (
              <Button
                onClick={() => {
                  similar.current = true;
                  match(null);
                }}
              >
                Separate payment
              </Button>
            )}
            <Button onClick={() => open("voucher", dupe.target)}>
              Review Existing Record
            </Button>
          </>
        }
      >
        <p>{dupe.message}</p>
      </Frame>
    );
  if (review)
    return (
      <Frame
        title="Review Vendor Payment"
        close={() => show(null)}
        error={error}
        footer={
          <>
            <Button onClick={() => show(null)}>Back to Edit</Button>
            <Button variant="default" onClick={submit}>
              Confirm &amp; Record Payment
            </Button>
          </>
        }
      >
        <Facts
          items={[
            ...summary(review),
            ...review.allocations.map((a) => {
              const i = rows.find((i) => i.id === a.invoice)!;
              return [
                i.number +
                  (review.method === "Cheque"
                    ? " after clearance"
                    : " remaining"),
                money(i.balance - a.amount),
              ] as [string, string];
            }),
          ]}
        />
      </Frame>
    );
  return (
    <Frame
      title="Record Vendor Payment"
      drawer
      close={close}
      error={error}
      footer={
        <Button
          variant="default"
          disabled={reading || !rows.length}
          onClick={submit}
        >
          Review Payment
        </Button>
      }
    >
      <h3>{v.name}</h3>
      {initial && (
        <Facts
          items={[
            ["Invoice", initial.number],
            ["Invoice total", money(initial.total)],
            ["Posted credits", money(initial.credits)],
            ["Settled", money(initial.paid)],
            ["Outstanding", money(initial.balance)],
          ]}
        />
      )}
      <div className="actions">
        <Button onClick={() => suggest(String(max / 100))}>
          Pay Full Balance
        </Button>
        <Button onClick={() => suggest("")}>Enter Partial Payment</Button>
      </div>
      <Field title="Payment amount (₹)">
        <input
          autoFocus
          inputMode="decimal"
          value={f.amount}
          onChange={(e) => suggest(e.target.value)}
        />
      </Field>
      <h3>Allocate payment</h3>
      {rows.map((i) => (
        <Field
          key={i.id}
          title={
            i.number +
            " · " +
            (i.due || "No due date") +
            " · available " +
            money(i.available)
          }
        >
          <input
            aria-label={"Allocation " + i.number}
            inputMode="decimal"
            value={values[i.id] ?? ""}
            onChange={(e) => alloc({ ...values, [i.id]: e.target.value })}
          />
        </Field>
      ))}
      <small>Suggested allocations use oldest due dates first.</small>
      <Field title="Payment method">
        <select
          aria-label="Payment method"
          value={f.method}
          onChange={(e) =>
            set({
              ...f,
              method: e.target.value as typeof f.method,
              account: e.target.value === "Cash" ? "cash" : "federal",
              reference: "",
            })
          }
        >
          {methods
            .filter((m) => schoolConfig().paymentMethods.includes(m))
            .map((m) => (
              <option key={m}>{m}</option>
            ))}
        </select>
      </Field>
      <Field title="School paying account">
        <select
          aria-label="School paying account"
          value={f.account}
          onChange={(e) => set({ ...f, account: e.target.value })}
        >
          {expenseDay()
            .accounts.filter(
              (a) => a.kind === (f.method === "Cash" ? "cash" : "bank"),
            )
            .map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      </Field>
      {(
        [
          "date",
          ...(f.method === "Cash" ? [] : ["reference"]),
          ...(f.method === "Cheque" ? ["chequeDate"] : []),
          "notes",
        ] as (keyof typeof f)[]
      ).map((k) => (
        <Field
          key={k}
          title={
            k === "date"
              ? "Actual payment date"
              : k === "reference"
                ? f.method === "Cheque"
                  ? "Cheque number"
                  : "Transaction reference"
                : k === "chequeDate"
                  ? "Cheque date"
                  : "Notes"
          }
        >
          <input
            type={k === "date" || k === "chequeDate" ? "date" : "text"}
            value={f[k]}
            onChange={(e) => set({ ...f, [k]: e.target.value })}
          />
        </Field>
      ))}
      <BillField bill={bill} change={file} pending={read} />
      <small>
        Record payments made externally. Cheques await bank clearance.
      </small>
    </Frame>
  );
}
export function ChangeForm({
  b,
  target,
  credit,
  close,
}: {
  b: Book;
  target: string;
  credit: boolean;
  close: () => void;
}) {
  const approval = useApprovalReview(close);
  const i = b.invoices.find((x) => x.id === target),
    p = b.payments.find((x) => x.id === target),
    balance = i ? invoiceRow(b, i, today()).balance : 0,
    { register, getValues, control } = useForm({
      defaultValues: {
        amount: "",
        reference: "",
        reason: "",
        proposal: "",
        notes: "",
        date: today(),
      },
    }),
    [bill, file] = useState<Bill>(),
    [reading, read] = useState(false),
    [error, err] = useState("");
  const raw = useWatch({ control, name: "amount" });
  let n = 0;
  try {
    n = paise(raw);
  } catch {}
  return (
    <Frame
      title={credit ? "Supplier Credit Note" : "Request Financial Correction"}
      close={close}
      error={error}
      footer={
        <Button
          disabled={reading}
          variant="default"
          onClick={async () => {
            try {
              const f = getValues();
              if (
                !(await approval.review({
                  kind: credit
                    ? "Supplier Credit Note"
                    : "Financial correction",
                  record: target,
                  original: money(i?.total ?? p!.amount),
                  proposed: credit ? money(paise(f.amount)) : f.proposal,
                  reason: f.reason,
                  explanation: f.notes,
                  evidence: bill?.name || f.reference,
                }))
              )
                return;
              requestChange(
                target,
                credit ? "Supplier credit note" : "Financial correction",
                credit ? paise(f.amount) : 0,
                f.reference,
                f.date,
                f.reason,
                f.proposal,
                f.notes,
                bill,
              );
              toast.success("Approval request submitted.");
              close();
            } catch (e) {
              err(message(e));
            }
          }}
        >
          Submit Approval Request
        </Button>
      }
    >
      {approval.dialog}
      <Facts
        items={[
          ["Vendor", (i ?? p)!.name],
          ["Original reference", target],
          ["Original amount", money(i?.total ?? p!.amount)],
        ]}
      />
      {(credit
        ? (["reference", "date", "amount", "reason"] as const)
        : (["reason", "proposal", "notes"] as const)
      ).map((k) => (
        <Field
          key={k}
          title={
            {
              reference: "Supplier credit reference",
              date: "Credit date",
              amount: "Credit amount (₹)",
              reason: "Reason",
              proposal: "Proposed change",
              notes: "Supporting explanation",
            }[k]
          }
        >
          <input type={k === "date" ? "date" : "text"} {...register(k)} />
        </Field>
      ))}
      {credit && (
        <p>
          Projected payable after authorized posting ·{" "}
          {n <= balance ? money(balance - n) : "Amount exceeds balance"}
        </p>
      )}
      <BillField bill={bill} change={file} pending={read} />
      <small>
        Pending review has no effect on cash or outstanding balances.
      </small>
    </Frame>
  );
}
