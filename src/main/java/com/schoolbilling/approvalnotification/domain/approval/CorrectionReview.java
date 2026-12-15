package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionApplication.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionAuthority.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionAuthority.Purpose.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionReservations.Release;

/**
 * One V2 request and its indivisible reservations. Ports are server-side dependencies, never command
 * inputs. Serialize commands on a locked lineage and discard the aggregate on transaction rollback.
 * Local synchronization cannot enforce cross-process, slot or cross-lineage uniqueness.
 */
public final class CorrectionReview {
    public record Choice(UUID decisionId, ChallengeBinding challenge, DecisionAction action, String reason) {
        public Choice {
            Objects.requireNonNull(decisionId);
            Objects.requireNonNull(challenge);
            if (Objects.requireNonNull(action) != challenge.action()) {
                throw new IllegalArgumentException("Choice must match challenge action");
            }
            if (action == DecisionAction.REJECT) ApprovalReason.requireValid(reason);
            else if (reason != null) throw new IllegalArgumentException("Unexpected approval reason");
        }

        @Override public String toString() { return "Choice[" + action + "]"; }
    }

    public record DecisionReceipt(UUID decisionId, DecisionAction action, Instant decidedAt, boolean replay) {}

    /** Only produced after the current verifier, challenge, reservations and locked facts agree. */
    static final class Verified {
        private final Choice choice;
        private final Access access;
        private final UUID reviewId;

        private Verified(Choice choice, Access access, UUID reviewId) {
            this.choice = choice;
            this.access = access;
            this.reviewId = reviewId;
        }

        UUID reviewId() { return reviewId; }

        void require(UUID id, DecisionAction action, UUID person, UUID challenge, ApprovalVersion version,
                     String reason, CommandIds ids, Instant at) {
            if (!choice.decisionId().equals(id) || choice.action() != action || !Objects.equals(choice.reason(), reason)
                    || !choice.challenge().challengeId().equals(challenge) || !access.principalId().equals(person)
                    || !access.command().version().equals(version) || !access.command().key().equals(ids.idempotencyKey())
                    || !at.equals(access.checkedAt())) {
                throw new IllegalArgumentException("Mismatched verified decision");
            }
        }
    }

    private record Issued(ChallengeBinding binding, UUID person) {}

    private final ApprovalRequest request;
    private final CorrectionAuthority authority;
    private final Owner owner;
    private final CorrectionReservations reservations;
    private final Delegation delegation;
    private final Map<UUID, UUID> closingAccounts;
    private final Map<UUID, Issued> bySession = new HashMap<>();
    private final Set<UUID> usedChallengeIds = new HashSet<>();
    private final Set<UUID> usedReviewIds = new HashSet<>();
    private final Set<UUID> retiredSessions = new HashSet<>();
    private final Map<UUID, Issued> issueReceipts = new HashMap<>();
    private final Map<UUID, ApprovalVersion> renewalReceipts = new HashMap<>();
    private UUID cancellationKey;
    private UUID reviewId;
    private Attempt attempt;
    private Instant lastCheckedAt;
    private Instant attemptedAt;
    private Outcome outcome;
    private Invalidation withdrawal;
    private boolean inOwnerCall;

    private CorrectionReview(ApprovalVersion first, CommandIds ids, CorrectionAuthority authority, Owner owner) {
        requireV2(first);
        this.authority = Objects.requireNonNull(authority);
        this.owner = Objects.requireNonNull(owner);
        request = ApprovalRequest.create(first, ids);
        reservations = new CorrectionReservations(change());
        var access = access(PROPOSE, first, ids, null, null, null);
        requirePending(access.checkedAt());
        var facts = authority.facts(access);
        facts.requireEligible(first, access.checkedAt());
        reservations.requireHeld(facts.holds());
        delegation = facts.delegation().orElse(null);
        closingAccounts = facts.closingAccounts();
        reviewId = facts.reviewId();
        usedReviewIds.add(reviewId);
    }

    /** Use only at the approval module composition boundary with trusted transaction participants. */
    public static CorrectionReview open(ApprovalVersion first, CommandIds ids, CorrectionAuthority authority, Owner owner) {
        return new CorrectionReview(first, ids, authority, owner);
    }

