package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import static com.schoolbilling.approvalnotification.domain.approval.BankCorrection.*;
import static com.schoolbilling.approvalnotification.domain.approval.BankTerms.Slot.*;
import static com.schoolbilling.approvalnotification.domain.approval.CorrectionManifest.*;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintSchema.*;
import static org.junit.jupiter.api.Assertions.*;

class BankCorrectionTest {
    private static final Instant OBSERVED = Instant.parse("2026-12-10T11:00:00Z");
    private static final Instant SUBMITTED = Instant.parse("2026-12-12T04:00:00Z");
    private static final LocalDate DAY = LocalDate.parse("2026-12-10");
    private static final Revision BASELINE = new Revision(id(10), 1);
    private static final Observation PRIOR = observation(BASELINE, "990");
    private static final Side FROM = new Side(id(1), id(5), id(4), DAY, id(7), MORNING,
            id(30), 2, 8, BASELINE, id(33), id(35));
    private static final Side TO = new Side(id(1), id(6), id(4), DAY, id(8), EVENING,
            id(31), 2, 2, null, id(34), id(36));
    private static final Candidate NEXT = new Candidate(observation(new Revision(id(11), 1), "995"), SUBMITTED, null);
    private static final String REASON = "Evening balance recorded under the morning account";
    private static final Closing FIRST = new Closing(id(4), id(20), 3, id(21), 120, "1".repeat(64));
    private static final Closing SECOND = new Closing(id(4), id(20), 3, id(22), 120, "2".repeat(64));
    private static final Report REPORT = new Report(id(23), 2, id(24), "3".repeat(64), "4".repeat(64));
    private static final CorrectionManifest MANIFEST = new CorrectionManifest(List.of(FIRST, SECOND), List.of(REPORT));

    private static UUID id(long number) { return new UUID(0x4000L, Long.MIN_VALUE | number); }

    private static Observation observation(Revision reference, String amount) {
        return new Observation(reference, new InrAmount(new BigDecimal(amount)), OBSERVED);
    }

    private static BankCorrection move(Mode mode, Side destination, Candidate candidate, CorrectionManifest manifest) {
        return new BankCorrection(id(13), mode, true, REASON, id(3), FROM, destination, PRIOR, candidate, null,
                null, id(39), manifest);
    }

    private static ApprovalVersion review(BankCorrection change) {
        return new ApprovalVersion(id(1), id(12), 1, id(2), id(3), id(13), change.candidate().reference().revision(),
                id(14), 2, id(15), SUBMITTED, SUBMITTED.plusSeconds(1800), change, V2);
    }

    @Test void buildsThePublishedEnvelopeDirectlyFromTypedFacts() {
        var change = move(Mode.MOVE_ACCOUNT_AND_SLOT, TO, NEXT, MANIFEST);
        var version = review(change);
        assertArrayEquals(resource("v2-move"), version.canonicalBytes());
        assertEquals(sha256(resource("v2-move")), version.digest());
        assertEquals(version, ApprovalVersion.fromCanonical(V2, resource("v2-move")));
        assertEquals(ApprovalKind.BANK_OBSERVATION_VERIFICATION, version.kind());
        assertEquals(NEXT.reference(), change.destinationSelectionAfter());
        assertFalse(change.toString().contains(REASON));
        assertFalse(NEXT.toString().contains("995"));
    }

    @Test void copiesAndSortsBothSetsWithoutMutatingInputsOrExposingInternalBytes() {
        var later = new Report(id(23), 10, id(25), "5".repeat(64), "6".repeat(64));
        var high = new Report(new UUID(Long.MIN_VALUE, 1), 1, id(26), "7".repeat(64), "8".repeat(64));
        var reports = new ArrayList<>(List.of(high, later, REPORT));
        var closings = new ArrayList<>(List.of(SECOND, FIRST));
        var frozen = new CorrectionManifest(closings, reports);
        assertEquals(SECOND, closings.getFirst());
        assertEquals(high, reports.getFirst());
        assertEquals(List.of(FIRST, SECOND), frozen.closings());
        assertEquals(List.of(REPORT, later, high), frozen.reports());
        Collections.reverse(reports);
        assertEquals(frozen, new CorrectionManifest(closings, reports));
        var version = review(move(Mode.MOVE_ACCOUNT_AND_SLOT, TO, NEXT, frozen));
        String digest = version.digest();
        reports.clear();
        closings.clear();
        version.canonicalBytes()[0] = 0;
        frozen.canonicalBytes()[0] = 0;
        assertThrows(UnsupportedOperationException.class, () -> frozen.closings().clear());
        assertThrows(UnsupportedOperationException.class, () -> frozen.reports().removeFirst());
        assertEquals(digest, version.digest());
        assertEquals(version, ApprovalVersion.fromCanonical(V2, version.canonicalBytes()));
    }

    @Test void rejectsDuplicateTupleIdentitiesEvenWhenOtherEvidenceChanges() {
        var otherClose = new Closing(id(4), id(20), 4, id(21), 125, "0".repeat(64));
        var otherReport = new Report(id(23), 2, id(24), "0".repeat(64), "a".repeat(64));
        assertThrows(IllegalArgumentException.class, () -> new CorrectionManifest(List.of(FIRST, otherClose), List.of()));
        assertThrows(IllegalArgumentException.class, () -> new CorrectionManifest(List.of(), List.of(REPORT, otherReport)));
        assertThrows(NullPointerException.class, () -> new CorrectionManifest(null, List.of()));
        assertThrows(NullPointerException.class, () -> new CorrectionManifest(List.of(), null));
        assertThrows(IllegalArgumentException.class, () -> new Report(id(1), 1, id(2), "a".repeat(64), "short"));
        assertThrows(IllegalArgumentException.class, () -> new Closing(id(1), id(2), 1, id(3), -1, "0".repeat(64)));
    }

