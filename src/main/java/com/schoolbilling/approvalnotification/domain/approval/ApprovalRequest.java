package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/** A single request lineage. Its caller owns authorization, serialization and durable receipts. */
public final class ApprovalRequest {
    public enum Status { PENDING, APPROVED, REJECTED, CANCELLED, EXPIRED }
    public enum ApplicationStatus { PENDING, APPLIED, STALE, FAILED }

    record Decision(UUID id, DecisionAction action, UUID personId, UUID challengeId,
                    ApprovalVersion version, String reason, CommandIds commandIds, Instant decidedAt,
                    CorrectionReview.Verified verified) {
        Decision(UUID id, DecisionAction action, UUID personId, UUID challengeId,
                 ApprovalVersion version, String reason, CommandIds commandIds, Instant decidedAt) {
            this(id, action, personId, challengeId, version, reason, commandIds, decidedAt, null);
        }

        Decision {
            Objects.requireNonNull(id);
            Objects.requireNonNull(action);
            Objects.requireNonNull(personId);
            Objects.requireNonNull(challengeId);
            Objects.requireNonNull(version);
            Objects.requireNonNull(commandIds);
            Objects.requireNonNull(decidedAt);
            if ((version.schema() == FingerprintSchema.V2) != (verified != null)) {
                throw new IllegalArgumentException("Decision evidence must match the fingerprint schema");
            }
            if (verified != null) verified.require(id, action, personId, challengeId, version, reason, commandIds, decidedAt);
            if (personId.equals(version.requesterPersonId()) || decidedAt.isBefore(version.createdAt())
                    || !decidedAt.isBefore(version.expiresAt())) {
                throw new IllegalArgumentException("Invalid decision evidence");
            }
            if (action == DecisionAction.APPROVE && reason != null) {
                throw new IllegalArgumentException("Unexpected approval reason");
            }
            if (action == DecisionAction.REJECT
                    && (reason != null || version.kind() == ApprovalKind.BANK_OBSERVATION_VERIFICATION)) {
                ApprovalReason.requireValid(reason);
            }
        }

        @Override
        public String toString() {
            return "Decision[" + action + "]";
        }
    }

    private final ArrayList<ApprovalVersion> versions = new ArrayList<>();
    private final CommandIds creationCommand;
    private Status status = Status.PENDING;
    private Decision decision;
    private ApplicationStatus application;
    private UUID resultId;
    private String cancellationReason;
    private Instant lastTransitionAt;

    private ApprovalRequest(ApprovalVersion first, CommandIds creationCommand) {
        if (first.version() != 1) {
            throw new IllegalArgumentException("A new request must begin at version one");
        }
        this.creationCommand = Objects.requireNonNull(creationCommand);
        versions.add(first);
        lastTransitionAt = first.createdAt();
    }

    static ApprovalRequest create(ApprovalVersion first, CommandIds ids) {
        return new ApprovalRequest(Objects.requireNonNull(first), ids);
    }

    ApprovalVersion version() { return versions.getLast(); }
    List<ApprovalVersion> versions() { return List.copyOf(versions); }
    CommandIds creationCommand() { return creationCommand; }
    Status status() { return status; }
    Optional<Decision> decision() { return Optional.ofNullable(decision); }
    Optional<ApplicationStatus> applicationStatus() { return Optional.ofNullable(application); }
    Optional<UUID> resultId() { return Optional.ofNullable(resultId); }
    Optional<String> cancellationReason() { return Optional.ofNullable(cancellationReason); }
    Instant lastTransitionAt() { return lastTransitionAt; }

    void supersede(ApprovalVersion next, Instant at) {
        requireLivePending(at);
        requireSameTarget(next);
        var previous = version();
        if (previous.schema() == FingerprintSchema.V2 && !previous.terms().equals(next.terms())) {
            throw new IllegalArgumentException("Changed correction facts require a new change and request");
        }
        if ((long) next.version() != (long) previous.version() + 1
                || next.targetRevision() < previous.targetRevision()
                || (next.contactId().equals(previous.contactId()) && next.contactVersion() < previous.contactVersion())
                || next.createdAt().isBefore(lastTransitionAt) || next.createdAt().isAfter(at)
                || !at.isBefore(next.expiresAt())) {
            throw new IllegalArgumentException("Inconsistent successor version");
        }
        versions.add(next);
        lastTransitionAt = at;
    }

    void cancel(UUID requesterMembershipId, int expectedVersion, String reason, Instant at) {
        requireLivePending(at);
        if (!version().requesterMembershipId().equals(requesterMembershipId)
                || expectedVersion != version().version()) {
            throw new IllegalArgumentException("Cancellation binding mismatch");
        }
        cancellationReason = ApprovalReason.requireValid(reason);
        status = Status.CANCELLED;
        lastTransitionAt = at;
    }

    void expire(Instant at) {
        requireChronology(at);
        if (status == Status.EXPIRED) {
            return;
        }
        if (status != Status.PENDING || at.isBefore(version().expiresAt())) {
            throw new IllegalStateException("Request cannot expire at this time");
        }
        status = Status.EXPIRED;
        lastTransitionAt = at;
    }

