package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository;
import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.*;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.Outcome.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.*;
import static org.junit.jupiter.api.Assertions.*;

/** Each test needs fresh storage. A future adapter fixture must give each contender its own transaction. */
abstract class ApprovalRepositoryContract {
    private static final UUID OTHER = id(99);
    private static final Membership ACTOR = new Membership(SCHOOL, MEMBERSHIP, "ACCOUNTANT");
    private static final ApprovalVersion FIRST = version(1, 4, CREATED, observation("10000.00"));
    private static final ApprovalVersion CHANGED = version(1, 4, CREATED, observation("20000.00"));
    private static final Revision REV = Revision.of(FIRST);
    private static final Application APP = new Application(REV, DECISION, id(100));
    private static final Choice YES = new Choice(DECISION, CHALLENGE, APPROVE, null);
    private static final CommandIds CREATE = commandIds(30);
    private static final CommandIds ISSUE = commandIds(32);
    private static final CommandIds DECIDE = commandIds(34);
    private static final CommandIds APPLY = commandIds(36);
    private static final CommandIds CANCEL = commandIds(38);

    private ApprovalRepository repo;
    private final AtomicInteger effects = new AtomicInteger();

    abstract ApprovalRepository inSchool(UUID authorizedSchool);
    abstract void at(Instant now);

    @BeforeEach
    void setup() {
        at(CREATED);
        repo = inSchool(SCHOOL);
    }

    private Snapshot read() { return repo.find(SCHOOL, REQUEST).orElseThrow(); }

    private void create() { assertEquals(SUCCESS, repo.create(ACTOR, FIRST, CREATE)); }

    private void ready() {
        create();
        assertEquals(SUCCESS, repo.issue(scope(FIRST), REV, challenge(FIRST, APPROVE, EXPIRES), ISSUE));
        at(DECIDED);
    }

    private Outcome approve() { return repo.decide(scope(FIRST), FIRST, YES, DECIDE); }

    private void approved() {
        ready();
        assertEquals(SUCCESS, approve());
        at(APPLIED);
    }

    private TargetOperation owner(ApprovalVersion current, Optional<Instant> deadline) {
        return new TargetOperation() {
            @Override public TargetState lockAndRead(ApprovalVersion approved) {
                assertEquals(FIRST, approved);
                return new TargetState(current, deadline);
            }

            @Override public UUID apply(ApprovalVersion approved) {
                assertEquals(FIRST, approved);
                effects.incrementAndGet();
                return RESULT;
            }
        };
    }

    private Outcome consume() { return repo.consume(APP, APPLY, owner(FIRST, Optional.empty())); }

    private static CommandIds retry(CommandIds ids) { return new CommandIds(id(900), ids.idempotencyKey()); }

    private static ApprovalVersion another(UUID school, UUID request, UUID member) {
        return new ApprovalVersion(school, request, 1, member, id(51), id(52), 1, id(53), 1, id(54),
                CREATED, EXPIRES, new BankTerms.SlotAuthorization(id(55), WORKING_DATE, BankTerms.Slot.EVENING));
    }

    @Test void preservesOriginalReceiptAndRejectsChangedIntentOrDuplicateId() {
        create();
        assertEquals(REPLAY, repo.create(ACTOR, FIRST, retry(CREATE)));
        assertEquals(CONFLICT, repo.create(ACTOR, CHANGED, retry(CREATE)));
        assertEquals(CONFLICT, repo.create(ACTOR, FIRST, commandIds(40)));
        assertEquals(FIRST, repo.version(REV).orElseThrow());
        assertEquals(Status.PENDING, read().status());
        assertEquals(CREATED, read().createdAt());
        assertTrue(read().decisionId().isEmpty());
        assertTrue(read().application().isEmpty());
    }

    @Test void unknownRequestCannotBeMutatedOrApplied() {
        assertTrue(repo.find(SCHOOL, REQUEST).isEmpty());
        assertTrue(repo.version(REV).isEmpty());
        assertEquals(NOT_FOUND, repo.cancel(ACTOR, REV, "Withdraw", CANCEL));
        assertEquals(NOT_FOUND, approve());
        assertEquals(NOT_FOUND, consume());
        assertEquals(0, effects.get());
    }

