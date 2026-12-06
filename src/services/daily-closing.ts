import { closingNotice } from "@/features/management/financial";
import { schoolConfig, brandFor } from "@/config/settings";
import { closingAudit } from "./audit-adapters";
import { appendAudit } from "./audit-store";
import {
  day,
  treasurySnapshot,
  commit,
  hasBalanceAt,
  lifecycle,
  newId,
  postingAllowed,
  type Request,
} from "./treasury-store";
import { listApprovals } from "./ledger";
import { years } from "@/lib/finance";
import { expenseSnapshot } from "./expense-store";
import { vendorSnapshot } from "./vendor-store";
import { employeeSnapshot } from "./employees";
import { pendingCorrections } from "./salary-ledger";
import { history, position, stamp } from "./treasury";
import {
  initialDay,
  editable,
  type Snapshot,
  type DayRecord,
  type Auth,
  type Closed,
  type Mail,
} from "@/features/closing/model";
const archiveDate = "2026-10-30";
const fail = (text: string): never => {
  throw Error(text);
};
function build(date: string, fixture = false): Snapshot {
  const t = treasurySnapshot(),
    rows = history(),
    movements = rows
      .filter((m) => m.date === date)
      .map(({ bill, ...m }) => ({
        ...m,
        notes: bill ? m.notes || "Evidence on source record" : m.notes,
      }));
  const accounts = t.accounts
    .filter((a) => a.active && a.created <= date)
    .map((a) => {
      const p = position(a, date, rows),
        known = a.configured && hasBalanceAt(date),
        observation = fixture
          ? {
              id: "OBS-1030-" + a.id,
              account: a.id,
              at: date + "T16:55",
              expected: p.running,
              actual: p.running,
              source:
                a.kind === "cash" ? "Physical Cash Count" : "Bank Statement",
              reason: "",
              reference: "Archive 30 Oct",
              version: p.version,
            }
          : t.checks
              .filter((v) => v.account === a.id && v.at.startsWith(date))
              .at(-1) || null;
      return {
        id: a.id,
        name: a.name,
        identifier: a.type,
        kind: a.kind,
        opening: known ? p.opening : null,
        expected: known ? p.running : null,
        observation,
        stale:
          !!observation &&
          (observation.version !== p.version ||
            observation.expected !== p.running ||
            !!t.days[date]?.reviewedAfter.split("|").includes(observation.id)),
      };
    });
  const total = (k: "opening" | "expected") =>
    accounts.length && accounts.every((a) => a[k] !== null)
      ? accounts.reduce((n, a) => n + a[k]!, 0)
      : null;
  const sum = (type: string) =>
    movements
      .filter((m) => m.status === "Settled" && m.type === type)
      .reduce((n, m) => n + m.amount, 0);
  const refund = movements
    .filter(
      (m) =>
        m.type === "Authorized Correction" &&
        m.source === "Refund" &&
        m.status === "Settled",
    )
    .reduce((n, m) => n + m.amount, 0);
  const pending = [
    ...rows
      .filter(
        (m) =>
          m.date <= date &&
          m.type === "Internal Transfer" &&
          m.status !== "Settled",
      )
      .map((m) => m.id + " · transfer awaiting settlement"),
    ...t.requests
      .filter((r) => r.kind === "Financial correction" && r.date <= date)
      .map((r) => r.id + " · correction under review"),
  ];
  const warnings = rows
    .filter(
      (m) =>
        m.date <= date &&
        m.status !== "Settled" &&
        m.type !== "Internal Transfer",
    )
    .map((m) => m.id + " · " + m.status);
  if (!fixture) {
    for (const e of expenseSnapshot().rows) {
      if (e.date <= date && e.settlement === "Pending Clearance")
        warnings.push(e.ref + " · uncleared expense cheque");
      for (const r of e.approvals)
        if (
          r.status === "Pending" &&
          r.date <= date &&
          r.kind === "Expense correction"
        )
          pending.push(r.id + " · expense correction");
    }
    for (const r of vendorSnapshot().requests)
      if (
        r.status === "Pending" &&
        r.kind === "Financial correction" &&
        r.date <= date
      )
        pending.push(r.id + " · supplier correction");
    for (const r of pendingCorrections(employeeSnapshot()))
      if (r.date <= date) pending.push(r.id + " · salary correction");
    for (const r of listApprovals(years[0]))
      if (r.date <= date) warnings.push(r.id + " · fee approval pending");
  }
  const reviewKey = JSON.stringify([movements, pending, warnings]),
    version = JSON.stringify([accounts, reviewKey]);
  return structuredClone({
    date,
    accounts,
    movements,
    opening: total("opening"),
    expected: total("expected"),
    received: sum("External Inflow"),
    paid: sum("External Outflow") + refund,
    adjustment: refund - sum("Authorized Correction"),
    pending,
    warnings,
    reviewKey,
    version,
  });
}
// A dated example of a previously approved close, captured once from the shared opening register.
function freezeSnapshot(s: Snapshot) {
  s.accounts.forEach((a) => {
    if (a.observation) Object.freeze(a.observation);
    Object.freeze(a);
  });
  s.movements.forEach((m) => Object.freeze(m));
  for (const values of [s.accounts, s.movements, s.pending, s.warnings])
    Object.freeze(values);
  return Object.freeze(s);
}
const archived = freezeSnapshot(build(archiveDate, true)),
  archiveId = "DC-20261030-V1",
  archiveAuth = "CA-1030";
