package com.schoolbilling.approvalnotification.domain.approval;

import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionAuthority.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionReservations.Release;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionScope.Comparison.*;
import static org.junit.jupiter.api.Assertions.*;

class CorrectionAuthorityTest {
    private final CorrectionScenario s = new CorrectionScenario("move");

    @Test void noServiceOrIncompleteServiceFailsClosed() {
        assertThrows(SecurityException.class, () -> CorrectionReview.open(s.current, commandIds(1),
                CorrectionAuthority.unavailable(), s));
        assertThrows(SecurityException.class, () -> CorrectionReview.open(s.current, commandIds(2), s::authorize, s));
        var partial = new CorrectionAuthority() {
            @Override public Access authorize(Command command) { return s.authorize(command); }
            @Override public Facts facts(Access access) { return s.facts(access); }
        };
        var review = CorrectionReview.open(s.current, commandIds(3), partial, s);
        assertThrows(SecurityException.class, () -> review.issue(s.proof(APPROVE), commandIds(4)));
        assertEquals(PENDING, review.status());
    }

    @ParameterizedTest
    @EnumSource(value = DecisionScope.Comparison.class, names = {"SAME_PERSON", "UNRESOLVED"})
    void vetoesEachHumanAtIssueAndAgainAtDecision(DecisionScope.Comparison result) {
        var delegated = new CorrectionScenario("amount");
        var review = delegated.open();
        delegated.recorder = result;
        assertThrows(IllegalArgumentException.class, () -> review.issue(delegated.proof(APPROVE), commandIds(2)));
        delegated.recorder = DIFFERENT_PERSON;
        delegated.requester = result;
        assertThrows(IllegalArgumentException.class, () -> review.issue(delegated.proof(APPROVE), commandIds(2)));
        delegated.requester = DIFFERENT_PERSON;
        review.issue(delegated.proof(APPROVE), commandIds(2));
        delegated.requester = result;
        assertThrows(IllegalArgumentException.class, () -> review.decide(delegated.choice(APPROVE), commandIds(3)));
        delegated.requester = DIFFERENT_PERSON;
        delegated.recorder = result;
        assertThrows(IllegalArgumentException.class, () -> review.decide(delegated.choice(APPROVE), commandIds(3)));
        assertEquals(PENDING, review.status());
    }

    @Test void sameIdentifierOrMissingComparisonCannotOverrideTheVeto() {
        var d = new CorrectionScenario("amount");
        var review = d.open();
        d.person = d.current.requesterPersonId();
        assertThrows(SecurityException.class, () -> review.issue(d.proof(APPROVE), commandIds(1)));
        d.person = d.change().recorderPersonId();
        assertThrows(SecurityException.class, () -> review.issue(d.proof(APPROVE), commandIds(1)));
        d.person = SIGNATORY;
        d.recorder = null;
        assertThrows(IllegalArgumentException.class, () -> review.issue(d.proof(APPROVE), commandIds(1)));
    }

    @ParameterizedTest
    @EnumSource(value = DecisionScope.Comparison.class, names = {"SAME_PERSON", "UNRESOLVED"})
    void rechecksBothIdentitiesAtUseWithoutReplayingProof(DecisionScope.Comparison denied) {
        var d = new CorrectionScenario("amount");
        var review = d.approve();
        d.recorder = denied;
        assertThrows(IllegalArgumentException.class, d::consume);
        d.recorder = DIFFERENT_PERSON;
        d.requester = denied;
        assertThrows(IllegalArgumentException.class, d::consume);
        d.requester = DIFFERENT_PERSON;
        d.person = id(571);
        assertThrows(SecurityException.class, d::consume);
        assertEquals(2, d.proofs);
        assertEquals(0, d.applications);
        assertEquals(CorrectionReservations.State.HELD, review.reservationState());
        assertEquals(APPROVED, review.status());
    }

