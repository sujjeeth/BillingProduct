package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository;
import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.*;
import com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.ApplicationStatus;
import com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.Outcome.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.*;
import static org.junit.jupiter.api.Assertions.*;

/** Extra regressions against the unchanged serial model. No ledger, remote effects or database. */
class ApprovalLifecycleRegressionTest {
    private static final Membership ACCOUNTANT = new Membership(SCHOOL, MEMBERSHIP, "ACCOUNTANT");
    private static final ApprovalVersion PROPOSAL = version(1, 2, CREATED,
            new BankTerms.ObservationVerification(SLOT_AUTHORIZATION, ACCOUNT, WORKING_DATE,
                    BankTerms.Slot.MORNING, CREATED.minusSeconds(15), observation("995.00").observedAmount(),
                    new BankTerms.Correction(1, "Recount")));
    private static final Revision REVISION = Revision.of(PROPOSAL);
    private static final Application APPLICATION = new Application(REVISION, DECISION, id(201));
    private static final Choice ACCEPT = new Choice(DECISION, CHALLENGE, APPROVE, null);
    private static final CommandIds DECIDE = commandIds(210);
    private static final CommandIds USE = commandIds(212);
    private Instant now = CREATED;
    private final ApprovalRepository repo = new ReferenceApprovalRepository(
            new ReferenceApprovalRepository.Database(), SCHOOL, () -> now);

    // The observer captures which evidence the owner received. It cannot prove a database commit.
    private final BankTerms.ObservationVerification prior = observation("990.00");
    private BankTerms.ObservationVerification received;
    private int calls;
    private final TargetOperation owner = new TargetOperation() {
        @Override public TargetState lockAndRead(ApprovalVersion approved) {
            assertEquals(PROPOSAL, approved);
            return new TargetState(PROPOSAL, Optional.empty());
        }

        @Override public UUID apply(ApprovalVersion approved) {
            calls++;
            received = (BankTerms.ObservationVerification) approved.terms();
            return RESULT;
        }
    };

    @BeforeEach void submit() {
        assertEquals(SUCCESS, repo.create(ACCOUNTANT, PROPOSAL, commandIds(202)));
    }

    private Snapshot snapshot() { return repo.find(SCHOOL, REQUEST).orElseThrow(); }

    private void issue(DecisionAction action) {
        assertEquals(SUCCESS, repo.issue(scope(PROPOSAL), REVISION, challenge(PROPOSAL, action, EXPIRES),
                commandIds(204)));
        now = DECIDED;
    }

    private Outcome decide(Choice choice, CommandIds ids) {
        return repo.decide(scope(PROPOSAL), PROPOSAL, choice, ids);
    }

    private static CommandIds retry(CommandIds ids) {
        return new CommandIds(id(300), ids.idempotencyKey());
    }

    @Test void cancellationReplayAfterDeadlineCannotReopenOrExpireTheLineage() {
        issue(APPROVE);
        var key = commandIds(214);
        assertEquals(SUCCESS, repo.cancel(ACCOUNTANT, REVISION, "Withdraw", key));
        var closed = snapshot();
        now = EXPIRES;
        assertEquals(REPLAY, repo.cancel(ACCOUNTANT, REVISION, "Withdraw", retry(key)));
        assertEquals(CONFLICT, repo.cancel(ACCOUNTANT, REVISION, "Changed", retry(key)));
        assertEquals(CONFLICT, repo.cancel(ACCOUNTANT, REVISION, "Withdraw", commandIds(216)));
        assertEquals(CONFLICT, repo.expire(REVISION, id(217)));
        assertEquals(CONFLICT, decide(ACCEPT, DECIDE));
        assertEquals(Status.CANCELLED, closed.status());
        assertEquals(closed, snapshot());
    }

    @Test void expiryCleanupCannotCloseASuccessorUsingTheOldRevision() {
        issue(APPROVE);
        var next = version(2, 2, DECIDED, PROPOSAL.terms());
        assertEquals(SUCCESS, repo.supersede(ACCOUNTANT, REVISION, next, commandIds(220)));
        assertEquals(STALE_VERSION, repo.issue(scope(PROPOSAL), REVISION,
                challenge(PROPOSAL, APPROVE, EXPIRES), commandIds(222)));
        assertEquals(STALE_VERSION, decide(ACCEPT, DECIDE));
        now = EXPIRES;
        assertEquals(STALE_VERSION, repo.expire(REVISION, id(224)));
        assertEquals(Status.PENDING, snapshot().status());
        assertEquals(SUCCESS, repo.expire(Revision.of(next), id(225)));
        assertEquals(REPLAY, repo.expire(Revision.of(next), id(226)));
        assertEquals(Status.EXPIRED, snapshot().status());
        assertEquals(PROPOSAL, repo.version(REVISION).orElseThrow());
    }