    @Test void missingSchoolAndInvalidRevisionFailClosed() {
        create();
        assertThrows(NullPointerException.class, () -> new Revision(null, REQUEST, 1));
        assertThrows(IllegalArgumentException.class, () -> new Revision(SCHOOL, REQUEST, 0));
        assertTrue(repo.find(null, REQUEST).isEmpty());
        assertTrue(repo.find(id(0), REQUEST).isEmpty());
        assertEquals(NOT_FOUND, repo.cancel(new Membership(null, MEMBERSHIP, "ACCOUNTANT"), REV, "No", CANCEL));
        assertEquals(Status.PENDING, read().status());
    }

    @Test void otherSchoolCannotReadOrChangeEvenWithValidIdentifiersAndActorReferences() {
        ready();
        var foreign = inSchool(OTHER);
        assertTrue(foreign.find(SCHOOL, REQUEST).isEmpty());
        assertTrue(foreign.find(OTHER, REQUEST).isEmpty());
        assertTrue(foreign.version(REV).isEmpty());
        assertTrue(foreign.version(new Revision(OTHER, REQUEST, 1)).isEmpty());
        assertEquals(NOT_FOUND, foreign.create(ACTOR, FIRST, CREATE));
        assertEquals(NOT_FOUND, foreign.cancel(ACTOR, REV, "Withdraw", CANCEL));
        assertEquals(NOT_FOUND, foreign.expire(REV, id(70)));
        assertEquals(NOT_FOUND, foreign.supersede(ACTOR, REV, version(2, 5, DECIDED, CHANGED.terms()), commandIds(40)));
        assertEquals(NOT_FOUND, foreign.issue(scope(FIRST), REV, challenge(FIRST, APPROVE, EXPIRES), ISSUE));
        assertEquals(NOT_FOUND, foreign.decide(scope(FIRST), FIRST, YES, DECIDE));
        assertEquals(SUCCESS, approve());
        assertEquals(NOT_FOUND, foreign.consume(APP, APPLY, owner(FIRST, Optional.empty())));
        assertEquals(NOT_FOUND, foreign.invalidate(APP, CHANGED, commandIds(42)));
        assertEquals(NOT_FOUND, foreign.fail(APP, FIRST, commandIds(44)));
        assertEquals(ApplicationStatus.PENDING, read().application().orElseThrow());
        assertEquals(0, effects.get());
    }

    @Test void challengeCannotAuthorizeAnotherSchoolsLocalRequest() {
        ready();
        var foreign = inSchool(OTHER);
        var second = another(OTHER, id(60), id(61));
        var actor = new Membership(OTHER, id(61), "ACCOUNTANT");
        assertEquals(SUCCESS, foreign.create(actor, second, CREATE));
        assertEquals(NOT_FOUND, foreign.issue(scope(second), Revision.of(second),
                challenge(FIRST, APPROVE, EXPIRES), ISSUE));
        assertEquals(DENIED, foreign.decide(scope(second), second, YES, DECIDE));
        assertEquals(Status.PENDING, foreign.find(OTHER, second.requestId()).orElseThrow().status());
        assertEquals(SUCCESS, approve());
    }

    @Test void keysetPagesAreBoundedLiveAndTenantScopedBeforeLimiting() {
        var later = another(SCHOOL, new UUID(Long.MIN_VALUE, 0), MEMBERSHIP);
        var hidden = another(OTHER, id(1), id(61));
        assertEquals(SUCCESS, inSchool(OTHER).create(new Membership(OTHER, id(61), "ACCOUNTANT"), hidden, CREATE));
        assertEquals(SUCCESS, repo.create(ACTOR, later, commandIds(60)));
        create();
        var first = repo.pending(SCHOOL, Optional.empty(), 1);
        assertEquals(List.of(read()), first);
        var cursor = Optional.of(first.getFirst().cursor());
        assertEquals(List.of(later), repo.pending(SCHOOL, cursor, 1).stream().map(Snapshot::version).toList());
        assertTrue(inSchool(OTHER).pending(OTHER, cursor, 1).isEmpty());
        assertTrue(repo.pending(OTHER, Optional.empty(), 1).isEmpty());
        assertThrows(IllegalArgumentException.class, () -> repo.pending(SCHOOL, Optional.empty(), 0));
        assertThrows(IllegalArgumentException.class, () -> repo.pending(SCHOOL, Optional.empty(), 101));
        assertEquals(SUCCESS, repo.cancel(ACTOR, REV, "Withdraw", CANCEL));
        assertEquals(1, repo.pending(SCHOOL, Optional.empty(), 100).size());
        at(EXPIRES);
        assertTrue(repo.pending(SCHOOL, Optional.empty(), 100).isEmpty());
    }

