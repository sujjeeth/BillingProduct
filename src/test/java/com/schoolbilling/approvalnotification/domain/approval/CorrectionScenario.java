package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.UnaryOperator;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionApplication.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionScope.Comparison;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.resource;

/** Synthetic locked-row and transaction participants. No credentials or database effects. */
final class CorrectionScenario implements CorrectionAuthority, Owner {
    ApprovalVersion current;
    Instant now;
    UUID reviewId = id(410);
    UUID person = SIGNATORY;
    UUID ownerId = id(411);
    Comparison requester = Comparison.DIFFERENT_PERSON;
    Comparison recorder = Comparison.DIFFERENT_PERSON;
    Set<UUID> accounts;
    Set<CorrectionReservations.Hold> holds;
    Set<UUID> slots;
    Map<UUID, UUID> closingAccounts = new HashMap<>();
    Day day;
    Timing timing;
    UUID historical;
    Optional<LateGrant> late = Optional.empty();
    Optional<Delegation> delegation = Optional.empty();
    Optional<BankCorrection.Revision> remaining = Optional.empty();
    Optional<Instant> cutoff = Optional.empty();
    Instant sessionExpiry;
    Purpose denied;
    UnaryOperator<Command> binding = UnaryOperator.identity();
    UnaryOperator<DecisionScope> signatory = UnaryOperator.identity();
    int proofs;
    int factReads;
    int applications;
    Attempt last;
    Function<Attempt, Receipt> apply = a -> new Receipt(a, now);
    Resolution lookup = Unknown.INSTANCE;
    CorrectionReview review;

    CorrectionScenario(String fixture) {
        current = ApprovalVersion.fromCanonical(FingerprintSchema.V2, resource("v2-" + fixture));
        now = current.createdAt();
        sessionExpiry = current.expiresAt();
        var change = change();
        var from = change.source();
        var to = change.destination();
        holds = new CorrectionReservations(change).holds();
        accounts = new HashSet<>();
        accounts.add(from.accountId());
        accounts.add(to.accountId());
        slots = new HashSet<>();
        slots.add(from.slotAuthorityApplicationId());
        slots.add(to.slotAuthorityApplicationId());
        historical = change.historicalPermissionGrantId();
        day = change.historical() ? Day.CLOSED : Day.OPEN;
        var closings = change.manifest().closings();
        if (!closings.isEmpty()) {
            closingAccounts.put(closings.getFirst().snapshotId(), from.accountId());
            closingAccounts.put(closings.getLast().snapshotId(), to.accountId());
        }
        if (!from.equals(to)) remaining = Optional.ofNullable(change.sourceSelectionAfter());
        timing = change.lateAuthorityApplicationId() == null ? Timing.TIMELY : Timing.LATE;
        if (timing == Timing.LATE) {
            var evidence = change.candidate().observation();
            late = Optional.of(new LateGrant(change.lateAuthorityApplicationId(), current.schoolId(), to.slotId(),
                    evidence.observedAt(), evidence.amount(), change.reason()));
        }
        if (!current.requesterPersonId().equals(change.recorderPersonId())) {
            delegation = Optional.of(delegate(id(412), current.requesterMembershipId(), now.minusSeconds(60), sessionExpiry));
        }
    }

    Delegation delegate(UUID grantId, UUID member, Instant start, Instant end) {
        return new Delegation(grantId, current.schoolId(), current.targetId(), change().recorderPersonId(),
                member, current.requesterPersonId(), accounts, start, end);
    }

    BankCorrection change() { return (BankCorrection) current.terms(); }

    @Override public Access authorize(Command command) {
        if (denied == command.purpose()) throw new SecurityException("Denied by test boundary");
        var principal = switch (command.purpose()) {
            case PROPOSE, RENEW, CANCEL, RETIRE_V1 -> command.version().requesterMembershipId();
            case ISSUE, DECIDE, DECISION_RECEIPT -> person;
            default -> ownerId;
        };
        return new Access(binding.apply(command), principal, now, accounts);
    }

    @Override public Facts facts(Access access) {
        factReads++;
        return new Facts(current, reviewId, holds, slots, day, timing, historical, closingAccounts, late,
                delegation, remaining, cutoff);
    }

    @Override public Verifier verify(Command command) {
        proofs++;
        var scope = new DecisionScope(current.schoolId(), person, current.contactId(), current.contactVersion(),
                current.destinationId(), command.challenge().sessionId(), current.kind(), current.targetId(),
                current.targetRevision());
        return new Verifier(new Independence(command, person, requester, recorder), signatory.apply(scope), sessionExpiry);
    }

    @Override public Independence recheckDecision(Access access) {
        return new Independence(access.command(), person, requester, recorder);
    }

    @Override public Receipt applyOnce(Attempt attempt, BankCorrection terms, Instant authorizedAt) {
        applications++;
        last = attempt;
        return apply.apply(attempt);
    }

    @Override public Resolution reconcile(Attempt attempt) { return lookup; }

    CorrectionReview open() {
        review = CorrectionReview.open(current, commandIds(400), this, this);
        return review;
    }

    ChallengeBinding proof(DecisionAction action) {
        return challenge(current, action, current.createdAt().plusSeconds(300));
    }

    CorrectionReview.Choice choice(DecisionAction action) {
        return new CorrectionReview.Choice(DECISION, proof(action), action, action == DecisionAction.APPROVE ? null : "Wrong slot");
    }

    CorrectionReview approve() {
        open();
        review.issue(proof(DecisionAction.APPROVE), commandIds(420));
        review.decide(choice(DecisionAction.APPROVE), commandIds(422));
        return review;
    }

    Outcome consume() { return review.consume(review.authorization(), commandIds(424)); }

    ApprovalVersion renewal() {
        return new ApprovalVersion(current.schoolId(), current.requestId(), current.version() + 1,
                current.requesterMembershipId(), current.requesterPersonId(), current.targetId(), current.targetRevision(),
                id(490), current.contactVersion() + 1, id(491), now, current.expiresAt(), current.terms(),
                FingerprintSchema.V2);
    }
}