    @Test void aSameActionResendFencesTheEarlierChallengeEvenWithNewCommandKeys() {
        issue(APPROVE);
        var replacement = new ChallengeBinding(id(231), SESSION, SCHOOL, REQUEST, 1, PROPOSAL.digest(),
                CONTACT, 1, DESTINATION, APPROVE, EXPIRES);
        assertEquals(SUCCESS, repo.issue(scope(PROPOSAL), REVISION, replacement, commandIds(232)));
        assertEquals(CONFLICT, repo.issue(scope(PROPOSAL), REVISION, challenge(PROPOSAL, APPROVE, EXPIRES),
                commandIds(234)));
        assertEquals(DENIED, decide(ACCEPT, DECIDE));
        var renewed = new Choice(DECISION, id(231), APPROVE, null);
        assertEquals(SUCCESS, decide(renewed, commandIds(236)));
        assertEquals(CONFLICT, decide(new Choice(id(238), id(231), APPROVE, null), commandIds(239)));
        assertEquals(DECISION, snapshot().decisionId().orElseThrow());
    }

    @Test void concurrentDecisionRetriesForOneChallengeRecoverOneReceipt() throws Exception {
        issue(APPROVE);
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return decide(ACCEPT, DECIDE);
            });
            var second = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return decide(ACCEPT, retry(DECIDE));
            });
            var results = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
            assertTrue(results.containsAll(List.of(SUCCESS, REPLAY)), results.toString());
        }
        assertEquals(DECISION, snapshot().decisionId().orElseThrow());
        assertEquals(ApplicationStatus.PENDING, snapshot().application().orElseThrow());
        assertTrue(snapshot().resultId().isEmpty());
    }

    @Test void olderTargetCannotReplaceOrReceiveApprovalForTheCurrentRevision() {
        issue(APPROVE);
        var older = version(2, 1, DECIDED, prior);
        assertEquals(DENIED, repo.supersede(ACCOUNTANT, REVISION, older, commandIds(240)));
        assertEquals(DENIED, repo.decide(scope(older), PROPOSAL, ACCEPT, DECIDE));
        assertEquals(Status.PENDING, snapshot().status());
        assertEquals(PROPOSAL, snapshot().version());
        assertEquals(SUCCESS, decide(ACCEPT, commandIds(242)));
    }

    @Test void rejectionAndChangedReasonReplayLeavePriorEvidenceUntouched() {
        issue(REJECT);
        var refusal = new Choice(DECISION, CHALLENGE, REJECT, "Incorrect reading");
        assertEquals(SUCCESS, decide(refusal, DECIDE));
        assertEquals(REPLAY, decide(refusal, retry(DECIDE)));
        assertEquals(CONFLICT, decide(new Choice(DECISION, CHALLENGE, REJECT, "Other"), retry(DECIDE)));
        assertEquals(CONFLICT, repo.consume(APPLICATION, USE, owner));
        assertEquals(Status.REJECTED, snapshot().status());
        assertTrue(snapshot().application().isEmpty());
        assertNull(received);
        assertEquals(new BigDecimal("990.00"), prior.observedAmount().value());
    }

    @Test void correctionBecomesAnOwnerResultOnlyUponApplicationAndExactlyOnce() {
        issue(APPROVE);
        assertEquals(CONFLICT, repo.consume(APPLICATION, USE, owner));
        assertEquals(SUCCESS, decide(ACCEPT, DECIDE));
        assertEquals(Status.APPROVED, snapshot().status());
        assertEquals(ApplicationStatus.PENDING, snapshot().application().orElseThrow());
        assertNull(received);
        now = APPLIED;
        assertEquals(SUCCESS, repo.consume(APPLICATION, USE, owner));
        assertEquals(REPLAY, repo.consume(APPLICATION, retry(USE), owner));
        assertEquals(ALREADY_CONSUMED, repo.consume(APPLICATION, commandIds(244), owner));
        assertEquals(1, calls);
        assertEquals(RESULT, snapshot().resultId().orElseThrow());
        assertEquals(ApplicationStatus.APPLIED, snapshot().application().orElseThrow());
        assertEquals(1, received.correction().supersedesRevision());
        var bookAtCutoff = new BigDecimal("1000.00");
        assertEquals(new BigDecimal("-10.00"), prior.observedAmount().value().subtract(bookAtCutoff));
        assertEquals(new BigDecimal("-5.00"), received.observedAmount().value().subtract(bookAtCutoff));
    }

    @Test void failedOwnerReadOrApplyCannotLeaveASuccessReceipt() {
        issue(APPROVE);
        assertEquals(SUCCESS, decide(ACCEPT, DECIDE));
        var pending = snapshot();
        now = APPLIED;
        for (boolean failDuringRead : List.of(true, false)) {
            var failing = new TargetOperation() {
                @Override public TargetState lockAndRead(ApprovalVersion approved) {
                    if (failDuringRead) throw new IllegalStateException("Read failed");
                    return owner.lockAndRead(approved);
                }

                @Override public UUID apply(ApprovalVersion approved) {
                    throw new IllegalStateException("Write failed");
                }
            };
            var error = assertThrows(IllegalStateException.class, () -> repo.consume(APPLICATION, USE, failing));
            assertEquals(failDuringRead ? "Read failed" : "Write failed", error.getMessage());
            assertEquals(pending, snapshot());
        }
        assertEquals(SUCCESS, repo.consume(APPLICATION, retry(USE), owner));
        assertEquals(1, calls);
    }
}
