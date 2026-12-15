package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Immutable, school-bound proposal. Its digest identifies the terms, and conveys no authority. */
public record ApprovalVersion(UUID schoolId, UUID requestId, int version, UUID requesterMembershipId, UUID requesterPersonId,
                       UUID targetId, long targetRevision, UUID contactId, long contactVersion, UUID destinationId,
                       Instant createdAt, Instant expiresAt, BankTerms terms, FingerprintSchema schema) {
    /** The original constructor remains exclusively V1, even for legacy amount corrections. */
    public ApprovalVersion(UUID schoolId, UUID requestId, int version, UUID requesterMembershipId, UUID requesterPersonId,
                           UUID targetId, long targetRevision, UUID contactId, long contactVersion, UUID destinationId,
                           Instant createdAt, Instant expiresAt, BankTerms terms) {
        this(schoolId, requestId, version, requesterMembershipId, requesterPersonId, targetId, targetRevision,
                contactId, contactVersion, destinationId, createdAt, expiresAt, terms, FingerprintSchema.V1);
    }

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
        Objects.requireNonNull(schema);
        if (terms instanceof BankCorrection correction) {
            if (schema != FingerprintSchema.V2) throw new IllegalArgumentException("V2 correction required");
            FingerprintSchema.requireMicroseconds(createdAt);
            FingerprintSchema.requireMicroseconds(expiresAt);
            correction.requireReviewable(schoolId, targetId, targetRevision, createdAt);
        } else if (schema != FingerprintSchema.V1) {
            throw new IllegalArgumentException("Legacy terms require V1");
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

    /** Rebuild stored server evidence. The expected schema comes from the trusted version record. */
    public static ApprovalVersion fromCanonical(FingerprintSchema expected, byte[] bytes) {
        return BankFingerprintReader.read(expected, bytes);
    }

    public byte[] canonicalBytes() { return BankFingerprint.envelopeBytes(this); }
    public String digest() { return BankFingerprint.sha256(canonicalBytes()); }

    @Override public String toString() { return "ApprovalVersion[redacted]"; }
}