    private static ApprovalVersion slotRequest(UUID request, int index) {
        var terms = new BankTerms.SlotAuthorization(id(3000 + index), WORKING_DATE, BankTerms.Slot.EVENING);
        return new ApprovalVersion(SCHOOL, request, 1, MEMBERSHIP, REQUESTER_PERSON, id(2000 + index),
                1, CONTACT, 1, DESTINATION, CREATED, EXPIRES, terms);
    }

    private static Snapshot pendingSnapshot(ApprovalVersion current) {
        return new Snapshot(current, CREATED, Status.PENDING, Optional.empty(), Optional.empty(),
                Optional.empty(), Optional.empty(), current.createdAt());
    }

    @Test void fullPendingPageContinuesWithoutSkippingTheHundredAndFirstRequest() {
        // PostgreSQL compares UUID bytes unsigned. The high-bit request follows all 100 low IDs.
        var expected = new ArrayList<Snapshot>();
        for (int i = 0; i < 100; i++) {
            expected.add(pendingSnapshot(slotRequest(id(1000 + 2 * i), i)));
        }
        expected.add(pendingSnapshot(slotRequest(new UUID(Long.MIN_VALUE, 0), 100)));
        int key = 4000;
        for (var row : expected.reversed()) {
            assertEquals(SUCCESS, repo.create(ACTOR, row.version(), commandIds(key)));
            key += 2;
        }
        var hidden = another(OTHER, id(1001), id(61));
        assertEquals(SUCCESS, inSchool(OTHER).create(new Membership(OTHER, id(61), "ACCOUNTANT"), hidden, CREATE));

        var first = repo.pending(SCHOOL, Optional.empty(), 100);
        assertEquals(expected.subList(0, 100), first);
        var second = repo.pending(SCHOOL, Optional.of(first.getLast().cursor()), 100);
        assertEquals(List.of(expected.getLast()), second);
        assertTrue(repo.pending(SCHOOL, Optional.of(second.getLast().cursor()), 100).isEmpty());
    }

    @Test void pendingPaginationPreservesOriginalPositionAfterSupersession() {
        create();
        var middle = slotRequest(id(60), 1);
        var last = slotRequest(id(62), 2);
        assertEquals(SUCCESS, repo.create(ACTOR, middle, commandIds(70)));
        assertEquals(SUCCESS, repo.create(ACTOR, last, commandIds(72)));
        var first = repo.pending(SCHOOL, Optional.empty(), 1);
        assertEquals(List.of(pendingSnapshot(FIRST)), first);
        var cursor = first.getFirst().cursor();

        at(DECIDED);
        var next = version(2, 5, DECIDED, CHANGED.terms());
        assertEquals(SUCCESS, repo.supersede(ACTOR, REV, next, commandIds(40)));
        assertEquals(List.of(pendingSnapshot(middle), pendingSnapshot(last)),
                repo.pending(SCHOOL, Optional.of(cursor), 3));
        assertEquals(List.of(pendingSnapshot(next), pendingSnapshot(middle), pendingSnapshot(last)),
                repo.pending(SCHOOL, Optional.empty(), 4));
        assertEquals(cursor, read().cursor());
        assertEquals(FIRST, repo.version(REV).orElseThrow());
        assertEquals(List.of(pendingSnapshot(FIRST)), first);
    }

    @Test void supersessionPreservesHistoryAndFencesOldChallengeAndUpdates() {
        ready();
        var next = version(2, 5, DECIDED, CHANGED.terms());
        assertEquals(SUCCESS, repo.supersede(ACTOR, REV, next, commandIds(40)));
        assertEquals(REPLAY, repo.supersede(ACTOR, REV, next, retry(commandIds(40))));
        assertEquals(STALE_VERSION, repo.supersede(ACTOR, REV, next, commandIds(42)));
        assertEquals(STALE_VERSION, approve());
        assertEquals(STALE_VERSION, repo.cancel(ACTOR, REV, "Old", CANCEL));
        assertEquals(STALE_VERSION, repo.expire(REV, id(71)));
        assertEquals(DENIED, repo.decide(scope(next), next, YES, DECIDE));
        assertEquals(FIRST, repo.version(REV).orElseThrow());
        assertEquals(next, repo.version(Revision.of(next)).orElseThrow());
        assertEquals(CREATED, read().createdAt());
        assertEquals(Status.PENDING, read().status());
    }

