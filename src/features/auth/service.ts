// Frontend adapter contract. A production provider must validate sessions, challenges
// and invitations with Supabase Auth and resolve school membership through Spring.
export type AuthOutcome =
  | "signed-in"
  | "verification"
  | "invalid"
  | "unavailable"
  | "suspended"
  | "pending"
  | "restricted";
export type SetupKind = "recovery" | "invitation";
export type SetupState = "ready" | "expired" | "cancelled" | "invalid";
export interface AccountantAuth {
  signIn(email: string, password: string): Promise<AuthOutcome>;
  verify(code: string): Promise<AuthOutcome>;
  requestRecovery(email: string): Promise<boolean>;
  setupState(kind: SetupKind): SetupState;
  completeSetup(kind: SetupKind, password: string): Promise<boolean>;
  signOut(): void;
}
export const development = process.env.NODE_ENV === "development";
export const demoAccount =
  process.env.NODE_ENV === "development"
    ? { email: "arun.s@greenwood.example", password: "Demo-Accountant-26" }
    : null;
const fixture = process.env.NEXT_PUBLIC_ACCOUNTANT_AUTH_FIXTURE;
const sessionKey = "greenwood-demo-accountant-until";
const changed = "greenwood:accountant-session";
const lifetime = 30 * 60 * 1000;
let memoryExpiry = 0,
  challengeUntil = 0,
  invitationConsumed = false,
  recoveryConsumed = false;
const fixtureUntil = Date.now() + 15 * 60 * 1000;
export function expiry() {
  if (!development) return 0;
  try {
    return Number(sessionStorage.getItem(sessionKey)) || memoryExpiry;
  } catch {
    return memoryExpiry;
  }
}
function saveExpiry(value: number) {
  memoryExpiry = value;
  try {
    if (value) sessionStorage.setItem(sessionKey, String(value));
    else sessionStorage.removeItem(sessionKey);
  } catch {}
  window.dispatchEvent(new Event(changed));
}
export function subscribeSession(notify: () => void) {
  const refresh = () => notify();
  window.addEventListener(changed, refresh);
  window.addEventListener("pageshow", refresh);
  window.addEventListener("focus", refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener("pageshow", refresh);
    window.removeEventListener("focus", refresh);
  };
}
export function challengeActive() {
  return development && challengeUntil > Date.now();
}
async function membership(): Promise<AuthOutcome> {
  const { access, actorId, sessionActive } =
    await import("@/services/staff-access");
  const member = access.member(actorId);
  if (member?.email !== demoAccount?.email || member?.role !== "Accountant")
    return "restricted";
  if (member.status === "Suspended" || fixture === "suspended")
    return "suspended";
  if (member.status === "Invited" || fixture === "pending") return "pending";
  return sessionActive() ? "signed-in" : "restricted";
}
export const auth: AccountantAuth = {
  async signIn(email, password) {
    if (!development || !demoAccount || fixture === "unavailable")
      return "unavailable";
    if (
      email.trim().toLowerCase() !== demoAccount.email ||
      password !== demoAccount.password
    )
      return "invalid";
    const outcome = await membership();
    if (outcome !== "signed-in") return outcome;
    if (fixture === "verification") {
      challengeUntil = Date.now() + 5 * 60 * 1000;
      return "verification";
    }
    saveExpiry(Date.now() + lifetime);
    return "signed-in";
  },
  async verify(code) {
    if (!challengeActive() || fixture !== "verification" || !development)
      return "restricted";
    if (code !== "246810") return "invalid";
    const outcome = await membership();
    if (outcome === "signed-in") {
      challengeUntil = 0;
      saveExpiry(Date.now() + lifetime);
    }
    return outcome;
  },
  async requestRecovery(email) {
    return development && fixture !== "unavailable" && Boolean(email.trim());
  },
  setupState(kind) {
    if (!development) return "invalid";
    if (fixture === kind + "-expired") return "expired";
    if (kind === "invitation" && fixture === "invitation-cancelled")
      return "cancelled";
    const until =
      kind === "invitation" &&
      !invitationConsumed &&
      fixture === "invitation-valid"
        ? fixtureUntil
        : kind === "recovery" && !recoveryConsumed
          ? fixture === "recovery-valid"
            ? fixtureUntil
            : 0
          : 0;
    return until ? (until > Date.now() ? "ready" : "expired") : "invalid";
  },
  async completeSetup(kind, password) {
    if (
      !development ||
      this.setupState(kind) !== "ready" ||
      password.length < 12
    )
      return false;
    if (kind === "invitation") invitationConsumed = true;
    else recoveryConsumed = true;
    return true;
  },
  signOut() {
    challengeUntil = 0;
    saveExpiry(0);
  },
};
export const authPaths = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/accept-invitation",
  "/verify",
];
