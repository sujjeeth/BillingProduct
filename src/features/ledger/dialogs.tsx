"use client";
import { FixtureNote } from "@/features/operations/shared";
import { useApprovalReview } from "@/features/management/request-dialog";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { Download, ShieldCheck } from "lucide-react";
import { Button, Modal, Select } from "@/components/ui/primitives";
import { Field, Totals } from "@/features/fees/shared";
import { Facts } from "@/components/ui/facts";
import {
  balance,
  displayDate,
  money,
  type Student,
  type Payment,
} from "@/lib/finance";
import {
  financialVersion,
  parseAmount,
  receiptFor,
} from "@/features/collections/model";
import {
  approvalsKey,
  ledgerDetailKey,
  listApprovals,
  reasons,
  refundMethods,
  refundReasons,
  requestCorrection,
  reopeningPreview,
  type CorrectionKind,
  type RegisterQuery,
  type RequestInput,
} from "@/services/ledger";
import { eligible } from "./model";
import {
  downloadReport,
  filterDescriptions,
  report,
  type Scope,
} from "./exports";

export function CorrectionDialog({
  type,
  s,
  p,
  close,
  done,
}: {
  type: CorrectionKind;
  s: Student;
  p: Payment;
  close: () => void;
  done: () => void;
}) {
  const [extent, setExtent] = useState("Partial refund");
  const approval = useApprovalReview(close);
  const refund = type === "Refund",
    r = receiptFor(s, p),
    limit = eligible(p);
  const [key] = useState(() => crypto.randomUUID()),
    [version] = useState(() => financialVersion(s)),
    [error, setError] = useState("");
  const client = useQueryClient();
  const {
    register,
    setValue,
    handleSubmit,
    control,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: {
      amount: String(limit.remaining / 100),
      reason: "",
      method: "Bank transfer",
      policy: "Reopen balance",
      notes: "",
      evidence: "",
      account: r.account,
    },
  });
  const [policy, reason, inputAmount] = useWatch({
    control,
    name: ["policy", "reason", "amount"],
  });
  const amount = refund ? parseAmount(inputAmount) : p.amount;
  const explain = reason === "Other" || (refund && policy !== "Reopen balance");
  return (
    <Modal
      kind="ledger-confirm"
      title={refund ? "Request Fee Refund" : "Request Payment Reversal"}
      onClose={() => {
        if (!isSubmitting) close();
      }}
    >
      {approval.dialog}
      <form
        onSubmit={handleSubmit(async (v) => {
          setError("");
          if (
            !Number.isSafeInteger(amount) ||
            amount <= 0 ||
            amount > limit.remaining
          ) {
            setError(
              "Enter a positive amount within the eligible refundable balance.",
            );
            return;
          }
          try {
            if (
              !(await approval.review({
                kind: type,
                record: p.ref,
                original: money(p.amount),
                proposed: money(amount) + " · " + v.policy,
                reason: v.reason,
                explanation: v.notes,
                evidence: v.evidence,
              }))
            )
              return;
            await requestCorrection(s.year, {
              type,
              studentId: s.id,
              ref: p.ref,
              version,
              key,
              amount,
              reason: v.reason,
              method: refund ? v.method : "",
              notes: v.notes,
              account: v.account,
              evidence: v.evidence,
              policy: v.policy as RequestInput["policy"],
            });
            client.setQueryData(approvalsKey(s.year), listApprovals(s.year));
            await client.invalidateQueries({
              queryKey: ledgerDetailKey(s.year, s.id),
            });
            toast.success(
              (refund ? "Refund" : "Reversal") + " approval request submitted.",
            );
            done();
          } catch (e) {
            if (e instanceof ApiError && e.status === 409) {
              await Promise.all([
                client.invalidateQueries({
                  queryKey: ledgerDetailKey(s.year, s.id),
                }),
                client.invalidateQueries({ queryKey: approvalsKey(s.year) }),
              ]);
            }
            setError(
              e instanceof Error ? e.message : "Request failed. Please retry.",
            );
          }
        })}
      >
        <div className="dialog-body">
          <FixtureNote />
          <Facts
            items={[
              ["Student", s.name + " · " + s.admission],
              ["Receipt", p.ref],
              ["Financial date", displayDate(p.date)],
              ["Original payment", money(p.amount)],
              ["Original status", r.status],
              ["Payment method", r.method],
              ["Receiving account", r.account],
            ]}
          />
          {refund && (
            <Totals
              items={[
                ["Previously refunded", money(limit.refunded)],
                ["Eligible refundable amount", money(limit.remaining)],
              ]}
            />
          )}
          <div className="ledger-fields">
            {refund && (
              <>
                <Field title="Refund scope">
                  <select
                    value={extent}
                    onChange={(e) => {
                      setExtent(e.target.value);
                      if (e.target.value === "Full refund")
                        setValue("amount", String(limit.remaining / 100));
                    }}
                  >
                    <option>Partial refund</option>
                    <option>Full refund</option>
                  </select>
                </Field>
                <Field title="Refund amount (₹)">
                  <input
                    required
                    readOnly={extent === "Full refund"}
                    inputMode="decimal"
                    {...register("amount")}
                  />
                </Field>
                <Field title="Proposed refund method">
                  <select {...register("method")}>
                    {refundMethods.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <Field title="Supporting evidence reference">
              <input maxLength={180} {...register("evidence")} />
            </Field>
            {refund && (
              <Field title="Original settlement account">
                <select {...register("account")}>
                  <option>{r.account}</option>
                </select>
              </Field>
            )}
            <Field title={refund ? "Reason for refund" : "Reason for reversal"}>
              <select required {...register("reason")}>
                <option value="">Select reason</option>
                {(refund ? refundReasons : reasons).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            {refund && (
              <Field title="Obligation treatment">
                <select {...register("policy")}>
                  <option>Reopen balance</option>
                  <option>Review cancellation or concession</option>
                </select>
              </Field>
            )}
          </div>
          <Field
            title={explain ? "Explanation (required)" : "Supporting notes"}
          >
            <textarea
              rows={2}
              required={explain}
              minLength={explain ? 8 : undefined}
              maxLength={500}
              {...register("notes")}
            />
          </Field>
          <Totals
            items={[
              ["Current outstanding", money(balance(s))],
              [
                refund ? "Proposed refund" : "Proposed reversal",
                Number.isFinite(amount) ? money(amount) : "—",
              ],
              [
                "Expected outstanding after execution",
                policy === "Reopen balance" &&
                Number.isFinite(amount) &&
                amount > 0 &&
                amount <= limit.remaining
                  ? reopeningPreview(s, p, amount) === null
                    ? "Awaiting eligible amount"
                    : money(reopeningPreview(s, p, amount)!)
                  : "Subject to approved fee treatment",
              ],
            ]}
          />
          <Facts
            items={[
              [
                "Student credit",
                policy === "Reopen balance"
                  ? "No new credit requested"
                  : "Subject to independent review",
              ],
              [
                "Cash or bank",
                refund
                  ? "Requires confirmed external refund"
                  : "Original settlement correction only",
              ],
              [
                "Reports and receipt",
                "Original receipt retained. Reports reflect confirmed application.",
              ],
            ]}
          />
          <p className="ledger-note">
            <ShieldCheck size={18} />
            {refund
              ? "Submission requests approval. The authorized refund and any fee change must be recorded separately."
              : "Submission leaves the original payment in effect. An authorized reversal corrects the accounts and does not return money."}
          </p>
          {error && (
            <p role="alert" className="ledger-error">
              {error}
            </p>
          )}
        </div>
        <div className="form-footer">
          <Button disabled={isSubmitting} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant="default" disabled={isSubmitting}>
            {isSubmitting ? "Submitting…" : "Request Approval"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function ExportDialog({
  q,
  ids,
  s,
  close,
}: {
  q: RegisterQuery;
  ids: string[];
  s?: Student;
  close: () => void;
}) {
  const [scope, setScope] = useState<Scope>(s ? "individual" : "filtered"),
    [format, setFormat] = useState<"Excel" | "PDF">(s ? "PDF" : "Excel"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  let data: ReturnType<typeof report> | undefined;
  try {
    data = report(q, scope, ids, s);
  } catch {
    /* unavailable record is shown below */
  }
  return (
    <Modal
      title={s ? "Export Student Statement" : "Export Ledger"}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="dialog-body">
        <Field title="Export scope">
          <Select
            label="Export scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            <option value="filtered">Current filtered records</option>
            <option disabled={!ids.length} value="selected">
              Selected students ({ids.length})
            </option>
            {s && (
              <option value="individual">Individual student statement</option>
            )}
            <option value="all">All records for the academic year</option>
          </Select>
        </Field>
        <Field title="File format">
          <Select
            label="File format"
            value={format}
            onChange={(e) => setFormat(e.target.value as "Excel" | "PDF")}
          >
            <option>Excel</option>
            <option>PDF</option>
          </Select>
        </Field>
        <Facts
          items={[
            ["Academic year", q.year],
            ["Records included", data ? String(data.count) : "Unavailable"],
            ...(scope === "individual" && s
              ? [["Student", s.name] as [string, string]]
              : []),
            [
              "Filters",
              scope === "filtered"
                ? filterDescriptions(q).join(" / ") || "All records"
                : "Full scope",
            ],
          ]}
        />
        {(error || !data) && (
          <p className="ledger-error" role="alert">
            {error || "Unable to load records for export."}
          </p>
        )}
      </div>
      <div className="form-footer">
        <Button disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={!data?.count || busy}
          onClick={async () => {
            if (!data) return;
            setBusy(true);
            setError("");
            try {
              await downloadReport(data, format);
              toast.success(
                scope === "individual"
                  ? "Student statement is ready."
                  : "Ledger exported successfully.",
              );
              close();
            } catch {
              setError("Unable to export records. Please retry.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download size={15} />
          {busy ? "Preparing file…" : "Download " + format}
        </Button>
      </div>
    </Modal>
  );
}
