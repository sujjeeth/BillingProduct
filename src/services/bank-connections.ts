import { schoolConfig } from "@/config/settings";
import { history, position } from "./treasury";
import { treasurySnapshot, day } from "./treasury-store";
import { ApiError } from "@/lib/api";
import { requireFixture, requireInput } from "./school-operations";
import { appendStaffAudit } from "./audit-store";
import { money } from "@/lib/finance";
import type { Preview } from "@/features/operations/model";
export const connectionStates = [
  "Not connected",
  "Connection pending",
  "Connected",
  "Synchronizing",
  "Synchronization completed",
  "Synchronization failed",
  "Stale data",
  "Consent expired",
  "Access revoked",
  "Disconnected",
  "Service unavailable",
] as const;
export type ConnectionState = (typeof connectionStates)[number];
export type MatchState =
  "Matched" | "Unmatched" | "Requires review" | "Ignored";
export interface ImportedLine {
  id: string;
  account: string;
  date: string;
  valueDate: string;
  description: string;
  ref: string;
  debit: number;
  credit: number;
  status: MatchState;
  reason: string;
  matched?: string;
  version: number;
}
const observations = new Map<string, string>();
const state = new Map<string, ConnectionState>(),
  edits = new Map<string, ImportedLine>();
const knownBanks = () =>
  treasurySnapshot().accounts.filter((a) => a.kind === "bank" && a.active);