    private static void requireV2(ApprovalVersion version) {
        CorrectionCutover.requireAdmissible(version);
        if (version.schema() != FingerprintSchema.V2) throw new IllegalArgumentException("V2 change required");
    }

    private BankCorrection change() { return (BankCorrection) request.version().terms(); }

    public synchronized ApprovalVersion version() { return request.version(); }
    public synchronized Status status() { return request.status(); }
    public synchronized Optional<ApprovalRequest.ApplicationStatus> applicationStatus() {
        return request.applicationStatus();
    }
    public synchronized CorrectionReservations.State reservationState() { return reservations.state(); }
    public synchronized Release releaseReason() { return reservations.disposition(); }
    public synchronized Invalidation withdrawalReason() { return withdrawal; }

    private Access access(Purpose purpose, ApprovalVersion version, CommandIds ids, UUID decisionId,
                          ChallengeBinding challenge, Invalidation reason) {
        if (inOwnerCall) throw new IllegalStateException("Reentrant owner command");
        var command = new Command(purpose, version, ids.idempotencyKey(), decisionId, challenge, reason);
        var access = authority.authorize(command);
        access.require(command);
        if (access.checkedAt().isBefore(request.lastTransitionAt())
                || (lastCheckedAt != null && access.checkedAt().isBefore(lastCheckedAt))) {
            throw new IllegalArgumentException("Authority predates the current state");
        }
        lastCheckedAt = access.checkedAt();
        return access;
    }

    private void requirePending(Instant now) {
        if (request.status() != Status.PENDING || withdrawal != null || !now.isBefore(version().expiresAt())) {
            throw new IllegalStateException("Live pending review required");
        }
    }

    private void requireFacts(Facts facts, ApprovalVersion expected, Instant now) {
        facts.requireEligible(expected, now);
        reservations.requireHeld(facts.holds());
        if (!Objects.equals(delegation, facts.delegation().orElse(null))) {
            throw new SecurityException("Delegation changed");
        }
        if (!closingAccounts.equals(facts.closingAccounts())) {
            throw new SecurityException("Closing snapshot ownership changed");
        }
    }

    public synchronized void renew(ApprovalVersion next, CommandIds ids) {
        requireV2(next);
        if (!next.schoolId().equals(version().schoolId()) || !next.requestId().equals(version().requestId())
                || !next.terms().equals(version().terms())) throw new IllegalArgumentException("Different lineage");
        var access = access(RENEW, next, ids, null, null, null);
        var now = access.checkedAt();
        requirePending(now);
        var facts = authority.facts(access);
        requireFacts(facts, next, now);
        var prior = renewalReceipts.get(ids.idempotencyKey());
        if (prior != null) {
            if (!next.equals(prior) || !next.equals(version()) || !reviewId.equals(facts.reviewId())) {
                throw new IllegalStateException("Changed or superseded renewal");
            }
            return;
        }
        if (usedReviewIds.contains(facts.reviewId())) throw new IllegalArgumentException("Fresh version review required");
        request.supersede(next, now);
        renewalReceipts.put(ids.idempotencyKey(), next);
        reviewId = facts.reviewId();
        usedReviewIds.add(reviewId);
        retiredSessions.addAll(bySession.keySet());
        bySession.clear();
    }

    public synchronized void cancel(int expectedVersion, String reason, CommandIds ids) {
        var authorized = access(CANCEL, version(), ids, null, null, null);
        if (withdrawal != null) throw new SecurityException("Authority withdrawn");
        if (ids.idempotencyKey().equals(cancellationKey) && expectedVersion == version().version()
                && request.cancellationReason().orElseThrow().equals(reason)) return;
        request.cancel(authorized.principalId(), expectedVersion, reason, authorized.checkedAt());
        cancellationKey = ids.idempotencyKey();
        release(Release.CANCELLED);
    }

    public synchronized void expire(int expectedVersion, CommandIds ids) {
        var now = access(EXPIRE, version(), ids, null, null, null).checkedAt();
        if (version().version() != expectedVersion) throw new IllegalArgumentException("Obsolete expiry worker");
        if (status() == Status.EXPIRED) return;
        request.expire(now);
        release(Release.EXPIRED);
    }

