package com.schoolbilling.approvalnotification.domain.approval;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.commandIds;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.id;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.originalVersion;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionApplication.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionAuthority.Purpose;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionReservations.Release;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionReservations.State.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.APPROVE;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static org.junit.jupiter.api.Assertions.*;

class CorrectionApplicationTest {
    private final CorrectionScenario s = new CorrectionScenario("move");

    @ParameterizedTest
    @ValueSource(strings = {"amount", "account", "slot", "move", "first"})
    void approveOnlyOpensPendingAndOneTypedResultReleasesAllHolds(String name) {
        var trial = new CorrectionScenario(name);
        var review = trial.approve();
        assertEquals(Status.APPROVED, review.status());
        assertEquals(PENDING, review.applicationStatus().orElseThrow());
        assertEquals(HELD, review.reservationState());
        assertEquals(0, trial.applications);
        // Request expiry alone cannot expire a decision. Delegation has its own validity window.
        if (trial.delegation.isEmpty()) trial.now = trial.current.expiresAt().plusSeconds(1);
        var result = assertInstanceOf(Applied.class, trial.consume());
        assertFalse(result.replay());
        assertEquals(review.authorization(), result.receipt().attempt().use());
        assertEquals(trial.reviewId, result.receipt().attempt().use().reviewId());
        assertEquals(trial.change().candidate().reference(), result.receipt().attempt().use().candidate());
        assertEquals(APPLIED, review.applicationStatus().orElseThrow());
        assertEquals(RELEASED, review.reservationState());
        assertEquals(Release.APPLIED, review.releaseReason());
        var retry = review.consume(review.authorization(), new CommandIds(id(880), commandIds(424).idempotencyKey()));
        assertEquals(new Applied(result.receipt(), true), retry);
        assertThrows(IllegalStateException.class, () -> review.consume(review.authorization(), commandIds(444)));
        assertThrows(IllegalStateException.class, () -> review.reconcile(commandIds(445)));
        assertEquals(1, trial.applications);
    }

    @Test void changedUseOrCallerCannotConsumeOrRetrieveReceipt() {
        var review = s.approve();
        var use = review.authorization();
        var foreign = new Use(id(230), use.requestId(), use.version(), use.digest(), use.decisionId(), use.changeId(),
                use.candidate(), use.reviewId());
        assertThrows(IllegalArgumentException.class, () -> review.consume(foreign, commandIds(424)));
        var wrongReview = new Use(use.schoolId(), use.requestId(), use.version(), use.digest(), use.decisionId(),
                use.changeId(), use.candidate(), id(555));
        assertThrows(IllegalArgumentException.class, () -> review.consume(wrongReview, commandIds(424)));
        s.denied = Purpose.APPLY;
        assertThrows(SecurityException.class, s::consume);
        assertEquals(0, s.applications);
        s.denied = null;
        s.consume();
        s.ownerId = id(550);
        assertThrows(IllegalStateException.class, s::consume);
        s.denied = Purpose.APPLICATION_RECEIPT;
        assertThrows(SecurityException.class, s::consume);
        assertEquals(1, s.applications);
    }

    @Test void applicationDeadlineIsExclusive() {
        var review = s.approve();
        s.cutoff = Optional.of(s.now);
        assertEquals(new Stale(Invalidation.APPLICATION_EXPIRED), s.consume());
        assertEquals(STALE, review.applicationStatus().orElseThrow());
        assertEquals(Release.STALE, review.releaseReason());
        assertEquals(0, s.applications);
    }

    @Test void aMissingMoveReservationInvalidatesBothSidesAndCannotBeRestoredByReplay() {
        var review = s.approve();
        var holds = s.holds;
        s.holds = Set.of(holds.iterator().next());
        var stale = new Stale(Invalidation.RESERVATION_LOST);
        assertEquals(stale, s.consume());
        s.holds = holds;
        assertEquals(stale, s.consume());
        assertEquals(RELEASED, review.reservationState());
        assertEquals(0, s.applications);
    }

    @ParameterizedTest
    @ValueSource(strings = {"closing", "report", "newReport", "amount", "policy", "contact"})
    void frozenSnapshotSubstitutionCannotReachTheOwner(String field) {
        var review = s.approve();
        var data = fixture("v2-published");
        var terms = child(data, "materialTerms");
        var manifest = child(terms, "manifest");
        switch (field) {
            case "closing" -> rows(manifest, "closings").getFirst().put("snapshotDigest", "a".repeat(64));
            case "report" -> rows(manifest, "reports").getFirst().put("documentDigest", "f".repeat(64));
            case "newReport" -> {
                var report = new java.util.HashMap<>(rows(manifest, "reports").getFirst());
                report.put("runId", id(700).toString());
                report.put("snapshotId", id(701).toString());
                rows(manifest, "reports").add(report);
            }
            case "amount" -> child(terms, "candidate").put("amount", "0.00");
            case "policy" -> child(terms, "destination").put("policyRevision", 3);
            case "contact" -> data.put("contactVersion", 4);
            default -> fail();
        }
        terms.put("manifestDigest", sha256(ProposedBankVector.manifestBytes(manifest)));
        s.current = ApprovalVersion.fromCanonical(FingerprintSchema.V2, sortedJson(data));
        assertEquals(new Stale(Invalidation.FACTS_CHANGED), s.consume());
        assertEquals(STALE, review.applicationStatus().orElseThrow());
        assertEquals(Status.APPROVED, review.status());
        assertEquals(0, s.applications);
    }