    @Test void requesterCannotApproveOrCancelAsSomeoneElse() {
        ready();
        var self = new DecisionScope(SCHOOL, REQUESTER_PERSON, CONTACT, 1, DESTINATION, SESSION,
                FIRST.kind(), TARGET, FIRST.targetRevision());
        assertEquals(DENIED, repo.decide(self, FIRST, YES, DECIDE));
        assertEquals(DENIED, repo.cancel(new Membership(SCHOOL, id(80), "ACCOUNTANT"), REV, "Withdraw", CANCEL));
        assertEquals(Status.PENDING, read().status());
        assertEquals(SUCCESS, approve());
    }

    @Test void changedAmountOrTargetRevisionCannotReceivePendingDecision() {
        ready();
        assertEquals(INVALIDATED, repo.decide(scope(CHANGED), CHANGED, YES, DECIDE));
        var revised = version(1, 5, CREATED, FIRST.terms());
        assertEquals(INVALIDATED, repo.decide(scope(revised), revised, YES, DECIDE));
        assertEquals(Status.PENDING, read().status());
        assertTrue(read().decisionId().isEmpty());
    }

    @Test void onlyLatestChallengeCanDecideAndRejectionCannotBeApplied() {
        ready();
        var replacement = new ChallengeBinding(id(88), SESSION, SCHOOL, REQUEST, 1, FIRST.digest(), CONTACT,
                1, DESTINATION, REJECT, EXPIRES);
        assertEquals(SUCCESS, repo.issue(scope(FIRST), REV, replacement, commandIds(80)));
        assertEquals(REPLAY, repo.issue(scope(FIRST), REV, challenge(FIRST, APPROVE, EXPIRES), retry(ISSUE)));
        assertEquals(DENIED, approve());
        var reject = new Choice(DECISION, id(88), REJECT, "Incorrect amount");
        assertEquals(SUCCESS, repo.decide(scope(FIRST), FIRST, reject, DECIDE));
        assertEquals(Status.REJECTED, read().status());
        assertTrue(read().application().isEmpty());
        assertEquals(CONFLICT, consume());
        assertEquals(0, effects.get());
    }

    @Test void deadlineOfChallengeCanPrecedeRequestDeadline() {
        create();
        assertEquals(SUCCESS, repo.issue(scope(FIRST), REV, challenge(FIRST, APPROVE, DECIDED), ISSUE));
        at(DECIDED);
        assertEquals(EXPIRED, approve());
        assertEquals(CONFLICT, repo.expire(REV, id(70)));
        assertEquals(Status.PENDING, read().status());
    }

    @Test void cancellationIsFinalAndOnlyExactRetryReplays() {
        ready();
        assertEquals(SUCCESS, repo.cancel(ACTOR, REV, "Withdraw", CANCEL));
        assertEquals(REPLAY, repo.cancel(ACTOR, REV, "Withdraw", retry(CANCEL)));
        assertEquals(CONFLICT, repo.cancel(ACTOR, REV, "Different", retry(CANCEL)));
        assertEquals(CONFLICT, approve());
        assertEquals(CONFLICT, consume());
        assertEquals(Status.CANCELLED, read().status());
        assertEquals(0, effects.get());
    }

    @Test void approvalOpensOnePendingApplicationAndReplayCannotChangeIt() {
        approved();
        assertEquals(REPLAY, repo.decide(scope(FIRST), FIRST, YES, retry(DECIDE)));
        assertEquals(CONFLICT, repo.decide(scope(FIRST), FIRST, YES, commandIds(40)));
        assertEquals(CONFLICT, repo.decide(scope(FIRST), FIRST,
                new Choice(DECISION, CHALLENGE, REJECT, "Changed"), retry(DECIDE)));
        assertEquals(Status.APPROVED, read().status());
        assertEquals(DECISION, read().decisionId().orElseThrow());
        assertEquals(DECIDED, read().decidedAt().orElseThrow());
        assertEquals(ApplicationStatus.PENDING, read().application().orElseThrow());
        assertTrue(read().resultId().isEmpty());
        assertEquals(0, effects.get());
    }

