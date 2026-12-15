package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Bank review effects have no accounting event, journal, transfer or payment variant. */
public final class CorrectionApplication {
    private CorrectionApplication() {}

    /** Authorization identity. The owner must additionally fence the same change across request lineages. */
    public record Use(UUID schoolId, UUID requestId, int version, String digest, UUID decisionId,
                      UUID changeId, BankCorrection.Revision candidate, UUID reviewId) {
        public Use {
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(requestId);
            Objects.requireNonNull(decisionId);
            Objects.requireNonNull(changeId);
            Objects.requireNonNull(candidate);
            Objects.requireNonNull(reviewId);
            if (version < 1 || !digest.matches("[0-9a-f]{64}")) throw new IllegalArgumentException("Invalid use");
        }

        static Use of(ApprovalVersion version, UUID decision, UUID reviewId) {
            var change = (BankCorrection) version.terms();
            return new Use(version.schoolId(), version.requestId(), version.version(), version.digest(), decision,
                    change.changeId(), change.candidate().reference(), reviewId);
        }

        @Override public String toString() { return "Use[redacted]"; }
    }

    /** Correlation may change between retries. Principal, operation, intent and key must not. */
    public record Attempt(Use use, UUID principalId, UUID idempotencyKey) {
        public Attempt {
            Objects.requireNonNull(use);
            Objects.requireNonNull(principalId);
            Objects.requireNonNull(idempotencyKey);
        }

        @Override public String toString() { return "Attempt[redacted]"; }
    }

    public enum Invalidation {
        AUTHORITY_WITHDRAWN, CONTACT_REPLACED, RESERVATION_LOST, FACTS_CHANGED, APPLICATION_EXPIRED
    }

    public sealed interface Outcome permits Applied, Stale, Failed, Recovery {}
    public record Applied(Receipt receipt, boolean replay) implements Outcome {
        public Applied { Objects.requireNonNull(receipt); }
    }
    public record Stale(Invalidation reason) implements Outcome {
        public Stale { Objects.requireNonNull(reason); }
    }
    public record Failed(UUID failureEvidenceId) implements Outcome {
        public Failed { Objects.requireNonNull(failureEvidenceId); }
    }
    public enum Recovery implements Outcome { AWAITING_RECONCILIATION, RETRYABLE }

    public sealed interface Resolution permits Receipt, RolledBack, Unknown {}
    public record Receipt(Attempt attempt, Instant appliedAt) implements Resolution {
        public Receipt {
            Objects.requireNonNull(attempt);
            Objects.requireNonNull(appliedAt);
        }
    }
    public enum Unknown implements Resolution { INSTANCE }
    /** A permanent failure needs independently recorded evidence of non-commit. */
    public record RolledBack(Attempt attempt, UUID permanentFailureEvidenceId) implements Resolution {
        public RolledBack { Objects.requireNonNull(attempt); }
    }

    /**
     * Restricted daily-operations port, scoped to the caller's transaction. Recheck the locked slots,
     * owner cutoff and complete dependency set at the write. Commit both selections, the review result,
     * reservations, receipt, protected audit and amendment intents atomically or throw and roll back.
     * Store authorizedAt as the receipt's effective appliedAt, including on lookup after a lost reply.
     * Reconcile on a fresh transaction before retrying. No implementation is installed here.
     */
    public interface Owner {
        Receipt applyOnce(Attempt attempt, BankCorrection terms, Instant authorizedAt);
        Resolution reconcile(Attempt attempt);
    }
}
