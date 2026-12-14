package com.schoolbilling.approvalnotification.domain.approval;

import org.junit.jupiter.api.Test;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionCutover.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.APPROVE;
import static org.junit.jupiter.api.Assertions.*;

class CorrectionCutoverTest {
    private final CorrectionScenario s = new CorrectionScenario("amount");
    private final ApprovalVersion next = s.current;
    private final BankCorrection.Revision submitted = s.change().sourceRevision().reference();
    private final ApprovalVersion old = new ApprovalVersion(next.schoolId(), id(60), 1, next.requesterMembershipId(),
            next.requesterPersonId(), id(61), 2, next.contactId(), next.contactVersion(), next.destinationId(),
            s.now.minusSeconds(120), s.now.plusSeconds(600),
            new BankTerms.ObservationVerification(id(62), s.change().accountId(), s.change().workingDate(),
                    s.change().slot(), s.change().sourceRevision().observedAt(), observation("994.50").observedAmount(),
                    new BankTerms.Correction(1, "Verify reading")));
    private final ApprovalRequest pending = ApprovalRequest.create(old, commandIds(71));

    @Test void onlyLegacyCorrectionsAreFencedOnSchoolCutover() {
        assertThrows(IllegalStateException.class, () -> requireAdmissible(old));
        assertDoesNotThrow(() -> requireAdmissible(originalVersion()));
        assertDoesNotThrow(() -> requireAdmissible(version(1, 1, CREATED,
                new BankTerms.SlotAuthorization(ACCOUNT, WORKING_DATE, BankTerms.Slot.MORNING))));
        assertDoesNotThrow(() -> requireAdmissible(next));
        assertThrows(IllegalStateException.class, () -> CorrectionReview.open(old, commandIds(72), s, s));
    }

    @Test void retirementLeavesOriginalEvidenceAndDoesNotTransferChallengeOrRequest() {
        var bytes = old.canonicalBytes();
        var proof = challenge(old, APPROVE, old.expiresAt());
        assertThrows(IllegalArgumentException.class, () -> requireFreshReplacement(pending, next, submitted));
        retire(pending, old, "Replace under V2", commandIds(72), s);
        assertEquals(CANCELLED, pending.status());
        assertArrayEquals(bytes, pending.version().canonicalBytes());
        assertDoesNotThrow(() -> requireFreshReplacement(pending, next, submitted));
        assertFalse(proof.matchesVersion(next));
        assertThrows(IllegalStateException.class, () -> pending.decide(DECISION, APPROVE, scope(old), proof,
                null, commandIds(73), s.now));
        assertThrows(IllegalArgumentException.class, () -> s.open().issue(proof, commandIds(80)));
        assertEquals(PENDING, s.review.status());
    }

    @Test void noCutoverBypassForMissingCancellationAuthorityOrWrongGeneration() {
        s.denied = CorrectionAuthority.Purpose.RETIRE_V1;
        assertThrows(SecurityException.class, () -> retire(pending, old, "Withdraw", commandIds(72), s));
        assertThrows(IllegalStateException.class, () -> retire(pending, next, "Withdraw", commandIds(72), s));
        assertEquals(PENDING, pending.status());
        s.denied = null;
        s.now = old.expiresAt();
        retire(pending, old, null, commandIds(72), s);
        assertEquals(EXPIRED, pending.status());
        assertThrows(IllegalArgumentException.class, () -> requireFreshReplacement(pending, next, submitted));
    }

    @Test void sameSlotCannotHideADifferentOriginalSubmission() {
        retire(pending, old, "Review again", commandIds(72), s);
        var wrongRow = new BankCorrection.Revision(id(700), submitted.revision());
        assertThrows(IllegalArgumentException.class, () -> requireFreshReplacement(pending, next, wrongRow));
        var input = FingerprintFixtures.fixture("v2-amount");
        var source = FingerprintFixtures.child(FingerprintFixtures.child(input, "materialTerms"), "sourceRevision");
        source.put("amount", "994.51");
        var altered = ApprovalVersion.fromCanonical(FingerprintSchema.V2, FingerprintFixtures.sortedJson(input));
        assertThrows(IllegalArgumentException.class, () -> requireFreshReplacement(pending, altered, submitted));
    }

    @Test void decisionWinningTheRaceBlocksCutoverUntilReconciled() {
        pending.decide(DECISION, APPROVE, scope(old), challenge(old, APPROVE, old.expiresAt()), null,
                commandIds(78), s.now);
        assertThrows(IllegalStateException.class, () -> retire(pending, old, "Replace", commandIds(79), s));
        assertThrows(IllegalArgumentException.class, () -> requireFreshReplacement(pending, next, submitted));
        assertEquals(APPROVED, pending.status());
        assertEquals(ApprovalRequest.ApplicationStatus.PENDING, pending.applicationStatus().orElseThrow());
    }
}
