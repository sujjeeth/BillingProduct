package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintSchema.requireMicroseconds;

/**
 * Immutable post-reservation, pre-application evidence supplied by daily operations.
 * Authority references identify evidence to recheck. They confer no permissions.
 */
public record BankCorrection(UUID changeId, Mode mode, boolean historical, String reason, UUID recorderPersonId,
                             Side source, Side destination, Observation sourceRevision, Candidate candidate,
                             Revision sourceSelectionAfter, UUID lateAuthorityApplicationId,
                             UUID historicalPermissionGrantId, CorrectionManifest manifest) implements BankTerms {
    public enum Mode { AMOUNT, MOVE_ACCOUNT, MOVE_SLOT, MOVE_ACCOUNT_AND_SLOT, HISTORICAL_FIRST_ENTRY }

    public record Revision(UUID id, long revision) {
        public Revision {
            Objects.requireNonNull(id);
            if (revision < 1) throw new IllegalArgumentException("Positive observation revision required");
        }

        @Override public String toString() { return "Revision[redacted]"; }
    }

    /** Effective may be absent even when submitted history exists. */
    public record Side(UUID schoolId, UUID accountId, UUID dayId, LocalDate businessDate, UUID slotId, Slot slot,
                       UUID policyId, long policyRevision, long aggregateVersion, Revision effective,
                       UUID reservationId, UUID slotAuthorityApplicationId) {
        public Side {
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(accountId);
            Objects.requireNonNull(dayId);
            Objects.requireNonNull(businessDate);
            Objects.requireNonNull(slotId);
            Objects.requireNonNull(slot);
            Objects.requireNonNull(policyId);
            Objects.requireNonNull(reservationId);
            Objects.requireNonNull(slotAuthorityApplicationId);
            if (policyRevision < 1 || aggregateVersion < 1) {
                throw new IllegalArgumentException("Invalid policy or reserved slot version");
            }
        }

        @Override public String toString() { return "Side[redacted]"; }
    }

    public record Observation(Revision reference, InrAmount amount, Instant observedAt) {
        public Observation {
            Objects.requireNonNull(reference);
            Objects.requireNonNull(amount);
            requireMicroseconds(observedAt);
        }

        @Override public String toString() { return "Observation[redacted]"; }
    }

    /** A predecessor belongs to this candidate's slot. A move links its source separately. */
    public record Candidate(Observation observation, Instant submittedAt, Revision predecessor) {
        public Candidate {
            Objects.requireNonNull(observation);
            requireMicroseconds(submittedAt);
            if (observation.observedAt().isAfter(submittedAt)) {
                throw new IllegalArgumentException("Observation must exist before submission");
            }
        }

        public Revision reference() { return observation.reference(); }

        @Override public String toString() { return "Candidate[redacted]"; }
    }

    public BankCorrection {
        Objects.requireNonNull(changeId);
        Objects.requireNonNull(mode);
        ApprovalReason.requireValid(reason);
        Objects.requireNonNull(recorderPersonId);
        Objects.requireNonNull(source);
        Objects.requireNonNull(destination);
        Objects.requireNonNull(candidate);
        Objects.requireNonNull(manifest);
        if (!source.schoolId().equals(destination.schoolId()) || !source.dayId().equals(destination.dayId())
                || !source.businessDate().equals(destination.businessDate())) {
            throw new IllegalArgumentException("Correction requires the same school and business day");
        }
        boolean hasClosedBaseline = !manifest.closings().isEmpty();
        if (historical != (historicalPermissionGrantId != null) || historical != hasClosedBaseline
                || manifest.closings().stream().anyMatch(c -> !source.dayId().equals(c.dayId()))) {
            throw new IllegalArgumentException("Inconsistent historical grant or closing baseline");
        }
        if (lateAuthorityApplicationId != null
                && !destination.slotAuthorityApplicationId().equals(lateAuthorityApplicationId)) {
            throw new IllegalArgumentException("Late authority must cover the candidate slot");
        }
        if (mode == Mode.HISTORICAL_FIRST_ENTRY) {
            if (!historical || sourceRevision != null || source.effective() != null
                    || candidate.reference().revision() != 1 || lateAuthorityApplicationId == null) {
                throw new IllegalArgumentException("First entry requires a historical gap and exact late authority");
            }
        } else {
            if (sourceRevision == null || sourceRevision.observedAt().isAfter(candidate.submittedAt())) {
                throw new IllegalArgumentException("Existing observation evidence required");
            }
            requireDistinctCandidate(sourceRevision.reference(), source.effective(), candidate.reference());
        }

        switch (mode) {
            case AMOUNT, HISTORICAL_FIRST_ENTRY -> {
                if (!source.equals(destination) || !candidate.reference().equals(sourceSelectionAfter)) {
                    throw new IllegalArgumentException("In-place change requires one slot and one result");
                }
                if (mode == Mode.AMOUNT && (!sourceRevision.reference().equals(candidate.predecessor())
                        || candidate.reference().revision() <= sourceRevision.reference().revision()
                        || (source.effective() != null && candidate.reference().revision() <= source.effective().revision()))) {
                    throw new IllegalArgumentException("Invalid in-place predecessor or successor");
                }
            }
            case MOVE_ACCOUNT, MOVE_SLOT, MOVE_ACCOUNT_AND_SLOT -> {
                requireMove(mode, source, destination);
                requireRemainingSelection(source.effective(), sourceRevision.reference(),
                        candidate.reference(), sourceSelectionAfter);
            }
        }
        if (mode != Mode.AMOUNT && candidate.predecessor() != null) {
            throw new IllegalArgumentException("Unexpected destination predecessor");
        }
    }

    private static void requireDistinctCandidate(Revision submitted, Revision effective, Revision next) {
        if (next.id().equals(submitted.id()) || (effective != null && next.id().equals(effective.id()))) {
            throw new IllegalArgumentException("Candidate must identify a new observation");
        }
        if (effective != null && (effective.revision() > submitted.revision()
                || effective.id().equals(submitted.id()) != (effective.revision() == submitted.revision()))) {
            throw new IllegalArgumentException("Inconsistent source revision identity");
        }
    }

    private static void requireRemainingSelection(Revision effective, Revision submitted, Revision candidate,
                                                  Revision remaining) {
        // Moving an unverified submission cannot erase the different verified selection or fill a gap.
        if (!submitted.equals(effective)) {
            if (!Objects.equals(remaining, effective)) {
                throw new IllegalArgumentException("Preserve the unaffected source baseline");
            }
        } else if (remaining != null && (remaining.revision() >= submitted.revision()
                || remaining.id().equals(submitted.id()) || remaining.id().equals(candidate.id()))) {
            throw new IllegalArgumentException("Remaining evidence must be an earlier distinct source observation");
        }
        // Only the owner under lock can establish that a named earlier selection is still eligible.
    }

    private static void requireMove(Mode mode, Side source, Side destination) {
        boolean accountChanged = !source.accountId().equals(destination.accountId());
        boolean labelChanged = source.slot() != destination.slot();
        if (accountChanged != (mode != Mode.MOVE_SLOT) || labelChanged != (mode != Mode.MOVE_ACCOUNT)
                || source.slotId().equals(destination.slotId()) || destination.effective() != null
                || source.reservationId().equals(destination.reservationId())
                || source.slotAuthorityApplicationId().equals(destination.slotAuthorityApplicationId())) {
            throw new IllegalArgumentException("Move requires the exact coordinates and a separately reserved vacant slot");
        }
    }

    void requireReviewable(UUID school, UUID target, long targetRevision, Instant createdAt) {
        if (!source.schoolId().equals(school) || !changeId.equals(target)
                || candidate.reference().revision() != targetRevision || candidate.submittedAt().isAfter(createdAt)) {
            throw new IllegalArgumentException("Change, candidate or review time mismatch");
        }
    }

    public Revision destinationSelectionAfter() { return candidate.reference(); }
    @Override public UUID accountId() { return source.accountId(); }
    @Override public LocalDate workingDate() { return source.businessDate(); }
    @Override public Slot slot() { return source.slot(); }
    @Override public ApprovalKind kind() { return ApprovalKind.BANK_OBSERVATION_VERIFICATION; }
    @Override public String toString() { return "BankCorrection[redacted]"; }
}
