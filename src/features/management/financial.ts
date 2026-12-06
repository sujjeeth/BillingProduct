import { money } from "@/lib/finance";
import { breakdown, type Closed } from "@/features/closing/model";
import { queue, eligible, roles, schoolName } from "./store";
import { schoolConfig } from "@/config/settings";
const amount = (v: number | null) => (v === null ? "Unavailable" : money(v));
export function closingPreview(closed: Closed) {
  const s = closed.snapshot,
    subject = "Financial day closing — " + (s.branding?.school || schoolName()),
    summary = [
      "Financial date · " + s.date,
      "Finalized · " + closed.at,
      "Opening balance · " + amount(s.opening),
      "Student fee collections · " +
        money(
          s.movements
            .filter(
              (m) => m.status === "Settled" && m.source === "Fee Collection",
            )
            .reduce((n, m) => n + m.amount, 0),
        ),
      ...breakdown(s, "External Inflow")
        .filter(([k]) => k !== "Fee Collection")
        .map(([k, v]) => k + " · " + money(v)),
      ...["Salary Payment", "Operating Expense", "Vendor Payment"].map(
        (k) =>
          k +
          " · " +
          money(
            s.movements
              .filter((m) => m.status === "Settled" && m.source === k)
              .reduce((n, m) => n + m.amount, 0),
          ),
      ),
      ...breakdown(s, "External Outflow")
        .filter(
          ([k]) =>
            !["Salary Payment", "Operating Expense", "Vendor Payment"].includes(
              k,
            ),
        )
        .map(([k, v]) => k + " · " + money(v)),
      "Total received · " + money(s.received),
      "Total paid · " + money(s.paid),
      "Net movement · " + money(s.received - s.paid + s.adjustment),
      ...s.accounts.map(
        (a) =>
          a.name +
          " · " +
          amount(a.expected) +
          " · Reconciliation difference " +
          amount(
            a.observation
              ? a.observation.actual - a.observation.expected
              : null,
          ),
      ),
      "Total closing balance · " + amount(s.expected),
      "Approved exceptions · " + (closed.remarks || "None recorded"),
      "Accountant · Arun S",
      "Authorized by · " + closed.by,
      "Approval · " + closed.approval,
      "Closing reference · " + closed.id,
    ].join("\n");
  return {
    subject,
    summary,
    compact: s.date + " · Closed · " + amount(s.expected) + " · " + closed.id,
  };
}
export function closingNotice(closed: Closed) {
  const { subject, summary, compact } = closingPreview(closed);
  const s = closed.snapshot;
  for (const role of roles) {
    const report = eligible("Daily financial report", role, "Email"),
      confirm =
        schoolConfig().notifications.closing &&
        eligible("Financial day closing", role, "Email");
    if (report || confirm)
      queue(
        confirm ? "Financial day closing" : "Daily financial report",
        closed.id,
        subject,
        summary +
          (report ? "\nDaily financial slip available in the workspace." : ""),
        {
          roles: [role],
          channels: ["Email"],
          report: report ? closed.id : undefined,
          attachment: report
            ? { type: "daily", snapshot: s, closed }
            : undefined,
        },
      );
    if (schoolConfig().notifications.closing)
      queue("Financial day closing", closed.id, subject, compact, {
        roles: [role],
        channels: ["WhatsApp"],
      });
  }
}
export type OpeningLine = {
  id: string;
  name: string;
  kind: "cash" | "bank";
  expected: number;
  observed: number;
};
export function openingPreview(
  ref: string,
  date: string,
  at: string,
  lines: OpeningLine[],
  reason: string,
) {
  const cash = lines
      .filter((a) => a.kind === "cash")
      .reduce((n, a) => n + a.observed, 0),
    total = lines.reduce((n, a) => n + a.observed, 0),
    subject = "Financial day opening — " + schoolName();
  const summary = [
    date + " · Approved & Open",
    at,
    "Physical cash · " + money(cash),
    "Bank balances · " + money(total - cash),
    "Combined opening balance · " + money(total),
    ...lines.map(
      (a) => a.name + " · difference " + money(a.observed - a.expected),
    ),
    "Accountant · Arun S",
    "Authorized by registered correspondent",
    reason,
    ref,
  ].join("\n");
  return {
    subject,
    summary,
    compact: date + " · Approved & Open · " + money(total) + " · " + ref,
  };
}
export function openingNotice(
  ref: string,
  date: string,
  at: string,
  lines: OpeningLine[],
  reason: string,
) {
  if (!schoolConfig().notifications.opening) return;
  const { subject, summary, compact } = openingPreview(
    ref,
    date,
    at,
    lines,
    reason,
  );
  queue("Financial day opening", ref, subject, summary, {
    channels: ["Email"],
  });
  queue("Financial day opening", ref, subject, compact, {
    channels: ["WhatsApp"],
  });
}