    private void release(Release disposition) {
        reservations.release(disposition);
        bySession.clear();
    }

    private Access verify(Purpose purpose, ChallengeBinding challenge, UUID decisionId, CommandIds ids) {
        var version = version();
        if (!challenge.matchesVersion(version)) throw new IllegalArgumentException("Unbound challenge");
        var access = access(purpose, version, ids, decisionId, challenge, null);
        requirePending(access.checkedAt());
        var facts = authority.facts(access);
        requireFacts(facts, version, access.checkedAt());
        if (!reviewId.equals(facts.reviewId())) throw new SecurityException("Review replaced");
        authority.verify(access.command()).require(access);
        return access;
    }

    /** Replacing a challenge for this session never restores a prior generation. */
    public synchronized void issue(ChallengeBinding challenge, CommandIds ids) {
        if (retiredSessions.contains(challenge.sessionId())) throw new SecurityException("Obsolete session");
        var access = verify(ISSUE, challenge, null, ids);
        var issued = new Issued(challenge, access.principalId());
        var current = bySession.get(challenge.sessionId());
        if (current != null && !current.person().equals(issued.person())) {
            throw new SecurityException("Session principal changed");
        }
        var prior = issueReceipts.get(ids.idempotencyKey());
        if (prior != null) {
            if (!prior.equals(issued) || !prior.equals(bySession.get(challenge.sessionId()))) {
                throw new IllegalStateException("Changed or superseded issuance");
            }
            return;
        }
        if (!usedChallengeIds.add(challenge.challengeId())) throw new IllegalStateException("Reused challenge");
        bySession.put(challenge.sessionId(), issued);
        issueReceipts.put(ids.idempotencyKey(), issued);
    }

    public synchronized DecisionReceipt decide(Choice choice, CommandIds ids) {
        var challenge = choice.challenge();
        if (withdrawal != null) throw new SecurityException("Authority withdrawn");
        if (request.decision().isPresent()) {
            var prior = request.decision().orElseThrow();
            var access = access(DECISION_RECEIPT, version(), ids, choice.decisionId(), challenge, null);
            if (!prior.personId().equals(access.principalId()) || !prior.verified().choice.equals(choice)
                    || !prior.commandIds().idempotencyKey().equals(ids.idempotencyKey())) {
                throw new IllegalStateException("Decision intent conflict");
            }
            return new DecisionReceipt(prior.id(), prior.action(), prior.decidedAt(), true);
        }
        var issued = bySession.get(challenge.sessionId());
        if (issued == null || !issued.binding().equals(challenge)) throw new SecurityException("Inactive challenge");
        var access = verify(DECIDE, challenge, choice.decisionId(), ids);
        if (!issued.person().equals(access.principalId())) throw new SecurityException("Correspondent changed");
        var verified = new Verified(choice, access, reviewId);
        request.decideCorrection(new ApprovalRequest.Decision(choice.decisionId(), choice.action(), issued.person(),
                challenge.challengeId(), version(), choice.reason(), ids, access.checkedAt(), verified));
        bySession.clear();
        if (choice.action() == DecisionAction.REJECT) release(Release.REJECTED);
        return new DecisionReceipt(choice.decisionId(), choice.action(), access.checkedAt(), false);
    }

    /** Stable lookup identity for use or receipt replay. Possession never grants access. */
    public synchronized Use authorization() {
        if (status() != Status.APPROVED) throw new IllegalStateException("Approval required");
        return Use.of(version(), request.decision().orElseThrow().id(), reviewId);
    }

    /** A confirmed withdrawal needs no fabricated replacement terms and never rewrites a decision. */
    public synchronized void withdraw(ApprovalVersion expected, Invalidation reason, CommandIds ids) {
        Objects.requireNonNull(reason);
        if (!version().equals(expected)) throw new IllegalArgumentException("Obsolete withdrawal");
        var decisionId = request.decision().map(ApprovalRequest.Decision::id).orElse(null);
        var now = access(WITHDRAW, expected, ids, decisionId, null, reason).checkedAt();
        if (withdrawal != null) {
            if (withdrawal != reason) throw new IllegalStateException("Withdrawal already recorded");
            return;
        }
        withdrawal = reason;
        bySession.clear();
        if (status() == Status.PENDING) {
            request.withdrawPending(now);
            release(Release.WITHDRAWN);
        } else if (status() == Status.APPROVED && outcome == null
                && reservations.state() == CorrectionReservations.State.HELD) {
            invalidate(reason, now);
        }
        // An ambiguous commit must be resolved even if all access is subsequently revoked.
    }