const archivedRequest: Auth = {
  id: archiveAuth,
  kind: "Closing",
  status: "Approved",
  snapshot: archived,
  remarks: "Archived demonstration close",
  parent: "",
  created: archiveDate + "T17:00",
  expires: 0,
  events: [
    { at: archiveDate + "T17:00", label: "Closing submitted" },
    {
      at: archiveDate + "T17:05",
      label: "Correspondent approved · demo archive",
    },
    { at: archiveDate + "T17:05", label: "Version 1 finalized" },
  ],
};
const historic: DayRecord = {
  ...initialDay("Closed"),
  review: archived.reviewKey,
  reviewedAt: archiveDate + "T16:58",
  requests: [archivedRequest],
  versions: [
    {
      id: archiveId,
      version: 1,
      approval: archiveAuth,
      snapshot: archived,
      by: "School correspondent",
      at: archiveDate + "T17:05",
      remarks: archivedRequest.remarks,
    },
  ],
  openingMail: "Submitted to Email Provider",
  closingMail: "Failed",
};
export const getDay = (date: string) =>
  treasurySnapshot().days[date] ??
  (date === archiveDate ? historic : initialDay(lifecycle(date)));
export const allDates = () =>
  [...new Set([archiveDate, day, ...Object.keys(treasurySnapshot().days)])]
    .sort()
    .reverse();
