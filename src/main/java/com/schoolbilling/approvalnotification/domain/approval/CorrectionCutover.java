package com.schoolbilling.approvalnotification.domain.approval;

/**
 * Per-school admission policy once the owner takes the cutover fence. Existing V1 rows retain their
 * original schema. An approved but unapplied V1 effect must be reconciled before replacement.
 */
public final class CorrectionCutover {
    private CorrectionCutover() {}

    private static boolean legacyCorrection(ApprovalVersion version) {
        return version.terms() instanceof BankTerms.ObservationVerification observation
                && observation.correction() != null;
    }

    /** Required for new requests, successor versions and outstanding challenge/decision attempts after cutover. */
    public static void requireAdmissible(ApprovalVersion version) {
        if (legacyCorrection(version)) {
            throw new IllegalStateException("Legacy correction requires withdrawal or expiry before replacement");
        }
    }

    /** Run under the original request lock. Invalidate all earlier grants in the same transaction. */
    static void retire(ApprovalRequest original, ApprovalVersion expected, String reason, CommandIds ids,
                       CorrectionAuthority authority) {
        if (!legacyCorrection(expected) || !original.version().equals(expected)
                || original.status() != ApprovalRequest.Status.PENDING) {
            throw new IllegalStateException("Expected pending V1 correction required");
        }
        var command = new CorrectionAuthority.Command(CorrectionAuthority.Purpose.RETIRE_V1, expected,
                ids.idempotencyKey(), null, null, null);
        var access = authority.authorize(command);
        access.require(command);
        if (access.checkedAt().isBefore(expected.expiresAt())) {
            original.cancel(access.principalId(), expected.version(), reason, access.checkedAt());
        } else {
            original.expire(access.checkedAt());
        }
    }

    /** The owner resolves the immutable submission from the locked V1 target and revision. */
    static void requireFreshReplacement(ApprovalRequest original, ApprovalVersion first,
                                        BankCorrection.Revision originalSubmission) {
        var old = original.version();
        if (!legacyCorrection(old) || (original.status() != ApprovalRequest.Status.CANCELLED
                && original.status() != ApprovalRequest.Status.EXPIRED)
                || !(first.terms() instanceof BankCorrection change) || first.version() != 1
                || !old.schoolId().equals(first.schoolId()) || old.requestId().equals(first.requestId())
                || old.targetId().equals(first.targetId()) || first.createdAt().isBefore(original.lastTransitionAt())
                || !old.terms().accountId().equals(change.source().accountId())
                || !old.terms().workingDate().equals(change.source().businessDate())
                || old.terms().slot() != change.source().slot() || change.sourceRevision() == null
                || change.candidate().submittedAt().isBefore(original.lastTransitionAt())) {
            throw new IllegalArgumentException("Fresh linked correction required");
        }
        var observation = (BankTerms.ObservationVerification) old.terms();
        var prior = change.sourceRevision();
        if (!prior.reference().equals(originalSubmission) || prior.reference().revision() != old.targetRevision()
                || !prior.amount().equals(observation.observedAmount())
                || !prior.observedAt().equals(observation.observedAt())) {
            throw new IllegalArgumentException("Replacement must reference the original submission");
        }
    }
}
