import { expiry as accountantSessionExpiry } from "@/features/auth/service";
import { sourceRequest } from "./financial-requests";
import { access, actorId, permitted } from "@/services/staff-access";
import {
  allDates,
  getDay,
  expireDue,
  simulateDecision,
  snapshot as financialSnapshot,
} from "@/services/daily-closing";
import { treasurySnapshot, commit, day } from "@/services/treasury-store";
import { history, position } from "@/services/treasury";
import { initialDay } from "@/features/closing/model";
import { openingNotice } from "./financial";
import { audit, queue, snapshot } from "./store";
import { money } from "@/lib/finance";
import { getStructure, saveStructure, revisionDetails } from "@/services/fees";
import { startChallenge, verifyChallenge } from "./verification";
type Decision = "Approve" | "Reject";
interface Review {
  id: string;
  kind: string;
  record: string;
  by: string;
  original: string;
  proposal: string;
  reason: string;
  date: string;
  created: string;
  expires: number;
  status: string;
  application: string;
  source: "closing" | "access" | "opening" | "financial";
  version: string;
  at?: string;
}
const recorded = new Map<string, Review>();
function independent(ref: string) {
  return (
    process.env.NODE_ENV === "development" &&
    actorId === "GW-U002" &&
    accountantSessionExpiry() <= Date.now() &&
    permitted("access.authorize") &&
    !!ref &&
    process.env.NEXT_PUBLIC_MANAGEMENT_REVIEW_REF === ref
  );
}
let seeded = false;
function seedIsolatedPreview(ref: string) {
  if (
    !seeded &&
    independent(ref) &&
    ref === "AC-00001" &&
    !access.snapshot().requests.length &&
    process.env.NEXT_PUBLIC_MANAGEMENT_REVIEW_FIXTURE === "fee-revision"
  ) {
    seeded = true;
    const parent = getStructure("2026-VIII");
    const draft = saveStructure(
      {
        ...parent,
        reason: "Review the fee schedule for new admissions.",
        name: "Revised VIII fees",
      },
      false,
      undefined,
      parent.id,
    );
    access.command("GW-U001", { action: "feeRevision", target: draft.id });
  }
  if (
    !seeded &&
    independent(ref) &&
    process.env.NEXT_PUBLIC_MANAGEMENT_REVIEW_FIXTURE === "principal-change" &&
    ref === "AC-00001" &&
    !access.snapshot().requests.length
  ) {
    seeded = true;
    access.command("GW-U001", {
      action: "destination",
      recipient: "Principal",
      field: "email",
      value: "demo.principal@school.example",
      reason:
        "Independent development fixture for a report destination change.",
    });
  }
}
function revisionFingerprint(id: string) {
  try {
    return revisionDetails(id).fingerprint;
  } catch {
    return "unavailable";
  }
}
export function readReview(ref: string): Review | null {
  if (!independent(ref)) return null;
  seedIsolatedPreview(ref);
  access.expire();
  expireDue();
  const existing = recorded.get(ref);
  if (existing) return existing;
  const a = access.snapshot().requests.find((r) => r.id === ref);
  if (a) {
    return {
      id: ref,
      kind: a.kind,
      record: a.target,
      by: access.member(a.by)?.name || "Accountant",
      original:
        a.revision?.original ??
        (a.destination
          ? a.destination.original ||
            snapshot().contacts[a.destination.role][a.destination.field]
          : "Existing record"),
      proposal: a.proposal || a.role || a.kind,
      reason: a.reason,
      date: a.created.slice(0, 10),
      created: a.created,
      expires: Date.parse(a.created) + 7 * 86400000,
      status: a.status,
      application: a.workflow ? "Not Applied" : a.revision
        ? getStructure(a.target).appliedRequest === ref
          ? "Applied"
          : getStructure(a.target).applicationFailure === ref
            ? "Application Failed"
            : "Not Applied"
        : a.status === "Approved" && (!a.destination || a.destination.applied)
          ? "Applied"
          : "Not Applied",
      source: "access",
      version: JSON.stringify([
        a.status,
        a.proposal,
        a.workflow,
        a.revision && a.status === "Pending" && revisionFingerprint(a.target),
        a.destination,
        a.destination && snapshot().contacts[a.destination.role].version,
        snapshot().contacts.Correspondent.version,
      ]),
      at: access.snapshot().events.find((e) => e.ref === ref)?.at,
    };
  }
  for (const date of allDates()) {
    const d = getDay(date),
      r = d.requests.find((x) => x.id === ref);
    if (r) {
      const s = r.snapshot;
      return {
        id: ref,
        kind: r.kind,
        record: r.parent || date,
        by: "Arun S",
        original:
          "Opening · " +
          (s.opening === null ? "Unavailable" : money(s.opening)),
        proposal: [
          "Received · " + money(s.received),
          "Paid · " + money(s.paid),
          ...s.accounts.map(
            (a) =>
              a.name +
              " · " +
              (a.expected === null ? "Unavailable" : money(a.expected)) +
              " · " +
              (a.observation
                ? "Difference " +
                  money(a.observation.actual - a.observation.expected)
                : "Unverified"),
          ),
        ].join("\n"),
        reason: r.remarks,
        date,
        created: r.created,
        expires: r.expires,
        status: r.status,
        application:
          r.status === "Approved"
            ? d.state === "Finalization Failed"
              ? "Application Failed"
              : "Applied"
            : "Not Applied",
        source: "closing",
        version: JSON.stringify([
          r.status,
          s.version,
          financialSnapshot(date).version,
        ]),
        at: r.events.at(-1)?.at,
      };
    }
  }
  const o = treasurySnapshot().requests.find(
    (x) => x.id === ref && x.kind === "Daily opening" && x.opening,
  );
  if (o) {
    const expires = Date.parse(o.created!) + 900000;
    const result: Review = {
      id: ref,
      kind: o.kind,
      record: o.reference,
      by: "Arun S",
      original: "Financial day awaiting opening",
      proposal: o.proposal,
      reason: o.reason,
      date: o.date,
      created: o.created!,
      expires,
      status: Date.now() >= expires ? "Expired" : "Pending",
      application: "Not Applied",
      source: "opening",
      version: JSON.stringify([
        o.opening,
        o.proposal,
        snapshot().contacts.Correspondent.version,
      ]),
    };
    if (result.status === "Expired") {
      recorded.set(ref, result);
      commit(
        { requests: treasurySnapshot().requests.filter((x) => x.id !== ref) },
        "Opening request expired",
        ref,
        o.date,
      );
      audit("Authorization request expired", ref);
    }
    return result;
  }
  const other = sourceRequest(ref);
  if (!other) return null;
  if (other.status === "Pending" && other.expires <= Date.now()) {
    other.update("Expired");
    const result = {
      ...other,
      status: "Expired",
      at: new Date().toISOString(),
    };
    recorded.set(ref, result);
    audit("Authorization request expired", ref);
    return result;
  }
  return other;
}
export function issue(ref: string, decision: Decision, resend = false) {
  const until = startChallenge(readReview(ref), ref, decision, resend);
  queue(
    "Authorization OTP",
    ref,
    "Request-specific verification",
    "Development verification requested. No SMS sent.",
    { key: crypto.randomUUID() },
  );
  return until;
}
export function decide(
  ref: string,
  decision: Decision,
  digits: string,
  reason: string,
) {
  const r = readReview(ref);
  if (!r) throw Error("Request unavailable.");
  verifyChallenge(r, ref, decision, digits, reason, () => {
    if (r.source === "access")
      access.command(actorId, {
        action: "decide",
        id: ref,
        approve: decision === "Approve",
      });
  });
  if (r.source === "financial") {
    const source = sourceRequest(ref);
    if (!source || source.status !== "Pending" || source.version !== r.version)
      throw Error("Request changed. Review again.");
    const status = decision === "Approve" ? "Approved" : "Rejected";
    source.update(status);
    recorded.set(ref, { ...r, status, at: new Date().toISOString() });
    audit(r.kind + " " + status, ref);
  } else if (r.source === "closing")
    simulateDecision(r.date, ref, decision, true, reason);
  else if (r.source === "opening") {
    const t = treasurySnapshot(),
      o = t.requests.find((x) => x.id === ref)!,
      at = new Date().toISOString();
    if (decision === "Approve") {
      const active = t.accounts.filter((a) => a.active && a.configured),
        rows = history();
      if (
        t.days[o.date] ||
        !o.opening ||
        !o.opening.length ||
        active.length !== o.opening.length ||
        o.opening.some(
          (l) =>
            !active.some(
              (a) =>
                a.id === l.id && position(a, day, rows).running === l.expected,
            ),
        )
      )
        throw Error("Opening information changed. Fresh review required.");
      commit(
        {
          days: { ...t.days, [o.date]: initialDay("Open") },
          requests: t.requests.filter((x) => x.id !== ref),
        },
        "Financial day opened",
        ref,
        o.date,
      );
      openingNotice(ref, o.date, at, o.opening, o.reason);
    } else
      commit(
        { requests: t.requests.filter((x) => x.id !== ref) },
        "Opening request rejected",
        ref,
        o.date,
      );
    recorded.set(ref, {
      ...r,
      status: decision === "Approve" ? "Approved" : "Rejected",
      application: decision === "Approve" ? "Applied" : "Not Applied",
      at,
    });
    audit("Opening request " + decision.toLowerCase() + "d", ref);
  }
  if (decision === "Reject") audit("Rejected · " + reason.trim(), ref);
  if (r.source !== "access")
    queue(
      "Approval outcome",
      ref,
      "Authorization decision",
      decision + " · " + ref,
    );
  return readReview(ref);
}
