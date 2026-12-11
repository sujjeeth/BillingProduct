package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus.FAILED;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus.PENDING;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus.STALE;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.APPROVE;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.REJECT;
import static org.junit.jupiter.api.Assertions.*;

class ApprovalRequestTest {
    private final ApprovalVersion original = originalVersion();
    private final CommandIds creation = commandIds(20);
    private final ApprovalRequest request = ApprovalRequest.create(original, creation);

    @Test
    @DisplayName("A01 · New lineage has only its first version and creation identifiers")
    void createsPendingRequest() {
        assertEquals(ApprovalRequest.Status.PENDING, request.status());
        assertEquals(List.of(original), request.versions());
        assertEquals(creation, request.creationCommand());
        assertTrue(request.decision().isEmpty());
        assertTrue(request.applicationStatus().isEmpty());
        assertTrue(request.resultId().isEmpty());
    }

    @Test
    @DisplayName("A01 · A new lineage must begin at version one")
    void refusesLaterVersionAtCreation() {
        var second = version(2, 4, CREATED, original.terms());
        assertThrows(IllegalArgumentException.class, () -> ApprovalRequest.create(second, creation));
    }

    @Test
    @DisplayName("A02/A25 · Approval retains actor, decision, challenge, version and command identities")
    void approvalStartsPendingApplication() {
        decide(request, APPROVE, DECIDED);
        assertEquals(ApprovalRequest.Status.APPROVED, request.status());
        assertEquals(Optional.of(PENDING), request.applicationStatus());
        assertTrue(request.resultId().isEmpty());
        var decision = request.decision().orElseThrow();
        assertEquals(DECISION, decision.id());
        assertEquals(SIGNATORY, decision.personId());
        assertEquals(CHALLENGE, decision.challengeId());
        assertEquals(APPROVE, decision.action());
        assertEquals(original, decision.version());
        assertEquals(DECIDED, decision.decidedAt());
        assertEquals(commandIds(23), decision.commandIds());
    }

