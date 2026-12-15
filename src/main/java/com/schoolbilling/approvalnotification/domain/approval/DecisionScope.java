package com.schoolbilling.approvalnotification.domain.approval;

import java.util.Objects;
import java.util.UUID;

/**
 * References supplied by the identity and target owners for this decision attempt.
 * The domain compares them with frozen terms. The calling transaction must establish
 * the signatory's identity, active mandate, session, permissions and current revision.
 */
public record DecisionScope(UUID schoolId, UUID personId, UUID contactId, long contactVersion,
                     UUID destinationId, UUID sessionId, ApprovalKind kind, UUID targetId,
                     long targetRevision) {
    public DecisionScope {
        Objects.requireNonNull(schoolId);
        Objects.requireNonNull(personId);
        Objects.requireNonNull(contactId);
        Objects.requireNonNull(destinationId);
        Objects.requireNonNull(sessionId);
        Objects.requireNonNull(kind);
        Objects.requireNonNull(targetId);
        if (contactVersion < 1 || targetRevision < 1) {
            throw new IllegalArgumentException("Invalid scope revision");
        }
    }

    /** Outcomes only. The shared verifier must compare both frozen actors to the active correspondent. */
    public enum Comparison { SAME_PERSON, DIFFERENT_PERSON, UNRESOLVED }

    /** A veto only. Neither a caller-provided pair nor unequal UUIDs can enable a V2 decision. */
    public static void requireIndependent(Comparison requester, Comparison recorder) {
        if (requester != Comparison.DIFFERENT_PERSON || recorder != Comparison.DIFFERENT_PERSON) {
            throw new IllegalArgumentException("Independent requester and recorder comparisons required");
        }
    }

    public boolean matches(ApprovalVersion proposal) {
        // A legacy caller cannot supply the two trusted comparisons required by CorrectionReview.
        return proposal.schema() == FingerprintSchema.V1 && matchesCoordinates(proposal);
    }

    boolean matchesCoordinates(ApprovalVersion proposal) {
        return schoolId.equals(proposal.schoolId()) && kind == proposal.kind()
                && targetId.equals(proposal.targetId()) && targetRevision == proposal.targetRevision()
                && contactId.equals(proposal.contactId()) && contactVersion == proposal.contactVersion()
                && destinationId.equals(proposal.destinationId())
                && !personId.equals(proposal.requesterPersonId());
    }

    @Override
    public String toString() {
        return "DecisionScope[redacted]";
    }
}