export function snapshot(date: string) {
  const d = getDay(date);
  if (
    ["Closed", "Reopening Approval Pending"].includes(d.state) &&
    d.versions.length
  )
    return d.versions.at(-1)!.snapshot;
  return build(date);
}
function write(
  date: string,
  d: DayRecord,
  label: string,
  target: string,
  requests = treasurySnapshot().requests,
) {
  const old = getDay(date);
  commit(
    { days: { ...treasurySnapshot().days, [date]: d }, requests },
    label,
    target,
    date,
  );
  let captured = false;
  for (const r of d.requests) {
    const n = old.requests.find((x) => x.id === r.id)?.events.length || 0;
    if (n < r.events.length) {
      closingAudit(
        date,
        r,
        n,
        false,
        d.versions.find((v) => v.approval === r.id)?.id,
      );
      captured = true;
    }
  }
  if (!captured)
    appendAudit({
      module: "daily-closing",
      type: "DAY_CLOSE",
      category: "Financial",
      entity: "Financial day",
      ref: date,
      correlation: "day/" + date,
      title: label,
      financialDate: date,
      href: "/daily-closing?date=" + date,
    });
}
const now = () => stamp();
export function readiness(s: Snapshot, d: DayRecord) {
  const reviewed = s.reviewKey === d.review,
    missing = s.accounts.filter(
      (a) => !a.observation || a.stale || a.expected === null,
    ),
    mismatches = s.accounts.filter(
      (a) => a.observation && a.observation.actual !== a.observation.expected,
    );
  return [
    {
      label: "Approved opening",
      ok:
        s.opening !== null &&
        !["Not Opened", "Opening Approval Pending"].includes(d.state),
      detail:
        s.opening === null
          ? "Opening record unavailable"
          : "Opening authorization on record",
      action: "opening",
    },
    {
      label: "Daily transactions reviewed",
      ok: reviewed,
      detail: reviewed
        ? "Reviewed at " + d.reviewedAt
        : "Review the current movement register",
      action: "review",
    },
    {
      label: "Closing balances verified",
      ok: !!s.accounts.length && !missing.length,
      detail:
        s.accounts.length -
        missing.length +
        " of " +
        s.accounts.length +
        " current observations",
      action: "verify",
    },
    {
      label: "Blocking operations cleared",
      ok: !s.pending.length,
      detail: s.pending.join(" · ") || "No blocking operations",
      action: "operations",
    },
    {
      label: "Differences resolved",
      ok: !mismatches.length,
      detail: mismatches.length
        ? mismatches.length + " account differences require review"
        : "No outstanding observed differences",
      action: "differences",
    },
  ];
}
export function acknowledge(date: string, key: string) {
  if (!postingAllowed(date)) fail("This financial day is read-only.");
  const s = build(date);
  if (s.reviewKey !== key)
    fail("Transactions changed. Review the current register.");
  write(
    date,
    {
      ...getDay(date),
      state: "Closing Review",
      review: key,
      reviewedAt: now(),
    },
    "Accountant reviewed daily transactions",
    date,
  );
}
export function submit(date: string, version: string, remarks: string) {
  const d = getDay(date),
    s = build(date);
  if (!postingAllowed(date) || readiness(s, d).some((c) => !c.ok))
    fail("Complete the current readiness checks first.");
  if (version !== s.version)
    fail("Financial records changed. Refresh the closing review.");
  return request(date, d, s, "Closing", remarks, "");
}
function request(
  date: string,
  d: DayRecord,
  s: Snapshot,
  kind: Auth["kind"],
  remarks: string,
  parent: string,
) {
  if (d.requests.some((r) => r.status === "Pending"))
    fail("An authorization request is already active.");
  const id = newId(kind === "Closing" ? "CA" : "RA"),
    created = now(),
    r: Auth = {
      id,
      kind,
      status: "Pending",
      snapshot: freezeSnapshot({
        ...structuredClone(s),
        branding: brandFor("Daily financial slip"),
      }),
      remarks,
      parent,
      created,
      expires: Date.now() + 15 * 60000,
      events: [
        { at: created, label: kind + " request submitted by Arun S" },
        { at: created, label: "Demo authorization notification queued" },
      ],
    };
  const shared: Request = {
    id,
    date,
    kind: kind + " approval",
    account: "All",
    target: parent || date,
    reason: remarks || "Daily financial review",
    proposal: kind + " authorization",
    reference: id,
  };
  write(
    date,
    {
      ...d,
      state:
        kind === "Closing"
          ? "Closing Approval Pending"
          : "Reopening Approval Pending",
      requests: [...d.requests, r],
    },
    kind + " approval requested",
    id,
    [...treasurySnapshot().requests, shared],
  );
  if (typeof window !== "undefined")
    window.setTimeout(expireDue, 15 * 60000 + 1);
  return id;
}
export function canReopen(date: string) {
  return (
    date === day &&
    getDay(date).state === "Closed" &&
    !allDates().some((later) => later > date && getDay(later).versions.length)
  );
}
export function reopen(
  date: string,
  reason: string,
  change: string,
  explanation: string,
  evidence: string,
) {
  if (!canReopen(date))
    fail(
      "A later financial day depends on this closing, or this date is outside the editable demo day.",
    );
  if (![reason, change, explanation, evidence].every((v) => v.trim()))
    fail(
      "Provide a reason, proposed correction, explanation and evidence reference.",
    );
  const d = getDay(date),
    v = d.versions.at(-1)!;
  return request(
    date,
    d,
    v.snapshot,
    "Reopening",
    [reason, change, explanation, evidence].join(" · "),
    v.id,
  );
}
function replace(d: DayRecord, r: Auth) {
  return d.requests.map((a) => (a.id === r.id ? r : a));
}
function end(
  date: string,
  r: Auth,
  status: "Cancelled" | "Rejected" | "Expired" | "Superseded",
  label: string,
) {
  const d = getDay(date),
    next = { ...r, status, events: [...r.events, { at: now(), label }] };
  write(
    date,
    {
      ...d,
      state:
        r.kind === "Reopening"
          ? "Closed"
          : status === "Rejected"
            ? "Closing Rejected"
            : "Closing Review",
      review: r.kind === "Closing" ? "" : d.review,
      requests: replace(d, next),
    },
    label,
    r.id,
    treasurySnapshot().requests.filter((x) => x.id !== r.id),
  );
}
export function expireDue() {
  for (const date of allDates())
    for (const r of getDay(date).requests)
      if (r.status === "Pending" && r.expires <= Date.now())
        end(date, r, "Expired", "Request expired");
}
function pending(date: string, id: string) {
  expireDue();
  const r = getDay(date).requests.find((r) => r.id === id);
  return r?.status === "Pending"
    ? r
    : fail("This authorization is no longer active.");
}
export function withdraw(date: string, id: string) {
  end(date, pending(date, id), "Cancelled", "Withdrawn by accountant");
}
export function resend(date: string, id: string) {
  const r = pending(date, id),
    d = getDay(date);
  write(
    date,
    {
      ...d,
      requests: replace(d, {
        ...r,
        events: [
          ...r.events,
          { at: now(), label: "Demo authorization reminder queued" },
        ],
      }),
    },
    "Authorization reminder queued",
    id,
  );
}
// Only the isolated correspondent demo surface calls this adapter. Spring Boot owns real authorization.
export function simulateDecision(
  date: string,
  id: string,
  decision: "Approve" | "Reject" | "Expire",
  otpConfirmed: boolean,
  reason: string,
  failFinalize = false,
) {
  const r = pending(date, id),
    d = getDay(date);
  if (decision === "Expire") {
    end(date, r, "Expired", "Authorization expired in simulator");
    return;
  }
  if (!otpConfirmed) fail("Complete the request-specific demo identity check.");
  if (decision === "Reject") {
    if (!reason.trim()) fail("Provide a rejection reason.");
    end(date, r, "Rejected", "Rejected by demo correspondent · " + reason);
    return;
  }
  if (r.kind === "Closing" && build(date).version !== r.snapshot.version) {
    end(date, r, "Superseded", "Snapshot changed before authorization");
    fail("Snapshot changed. A fresh closing review is required.");
  }
  const approved: Auth = {
      ...r,
      status: "Approved",
      events: [
        ...r.events,
        {
          at: now(),
          label: "Independent correspondent authorization simulated",
        },
      ],
    },
    requests = treasurySnapshot().requests.filter((x) => x.id !== id);
  if (r.kind === "Reopening") {
    write(
      date,
      {
        ...d,
        state: "Reopened",
        review: "",
        reviewedAt: "",
        reviewedAfter: r.snapshot.accounts
          .map((a) => a.observation?.id)
          .filter(Boolean)
          .join("|"),
        requests: replace(d, approved),
      },
      "Authorized reopening",
      id,
      requests,
    );
    return;
  }
  if (failFinalize) {
    write(
      date,
      {
        ...d,
        state: "Finalization Failed",
        requests: replace(d, {
          ...approved,
          events: [
            ...approved.events,
            { at: now(), label: "Finalization failed in simulator" },
          ],
        }),
      },
      "Finalization failed",
      id,
      requests,
    );
    return;
  }
  finalize(date, d, approved);
}
function finalize(date: string, d: DayRecord, r: Auth) {
  if (r.snapshot.version !== build(date).version) {
    end(date, r, "Superseded", "Financial data changed before finalization");
    fail("A fresh authorization is required.");
  }
  const version = d.versions.length + 1,
    at = now(),
    closed: Closed = {
      id: "DC-" + date.replaceAll("-", "") + "-V" + version,
      version,
      snapshot: r.snapshot,
      approval: r.id,
      remarks: r.remarks,
      at,
      by: "School correspondent (demo)",
    };
  write(
    date,
    {
      ...d,
      state: "Closed",
      versions: [...d.versions, closed],
      closingMail: schoolConfig().notifications.closing
        ? "Queued"
        : "Not Requested",
      requests: replace(d, {
        ...r,
        events: [
          ...r.events,
          { at, label: "Financial records locked · " + closed.id },
          { at, label: "Closing email queued" },
        ],
      }),
    },
    "Financial day finalized",
    closed.id,
    treasurySnapshot().requests.filter((x) => x.id !== r.id),
  );
  closingNotice(closed);
}
export function retryFinalization(date: string) {
  const d = getDay(date),
    r = d.requests.at(-1);
  if (d.state !== "Finalization Failed" || r?.status !== "Approved")
    fail("No approved finalization to retry.");
  finalize(date, d, r!);
}
export function mail(
  date: string,
  kind: "openingMail" | "closingMail",
  next: Mail,
) {
  const d = getDay(date),
    old = d[kind];
  if (!(
    (old === "Failed" && next === "Queued") ||
    (old === "Queued" &&
      ["Submitted to Email Provider", "Failed"].includes(next)) ||
    (old === "Submitted to Email Provider" &&
      ["Delivered", "Failed"].includes(next))
  ))
    fail("Notification state changed.");
  write(date, { ...d, [kind]: next }, "Demo " + kind + " · " + next, date);
}
export const isEditable = (date: string) =>
  date === day && editable(getDay(date).state);