    @Test
    @DisplayName("A03/A19 · A rejected revision never opens an application or accepts a later approval")
    void rejectionIsTerminal() {
        decide(request, REJECT, DECIDED);
        assertEquals(ApprovalRequest.Status.REJECTED, request.status());
        var rejected = request.decision().orElseThrow();
        assertEquals(REJECT, rejected.action());
        assertEquals("Observed amount needs correction", rejected.reason());
        assertThrows(IllegalStateException.class, () -> decide(request, APPROVE, DECIDED));
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, original, RESULT, APPLIED));
        assertEquals(rejected, request.decision().orElseThrow());
        assertTrue(request.applicationStatus().isEmpty());
    }

    @Test
    @DisplayName("A03 · Observation rejection needs a reason and a failed decision leaves the request pending")
    void missingRejectionReasonChangesNothing() {
        assertThrows(IllegalArgumentException.class, () -> request.decide(DECISION, REJECT, scope(original),
                challenge(original, REJECT, EXPIRES), " ", commandIds(23), DECIDED));
        assertEquals(ApprovalRequest.Status.PENDING, request.status());
        assertTrue(request.decision().isEmpty());
    }

    @Test
    @DisplayName("A03/A18 · Invalid private reasons leave decision and cancellation state intact")
    void rejectsInvalidReasonWithoutChangingState() {
        String oversized = "x".repeat(501);
        assertThrows(IllegalArgumentException.class, () -> request.cancel(MEMBERSHIP, 1, oversized, DECIDED));
        assertThrows(IllegalArgumentException.class, () -> request.decide(DECISION, REJECT, scope(original),
                challenge(original, REJECT, EXPIRES), oversized, commandIds(23), DECIDED));
        assertThrows(IllegalArgumentException.class, () -> request.decide(DECISION, APPROVE, scope(original),
                challenge(original, APPROVE, EXPIRES), "Unrequested text", commandIds(23), DECIDED));
        assertTrue(request.decision().isEmpty());
        assertEquals(ApprovalRequest.Status.PENDING, request.status());
    }

    @Test
    @DisplayName("A18 · Only the requester can cancel the current version")
    void cancellationRequiresOriginalRequesterAndCurrentVersion() {
        assertThrows(IllegalArgumentException.class, () -> request.cancel(id(45), 1, "Withdraw", DECIDED));
        assertThrows(IllegalArgumentException.class, () -> request.cancel(MEMBERSHIP, 2, "Withdraw", DECIDED));
        assertEquals(ApprovalRequest.Status.PENDING, request.status());
        request.cancel(MEMBERSHIP, 1, "Withdraw", DECIDED);
        assertEquals(ApprovalRequest.Status.CANCELLED, request.status());
        assertEquals(Optional.of("Withdraw"), request.cancellationReason());
        assertThrows(IllegalStateException.class, () -> decide(request, APPROVE, DECIDED));
        assertTrue(request.decision().isEmpty());
        assertTrue(request.applicationStatus().isEmpty());
    }

    @Test
    @DisplayName("A09 · Request deadline excludes the exact expiry instant even before cleanup")
    void expiryBoundaryRejectsLateDecision() {
        assertThrows(IllegalStateException.class, () -> request.expire(EXPIRES.minusNanos(1)));
        assertThrows(IllegalStateException.class, () -> decide(request, APPROVE, EXPIRES));
        request.expire(EXPIRES);
        assertEquals(ApprovalRequest.Status.EXPIRED, request.status());
        request.expire(EXPIRES.plusSeconds(1));
        assertThrows(IllegalStateException.class, () -> decide(request, APPROVE, EXPIRES.plusSeconds(1)));
        assertTrue(request.decision().isEmpty());
    }

    @Test
    @DisplayName("A09/A10 · Decision just before both deadlines is eligible")
    void allowsDecisionImmediatelyBeforeExpiry() {
        decide(request, APPROVE, EXPIRES.minusNanos(1));
        assertEquals(ApprovalRequest.Status.APPROVED, request.status());
        assertThrows(IllegalStateException.class, () -> request.expire(EXPIRES));
    }

    @Test
    @DisplayName("A19/A21 · A terminal decision cannot be replaced by a repeat or opposite action")
    void refusesDuplicateOrOppositeDecision() {
        decide(request, APPROVE, DECIDED);
        var receipt = request.decision();
        assertThrows(IllegalStateException.class, () -> decide(request, APPROVE, DECIDED));
        assertThrows(IllegalStateException.class, () -> decide(request, REJECT, DECIDED));
        assertEquals(receipt, request.decision());
        assertEquals(Optional.of(PENDING), request.applicationStatus());
    }

    @Test
    @DisplayName("A15/A31 · Updated terms require a fresh review of a new immutable version")
    void supersedesWithoutChangingPreviouslyReviewedTerms() {
        var historyBefore = request.versions();
        var oldChallenge = challenge(original, APPROVE, EXPIRES);
        Instant revisedAt = CREATED.plusSeconds(1);
        var revised = version(2, 5, revisedAt, observation("995.00"));
        request.supersede(revised, revisedAt);
        assertEquals(List.of(original), historyBefore);
        assertEquals(List.of(original, revised), request.versions());
        assertThrows(UnsupportedOperationException.class, () -> request.versions().clear());
        assertThrows(IllegalArgumentException.class, () -> request.decide(DECISION, APPROVE,
                scope(revised), oldChallenge, null, commandIds(23), DECIDED));
        assertTrue(request.decision().isEmpty());
        decide(request, APPROVE, DECIDED);
        assertEquals(revised, request.decision().orElseThrow().version());
    }

    @Test
    @DisplayName("A15 · Cannot skip a request version, go back a target revision or revise a final request")
    void enforcesSuccessorOrder() {
        var skipped = version(3, 5, DECIDED, observation("995.00"));
        var olderTarget = version(2, 3, DECIDED, observation("995.00"));
        assertThrows(IllegalArgumentException.class, () -> request.supersede(skipped, DECIDED));
        assertThrows(IllegalArgumentException.class, () -> request.supersede(olderTarget, DECIDED));
        decide(request, APPROVE, DECIDED);
        var successor = version(2, 5, DECIDED, observation("995.00"));
        assertThrows(IllegalStateException.class, () -> request.supersede(successor, APPLIED));
        assertEquals(List.of(original), request.versions());
    }

    @Test
    @DisplayName("A22 · Re-reading the applied receipt preserves its committed result identity")
    void recordsApplicationSeparatelyAndRefusesSecondResult() {
        decide(request, APPROVE, DECIDED);
        request.recordApplied(DECISION, original, RESULT, APPLIED);
        request.recordApplied(DECISION, original, RESULT, APPLIED.plusSeconds(5));
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, original, id(52), APPLIED));
        assertEquals(Optional.of(ApprovalRequest.ApplicationStatus.APPLIED), request.applicationStatus());
        assertEquals(Optional.of(RESULT), request.resultId());
        assertEquals(ApprovalRequest.Status.APPROVED, request.status());
    }

    @Test
    @DisplayName("A22/A26 · Application requires an existing matching approved decision and request version")
    void applicationRejectsMissingOrMismatchedDecisionAndVersion() {
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, original, RESULT, APPLIED));
        decide(request, APPROVE, DECIDED);
        assertThrows(IllegalStateException.class, () -> request.recordApplied(id(53), original, RESULT, APPLIED));
        var wrongVersion = version(2, 4, CREATED, original.terms());
        assertThrows(IllegalArgumentException.class, () -> request.recordApplied(DECISION, wrongVersion, RESULT, APPLIED));
        assertEquals(Optional.of(PENDING), request.applicationStatus());
        assertTrue(request.resultId().isEmpty());
    }

    @Test
    @DisplayName("A16 · A changed target revision can only produce a stale outcome")
    void staleTargetCannotApply() {
        decide(request, APPROVE, DECIDED);
        var changed = version(1, 5, CREATED, original.terms());
        assertThrows(IllegalStateException.class, () -> request.recordStale(DECISION, original, APPLIED));
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, changed, RESULT, APPLIED));
        request.recordStale(DECISION, changed, APPLIED);
        assertEquals(Optional.of(STALE), request.applicationStatus());
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, original, RESULT, APPLIED));
        assertEquals(ApprovalRequest.Status.APPROVED, request.status());
        assertTrue(request.resultId().isEmpty());
    }

    @Test
    @DisplayName("A16 · Changed observed amount cannot apply even with the same externally supplied revision")
    void originalDecisionCannotApplyChangedTerms() {
        decide(request, APPROVE, DECIDED);
        var modified = version(1, 4, CREATED, observation("995.00"));
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, modified, RESULT, APPLIED));
        assertEquals(Optional.of(PENDING), request.applicationStatus());
    }

    @Test
    @DisplayName("A23 · A known permanent application failure closes only the application")
    void recordsPermanentFailure() {
        decide(request, APPROVE, DECIDED);
        request.recordFailure(DECISION, original, false, APPLIED);
        assertEquals(Optional.of(FAILED), request.applicationStatus());
        assertEquals(ApprovalRequest.Status.APPROVED, request.status());
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, original, RESULT, APPLIED));
        assertTrue(request.resultId().isEmpty());
    }

    @Test
    @DisplayName("A24 · A transient application failure remains eligible for the same result")
    void transientFailureAllowsRetry() {
        decide(request, APPROVE, DECIDED);
        request.recordFailure(DECISION, original, true, APPLIED);
        assertEquals(Optional.of(PENDING), request.applicationStatus());
        assertTrue(request.resultId().isEmpty());
        request.recordApplied(DECISION, original, RESULT, APPLIED.plusSeconds(1));
        assertEquals(Optional.of(RESULT), request.resultId());
    }

    @Test
    @DisplayName("A09/A22 · A result timestamp cannot predate its approval decision")
    void rejectsBackdatedApplication() {
        decide(request, APPROVE, DECIDED);
        assertThrows(IllegalArgumentException.class,
                () -> request.recordApplied(DECISION, original, RESULT, DECIDED.minusNanos(1)));
        assertEquals(Optional.of(PENDING), request.applicationStatus());
    }

    @Test
    @DisplayName("A28/A31 · Slot authority and verification of an observed amount use different approval intents")
    void manualSlotApprovalCannotDecideSubmittedObservation() {
        var slot = new BankTerms.SlotAuthorization(ACCOUNT, WORKING_DATE, BankTerms.Slot.MORNING);
        var slotVersion = new ApprovalVersion(SCHOOL, id(34), 1, MEMBERSHIP, REQUESTER_PERSON, id(35),
                1, CONTACT, 1, DESTINATION, CREATED.minusSeconds(90), EXPIRES, slot);
        var slotRequest = ApprovalRequest.create(slotVersion, commandIds(36));
        var slotChallenge = challenge(slotVersion, APPROVE, EXPIRES);
        var slotTime = CREATED.minusSeconds(60);
        slotRequest.decide(id(38), APPROVE, scope(slotVersion), slotChallenge, null, commandIds(39), slotTime);
        slotRequest.recordApplied(id(38), slotVersion, SLOT_AUTHORIZATION, slotTime.plusSeconds(1));

        assertThrows(IllegalArgumentException.class, () -> request.decide(DECISION, APPROVE, scope(original),
                slotChallenge, null, commandIds(23), DECIDED));
        decide(request, APPROVE, DECIDED);
        assertEquals(Optional.of(SLOT_AUTHORIZATION), slotRequest.resultId());
        assertEquals(Optional.of(PENDING), request.applicationStatus());
        assertEquals(observation("990.00"), request.version().terms());
    }
}
