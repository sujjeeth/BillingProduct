package com.schoolbilling.tenant;

import java.util.UUID;
import java.util.function.Function;

/** Only entry point for operations that need a verified school transaction. */
public interface SchoolAccess {
    record Membership(UUID schoolId, UUID membershipId, String role) {}
    enum AccountStatus { ACTIVE, INACTIVE }
    enum Role { ACCOUNTANT }
    enum Decision { GRANTED, DENIED, UNAVAILABLE }

    /** Internal attribution for this transaction. Never use a saved snapshot to authorize a later call. */
    interface Accountant {
        UUID userId();
        AccountStatus status();
        Membership membership();
        Role role();

        /** Recheck a server-selected operation now. A positive result conveys no approval authority. */
        Decision decide(Permission permission);
    }

    <T> T readAsAccountant(UUID subject, UUID selection, Function<Accountant, T> operation);
    <T> T writeAsAccountant(UUID subject, UUID selection, Function<Accountant, T> operation);

    default <T> T read(UUID subject, UUID selection, Function<Membership, T> operation) {
        return readAsAccountant(subject, selection, actor -> operation.apply(actor.membership()));
    }

    default <T> T write(UUID subject, UUID selection, Function<Membership, T> operation) {
        return writeAsAccountant(subject, selection, actor -> operation.apply(actor.membership()));
    }
}