    @Test void aVerifierThatCannotRevalidateTheDecisionCannotApplyIt() {
        var partial = new CorrectionAuthority() {
            @Override public Access authorize(Command command) { return s.authorize(command); }
            @Override public Facts facts(Access access) { return s.facts(access); }
            @Override public Verifier verify(Command command) { return s.verify(command); }
        };
        var review = CorrectionReview.open(s.current, commandIds(1), partial, s);
        review.issue(s.proof(APPROVE), commandIds(2));
        review.decide(s.choice(APPROVE), commandIds(3));
        assertThrows(SecurityException.class, () -> review.consume(review.authorization(), commandIds(4)));
        assertEquals(0, s.applications);
        assertEquals(CorrectionReservations.State.HELD, review.reservationState());
    }

    @Test void swappingTheOwnersOfTwoSignedSnapshotsCannotPassWithAnUnchangedAccountSet() {
        var review = s.approve();
        var first = s.change().source().accountId();
        var second = s.change().destination().accountId();
        s.closingAccounts.replaceAll((key, account) -> account.equals(first) ? second : first);
        assertThrows(SecurityException.class, s::consume);
        assertEquals(0, s.applications);
        assertEquals(CorrectionReservations.State.HELD, review.reservationState());
    }

    @Test void wrongPurposeForeignSchoolAndInsufficientAccountCoverageAreDenied() {
        s.binding = c -> new Command(Purpose.EXPIRE, c.version(), c.key(), null, null, null);
        assertThrows(SecurityException.class, s::open);
        s.binding = c -> new Command(c.purpose(), originalVersion(), c.key(), null, null, null);
        assertThrows(SecurityException.class, s::open);
        s.binding = c -> c;
        s.accounts = Set.of(s.change().source().accountId());
        assertThrows(SecurityException.class, s::open);
        s.accounts = Set.of(s.change().destination().accountId());
        assertThrows(SecurityException.class, s::open);
        assertEquals(0, s.factReads);
    }

    @Test void failedAccessDoesNotReadProtectedRowsOrAttemptProof() {
        var review = s.open();
        s.denied = Purpose.ISSUE;
        assertThrows(SecurityException.class, () -> review.issue(s.proof(APPROVE), commandIds(8)));
        assertEquals(1, s.factReads);
        assertEquals(0, s.proofs);
        s.denied = null;
        review.issue(s.proof(APPROVE), commandIds(8));
        review.decide(s.choice(APPROVE), commandIds(10));
        s.denied = Purpose.APPLY;
        assertThrows(SecurityException.class, s::consume);
        assertEquals(3, s.factReads);
        assertEquals(0, s.applications);
    }

    @Test void bothAppliedSlotGrantsAndTrueRemainingSelectionAreRequired() {
        s.slots.remove(s.change().destination().slotAuthorityApplicationId());
        assertThrows(SecurityException.class, s::open);
        var a = new CorrectionScenario("account");
        a.remaining = Optional.empty();
        assertThrows(SecurityException.class, a::open);
        var gap = new CorrectionScenario("move");
        gap.remaining = Optional.of(gap.change().source().effective());
        assertThrows(SecurityException.class, gap::open);
    }

    @Test void aHistoricalFlagCannotOverrideTheLockedDayOrTheActualClosingInventory() {
        s.day = Day.OPEN;
        assertThrows(SecurityException.class, s::open);
        s.day = Day.UNRESOLVED;
        assertThrows(SecurityException.class, s::open);
        s.day = Day.CLOSED;
        s.historical = id(200);
        assertThrows(SecurityException.class, s::open);
        s.historical = s.change().historicalPermissionGrantId();
        s.closingAccounts.replaceAll((k, v) -> s.change().source().accountId());
        assertThrows(SecurityException.class, s::open);
        s.closingAccounts.clear();
        assertThrows(SecurityException.class, s::open);
        var a = new CorrectionScenario("account");
        a.day = Day.CLOSED;
        assertThrows(SecurityException.class, a::open);
    }