    @Test void appliedReceiptResolvesLostResponseWithoutReenteringOwner() {
        approved();
        assertEquals(SUCCESS, consume());
        TargetOperation unexpected = new TargetOperation() {
            @Override public TargetState lockAndRead(ApprovalVersion approved) { return fail("Unexpected lock"); }
            @Override public UUID apply(ApprovalVersion approved) { return fail("Unexpected effect"); }
        };
        assertEquals(REPLAY, inSchool(SCHOOL).consume(APP, retry(APPLY), unexpected));
        assertEquals(ALREADY_CONSUMED, repo.consume(APP, commandIds(40), unexpected));
        assertEquals(ALREADY_CONSUMED, repo.invalidate(APP, CHANGED, commandIds(41)));
        assertEquals(ALREADY_CONSUMED, repo.fail(APP, FIRST, commandIds(42)));
        assertEquals(ApplicationStatus.APPLIED, read().application().orElseThrow());
        assertEquals(RESULT, read().resultId().orElseThrow());
        assertEquals(APPLIED, read().changedAt());
        assertEquals(1, effects.get());
    }

    @Test void wrongDecisionVersionOrSchoolCannotApplyOrInvalidate() {
        approved();
        var owner = owner(FIRST, Optional.empty());
        assertEquals(DENIED, repo.consume(new Application(REV, id(80), APP.principalId()), APPLY, owner));
        var wrong = new Application(new Revision(SCHOOL, REQUEST, 2), DECISION, APP.principalId());
        assertEquals(STALE_VERSION, repo.consume(wrong, APPLY, owner));
        assertEquals(NOT_FOUND, repo.consume(APP, APPLY, owner(another(OTHER, REQUEST, MEMBERSHIP), Optional.empty())));
        assertEquals(CONFLICT, repo.invalidate(APP, FIRST, commandIds(40)));
        assertEquals(ApplicationStatus.PENDING, read().application().orElseThrow());
        assertEquals(0, effects.get());
    }

    @Test void tenThousandCannotAuthorizeTwentyThousandEvenAtTheSameRevision() {
        approved();
        assertNotEquals(FIRST.digest(), CHANGED.digest());
        assertEquals(INVALIDATED, repo.consume(APP, APPLY, owner(CHANGED, Optional.empty())));
        assertEquals(INVALIDATED, consume());
        assertEquals(ApplicationStatus.STALE, read().application().orElseThrow());
        assertEquals(FIRST, read().version());
        assertEquals(0, effects.get());
    }

    @Test void confirmedObsolescencePreservesDecisionAndPermanentlyInvalidatesUse() {
        approved();
        var obsolete = version(1, 5, CREATED, FIRST.terms());
        assertEquals(SUCCESS, repo.invalidate(APP, obsolete, commandIds(44)));
        assertEquals(REPLAY, repo.invalidate(APP, obsolete, retry(commandIds(44))));
        assertEquals(INVALIDATED, consume());
        assertEquals(Status.APPROVED, read().status());
        assertEquals(ApplicationStatus.STALE, read().application().orElseThrow());
        assertEquals(0, effects.get());
    }

    @Test void rotatedContactCannotUseAnExistingAuthorization() {
        approved();
        var rotated = new ApprovalVersion(SCHOOL, REQUEST, 1, MEMBERSHIP, REQUESTER_PERSON, TARGET,
                FIRST.targetRevision(), CONTACT, 2, id(81), CREATED, EXPIRES, FIRST.terms());
        assertEquals(INVALIDATED, repo.consume(APP, APPLY, owner(rotated, Optional.empty())));
        assertEquals(ApplicationStatus.STALE, read().application().orElseThrow());
        assertEquals(0, effects.get());
    }

    @Test void ownerFailureLeavesNoReceiptOrPreConsumptionAndRetryCanSucceed() {
        approved();
        var failing = new TargetOperation() {
            @Override public TargetState lockAndRead(ApprovalVersion approved) {
                return new TargetState(FIRST, Optional.empty());
            }
            @Override public UUID apply(ApprovalVersion approved) { throw new IllegalStateException("Owner failed"); }
        };
        assertThrows(IllegalStateException.class, () -> repo.consume(APP, APPLY, failing));
        assertEquals(ApplicationStatus.PENDING, read().application().orElseThrow());
        assertTrue(read().resultId().isEmpty());
        assertEquals(SUCCESS, consume());
        assertEquals(1, effects.get());
    }

