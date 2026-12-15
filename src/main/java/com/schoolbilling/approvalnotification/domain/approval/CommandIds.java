package com.schoolbilling.approvalnotification.domain.approval;

import java.util.Objects;
import java.util.UUID;

/** One attempt correlation and its logical command's stable retry identity. */
public record CommandIds(UUID correlationId, UUID idempotencyKey) {
    public CommandIds {
        Objects.requireNonNull(correlationId);
        Objects.requireNonNull(idempotencyKey);
    }

    @Override
    public String toString() {
        return "CommandIds[redacted]";
    }
}
