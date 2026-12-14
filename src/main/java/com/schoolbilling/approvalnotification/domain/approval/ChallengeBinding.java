package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

/** A challenge reference and its immutable bindings. Contains no authenticator or delivery material. */
public record ChallengeBinding(UUID challengeId, UUID sessionId, UUID schoolId, UUID requestId,
                        int version, String digest, UUID contactId, long contactVersion,
                        UUID destinationId, DecisionAction action, Instant expiresAt) {
    private static final Pattern SHA256_HEX = Pattern.compile("[0-9a-f]{64}");

    public ChallengeBinding {
        Objects.requireNonNull(challengeId);
        Objects.requireNonNull(sessionId);
        Objects.requireNonNull(schoolId);
        Objects.requireNonNull(requestId);
        Objects.requireNonNull(digest);
        Objects.requireNonNull(contactId);
        Objects.requireNonNull(destinationId);
        Objects.requireNonNull(action);
        Objects.requireNonNull(expiresAt);
        if (version < 1 || contactVersion < 1 || !SHA256_HEX.matcher(digest).matches()) {
            throw new IllegalArgumentException("Invalid challenge binding");
        }
    }

    /** Binding equality alone never establishes eligibility. */
    public boolean matchesVersion(ApprovalVersion proposal) {
        return schoolId.equals(proposal.schoolId()) && requestId.equals(proposal.requestId())
                && version == proposal.version() && digest.equals(proposal.digest())
                && contactId.equals(proposal.contactId()) && contactVersion == proposal.contactVersion()
                && destinationId.equals(proposal.destinationId());
    }

    public void requireEligible(ApprovalVersion proposal, DecisionAction choice, DecisionScope scope, Instant at) {
        Objects.requireNonNull(proposal);
        Objects.requireNonNull(choice);
        Objects.requireNonNull(scope);
        Objects.requireNonNull(at);
        boolean sameRecipient = sessionId.equals(scope.sessionId()) && contactId.equals(scope.contactId())
                && contactVersion == scope.contactVersion() && destinationId.equals(scope.destinationId());
        boolean validTime = !at.isBefore(proposal.createdAt()) && at.isBefore(expiresAt)
                && !expiresAt.isAfter(proposal.expiresAt());
        if (!matchesVersion(proposal) || !sameRecipient || choice != action || !validTime || !scope.matches(proposal)) {
            throw new IllegalArgumentException("Decision does not match a current approval challenge");
        }
    }

    @Override
    public String toString() {
        return "ChallengeBinding[redacted]";
    }
}
