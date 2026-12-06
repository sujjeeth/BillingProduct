import {
  normalizeTime,
  outcomeOf,
  type Entry,
  type Input,
} from "@/features/audit/model";
// The mock writer has no dependency on the financial stores it observes.
export const auditSchool = "greenwood-demo";
const records: Entry[] = [],
  keys = new Set<string>(),
  listeners = new Set<() => void>();
export const revision = () => records.length;
export const subscribeAudit = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
let operatorSnapshot: () => { name: string; role: string } | undefined = () =>
  undefined;
export function bindAuditOperator(read: typeof operatorSnapshot) {
  operatorSnapshot = read;
}
export function appendStaffAudit(input: Input, sourceKey?: string) {
  const operator = operatorSnapshot();
  appendAudit(
    {
      ...input,
      actor: input.actor || operator?.name,
      role:
        input.role ||
        (!input.actor || input.actor === operator?.name
          ? operator?.role
          : undefined),
    },
    sourceKey,
  );
}
export function redact(s: string) {
  return s
    .replace(
      /(?:Bearer\s+\S+|(?:password|passcode|OTP|token|secret|session id|account number)\s*(?:[:=]\s*|\s+)[^\s,;]+)/gi,
      "[redacted]",
    )
    .replace(/\b\d(?:[ -]?\d){8,}\b/g, "[masked]")
    .slice(0, 350);
}
export function appendAudit(input: Input, sourceKey?: string) {
  const schoolId = input.schoolId ?? auditSchool,
    key = schoolId + "/" + sourceKey;
  if (sourceKey && keys.has(key)) return;
  const seq = records.length + 1,
    actor = redact(input.actor || "Unavailable"),
    title = redact(input.title || "");
  const row: Entry = {
    ...structuredClone(input),
    schoolId,
    eventId: "AUD-" + String(seq).padStart(7, "0"),
    sequence: seq,
    occurredAt: normalizeTime(input.occurredAt || new Date().toISOString()),
    title,
    actor,
    actorType:
      input.actorType ||
      (/system|service|policy|provider|import|opening register/i.test(actor)
        ? "System"
        : /correspondent/i.test(actor)
          ? "Correspondent"
          : actor === "Unavailable"
            ? "Unavailable"
            : "Staff"),
    outcome: input.outcome || outcomeOf(title),
    sensitive:
      input.sensitive ??
      ["salary-ledger", "employees", "staff-access"].includes(input.module),
    correlation: input.correlation || input.module + "/" + input.ref,
    changes: (input.changes || [])
      .filter(
        (c) =>
          !/(password|otp|token|secret|bank account|account number|passcode|session id|phone|mobile)/i.test(
            c.field,
          ),
      )
      .map((c) => ({
        field: redact(c.field),
        before: c.before === null ? null : redact(c.before),
        after: c.after === null ? null : redact(c.after),
      })),
    reason: input.reason ? redact(input.reason) : undefined,
  };
  if (sourceKey) keys.add(key);
  records.push(row);
  listeners.forEach((fn) => fn());
}
export function readAudit(school: string, allow: (e: Entry) => boolean) {
  return records
    .filter((e) => e.schoolId === school && allow(e))
    .map((e) => structuredClone(e));
}
