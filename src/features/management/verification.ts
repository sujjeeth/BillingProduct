import { snapshot } from "./store";
import { expiry } from "@/features/auth/service";
type Decision = "Approve" | "Reject";
interface Binding {
  status: string;
  version: string;
  expires: number;
}
let verified: { ref: string; approve: boolean } | undefined;
export function verifiedFeeDecision(
  ref: string,
  approve: boolean,
  operator: string,
) {
  return (
    process.env.NODE_ENV === "development" &&
    ref === process.env.NEXT_PUBLIC_MANAGEMENT_REVIEW_REF &&
    operator === "GW-U002" &&
    operator === process.env.NEXT_PUBLIC_DEMO_STAFF_ID &&
    expiry() <= Date.now() &&
    verified?.ref === ref &&
    verified.approve === approve
  );
}
let challenge:
  | {
      id: string;
      decision: Decision;
      version: string;
      until: number;
      count: number;
      issued: number;
      attempts: number;
      recipientVersion: number;
    }
  | undefined;
export function startChallenge(
  r: Binding | null,
  ref: string,
  decision: Decision,
  resend: boolean,
) {
  if (!r || r.status !== "Pending" || r.expires <= Date.now())
    throw Error("Request unavailable or expired.");
  const prev = challenge?.id === ref ? challenge : undefined;
  if (
    prev &&
    (prev.count >= 4 ||
      ((resend || prev.decision === decision) &&
        Date.now() - prev.issued < 30000))
  )
    throw Error("Resend unavailable. Wait 30 seconds between attempts.");
  challenge = {
    id: ref,
    version: r.version,
    decision,
    until: Math.min(r.expires, Date.now() + 300000),
    count: (prev?.count || 0) + 1,
    issued: Date.now(),
    attempts: 0,
    recipientVersion: snapshot().contacts.Correspondent.version,
  };
  return challenge.until;
}
export function verifyChallenge(
  r: Binding | null,
  ref: string,
  decision: Decision,
  digits: string,
  reason: string,
  complete: () => void,
) {
  const c = challenge;
  if (
    !r ||
    r.status !== "Pending" ||
    !c ||
    c.id !== ref ||
    c.version !== r.version ||
    c.decision !== decision ||
    Date.now() >= c.until ||
    c.attempts >= 3 ||
    c.recipientVersion !== snapshot().contacts.Correspondent.version
  )
    throw Error("Verification expired or request changed. Review again.");
  c.attempts++;
  if (!/^\d{6}$/.test(digits))
    throw Error("Enter six sample digits for simulated verification.");
  if (decision === "Reject" && !reason.trim())
    throw Error("Enter a rejection reason.");
  challenge = undefined;
  verified = { ref, approve: decision === "Approve" };
  try {
    complete();
  } finally {
    verified = undefined;
  }
}