    void decide(UUID decisionId, DecisionAction action, DecisionScope scope, ChallengeBinding challenge,
                String reason, CommandIds ids, Instant at) {
        requireLivePending(at);
        challenge.requireEligible(version(), action, scope, at);
        Decision outcome = new Decision(decisionId, action, scope.personId(), challenge.challengeId(),
                version(), reason, ids, at);
        close(outcome);
    }

    void decideCorrection(Decision outcome) {
        requireLivePending(outcome.decidedAt());
        if (outcome.verified() == null || !version().equals(outcome.version())) {
            throw new IllegalArgumentException("Verified current correction required");
        }
        close(outcome);
    }

    private void close(Decision outcome) {
        decision = outcome;
        if (outcome.action() == DecisionAction.APPROVE) {
            status = Status.APPROVED;
            application = ApplicationStatus.PENDING;
        } else {
            status = Status.REJECTED;
        }
        lastTransitionAt = outcome.decidedAt();
    }

    /** A verified system disposition is distinct from requester cancellation. */
    void withdrawPending(Instant at) {
        requireChronology(at);
        if (version().schema() != FingerprintSchema.V2 || status != Status.PENDING) {
            throw new IllegalStateException("Pending correction required");
        }
        status = Status.CANCELLED;
        lastTransitionAt = at;
    }

    void finishCorrection(CorrectionApplication.Outcome outcome, Instant at) {
        requireChronology(at);
        if (version().schema() != FingerprintSchema.V2 || status != Status.APPROVED) {
            throw new IllegalStateException("Approved correction required");
        }
        requirePendingApplication();
        switch (outcome) {
            case CorrectionApplication.Applied applied -> {
                var use = applied.receipt().attempt().use();
                if (applied.replay() || !use.equals(CorrectionApplication.Use.of(version(), decision.id(),
                        decision.verified().reviewId()))) {
                    throw new IllegalArgumentException("Wrong correction effect");
                }
                resultId = use.reviewId();
                application = ApplicationStatus.APPLIED;
            }
            case CorrectionApplication.Stale ignored -> application = ApplicationStatus.STALE;
            case CorrectionApplication.Failed ignored -> application = ApplicationStatus.FAILED;
            case CorrectionApplication.Recovery ignored -> throw new IllegalArgumentException("Unresolved application");
        }
        lastTransitionAt = at;
    }

    /** Records the owner's result. Only its transaction may commit the effect and this receipt. */
    void recordApplied(UUID decisionId, ApprovalVersion current, UUID result, Instant at) {
        requireApplicationBinding(decisionId, current, at);
        Objects.requireNonNull(result);
        requireMatchingFacts(current);
        if (application == ApplicationStatus.APPLIED && result.equals(resultId)) {
            return;
        }
        requirePendingApplication();
        resultId = result;
        application = ApplicationStatus.APPLIED;
        lastTransitionAt = at;
    }

    /** The caller must have established obsolescence under the target's locks. */
    void recordStale(UUID decisionId, ApprovalVersion current, Instant at) {
        requireApplicationBinding(decisionId, current, at);
        requirePendingApplication();
        if (current.equals(version())) {
            throw new IllegalStateException("Stale outcome requires changed facts");
        }
        application = ApplicationStatus.STALE;
        lastTransitionAt = at;
    }

    /** Call only after rollback and durable outcome lookup. An unknown outcome is not a failure. */
    void recordFailure(UUID decisionId, ApprovalVersion current, boolean retryable, Instant at) {
        requireApplicationBinding(decisionId, current, at);
        requirePendingApplication();
        requireMatchingFacts(current);
        if (!retryable) {
            application = ApplicationStatus.FAILED;
        }
        lastTransitionAt = at;
    }

    private void requireLivePending(Instant at) {
        requireChronology(at);
        if (status != Status.PENDING || !at.isBefore(version().expiresAt())) {
            throw new IllegalStateException("Request is not eligible for a pending transition");
        }
    }

    private void requireChronology(Instant at) {
        if (Objects.requireNonNull(at).isBefore(lastTransitionAt)) {
            throw new IllegalArgumentException("Transition predates request state");
        }
    }

    private void requireApplicationBinding(UUID decisionId, ApprovalVersion current, Instant at) {
        requireChronology(at);
        if (version().schema() != FingerprintSchema.V1 || status != Status.APPROVED || !decision.id().equals(decisionId)) {
            throw new IllegalStateException("Matching approved decision required");
        }
        requireSameTarget(current);
        if (current.version() != version().version()) {
            throw new IllegalArgumentException("Application request version mismatch");
        }
    }

    private void requirePendingApplication() {
        if (application != ApplicationStatus.PENDING) {
            throw new IllegalStateException("Application is already terminal");
        }
    }

    private void requireMatchingFacts(ApprovalVersion current) {
        if (!version().equals(current)) {
            throw new IllegalStateException("Approved facts have changed");
        }
    }

    private void requireSameTarget(ApprovalVersion candidate) {
        var current = version();
        if (!current.schoolId().equals(candidate.schoolId()) || !current.requestId().equals(candidate.requestId())
                || !current.requesterMembershipId().equals(candidate.requesterMembershipId())
                || !current.requesterPersonId().equals(candidate.requesterPersonId())
                || !current.targetId().equals(candidate.targetId()) || current.kind() != candidate.kind()
                || current.schema() != candidate.schema()) {
            throw new IllegalArgumentException("Request lineage or target mismatch");
        }
    }

}