    @ParameterizedTest
    @EnumSource(value = Mode.class, names = {"MOVE_SLOT", "MOVE_ACCOUNT"})
    void combinedCoordinatesCannotMasqueradeAsASingleMove(Mode mode) {
        assertThrows(IllegalArgumentException.class, () -> move(mode, TO, NEXT, MANIFEST));
    }

    @Test void destinationHistoryUsesItsOwnCounterAndCandidateMustBeFresh() {
        var next = new Candidate(observation(new Revision(id(11), 5), "995"), SUBMITTED, null);
        var change = move(Mode.MOVE_ACCOUNT_AND_SLOT, TO, next, MANIFEST);
        assertEquals(5, review(change).targetRevision());
        assertEquals(1, change.sourceRevision().reference().revision());
        var reused = new Candidate(PRIOR, SUBMITTED, null);
        assertThrows(IllegalArgumentException.class, () -> move(Mode.MOVE_ACCOUNT_AND_SLOT, TO, reused, MANIFEST));
        var chained = new Candidate(NEXT.observation(), SUBMITTED, BASELINE);
        assertThrows(IllegalArgumentException.class, () -> move(Mode.MOVE_ACCOUNT_AND_SLOT, TO, chained, MANIFEST));
    }

    private static BankCorrection amount(Side destination, Observation previous, Candidate candidate) {
        return new BankCorrection(id(13), Mode.AMOUNT, false, "Recount", id(3), FROM, destination, previous,
                candidate, candidate.reference(), null, null, new CorrectionManifest(List.of(), List.of()));
    }

    @Test void amountSeparatesTheLatestSubmissionFromTheEffectiveBaselineButCannotBeIssued() {
        var previous = observation(new Revision(id(44), 2), "992.00");
        var proposed = new Candidate(observation(new Revision(id(45), 3), "995"), SUBMITTED, previous.reference());
        var amount = amount(FROM, previous, proposed);
        assertEquals(BASELINE, amount.destination().effective());
        assertEquals(previous.reference(), amount.candidate().predecessor());
        assertEquals(amount.sourceSelectionAfter(), amount.destinationSelectionAfter());
        var version = review(amount);
        assertEquals(version, ApprovalVersion.fromCanonical(V2, version.canonicalBytes()));
        var legacyProof = ApprovalFixtures.challenge(version, DecisionAction.APPROVE, version.expiresAt());
        assertThrows(IllegalArgumentException.class, () -> legacyProof.requireEligible(version, DecisionAction.APPROVE,
                ApprovalFixtures.scope(version), version.createdAt()));
        assertThrows(IllegalArgumentException.class, () -> amount(TO, previous, proposed));
        assertThrows(IllegalArgumentException.class, () -> amount(FROM, PRIOR, proposed));
        assertThrows(IllegalArgumentException.class, () -> amount(FROM, PRIOR, NEXT));
    }

    @Test void staleOrInconsistentRevisionIdentitiesAreRejected() {
        var older = new Candidate(observation(new Revision(id(11), 1), "995"), SUBMITTED, BASELINE);
        assertThrows(IllegalArgumentException.class, () -> amount(FROM, PRIOR, older));
        var conflict = observation(new Revision(id(44), 1), "992");
        var proposed = new Candidate(observation(new Revision(id(45), 2), "995"), SUBMITTED, conflict.reference());
        assertThrows(IllegalArgumentException.class, () -> amount(FROM, conflict, proposed));
    }

    @Test void rejectsDifferentOuterTargetRevisionSchoolOrPrematureReview() {
        var change = move(Mode.MOVE_ACCOUNT_AND_SLOT, TO, NEXT, MANIFEST);
        assertThrows(IllegalArgumentException.class, () -> reviewWith(change, id(1), id(13), 2, SUBMITTED));
        assertThrows(IllegalArgumentException.class, () -> reviewWith(change, id(1), id(16), 1, SUBMITTED));
        assertThrows(IllegalArgumentException.class, () -> reviewWith(change, id(9), id(13), 1, SUBMITTED));
        assertThrows(IllegalArgumentException.class, () -> reviewWith(change, id(1), id(13), 1, SUBMITTED.minusSeconds(1)));
        assertThrows(IllegalArgumentException.class, () -> reviewWith(change, id(1), id(13), 1, SUBMITTED.plusNanos(1)));
    }

    private static ApprovalVersion reviewWith(BankCorrection change, UUID school, UUID target, long revision, Instant at) {
        return new ApprovalVersion(school, id(12), 1, id(2), id(3), target, revision, id(14), 2, id(15), at,
                SUBMITTED.plusSeconds(1800), change, V2);
    }

    @Test void rejectsSubMicrosecondEvidenceWithoutRoundingAndFutureObservations() {
        assertThrows(IllegalArgumentException.class,
                () -> new Observation(BASELINE, PRIOR.amount(), OBSERVED.plusNanos(1)));
        assertThrows(IllegalArgumentException.class, () -> new Candidate(PRIOR, SUBMITTED.plusNanos(1), null));
        assertThrows(IllegalArgumentException.class, () -> new Candidate(PRIOR, OBSERVED.minusSeconds(1), null));
    }
}
