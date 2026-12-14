package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

/** Frozen facts for two non-posting operations. Account and observation ownership are checked by the target owner. */
public sealed interface BankTerms permits BankTerms.SlotAuthorization, BankTerms.ObservationVerification, BankCorrection {
    enum Slot { MORNING, EVENING }

    /** Original recording coordinates. Corrections require independent scope on both sides. */
    UUID accountId();
    LocalDate workingDate();
    Slot slot();
    ApprovalKind kind();

    record SlotAuthorization(UUID accountId, LocalDate workingDate, Slot slot) implements BankTerms {
        public SlotAuthorization {
            Objects.requireNonNull(accountId);
            Objects.requireNonNull(workingDate);
            Objects.requireNonNull(slot);
        }

        @Override public ApprovalKind kind() { return ApprovalKind.BANK_SLOT_AUTHORIZATION; }
        @Override public String toString() { return "SlotAuthorization[redacted]"; }
    }

    record Correction(long supersedesRevision, String reason) {
        public Correction {
            ApprovalReason.requireValid(reason);
            if (supersedesRevision < 1) {
                throw new IllegalArgumentException("Invalid predecessor revision");
            }
        }

        @Override public String toString() { return "Correction[redacted]"; }
    }

    record ObservationVerification(UUID slotAuthorizationId, UUID accountId, LocalDate workingDate, Slot slot,
                                   Instant observedAt, InrAmount observedAmount, Correction correction) implements BankTerms {
        public ObservationVerification {
            Objects.requireNonNull(slotAuthorizationId);
            Objects.requireNonNull(accountId);
            Objects.requireNonNull(workingDate);
            Objects.requireNonNull(slot);
            Objects.requireNonNull(observedAt);
            Objects.requireNonNull(observedAmount);
        }

        ObservationVerification(UUID slotAuthorizationId, UUID accountId, LocalDate workingDate, Slot slot,
                                Instant observedAt, InrAmount observedAmount) {
            this(slotAuthorizationId, accountId, workingDate, slot, observedAt, observedAmount, null);
        }

        @Override public ApprovalKind kind() { return ApprovalKind.BANK_OBSERVATION_VERIFICATION; }
        @Override public String toString() { return "ObservationVerification[redacted]"; }
    }
}
