package com.schoolbilling.approvalnotification.domain.approval;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;
import tools.jackson.core.json.JsonWriteFeature;
import tools.jackson.databind.json.JsonMapper;

/** Immutable, school-bound proposal. Its digest identifies the terms, and conveys no authority. */
public record ApprovalVersion(UUID schoolId, UUID requestId, int version, UUID requesterMembershipId, UUID requesterPersonId,
                       UUID targetId, long targetRevision, UUID contactId, long contactVersion, UUID destinationId,
                       Instant createdAt, Instant expiresAt, BankTerms terms) {
    private static final JsonMapper JSON = JsonMapper.builder()
            .disable(JsonWriteFeature.ESCAPE_FORWARD_SLASHES, JsonWriteFeature.ESCAPE_NON_ASCII,
                    JsonWriteFeature.WRITE_HEX_UPPER_CASE)
            .build();

    public ApprovalVersion {
        Objects.requireNonNull(schoolId);
        Objects.requireNonNull(requestId);
        Objects.requireNonNull(requesterMembershipId);
        Objects.requireNonNull(requesterPersonId);
        Objects.requireNonNull(targetId);
        Objects.requireNonNull(contactId);
        Objects.requireNonNull(destinationId);
        Objects.requireNonNull(createdAt);
        Objects.requireNonNull(expiresAt);
        Objects.requireNonNull(terms);
        if (version < 1 || targetRevision < 1 || contactVersion < 1 || !createdAt.isBefore(expiresAt)) {
            throw new IllegalArgumentException("Invalid version or validity interval");
        }
        if (terms instanceof BankTerms.ObservationVerification observation) {
            if (observation.observedAt().isAfter(createdAt)) {
                throw new IllegalArgumentException("Observation must exist before review");
            }
            if (observation.correction() != null && observation.correction().supersedesRevision() >= targetRevision) {
                throw new IllegalArgumentException("A correction requires an earlier observation revision");
            }
        }
    }

    public ApprovalKind kind() { return terms.kind(); }

    /** Provisional bank-only v1. Every JSON object uses lexicographic field order. */
    public String digest() {
        var envelope = new TreeMap<String, Object>();
        envelope.put("schema", "approval-bank-v1");
        envelope.put("schoolId", schoolId.toString());
        envelope.put("requestId", requestId.toString());
        envelope.put("version", version);
        envelope.put("requesterMembershipId", requesterMembershipId.toString());
        envelope.put("requesterPersonId", requesterPersonId.toString());
        envelope.put("targetId", targetId.toString());
        envelope.put("targetRevision", targetRevision);
        envelope.put("kind", kind().name());
        envelope.put("contactId", contactId.toString());
        envelope.put("contactVersion", contactVersion);
        envelope.put("destinationId", destinationId.toString());
        envelope.put("createdAt", createdAt.toString());
        envelope.put("expiresAt", expiresAt.toString());
        envelope.put("financialImpact", null);
        envelope.put("materialTerms", materialFields());
        byte[] bytes = JSON.writeValueAsString(envelope).getBytes(StandardCharsets.UTF_8);
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException("SHA-256 unavailable", unavailable);
        }
    }

    private Map<String, Object> materialFields() {
        var fields = new TreeMap<String, Object>();
        fields.put("accountId", terms.accountId().toString());
        fields.put("workingDate", terms.workingDate().toString());
        fields.put("slot", terms.slot().name());
        switch (terms) {
            case BankTerms.SlotAuthorization ignored -> { /* The purpose is bound by the envelope kind. */ }
            case BankTerms.ObservationVerification observation -> {
                fields.put("slotAuthorizationId", observation.slotAuthorizationId().toString());
                fields.put("observedAt", observation.observedAt().toString());
                fields.put("observedAmount", observation.observedAmount().value().toPlainString());
                fields.put("currency", "INR");
                var correction = observation.correction();
                if (correction != null) {
                    fields.put("correction", new TreeMap<>(Map.of(
                            "supersedesRevision", correction.supersedesRevision(), "reason", correction.reason())));
                }
            }
        }
        return fields;
    }

    @Override public String toString() { return "ApprovalVersion[redacted]"; }
}
