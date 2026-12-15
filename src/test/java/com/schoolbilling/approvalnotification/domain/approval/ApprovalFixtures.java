package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Synthetic inputs stand in for facts that must come from independent authorities at integration. */
final class ApprovalFixtures {
    static final Instant CREATED = Instant.parse("2026-12-11T05:00:00Z");
    static final Instant DECIDED = CREATED.plusSeconds(120);
    static final Instant APPLIED = DECIDED.plusSeconds(1);
    static final Instant EXPIRES = CREATED.plusSeconds(900);
    static final LocalDate WORKING_DATE = LocalDate.of(2026, 12, 11);
    static final UUID SCHOOL = id(1);
    static final UUID REQUEST = id(2);
    static final UUID MEMBERSHIP = id(3);
    static final UUID REQUESTER_PERSON = id(4);
    static final UUID TARGET = id(5);
    static final UUID CONTACT = id(6);
    static final UUID DESTINATION = id(7);
    static final UUID SIGNATORY = id(8);
    static final UUID SESSION = id(9);
    static final UUID CHALLENGE = id(10);
    static final UUID DECISION = id(11);
    static final UUID RESULT = id(12);
    static final UUID ACCOUNT = id(13);
    static final UUID SLOT_AUTHORIZATION = id(14);

    private ApprovalFixtures() {}

    static UUID id(long number) {
        return new UUID(0, number);
    }

    static CommandIds commandIds(long start) {
        return new CommandIds(id(start), id(start + 1));
    }

    static BankTerms.ObservationVerification observation(String amount) {
        return new BankTerms.ObservationVerification(SLOT_AUTHORIZATION, ACCOUNT, WORKING_DATE,
                BankTerms.Slot.MORNING, CREATED.minusSeconds(15), new InrAmount(new BigDecimal(amount)));
    }

    static ApprovalVersion version(int version, long targetRevision, Instant created, BankTerms terms) {
        return new ApprovalVersion(SCHOOL, REQUEST, version, MEMBERSHIP, REQUESTER_PERSON, TARGET,
                targetRevision, CONTACT, 1, DESTINATION, created, EXPIRES, terms);
    }

    static ApprovalVersion originalVersion() {
        return version(1, 4, CREATED, observation("990.00"));
    }

    static DecisionScope scope(ApprovalVersion version) {
        return new DecisionScope(version.schoolId(), SIGNATORY, version.contactId(), version.contactVersion(),
                version.destinationId(), SESSION, version.kind(), version.targetId(), version.targetRevision());
    }

    static ChallengeBinding challenge(ApprovalVersion version, DecisionAction action, Instant expiresAt) {
        return new ChallengeBinding(CHALLENGE, SESSION, version.schoolId(), version.requestId(), version.version(),
                version.digest(), version.contactId(), version.contactVersion(), version.destinationId(),
                action, expiresAt);
    }

    static void decide(ApprovalRequest request, DecisionAction action, Instant at) {
        var version = request.version();
        request.decide(DECISION, action, scope(version), challenge(version, action, EXPIRES),
                action == DecisionAction.REJECT ? "Observed amount needs correction" : null,
                commandIds(23), at);
    }
}