    @Test void confirmedPermanentFailureClosesApplicationWithoutResult() {
        approved();
        assertEquals(SUCCESS, repo.fail(APP, FIRST, commandIds(42)));
        assertEquals(CONFLICT, consume());
        assertEquals(ApplicationStatus.FAILED, read().application().orElseThrow());
        assertTrue(read().resultId().isEmpty());
        assertEquals(0, effects.get());
    }

    private static List<Outcome> race(Callable<Outcome> one, Callable<Outcome> two) throws Exception {
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> { start.await(5, TimeUnit.SECONDS); return one.call(); });
            var b = pool.submit(() -> { start.await(5, TimeUnit.SECONDS); return two.call(); });
            return List.of(a.get(10, TimeUnit.SECONDS), b.get(10, TimeUnit.SECONDS));
        }
    }

    @Test void concurrentCreatesWithDifferentKeysProduceOneRequestLineage() throws Exception {
        var other = commandIds(40);
        var results = race(() -> repo.create(ACTOR, FIRST, CREATE), () -> repo.create(ACTOR, FIRST, other));
        assertTrue(results.containsAll(List.of(SUCCESS, CONFLICT)), results::toString);
        boolean firstWon = results.getFirst() == SUCCESS;
        var winner = firstWon ? CREATE : other;
        var loser = firstWon ? other : CREATE;
        assertEquals(pendingSnapshot(FIRST), read());
        assertEquals(REPLAY, repo.create(ACTOR, FIRST, retry(winner)));
        assertEquals(CONFLICT, repo.create(ACTOR, FIRST, loser));
        assertEquals(FIRST, repo.version(REV).orElseThrow());
        assertTrue(repo.version(new Revision(SCHOOL, REQUEST, 2)).isEmpty());
        assertEquals(pendingSnapshot(FIRST), read());
        assertEquals(List.of(pendingSnapshot(FIRST)), repo.pending(SCHOOL, Optional.empty(), 2));
    }

    @Test void concurrentSuccessorsFromOneRevisionAllowOnlyOneWinner() throws Exception {
        ready();
        var left = version(2, 5, DECIDED, CHANGED.terms());
        var right = version(2, 5, DECIDED, observation("15000.00"));
        var leftIds = commandIds(40);
        var rightIds = commandIds(42);
        var results = race(() -> repo.supersede(ACTOR, REV, left, leftIds),
                () -> repo.supersede(ACTOR, REV, right, rightIds));
        assertTrue(results.containsAll(List.of(SUCCESS, STALE_VERSION)), results::toString);
        boolean leftWon = results.getFirst() == SUCCESS;
        var winner = leftWon ? left : right;
        var loser = leftWon ? right : left;
        assertEquals(pendingSnapshot(winner), read());
        assertEquals(REPLAY, repo.supersede(ACTOR, REV, winner, retry(leftWon ? leftIds : rightIds)));
        assertEquals(STALE_VERSION, repo.supersede(ACTOR, REV, loser, leftWon ? rightIds : leftIds));
        assertEquals(STALE_VERSION, approve());
        assertEquals(DENIED, repo.decide(scope(winner), winner, YES, DECIDE));
        assertEquals(FIRST, repo.version(REV).orElseThrow());
        assertEquals(winner, repo.version(Revision.of(winner)).orElseThrow());
        assertTrue(repo.version(new Revision(SCHOOL, REQUEST, 3)).isEmpty());
        assertEquals(pendingSnapshot(winner), read());
        assertEquals(List.of(pendingSnapshot(winner)), repo.pending(SCHOOL, Optional.empty(), 2));
    }

    @Test void independentSessionsCompetingForOppositeDecisionsHaveOneWinner() throws Exception {
        ready();
        var second = new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 1, DESTINATION, id(82),
                FIRST.kind(), TARGET, FIRST.targetRevision());
        var binding = new ChallengeBinding(id(83), id(82), SCHOOL, REQUEST, 1, FIRST.digest(),
                CONTACT, 1, DESTINATION, REJECT, EXPIRES);
        assertEquals(SUCCESS, repo.issue(second, REV, binding, commandIds(80)));
        var no = new Choice(id(84), id(83), REJECT, "Discrepancy");
        var results = race(this::approve, () -> repo.decide(second, FIRST, no, commandIds(86)));
        assertTrue(results.containsAll(List.of(SUCCESS, CONFLICT)));
        boolean yesWon = results.getFirst() == SUCCESS;
        assertEquals(yesWon ? DECISION : no.decisionId(), read().decisionId().orElseThrow());
        assertEquals(yesWon, read().application().isPresent());
    }

    @Test void cancellationAndDecisionAreMutuallyExclusive() throws Exception {
        ready();
        var results = race(this::approve, () -> repo.cancel(ACTOR, REV, "Withdraw", CANCEL));
        assertTrue(results.containsAll(List.of(SUCCESS, CONFLICT)));
        assertEquals(results.getFirst() == SUCCESS ? Status.APPROVED : Status.CANCELLED, read().status());
    }

    @Test void revisionAndDecisionCannotBothWin() throws Exception {
        ready();
        var next = version(2, 5, DECIDED, CHANGED.terms());
        var results = race(this::approve, () -> repo.supersede(ACTOR, REV, next, commandIds(46)));
        if (results.getFirst() == SUCCESS) {
            assertEquals(CONFLICT, results.getLast());
            assertEquals(FIRST, read().version());
        } else {
            assertEquals(List.of(STALE_VERSION, SUCCESS), results);
            assertEquals(next, read().version());
        }
    }

    @Test void expiryWinsAtDeadlineEvenBeforeWorkerRuns() throws Exception {
        ready();
        at(EXPIRES);
        assertEquals(EXPIRED, repo.cancel(ACTOR, REV, "Withdraw", CANCEL));
        assertEquals(List.of(EXPIRED, SUCCESS), race(this::approve, () -> repo.expire(REV, id(72))));
        assertEquals(REPLAY, repo.expire(REV, id(73)));
        assertEquals(Status.EXPIRED, read().status());
        assertEquals(EXPIRED, consume());
    }

    @Test void ownerCutoffBlocksUseWhileCleanupCannotRewriteDecision() throws Exception {
        approved();
        at(EXPIRES);
        var results = race(() -> repo.consume(APP, APPLY, owner(FIRST, Optional.of(EXPIRES))),
                () -> repo.expire(REV, id(74)));
        assertEquals(List.of(EXPIRED, CONFLICT), results);
        assertEquals(Status.APPROVED, read().status());
        assertEquals(0, effects.get());
    }

    @Test void requestDeadlineAloneCannotExpireAnAlreadyApprovedDecision() {
        approved();
        at(EXPIRES);
        assertEquals(SUCCESS, repo.consume(APP, APPLY, owner(FIRST, Optional.of(EXPIRES.plusSeconds(1)))));
        assertEquals(1, effects.get());
    }

    @Test void useCutoffIsCheckedAfterWaitingForTheTargetLock() {
        approved();
        var waiting = new TargetOperation() {
            @Override public TargetState lockAndRead(ApprovalVersion approved) {
                at(EXPIRES);
                return new TargetState(FIRST, Optional.of(EXPIRES));
            }

            @Override public UUID apply(ApprovalVersion approved) { return fail("Use window closed"); }
        };
        assertEquals(EXPIRED, repo.consume(APP, APPLY, waiting));
        assertTrue(read().resultId().isEmpty());
    }

    @Test void invalidationAndApplicationCannotOverwriteOneAnother() throws Exception {
        approved();
        var results = race(this::consume, () -> repo.invalidate(APP, CHANGED, commandIds(46)));
        if (results.getFirst() == SUCCESS) {
            assertEquals(ALREADY_CONSUMED, results.getLast());
            assertEquals(ApplicationStatus.APPLIED, read().application().orElseThrow());
            assertEquals(1, effects.get());
        } else {
            assertEquals(List.of(INVALIDATED, SUCCESS), results);
            assertEquals(ApplicationStatus.STALE, read().application().orElseThrow());
            assertEquals(0, effects.get());
        }
    }

    @Test void competingConsumersInvokeTheOwnerExactlyOnce() throws Exception {
        approved();
        var results = race(this::consume, () -> repo.consume(APP, commandIds(42), owner(FIRST, Optional.empty())));
        assertTrue(results.containsAll(List.of(SUCCESS, ALREADY_CONSUMED)));
        assertEquals(1, effects.get());
        assertEquals(RESULT, read().resultId().orElseThrow());
    }

    @Test void concurrentDeliveryOfSameIntentRecoversOneResult() throws Exception {
        approved();
        var results = race(this::consume, () -> repo.consume(APP, retry(APPLY), owner(FIRST, Optional.empty())));
        assertTrue(results.containsAll(List.of(SUCCESS, REPLAY)));
        assertEquals(1, effects.get());
    }
}