    @Test void lateGrantCannotBeInferredFromOrdinaryOrHistoricalPermission() {
        var first = new CorrectionScenario("first");
        var g = first.late.orElseThrow();
        first.late = Optional.empty();
        assertThrows(SecurityException.class, first::open);
        first.late = Optional.of(new LateGrant(g.applicationId(), g.schoolId(), g.slotId(), g.observedAt(),
                observation("0.01").observedAmount(), g.reason()));
        assertThrows(SecurityException.class, first::open);
        first.late = Optional.of(new LateGrant(g.applicationId(), g.schoolId(), g.slotId(), g.observedAt(),
                g.amount(), "different reason"));
        assertThrows(SecurityException.class, first::open);
        first.late = Optional.of(g);
        first.timing = Timing.TIMELY;
        assertThrows(SecurityException.class, first::open);
        s.timing = Timing.LATE;
        assertThrows(SecurityException.class, s::open);
        s.timing = Timing.UNRESOLVED;
        assertThrows(SecurityException.class, s::open);
    }

    @Test void delegationIsDirectScopedTimeBoundAndPinnedAcrossAttempts() {
        var d = new CorrectionScenario("amount");
        var original = d.delegation;
        d.delegation = Optional.empty();
        assertThrows(SecurityException.class, d::open);
        d.delegation = Optional.of(d.delegate(id(8), id(9), d.now, d.sessionExpiry));
        assertThrows(SecurityException.class, d::open);
        d.delegation = Optional.of(d.delegate(id(8), d.current.requesterMembershipId(), d.now.plusSeconds(1), d.sessionExpiry));
        assertThrows(SecurityException.class, d::open);
        d.delegation = original;
        d.approve();
        d.delegation = Optional.of(d.delegate(id(9), d.current.requesterMembershipId(), d.now, d.sessionExpiry));
        assertThrows(SecurityException.class, d::consume);
        d.delegation = original;
        d.now = d.sessionExpiry;
        assertThrows(SecurityException.class, d::consume);
        assertEquals(0, d.applications);
    }

