"use client";
import { useApprovalReview } from "@/features/management/request-dialog";
import { schoolConfig } from "@/config/settings";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/primitives";
import { Frame } from "@/features/payables/forms";
import { Field, message } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import { BillField } from "@/features/expenses/documents";
import type { Bill } from "@/features/expenses/model";
import { money } from "@/lib/finance";
import { paise } from "@/features/employees/model";
import {
  treasurySnapshot,
  day,
  type Account,
  type Movement,
} from "@/services/treasury-store";
import {
  transferMethod,
  approval,
  saveAccount,
  changeActive,
  preview,
  post,
  history,
  position,
  validDate,
  type FormDataMap,
} from "@/services/treasury";
export type View = { kind: string; id?: string; tab?: string };
export type Open = (kind: string, id?: string, tab?: string) => void;
export function TreasuryForm({
  view,
  close,
  open,
  date,
}: {
  view: View;
  close: () => void;
  open: Open;
  date: string;
}) {
  const s = treasurySnapshot(),
    k = view.kind,
    a = s.accounts.find((x) => x.id === view.id),
    active = s.accounts.filter((x) => x.active && x.configured),
    transfer = k === "transfer",
    income = k === "income",
    edit = k === "edit",
    setup = k === "opening",
    toggle = k === "active",
    daily = k === "day",
    correction = k === "correction",
    cash = k === "newCash";
  const previous =
    s.days[day]?.state === "Closed" ? s.days[day].versions.at(-1) : undefined;
  const { register, getValues, watch, resetField } = useForm<FormDataMap>({
    defaultValues: {
      date,
      time: "09:00",
      account: (correction ? view.tab : undefined) || a?.id || active[0]?.id,
      destination: active[1]?.id,
      status: "Settled",
      method: transfer ? "Cash deposit" : "Cash",
      category:
        schoolConfig().lists["Other income"].find((x) => x.active)?.name || "",
      kind: a?.kind || (cash ? "cash" : "bank"),
      name: a?.name,
      description: a?.description,
      holder: a?.holder,
      branch: a?.branch,
      bank: a?.bank,
      last4: a?.type.match(/\d{4}$/)?.[0],
      internal: a?.type,
      accountType: a?.type.split(" · ")[0] || "Current account",
    },
  });
  const [error, setError] = useState(""),
    [bill, setBill] = useState<Bill>(),
    [busy, setBusy] = useState(false),
    [review, setReview] = useState<ReturnType<typeof preview>>(),
    [success, setSuccess] = useState<Movement>(),
    [dayReview, setDayReview] = useState("");
  const input = (key: string, title: string, type = "text") => (
    <Field title={title}>
      <input type={type} {...register(key)} />
    </Field>
  );
  const select = (key: string, title: string, options: string[]) => (
    <Field title={title}>
      <select aria-label={title} {...register(key)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </Field>
  );
  const acct = (key: string, title: string, list: Account[] = active) => (
    <Field title={title}>
      <select aria-label={title} {...register(key)}>
        {list.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const doc = <BillField bill={bill} change={setBill} pending={setBusy} />;
  const rows = history();
  const title = success
    ? success.status === "Settled"
      ? "Recorded successfully"
      : "Transfer recorded — awaiting settlement"
    : review
      ? transfer
        ? "Review internal transfer"
        : "Review other income"
      : transfer
        ? "Record Transfer"
        : income
          ? "Record Other Income"
          : toggle
            ? a?.active
              ? "Request Account Deactivation"
              : "Reactivate Account"
            : setup
              ? "Initial Opening Balance"
              : daily
                ? "Open Financial Day"
                : correction
                  ? "Request Financial Correction"
                  : edit
                    ? "Edit Account"
                    : cash
                      ? "Add Cash Account"
                      : "Add Bank Account";
  const confirmation = useApprovalReview(close);
  async function submit() {
    try {
      setError("");
      const f = getValues();
      if (transfer || income) {
        if (!review) {
          setReview(preview(f, transfer));
          return;
        }
        const m = post(f, transfer, review.version, bill);
        setSuccess(m);
        toast.success(
          transfer ? "Internal transfer recorded." : "Other income recorded.",
        );
        return;
      }
      if ((toggle && a?.active) || setup || correction) {
        const record = a?.id || view.id || f.account;
        const original = a
          ? a.name + " · " + money(position(a, day, rows).running)
          : rows.find((x) => x.id === record)?.description || record;
        const proposed = setup
          ? money(paise(f.amount)) + " at " + f.cutoff
          : toggle
            ? "Deactivate account"
            : f.proposal;
        if (
          !(await confirmation.review({
            kind: title,
            record,
            original,
            proposed,
            reason: f.reason,
            explanation: f.explanation,
            evidence: f.reference || bill?.name,
          }))
        )
          return;
      }
      if (toggle && a) changeActive(a, f.reason || "", true);
      else if (setup && a) {
        if (!validDate(f.cutoff) || f.cutoff > date)
          throw Error(
            "Enter a valid migration cutoff on or before the financial date.",
          );
        approval({
          kind: "Initial opening balance",
          account: a.id,
          target: a.id,
          date,
          proposal: money(paise(f.amount)) + " at " + f.cutoff,
          reason: f.reason || "",
          reference: f.reference || "",
          bill,
        });
      } else if (daily) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.time || ""))
          throw Error("Enter the observation time.");
        const detail = active
          .map((x) => {
            const p = position(x, day, rows).running,
              n = paise(f[x.id] || "");
            if (n !== p && !f.reason?.trim())
              throw Error("Explain opening differences.");
            return (
              x.name +
              " · expected " +
              money(p) +
              " · observed " +
              money(n) +
              " · difference " +
              money(n - p)
            );
          })
          .join("\n");
        if (!dayReview) {
          setDayReview(detail);
          return;
        }
        if (detail !== dayReview)
          throw Error("Balances have changed. Review again.");
        approval({
          date,
          kind: "Daily opening",
          opening: active.map((x) => ({
            id: x.id,
            name: x.name,
            kind: x.kind,
            expected: position(x, day, rows).running,
            observed: paise(f[x.id] || ""),
          })),
          account: "All",
          target: date,
          reason: f.reason || "Opening observations submitted",
          proposal: detail,
          reference:
            date +
            " " +
            f.time +
            (previous ? " · Previous close " + previous.id : ""),
        });
      } else if (correction) {
        approval({
          date,
          kind: "Financial correction",
          account: f.account,
          target: view.id || "",
          reason: f.reason || "",
          proposal:
            (f.proposal || "").trim() && f.explanation?.trim()
              ? f.proposal + " · " + f.explanation
              : "",
          reference: f.reference || "",
          bill,
        });
      } else saveAccount(f, edit ? a?.id : undefined);
      toast.success(
        toggle
          ? a?.active
            ? "Deactivation requested."
            : "Account reactivated."
          : setup || correction || daily
            ? "Approval request submitted."
            : "Account details saved.",
      );
      close();
    } catch (e) {
      setError(message(e));
      setReview(undefined);
      setDayReview("");
    }
  }
  return (
    <>
      {confirmation.dialog}
      <Frame
        title={title}
        close={close}
        drawer
        error={error}
        footer={
          success ? (
            <>
              <Button onClick={() => open("movement", success.id)}>
                View {transfer ? "Transfer" : "Movement"}
              </Button>
              {transfer && (
                <Button
                  onClick={() => {
                    for (const key of ["amount", "notes", "reference"])
                      resetField(key);
                    setBill(undefined);
                    setSuccess(undefined);
                    setReview(undefined);
                  }}
                >
                  Record Another Transfer
                </Button>
              )}
            </>
          ) : (
            <Button variant="default" disabled={busy} onClick={submit}>
              {review
                ? transfer
                  ? watch("status") === "Settled"
                    ? "Confirm & Record Transfer"
                    : "Record Pending Transfer"
                  : "Confirm Income"
                : transfer || income || (daily && !dayReview)
                  ? "Review"
                  : setup || correction || daily
                    ? "Submit Approval Request"
                    : toggle
                      ? a?.active
                        ? "Request deactivation"
                        : "Confirm reactivation"
                      : "Save Account"}
            </Button>
          )
        }
      >
        {success || review ? (
          <>
            {success && (
              <p className="cb-success">
                ✓ Recorded in the demonstration cashbook
              </p>
            )}
            <Facts
              items={[
                ["Source", review!.a.name],
                ...(transfer
                  ? [["Destination", review!.b!.name] as [string, string]]
                  : []),
                ["Amount", money(review!.amount)],
                ["Financial date", date],
                ["Reference", getValues("reference")],
                ["Settlement", transfer ? getValues("status") : "Settled"],
                [
                  "Source balance after recording",
                  money(
                    review!.source +
                      (transfer
                        ? getValues("status") === "Settled"
                          ? -review!.amount
                          : 0
                        : review!.amount),
                  ),
                ],
                ...(transfer
                  ? [
                      [
                        "Destination balance after recording",
                        money(
                          review!.destination! +
                            (getValues("status") === "Settled"
                              ? review!.amount
                              : 0),
                        ),
                      ] as [string, string],
                    ]
                  : []),
              ]}
            />
            {success ? (
              <p>{success.id}</p>
            ) : (
              <>
                <p>
                  {transfer
                    ? "Demo authorization · Record a transfer already performed outside the school workspace. Pending settlement leaves both account balances unchanged."
                    : "Demo authorization · Confirm receipt of this non-fee income before recording."}
                </p>
                <Button onClick={() => setReview(undefined)}>
                  Edit details
                </Button>
              </>
            )}
          </>
        ) : transfer || income ? (
          <>
            {acct("account", transfer ? "Source account" : "Receiving account")}
            {transfer ? (
              acct("destination", "Destination account")
            ) : (
              <>
                {select(
                  "category",
                  "Income category",
                  schoolConfig()
                    .lists["Other income"].filter((x) => x.active)
                    .map((x) => x.name),
                )}
                {input("payer", "Source or payer")}
                {input("description", "Income description")}
              </>
            )}
            <div className="exp-fields">
              {input("amount", "Amount (₹)")}
              {input("date", "Financial date", "date")}
            </div>
            {transfer ? (
              <Field title="Transfer method">
                <input
                  readOnly
                  value={transferMethod(
                    active.find((a) => a.id === watch("account"))?.kind,
                    active.find((a) => a.id === watch("destination"))?.kind,
                  )}
                />
              </Field>
            ) : (
              select("method", "Payment method", [
                "Cash",
                "Bank transfer",
                "UPI",
                "Cheque cleared",
              ])
            )}
            {transfer &&
              select("status", "Settlement", [
                "Settled",
                "Awaiting settlement",
              ])}
            {input("reference", "Transaction or deposit slip reference")}
            {doc}
            {input("notes", "Notes (optional)")}
          </>
        ) : toggle && a ? (
          <>
            <Facts
              items={[
                ["Account", a.name],
                [
                  "Expected balance",
                  a.configured
                    ? money(position(a, day, rows).running)
                    : "Opening unavailable",
                ],
                [
                  "Pending movements",
                  String(
                    rows.filter(
                      (m) =>
                        (m.account === a.id || m.destination === a.id) &&
                        m.status !== "Settled",
                    ).length,
                  ),
                ],
                [
                  "Latest verification",
                  s.checks.filter((x) => x.account === a.id).at(-1)?.reason ||
                    "No reported discrepancy",
                ],
              ]}
            />
            {input("reason", "Reason for status change")}
          </>
        ) : daily ? (
          <>
            {dayReview ? (
              <>
                <pre className="cb-review">{dayReview}</pre>
                <Button onClick={() => setDayReview("")}>
                  Edit observations
                </Button>
              </>
            ) : (
              <>
                <p>
                  {previous
                    ? "Previous approved closing · " + previous.id
                    : "Previous approved closing is unavailable while the financial day remains open."}{" "}
                  The expected amounts use the latest recorded balances.
                  Submission creates a request for correspondent review.
                </p>
                {active.map((x) => (
                  <Field
                    key={x.id}
                    title={
                      x.name +
                      " · expected " +
                      money(position(x, day, rows).running)
                    }
                  >
                    <input
                      {...register(x.id)}
                      placeholder="Observed opening (₹)"
                    />
                  </Field>
                ))}
                <Field title="Observation time (IST)">
                  <input
                    type="time"
                    {...register("time")}
                    defaultValue="09:00"
                  />
                </Field>
                {input("reason", "Explanation for differences")}
              </>
            )}
          </>
        ) : setup && a ? (
          <>
            <strong>{a.name}</strong>
            {input("cutoff", "Migration cutoff", "date")}
            {input("amount", "Opening amount (₹)")}
            {input("reason", "Explanation")}
            {input("reference", "Supporting reference")}
            {doc}
          </>
        ) : correction ? (
          <>
            <p>Original record · {view.id}</p>
            {acct(
              "account",
              "Affected account",
              s.accounts.filter((x) => !view.tab || x.id === view.tab),
            )}
            {input("reason", "Reason")}
            {input("proposal", "Proposed change")}
            {input("explanation", "Supporting explanation")}
            {input("reference", "Evidence reference")}
            {doc}
            <p>Balances retain their posted values pending authorization.</p>
          </>
        ) : (
          <>
            {input("name", "Account display name")}
            {watch("kind") === "bank" ? (
              <>
                {input("bank", "Bank name")}
                {input("holder", "Account holder")}
                {select("accountType", "Account type", [
                  "Current account",
                  "Savings account",
                ])}
                {input("last4", "Account number · last four digits")}
                {input("branch", "Branch (optional)")}
              </>
            ) : (
              input("internal", "Internal reference")
            )}
            {input("description", "Description")}
            <p>New accounts require a separate approved opening balance.</p>
          </>
        )}
      </Frame>
    </>
  );
}