    @Test void unrelatedEvidenceIsDeniedWithoutInvalidatingAnotherTenant() {
        var review = s.approve();
        s.current = originalVersion();
        assertThrows(SecurityException.class, s::consume);
        assertEquals(HELD, review.reservationState());
        assertEquals(PENDING, review.applicationStatus().orElseThrow());
    }

    @Test void pendingWithdrawalNeedsCurrentAuthorityAndNoReplacementFacts() {
        var review = s.open();
        review.issue(s.proof(APPROVE), commandIds(10));
        var revoked = Invalidation.AUTHORITY_WITHDRAWN;
        s.denied = Purpose.WITHDRAW;
        assertThrows(SecurityException.class, () -> review.withdraw(s.current, revoked, commandIds(20)));
        assertThrows(IllegalArgumentException.class, () -> review.withdraw(s.renewal(), revoked, commandIds(20)));
        assertEquals(Status.PENDING, review.status());
        s.denied = null;
        review.withdraw(s.current, revoked, commandIds(20));
        review.withdraw(s.current, revoked, commandIds(20));
        assertEquals(Status.CANCELLED, review.status());
        assertEquals(Release.WITHDRAWN, review.releaseReason());
        assertEquals(revoked, review.withdrawalReason());
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), commandIds(22)));
        assertThrows(IllegalStateException.class, () -> review.renew(s.renewal(), commandIds(24)));
    }

    @ParameterizedTest
    @EnumSource(Invalidation.class)
    void withdrawalAfterDecisionPreservesTheDecisionAndFencesAllUse(Invalidation reason) {
        var review = s.approve();
        var authorization = review.authorization();
        review.withdraw(s.current, reason, commandIds(26));
        assertEquals(authorization, review.authorization());
        assertEquals(Status.APPROVED, review.status());
        assertEquals(STALE, review.applicationStatus().orElseThrow());
        assertEquals(Release.STALE, review.releaseReason());
        assertThrows(SecurityException.class, s::consume);
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), commandIds(422)));
        assertEquals(0, s.applications);
    }

    @Test void rotationAfterCommitCannotRewriteTheResultOrDiscloseItsReceipt() {
        var review = s.approve();
        s.consume();
        review.withdraw(s.current, Invalidation.CONTACT_REPLACED, commandIds(26));
        assertThrows(SecurityException.class, s::consume);
        assertEquals(APPLIED, review.applicationStatus().orElseThrow());
        assertEquals(Release.APPLIED, review.releaseReason());
        assertEquals(1, s.applications);
    }

    private CorrectionReview uncertain() {
        var review = s.approve();
        s.apply = ignored -> { throw new IllegalStateException("Lost acknowledgement"); };
        assertThrows(IllegalStateException.class, s::consume);
        assertEquals(RECONCILING, review.reservationState());
        assertEquals(PENDING, review.applicationStatus().orElseThrow());
        assertEquals(Recovery.AWAITING_RECONCILIATION, s.consume());
        assertEquals(1, s.applications);
        return review;
    }

    @Test void unknownOutcomeRetainsReservationsUntilAConfirmedRollbackAndExactRetry() {
        var review = uncertain();
        assertEquals(Recovery.AWAITING_RECONCILIATION, review.reconcile(commandIds(30)));
        assertEquals(RECONCILING, review.reservationState());
        s.lookup = new RolledBack(s.last, null);
        assertEquals(Recovery.RETRYABLE, review.reconcile(commandIds(31)));
        assertEquals(HELD, review.reservationState());
        assertThrows(IllegalStateException.class, () -> review.consume(review.authorization(), commandIds(33)));
        var original = s.last;
        s.apply = a -> new Receipt(a, s.now);
        assertInstanceOf(Applied.class, s.consume());
        assertEquals(original, s.last);
        assertEquals(2, s.applications);
    }

    @Test void confirmedPermanentFailureReleasesOnlyAfterDurableLookup() {
        var review = uncertain();
        s.lookup = new RolledBack(s.last, id(99));
        s.denied = Purpose.RECONCILE;
        assertThrows(SecurityException.class, () -> review.reconcile(commandIds(10)));
        assertEquals(RECONCILING, review.reservationState());
        s.denied = null;
        var failed = new Failed(id(99));
        assertEquals(failed, review.reconcile(commandIds(12)));
        assertEquals(FAILED, review.applicationStatus().orElseThrow());
        assertEquals(Release.FAILED, review.releaseReason());
        assertEquals(failed, s.consume());
        assertEquals(1, s.applications);
    }

    @Test void withdrawalDuringAmbiguityWaitsForLookupAndFencesRolledBackUse() {
        var review = uncertain();
        review.withdraw(s.current, Invalidation.AUTHORITY_WITHDRAWN, commandIds(10));
        assertEquals(RECONCILING, review.reservationState());
        s.lookup = new RolledBack(s.last, null);
        assertEquals(new Stale(Invalidation.AUTHORITY_WITHDRAWN), review.reconcile(commandIds(12)));
        assertEquals(Release.STALE, review.releaseReason());
        assertThrows(SecurityException.class, s::consume);
    }

    @Test void aCommittedReceiptWinsEvenIfTheContactWasWithdrawnDuringRecovery() {
        var review = uncertain();
        var committed = new Receipt(s.last, s.now);
        s.now = s.now.plusSeconds(1);
        review.withdraw(s.current, Invalidation.CONTACT_REPLACED, commandIds(10));
        s.lookup = committed;
        assertEquals(new Applied(committed, false), review.reconcile(commandIds(12)));
        assertEquals(Release.APPLIED, review.releaseReason());
        assertThrows(SecurityException.class, s::consume);
        assertEquals(1, s.applications);
    }

    @Test void recoveryCannotAcceptANewEffectAfterWithdrawal() {
        var review = uncertain();
        s.now = s.now.plusSeconds(1);
        review.withdraw(s.current, Invalidation.CONTACT_REPLACED, commandIds(10));
        assertThrows(IllegalStateException.class,
                () -> review.withdraw(s.current, Invalidation.RESERVATION_LOST, commandIds(10)));
        s.now = s.now.plusSeconds(1);
        s.lookup = new Receipt(s.last, s.now);
        assertThrows(IllegalStateException.class, () -> review.reconcile(commandIds(11)));
        assertEquals(RECONCILING, review.reservationState());
        assertEquals(PENDING, review.applicationStatus().orElseThrow());
        assertEquals(1, s.applications);
    }

    @Test void unrelatedReceiptsAndRollbackEvidenceNeverFreeReservations() {
        var review = s.approve();
        s.apply = a -> new Receipt(new Attempt(a.use(), id(66), a.idempotencyKey()), s.now);
        assertThrows(IllegalStateException.class, s::consume);
        var wrong = new Attempt(s.last.use(), s.ownerId, id(888));
        s.lookup = new RolledBack(wrong, id(889));
        assertThrows(IllegalStateException.class, () -> review.reconcile(commandIds(10)));
        s.lookup = new Receipt(wrong, s.now);
        assertThrows(IllegalStateException.class, () -> review.reconcile(commandIds(11)));
        s.lookup = new Receipt(s.last, s.now.minusSeconds(1));
        assertThrows(IllegalStateException.class, () -> review.reconcile(commandIds(12)));
        assertEquals(RECONCILING, review.reservationState());
        s.lookup = new Receipt(s.last, s.now);
        review.reconcile(commandIds(13));
        assertTrue(assertInstanceOf(Applied.class, s.consume()).replay());
        assertEquals(1, s.applications);
    }

    @Test void noOwnerReentryCanConsumeOrReleaseAnInFlightAttempt() {
        var review = s.approve();
        s.apply = attempt -> {
            assertThrows(IllegalStateException.class, s::consume);
            assertThrows(IllegalStateException.class, () -> review.reconcile(commandIds(88)));
            assertThrows(IllegalStateException.class,
                    () -> review.withdraw(s.current, Invalidation.RESERVATION_LOST, commandIds(77)));
            return new Receipt(attempt, s.now);
        };
        s.consume();
        assertEquals(1, s.applications);
        assertEquals(APPLIED, review.applicationStatus().orElseThrow());
    }

    @Test void twoLocalDeliveryAttemptsWithOneKeyReachTheOwnerOnce() throws Exception {
        s.approve();
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var left = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return s.consume();
            });
            var right = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return s.consume();
            });
            var first = assertInstanceOf(Applied.class, left.get(10, TimeUnit.SECONDS));
            var second = assertInstanceOf(Applied.class, right.get(10, TimeUnit.SECONDS));
            assertEquals(first.receipt(), second.receipt());
            assertTrue(List.of(first.replay(), second.replay()).containsAll(List.of(true, false)));
        }
        assertEquals(1, s.applications);
    }
}
