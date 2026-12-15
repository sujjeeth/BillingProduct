package com.schoolbilling.approvalnotification.domain.approval;

import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/** One indivisible set. Daily operations owns the corresponding rows and slot uniqueness. */
public final class CorrectionReservations {
    public enum State { HELD, RECONCILING, RELEASED }
    public enum Release { APPLIED, REJECTED, CANCELLED, EXPIRED, WITHDRAWN, STALE, FAILED }

    public record Hold(UUID schoolId, UUID changeId, UUID slotId, UUID reservationId, long aggregateVersion) {
        public Hold {
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(changeId);
            Objects.requireNonNull(slotId);
            Objects.requireNonNull(reservationId);
            if (aggregateVersion < 1) throw new IllegalArgumentException("Invalid reserved version");
        }

        private static Hold of(UUID changeId, BankCorrection.Side side) {
            return new Hold(side.schoolId(), changeId, side.slotId(), side.reservationId(), side.aggregateVersion());
        }
    }

    private final Set<Hold> holds;
    private State state = State.HELD;
    private Release disposition;

    CorrectionReservations(BankCorrection change) {
        var source = Hold.of(change.changeId(), change.source());
        var destination = Hold.of(change.changeId(), change.destination());
        holds = source.equals(destination) ? Set.of(source) : Set.of(source, destination);
    }

    public Set<Hold> holds() { return holds; }
    public State state() { return state; }
    public Release disposition() { return disposition; }

    void requireHeld(Set<Hold> live) {
        if (state != State.HELD || !holds.equals(live)) {
            throw new IllegalStateException("Exact live correction reservations required");
        }
    }

    void beginAttempt() {
        requireHeld(holds);
        state = State.RECONCILING;
    }

    void confirmedRollback() {
        if (state != State.RECONCILING) throw new IllegalStateException("No attempt to reconcile");
        state = State.HELD;
    }

    void release(Release reason) {
        if (state == State.RELEASED || (state == State.RECONCILING && reason != Release.APPLIED)) {
            throw new IllegalStateException("Released or unresolved reservations");
        }
        disposition = Objects.requireNonNull(reason);
        state = State.RELEASED;
    }
}