    @Test void wrongRecipientSessionAndExpiryBlockUseBeforeRecordingDecision() {
        var review = s.open();
        s.signatory = ignored -> scope(originalVersion());
        assertThrows(SecurityException.class, () -> review.issue(s.proof(APPROVE), commandIds(1)));
        s.signatory = ignored -> scope(s.current);
        s.sessionExpiry = s.now.plusSeconds(10);
        assertThrows(SecurityException.class, () -> review.issue(s.proof(APPROVE), commandIds(1)));
        s.sessionExpiry = s.current.expiresAt();
        review.issue(s.proof(APPROVE), commandIds(1));
        s.now = s.proof(APPROVE).expiresAt();
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), commandIds(2)));
        assertEquals(PENDING, review.status());
    }

    @Test void sameSessionReplacementAndRenewalFenceEarlierProofWithoutReleasingHolds() {
        var review = s.open();
        var first = s.proof(APPROVE);
        review.issue(first, commandIds(1));
        review.issue(first, commandIds(1));
        var second = new ChallengeBinding(id(50), first.sessionId(), first.schoolId(), first.requestId(),
                first.version(), first.digest(), first.contactId(), first.contactVersion(), first.destinationId(),
                REJECT, first.expiresAt());
        review.issue(second, commandIds(2));
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), commandIds(3)));
        assertThrows(IllegalStateException.class, () -> review.issue(first, commandIds(1)));
        assertThrows(IllegalStateException.class, () -> review.issue(first, commandIds(4)));
        s.current = s.renewal();
        assertThrows(IllegalArgumentException.class, () -> review.renew(s.current, commandIds(6)));
        s.reviewId = id(51);
        review.renew(s.current, commandIds(6));
        assertEquals(2, review.version().version());
        assertEquals(CorrectionReservations.State.HELD, review.reservationState());
        assertThrows(SecurityException.class, () -> review.issue(s.proof(APPROVE), commandIds(8)));
        assertThrows(SecurityException.class, () -> review.decide(
                new CorrectionReview.Choice(DECISION, second, REJECT, "Invalid"), commandIds(9)));
        assertThrows(IllegalArgumentException.class, () -> review.expire(1, commandIds(10)));
        assertThrows(IllegalArgumentException.class, () -> review.cancel(1, "Stale", commandIds(11)));
        review.cancel(2, "Withdraw", commandIds(12));
        assertEquals(Release.CANCELLED, review.releaseReason());
    }

    @Test void expiredAndCancelledRequestsReleaseOnlyOnce() {
        var review = s.open();
        assertThrows(IllegalStateException.class, () -> review.expire(1, commandIds(2)));
        s.now = s.current.expiresAt();
        assertThrows(IllegalStateException.class, () -> review.issue(s.proof(APPROVE), commandIds(1)));
        review.expire(1, commandIds(3));
        review.expire(1, commandIds(4));
        assertEquals(EXPIRED, review.status());
        assertEquals(Release.EXPIRED, review.releaseReason());
        assertThrows(IllegalStateException.class, () -> review.cancel(1, "Too late", commandIds(5)));
    }

    private ChallengeBinding freshProof(int challenge, int session, DecisionAction action) {
        var c = s.proof(action);
        return new ChallengeBinding(id(challenge), id(session), c.schoolId(), c.requestId(), c.version(),
                c.digest(), c.contactId(), c.contactVersion(), c.destinationId(), action, c.expiresAt());
    }

    @Test void aSessionCannotChangeIdentityOrMoveItsClockBackwards() {
        var review = s.open();
        s.now = s.now.plusSeconds(15);
        review.issue(s.proof(APPROVE), commandIds(1));
        s.person = id(99);
        assertThrows(SecurityException.class, () -> review.issue(freshProof(52, 9, APPROVE), commandIds(2)));
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), commandIds(3)));
        s.person = SIGNATORY;
        s.now = s.now.minusSeconds(1);
        assertThrows(IllegalArgumentException.class, () -> review.decide(s.choice(APPROVE), commandIds(3)));
        assertEquals(PENDING, review.status());
    }

    @Test void additionalRenewalsCannotRecycleAReviewAndRequireANewVerifiedSession() {
        var review = s.open();
        var initial = s.reviewId;
        review.issue(s.proof(APPROVE), commandIds(1));
        s.current = s.renewal();
        s.reviewId = id(61);
        review.renew(s.current, commandIds(2));
        review.renew(s.current, commandIds(2));
        s.current = s.renewal();
        s.reviewId = initial;
        assertThrows(IllegalArgumentException.class, () -> review.renew(s.current, commandIds(3)));
        s.reviewId = id(62);
        assertThrows(IllegalStateException.class, () -> review.renew(s.current, commandIds(2)));
        review.renew(s.current, commandIds(3));
        var fresh = freshProof(55, 56, APPROVE);
        review.issue(fresh, commandIds(4));
        review.decide(new CorrectionReview.Choice(DECISION, fresh, APPROVE, null), commandIds(5));
        assertEquals(id(62), review.authorization().reviewId());
        assertEquals(3, review.authorization().version());
    }

    @Test void onlyTheOriginalAuthorizedCancellationCanReplay() {
        var review = s.open();
        review.cancel(1, "Withdraw", commandIds(8));
        review.cancel(1, "Withdraw", commandIds(8));
        assertThrows(IllegalStateException.class, () -> review.cancel(1, "Changed", commandIds(8)));
        assertThrows(IllegalStateException.class, () -> review.cancel(1, "Withdraw", commandIds(9)));
        s.denied = Purpose.CANCEL;
        assertThrows(SecurityException.class, () -> review.cancel(1, "Withdraw", commandIds(8)));
        assertEquals(Release.CANCELLED, review.releaseReason());
    }

    @ParameterizedTest
    @EnumSource(DecisionAction.class)
    void oppositeSessionChoiceCanNeverOverrideTheWinner(DecisionAction winner) {
        var review = s.open();
        var approve = s.choice(APPROVE);
        var reject = new CorrectionReview.Choice(id(74), freshProof(72, 73, REJECT), REJECT, "Incorrect");
        review.issue(approve.challenge(), commandIds(1));
        review.issue(reject.challenge(), commandIds(2));
        review.decide(winner == APPROVE ? approve : reject, commandIds(3));
        assertThrows(IllegalStateException.class,
                () -> review.decide(winner == APPROVE ? reject : approve, commandIds(4)));
        assertThrows(IllegalStateException.class, () -> review.cancel(1, "Too late", commandIds(5)));
        assertEquals(winner == APPROVE ? APPROVED : REJECTED, review.status());
        assertEquals(winner == APPROVE, review.applicationStatus().isPresent());
    }

    @Test void exactDecisionReplayRequiresFreshProtectedAccessAndCannotChangeActionOrRecipient() {
        var review = s.approve();
        var key = new CommandIds(id(800), commandIds(422).idempotencyKey());
        assertTrue(review.decide(s.choice(APPROVE), key).replay());
        assertEquals(2, s.proofs);
        assertThrows(IllegalStateException.class, () -> review.decide(s.choice(APPROVE), commandIds(666)));
        assertThrows(IllegalStateException.class, () -> review.decide(s.choice(REJECT), key));
        s.person = id(87);
        assertThrows(IllegalStateException.class, () -> review.decide(s.choice(APPROVE), key));
        s.person = SIGNATORY;
        s.denied = Purpose.DECISION_RECEIPT;
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), key));
        assertEquals(APPROVED, review.status());
        assertEquals(0, s.applications);
    }

    @Test void refusalRequiresItsOwnProofAndProtectedReasonAndReleasesBothSlots() {
        var review = s.open();
        review.issue(s.proof(REJECT), commandIds(10));
        assertThrows(IllegalArgumentException.class,
                () -> new CorrectionReview.Choice(DECISION, s.proof(REJECT), APPROVE, null));
        assertThrows(IllegalArgumentException.class,
                () -> new CorrectionReview.Choice(DECISION, s.proof(REJECT), REJECT, " "));
        assertThrows(SecurityException.class, () -> review.decide(s.choice(APPROVE), commandIds(12)));
        var refusal = review.decide(s.choice(REJECT), commandIds(12));
        assertEquals(REJECTED, review.status());
        assertFalse(refusal.replay());
        assertTrue(review.decide(s.choice(REJECT), commandIds(12)).replay());
        var changed = new CorrectionReview.Choice(DECISION, s.proof(REJECT), REJECT, "New reason");
        assertThrows(IllegalStateException.class, () -> review.decide(changed, commandIds(12)));
        assertTrue(review.applicationStatus().isEmpty());
        assertEquals(Release.REJECTED, review.releaseReason());
        assertThrows(IllegalStateException.class, review::authorization);
    }

    @ParameterizedTest
    @ValueSource(strings = {"move", "slot", "first", "amount", "account"})
    void oneOrBothReservationsMustExistBeforeOpeningAndRemainLiveUntilDecision(String fixture) {
        var d = new CorrectionScenario(fixture);
        var holds = d.holds;
        assertEquals(d.change().source().equals(d.change().destination()) ? 1 : 2, holds.size());
        d.holds = Set.of();
        assertThrows(IllegalStateException.class, d::open);
        d.holds = holds;
        var review = d.open();
        review.issue(d.proof(APPROVE), commandIds(10));
        d.holds = holds.size() == 1 ? Set.of() : Set.of(holds.iterator().next());
        assertThrows(IllegalStateException.class, () -> review.decide(d.choice(APPROVE), commandIds(12)));
        assertEquals(PENDING, review.status());
    }
}
