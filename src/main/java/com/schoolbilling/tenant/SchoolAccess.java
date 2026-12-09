package com.schoolbilling.tenant;

import java.util.UUID;
import java.util.function.Function;

/** Only entry point for operations that need a verified school transaction. */
public interface SchoolAccess {
    record Membership(UUID schoolId, UUID membershipId, String role) {}
    <T> T read(UUID subject, UUID selection, Function<Membership, T> operation);
    <T> T write(UUID subject, UUID selection, Function<Membership, T> operation);
}
