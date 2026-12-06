import { useState } from "react";
import { Frame } from "@/features/payables/forms";
import { Field, message } from "@/features/fees/shared";
import { Button } from "@/components/ui/primitives";
import { downloadReport } from "@/features/ledger/exports";
import {
  balanceArchiveStart,
  hasBalanceAt,
  treasurySnapshot,
  type Movement,
} from "@/services/treasury-store";
import { position } from "@/services/treasury";
import { toast } from "sonner";
export function ExportStatement({
  rows,
  filtered,
  date,
  from = "",
  id,
  close,
}: {
  rows: Movement[];
  filtered: Movement[];
  date: string;
  from?: string;
  id?: string;
  close: () => void;
}) {
  const s = treasurySnapshot(),
    [scope, set] = useState(id || "Filtered transactions"),
    [format, fmt] = useState<"Excel" | "PDF">("Excel"),
    [start, setStart] = useState(
      from || (id ? balanceArchiveStart : "2026-04-01"),
    ),
    [end, setEnd] = useState(date),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  async function run() {
    try {
      wait(true);
      if (!start || !end || start > end || end > date)
        throw Error("Choose a valid statement period.");
      const a = s.accounts.find((x) => x.id === scope),
        p = a ? position(a, end, rows) : null;
      const data = (scope === "Filtered transactions" ? filtered : rows).filter(
          (m) => m.date >= start && m.date <= end,
        ),
        checks = s.checks.filter(
          (x) => x.at.slice(0, 10) >= start && x.at.slice(0, 10) <= end,
        );
      const sections = [];
      const context = [
        "Greenwood School",
        "Period " + start + " to " + end,
        "Amounts in INR",
        a ? a.name + " · " + a.type : scope,
      ];
      if (p && a) {
        if (!hasBalanceAt(start) || !hasBalanceAt(end))
          throw Error(
            "Account balance statements are available for 10–31 October 2026. Earlier imported movements can be exported without running balances.",
          );
        if (!a.configured || end < a.created)
          throw Error("Opening balance unavailable for this account.");
        context.push(
          "Brought forward INR " +
            (p.lines.filter((l) => l.m.date < start).at(-1)?.running ??
              p.initial) /
              100,
          "Closing expected INR " + p.running / 100,
        );
        sections.push({
          title: "Account statement",
          columns: [
            "Date",
            "Reference",
            "Description",
            "Inflow",
            "Outflow",
            "Transfer (+/−)",
            "Running INR",
          ],
          rows: p.lines
            .filter((l) => l.m.date >= start)
            .map(({ m, delta, running }) => [
              m.date,
              m.id,
              m.description,
              m.destination ? 0 : Math.max(0, delta) / 100,
              m.destination ? 0 : Math.max(0, -delta) / 100,
              m.destination ? delta / 100 : 0,
              running / 100,
            ]),
        });
      } else if (scope === "Reconciliation history") {
        sections.push({
          title: scope,
          columns: [
            "Account",
            "Cutoff",
            "Expected",
            "Observed",
            "Difference",
            "Source",
            "Explanation",
            "Reference",
          ],
          rows: checks.map((c) => [
            s.accounts.find((a) => a.id === c.account)!.name,
            c.at,
            c.expected / 100,
            c.actual / 100,
            (c.actual - c.expected) / 100,
            c.source,
            c.reason,
            c.reference,
          ]),
        });
      } else
        sections.push({
          title: "Account movements",
          columns: [
            "Date",
            "Reference",
            "Description",
            "Source account",
            "Destination",
            "Type",
            "Amount INR",
            "Settlement",
          ],
          rows: data.map((m) => [
            m.date,
            m.id,
            m.description,
            m.account,
            m.destination || "",
            m.type,
            m.amount / 100,
            m.status,
          ]),
        });
      await downloadReport(
        {
          file: "Greenwood-account-statement-" + end,
          context,
          sections,
          count: p ? 1 : sections[0].rows.length,
        },
        format,
      );
      toast.success("Statement downloaded.");
      close();
    } catch (e) {
      err(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Frame
      title="Export Account Statement"
      close={close}
      error={error}
      footer={
        <Button disabled={busy} variant="default" onClick={run}>
          Download {format}
        </Button>
      }
    >
      <Field title="Statement scope">
        <select
          aria-label="Statement scope"
          value={scope}
          onChange={(e) => {
            set(e.target.value);
            if (
              s.accounts.some((a) => a.id === e.target.value) &&
              start < balanceArchiveStart
            )
              setStart(balanceArchiveStart);
          }}
        >
          {[
            "Filtered transactions",
            "All account movements",
            "Reconciliation history",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
          {s.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </Field>
      <Field title="From">
        <input
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </Field>
      <Field title="Through">
        <input
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
      </Field>
      <Field title="Format">
        <select
          aria-label="Format"
          value={format}
          onChange={(e) => fmt(e.target.value as "PDF" | "Excel")}
        >
          <option>Excel</option>
          <option>PDF</option>
        </select>
      </Field>
    </Frame>
  );
}
