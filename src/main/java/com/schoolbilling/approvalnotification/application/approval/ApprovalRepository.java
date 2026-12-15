package com.schoolbilling.approvalnotification.application.approval;

import com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus;
import com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status;
import com.schoolbilling.approvalnotification.domain.approval.ApprovalVersion;
import com.schoolbilling.approvalnotification.domain.approval.ChallengeBinding;
import com.schoolbilling.approvalnotification.domain.approval.CommandIds;
import com.schoolbilling.approvalnotification.domain.approval.DecisionAction;
import com.schoolbilling.approvalnotification.domain.approval.DecisionScope;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * Internal transaction participant. Each call requires a freshly authorized school and purpose on
 * the caller's connection. Match every school argument against that authority before any lookup,
 * including receipt recovery. Hide foreign rows. No argument establishes authority by itself.
 *
 * Writes compare the current version, state and authoritative time under lock. Commit a successful
 * command, scoped intent receipt and audit together. REPLAY recovers the original success without
 * repeating it. Changed intent under the same key conflicts. Propagate infrastructure failures.
 */
public interface ApprovalRepository {
    enum Outcome {
        SUCCESS, REPLAY, NOT_FOUND, CONFLICT, STALE_VERSION, EXPIRED, ALREADY_CONSUMED, INVALIDATED, DENIED
    }

    record Revision(UUID schoolId, UUID requestId, int number) {
        public Revision {
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(requestId);
            if (number < 1) throw new IllegalArgumentException("Positive version required");
        }

        public static Revision of(ApprovalVersion version) {
            return new Revision(version.schoolId(), version.requestId(), version.version());
        }
    }

    record Cursor(UUID schoolId, Instant createdAt, UUID requestId) {
        public Cursor {
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(createdAt);
            Objects.requireNonNull(requestId);
        }
    }

    /** Internal snapshot. Creation is the lineage's original time even after supersession. */
    record Snapshot(ApprovalVersion version, Instant createdAt, Status status, Optional<UUID> decisionId,
                    Optional<Instant> decidedAt, Optional<ApplicationStatus> application,
                    Optional<UUID> resultId, Instant changedAt) {
        public Cursor cursor() { return new Cursor(version.schoolId(), createdAt, version.requestId()); }
        @Override public String toString() { return "Snapshot[" + status + "]"; }
    }

    record Choice(UUID decisionId, UUID challengeId, DecisionAction action, String reason) {
        public Choice {
            Objects.requireNonNull(decisionId);
            Objects.requireNonNull(challengeId);
            Objects.requireNonNull(action);
        }

        @Override public String toString() { return "Choice[" + action + "]"; }
    }

    /** Purpose-bound principal supplied by the target command. Reauthorize even for a retry. */
    record Application(Revision revision, UUID decisionId, UUID principalId) {
        public Application {
            Objects.requireNonNull(revision);
            Objects.requireNonNull(decisionId);
            Objects.requireNonNull(principalId);
        }
    }

    Optional<Snapshot> find(UUID schoolId, UUID requestId);
    Optional<ApprovalVersion> version(Revision revision);

    /** Live pending rows only. Exclusive (created_at, id) in PostgreSQL order. Limit 1..100. */
    List<Snapshot> pending(UUID schoolId, Optional<Cursor> after, int limit);

    Outcome create(Membership requester, ApprovalVersion first, CommandIds ids);
    Outcome supersede(Membership requester, Revision expected, ApprovalVersion next, CommandIds ids);
    Outcome cancel(Membership requester, Revision expected, String reason, CommandIds ids);

    /** Worker cleanup is idempotent by revision. Pending writes enforce expiry even before cleanup. */
    Outcome expire(Revision expected, UUID correlationId);

    /** Persist binding metadata and supersede the prior live generation for this verified session. */
    Outcome issue(DecisionScope scope, Revision expected, ChallengeBinding binding, CommandIds ids);

    /**
     * Verifier transaction only. Check freshly locked target facts, current mandate, proof and
     * persisted binding. Consume proof, close request and open an application on APPROVE atomically.
     */
    Outcome decide(DecisionScope scope, ApprovalVersion current, Choice choice, CommandIds ids);

    /** Confirmed change of facts under the owner's locks closes a pending application as STALE. */
    Outcome invalidate(Application application, ApprovalVersion current, CommandIds ids);

    /** Use only after rollback and durable outcome lookup for a confirmed permanent failure. */
    Outcome fail(Application application, ApprovalVersion current, CommandIds ids);

    /** The request deadline gates the decision. Any separate use cutoff comes from locked policy. */
    record TargetState(ApprovalVersion current, Optional<Instant> applyBefore) {
        public TargetState {
            Objects.requireNonNull(current);
            Objects.requireNonNull(applyBefore);
        }

        public boolean expiredAt(Instant now) {
            return applyBefore.isPresent() && !now.isBefore(applyBefore.get());
        }
    }

    /** Both calls join the owner's transaction. No independent commit, remote effect or reentry. */
    interface TargetOperation {
        TargetState lockAndRead(ApprovalVersion approved);
        UUID apply(ApprovalVersion approved);
    }

    /**
     * Serialize on the matching APPROVED decision and PENDING application. Lock and revalidate the
     * target, compare all frozen facts and check the owner's cutoff at the guarded write. Confirmed
     * changes invalidate the application. Apply once and commit its result with APPLIED or roll
     * everything back. A replay or terminal application must never invoke the operation again.
     */
    Outcome consume(Application application, CommandIds ids, TargetOperation operation);
}
