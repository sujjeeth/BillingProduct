# Correspondent decisions and communication

Accountants request operations, principals receive authorized reports, and the registered correspondent makes independent decisions in a restricted request-specific session. A principal's email delivery or an accountant's AAL2 session has no decision authority. Treat the requesting accountant's device, forwarded messages, delivery providers, link scanners and previously valid sessions as untrusted for a new decision.

## Persistent binding and states

The request is a lineage. Its append-only version freezes the operation kind, typed target and revision, requesting membership, verified signatory/contact version, verified destination, structured financial impact in INR, expiry and canonical payload hash. Use stable UTF-8 canonical JSON, decimal strings, sorted keys and a schema version; exclude mutable presentation text. Store a typed target registry for each supported operation as a deferred FK/trigger dispatch through an exhaustive allowlist. For a proposed new refund, the target is the original payment and eligible allocations. Closing targets a specific day/revision. When a request is superseded, reauthorize against the new digest, even if the new amount is smaller.

| Record | States | Enforcing write |
|---|---|---|
| Request | PENDING → APPROVED, REJECTED, CANCELLED or EXPIRED | Version-condition update under request lock. Only one current version |
| Challenge | LIVE → USED, LOCKED, EXPIRED or SUPERSEDED | Scoped verifier only, attempt and expiry check in database time |
| Decision | One immutable APPROVE or REJECT per version | Unique version and consumed challenge; verified contact person differs from requester |
| Application | PENDING → APPLIED, STALE or FAILED | Independent command locks business targets and rechecks signed facts; unique decision/result |
| Contact | PENDING → ACTIVE → SUPERSEDED or REVOKED | Trusted operator verification; only one active correspondent |

## Protocol and abuse controls

1. Accountant submits an operation they may request. The server calculates the financial impact using authoritative rows and records the recipient and a short expiry. For the initial pilot use a 30-minute request link and a 10-minute restricted session, bounded by request expiry. The public link is a random value of at least 128 bits; persist only its digest. Place the link secret in a URL fragment when supported, clear it after exchange, exclude analytics, send Referrer-Policy no-referrer and Cache-Control no-store. A GET opens a neutral page. A deliberate POST exchanges once. Provider link preview must have no decision effect.
2. On exchange issue a new opaque, short-lived restricted cookie with Secure, HttpOnly and SameSite=Strict. Bind its digest to request/version, with CSRF protection on state-changing calls. Show only minimally identifying information until recipient verification. For sensitive details require a separate recipient-possession verification or registered stronger factor before displaying them. Then show school, beneficiary, amount, operation, expiry and material differences. The explicit APPROVE or REJECT selection precedes the decision-specific challenge. Reading or closing a page cannot approve.
3. The verifier issues a cryptographically random challenge through an independently verified correspondent destination. Store HMAC over a purpose-separated encoding of school, session, request, version digest, challenge ID, destination, decision, expiry, generation and OTP using a versioned key outside PostgreSQL. An unkeyed hash of a short OTP is insufficient. Compare in constant time. A managed challenge provider can substitute an opaque reference only after equivalent binding and verification are demonstrated. No plaintext OTP in DB, workflow, analytics, email/SMS logs or generic outbox. Transport a required send secret only through the narrow delivery service with a short-lived encrypted envelope. Roll key rotation and expiry together.
4. Initial limits for validation are 5 minutes, five attempts total across replacement challenges per version/recipient, one resend per minute, three sends per 15 minutes and bounded daily totals per recipient, tenant and origin. Atomically lock request, current version, recipient/contact generation, session then challenge. Recompute aggregate send/attempt budgets under lock; rotation/resend invalidates former LIVE challenge without resetting counters. On a wrong guess increment and commit the failure count even though the HTTP result is denied. Clamp expiry using database time. Separate audit transaction for rejected commands must contain no secret. Test parallel guessing, retries and resends.
5. On success re-read current version, action, trusted person linkage, destination, contact status, session and expiry. Reject identical requester/signatory identity including separate email accounts belonging to the same person. Onboarding verifies real authority independently; unverified identity linkage blocks the decision. Atomically consume challenge and session, insert decision, transition request and append audit. Network retry resolves existing decision by scoped authenticated identity. Opposite-action retry conflicts. Rejection ends the request without execution.
6. The posting command accepts a persisted APPROVE decision exactly once. Re-read current financial state and binding under financial locks. If changed, record STALE and require a new proposal. Record APPLIED and resulting event inside the financial transaction. Failure before commit leaves no posting; separately record transient failure for retry. A delivery receipt, OTP success in isolation, or workflow status never authorizes posting.

## Contact rotation and recovery

An approved group concession binds the entire frozen award and applies atomically. For an authorized academic transition, the immutable per-student manifest sets a limit on each child effect. Recovery can finish unused child identities only. One successful enrollment/assignment receipt per pupil prevents replay of a partially completed run. See [academic transition](academic-transition.md).

For the equality check, enroll the signatory and accountant against the same trusted identity proofing process and HMAC namespace. Keep the key in the verification service. Compare the normalized verified person identifiers under a common key version; during rotation retain the prior verifier until both records are re-bound. If either record or key version cannot be verified, deny protected operations. Identity digests are never returned to frontend callers.

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Pending: new immutable version
    Pending --> Expired
    Pending --> Rejected: verified rejection
    Pending --> Approved: verified approval
    Approved --> AwaitingApplication
    AwaitingApplication --> Applied: atomic command commits
    AwaitingApplication --> Stale: protected input changed
    AwaitingApplication --> Failed: permanent failure
    Applied --> [*]
    Stale --> [*]
    Rejected --> [*]
```

The accountant cannot change verified addresses or recuperate the correspondent session. Require old independent authority plus verification of the new destination, documented signatory evidence, an operator initiator and distinct verifier. If the former contact is unreachable, require an independently verified school governance channel, two-person review, documented evidence, notice to old/new channels and a cooling-off interval with protected changes paused. Default to 24 hours pending owner approval. Lock rotation with pending decisions, invalidate live links/sessions/challenges and stale unapplied approvals bound to the old version. Keep the historic contact ID for signed evidence. Never transfer an old approval to a replacement.

SMS possession alone cannot establish legal authority or resist phishing, SIM swap or shared devices. Require a registered phishing-resistant factor or offline dual verification for contact replacement, exceptional reopening and high-risk refund thresholds set by the owner. Budget abuse needs provider cost caps and alerting. Principal and correspondent may receive a combined closing confirmation and daily report after accepted closing, with separate purpose checks and independently revocable recipient access. [OWASP transaction authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html)