    private Stale invalidate(Invalidation reason, Instant at) {
        var stale = new Stale(reason);
        request.finishCorrection(stale, at);
        release(Release.STALE);
        outcome = stale;
        return stale;
    }

    /** Only an exact, freshly authorized retry can recover an earlier receipt. */
    public synchronized Outcome consume(Use use, CommandIds ids) {
        if (withdrawal != null) throw new SecurityException("Authority withdrawn");
        if (!authorization().equals(use)) throw new IllegalArgumentException("Mismatched authorization");
        boolean terminal = outcome != null;
        boolean uncertain = reservations.state() == CorrectionReservations.State.RECONCILING;
        var access = access(terminal ? APPLICATION_RECEIPT : APPLY, version(), ids, use.decisionId(), null, null);
        var next = new Attempt(use, access.principalId(), ids.idempotencyKey());
        if (attempt != null && !attempt.equals(next)) throw new IllegalStateException("Application intent conflict");
        if (outcome instanceof Applied applied) return new Applied(applied.receipt(), true);
        if (terminal) return outcome;
        if (uncertain) return Recovery.AWAITING_RECONCILIATION;

        var now = access.checkedAt();
        var facts = authority.facts(access);
        facts.requireScope(version());
        if (!version().equals(facts.current()) || !reviewId.equals(facts.reviewId())) {
            attempt = next;
            return invalidate(Invalidation.FACTS_CHANGED, now);
        }
        if (!facts.holds().equals(reservations.holds())) {
            attempt = next;
            return invalidate(Invalidation.RESERVATION_LOST, now);
        }
        requireFacts(facts, version(), now);
        if (facts.applyBefore().filter(cutoff -> !now.isBefore(cutoff)).isPresent()) {
            attempt = next;
            return invalidate(Invalidation.APPLICATION_EXPIRED, now);
        }

        authority.recheckDecision(access).require(access.command(), request.decision().orElseThrow().personId());
        attempt = next;
        attemptedAt = now;
        reservations.beginAttempt();
        // Any exception or broken receipt leaves this attempt fenced until a fresh durable lookup.
        inOwnerCall = true;
        try {
            return applied(owner.applyOnce(attempt, change(), now), now);
        } finally {
            inOwnerCall = false;
        }
    }

    private Applied applied(Receipt receipt, Instant now) {
        if (receipt == null || !attempt.equals(receipt.attempt()) || !attemptedAt.equals(receipt.appliedAt())) {
            throw new IllegalStateException("Inconsistent review receipt");
        }
        var applied = new Applied(receipt, false);
        request.finishCorrection(applied, now);
        release(Release.APPLIED);
        outcome = applied;
        return applied;
    }

    /** Reconcile under recovery authority. Never infer rollback from timeout or a missing response. */
    public synchronized Outcome reconcile(CommandIds ids) {
        if (reservations.state() != CorrectionReservations.State.RECONCILING) {
            throw new IllegalStateException("No uncertain application");
        }
        var now = access(RECONCILE, version(), ids, attempt.use().decisionId(), null, null).checkedAt();
        inOwnerCall = true;
        try {
            return switch (owner.reconcile(attempt)) {
                case Unknown ignored -> Recovery.AWAITING_RECONCILIATION;
                case Receipt committed -> applied(committed, now);
                case RolledBack rollback -> {
                    if (!attempt.equals(rollback.attempt())) throw new IllegalStateException("Unrelated rollback");
                    reservations.confirmedRollback();
                    if (withdrawal != null) yield invalidate(withdrawal, now);
                    if (rollback.permanentFailureEvidenceId() == null) yield Recovery.RETRYABLE;
                    var failed = new Failed(rollback.permanentFailureEvidenceId());
                    request.finishCorrection(failed, now);
                    release(Release.FAILED);
                    outcome = failed;
                    yield failed;
                }
            };
        } finally {
            inOwnerCall = false;
        }
    }
}