export function connections(scenario?: ConnectionState) {
  requireFixture();
  const rows = history();
  return knownBanks().map((a, i) => {
    const status =
      scenario || state.get(a.id) || (i === 0 ? "Connected" : "Not connected");
    const hasData =
      i === 0 ||
      [
        "Connected",
        "Synchronization completed",
        "Stale data",
        "Synchronization failed",
        "Consent expired",
        "Access revoked",
      ].includes(status);
    const observed = hasData
      ? scenario === "Stale data"
        ? "2026-10-29"
        : observations.get(a.id) || "2026-10-31"
      : null;
    const ledger = position(a, day, rows).running,
      reported = hasData ? 1052360000 : null;
    return {
      id: a.id,
      name: a.name,
      number: i === 0 ? "•••• 4126" : "•••• 6804",
      type: a.type,
      holder: a.holder,
      status,
      consent: [
        "Connected",
        "Synchronization failed",
        "Synchronization completed",
        "Synchronizing",
        "Stale data",
      ].includes(status)
        ? "Granted"
        : status === "Consent expired"
          ? "Expired"
          : status === "Access revoked"
            ? "Revoked"
            : "Unavailable",
      expires: hasData ? "2027-01-31" : null,
      observed,
      at: observed ? observed + " 16:00 IST" : null,
      reported,
      ledger,
      date: day,
      difference:
        reported !== null && observed === day ? reported - ledger : null,
      unmatched: statementLines().filter(
        (t) => t.account === a.id && t.status === "Unmatched",
      ).length,
    };
  });
}
export function providers() {
  requireFixture();
  return ["Development read-only provider"];
}
export function prepareConnection(
  account: string,
  provider: string,
  consent: boolean,
) {
  requireFixture();
  requireInput(
    knownBanks().some((b) => b.id === account) &&
      providers().includes(provider) &&
      consent,
    "Select a school account, provider and consent.",
  );
  state.set(account, "Connection pending");
  return "Integration unavailable. A verified provider authorization session is required.";
}
export function synchronize(
  account: string,
  outcome: "completed" | "failed" | "processing",
) {
  const bank = connections().find((b) => b.id === account);
  requireInput(
    bank?.consent === "Granted",
    "A current read-only consent is required.",
  );
  if (bank.observed) observations.set(account, bank.observed);
  state.set(
    account,
    outcome === "failed"
      ? "Synchronization failed"
      : outcome === "processing"
        ? "Synchronizing"
        : "Synchronization completed",
  );
  return connections().find((b) => b.id === account)!;
}
export function statementLines(): ImportedLine[] {
  requireFixture();
  const bank = knownBanks()[0];
  if (!bank) return [];
  const ledger = history()
    .filter(
      (m) =>
        m.included &&
        m.account === bank.id &&
        m.status === "Settled" &&
        m.date <= day &&
        m.href.startsWith("/"),
    )
    .slice(-15);
  const lines: ImportedLine[] = ledger.map((m, i) => ({
    id: "STMT-" + String(i + 1).padStart(3, "0"),
    account: bank.id,
    date: m.date,
    valueDate: m.date,
    description: m.description,
    ref: m.reference || m.id,
    debit: m.type === "External Outflow" ? m.amount : 0,
    credit: m.type === "External Inflow" ? m.amount : 0,
    status:
      i % 4 === 0
        ? "Unmatched"
        : i % 4 === 1
          ? "Matched"
          : i % 4 === 2
            ? "Requires review"
            : "Ignored",
    reason:
      i % 4 === 3
        ? "Duplicate statement line"
        : i % 4 === 2
          ? "Reference requires verification"
          : "",
    matched: i % 4 === 1 ? m.id : undefined,
    version: 1,
  }));
  lines.unshift({
    id: "STMT-OPEN",
    account: bank.id,
    date: day,
    valueDate: day,
    description: "Unidentified school deposit",
    ref: "BANK-DEMO-001",
    debit: 0,
    credit: 1000000,
    status: "Unmatched",
    reason: "",
    version: 1,
  });
  return lines.map((l) => edits.get(l.id) || l);
}
export function candidates(line: ImportedLine) {
  requireFixture();
  return history()
    .filter(
      (m) =>
        m.account === line.account &&
        m.status === "Settled" &&
        m.href.startsWith("/") &&
        !m.href.startsWith("//") &&
        (line.credit
          ? m.type === "External Inflow"
          : m.type === "External Outflow"),
    )
    .slice(-4)
    .map((m) => ({
      id: m.id,
      ref: m.reference || m.id,
      label: m.source + " · " + money(m.amount),
      reason: "Sample candidate from the same account",
      href: m.href,
    }));
}
export function reconcile(
  id: string,
  version: number,
  action: "Confirm match" | "Request unmatch" | "Mark for review" | "Ignore",
  candidate: string,
  notes: string,
) {
  requireFixture();
  const line = statementLines().find((l) => l.id === id);
  if (!line || line.version !== version)
    throw new ApiError(409, "Statement line changed. Reload the register.");
  requireInput(
    action === "Confirm match"
      ? line.status !== "Matched" &&
          candidates(line).some((c) => c.id === candidate)
      : notes.trim(),
    "Choose a candidate or provide a review reason.",
  );
  requireInput(
    action !== "Request unmatch" || line.status === "Matched",
    "Only matched transactions can be unlinked.",
  );
  requireInput(
    !line.matched || action === "Request unmatch",
    "An existing association requires independent unmatch review.",
  );
  edits.set(id, {
    ...line,
    version: version + 1,
    matched: action === "Confirm match" ? candidate : line.matched,
    status:
      action === "Confirm match"
        ? "Matched"
        : action === "Ignore"
          ? "Ignored"
          : "Requires review",
    reason: notes,
  });
  appendStaffAudit({
    module: "cash-bank",
    entity: "Bank statement line",
    type: "TREASURY_ACTIVITY",
    category: "Configuration",
    ref: id,
    title: "Development reconciliation · " + action,
    reason: notes,
  });
}
export function disconnectionPreview(account: string): Preview {
  const b = connections().find((x) => x.id === account);
  requireInput(b, "Bank unavailable.");
  return {
    workflow: {
      kind: "Bank disconnection",
      target: b.id,
      year: schoolConfig().academic.find((y) => y.status === "Active")!.id,
      reason: "Disconnect read-only feed",
      evidence: "",
      subjectIds: [],
      payload: JSON.stringify([account, b.status]),
      facts: [
        ["Bank", b.name],
        ["Current status", b.status],
        [
          "Effect",
          "Future synchronization stops after provider revocation. Historical observations follow retention policy. Ledger entries and school funds are preserved.",
        ],
      ],
    },
    warnings: [],
    blockers: [],
    version: b.status,
  };
}
