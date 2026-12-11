package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ApprovalVersionTest {
    private static final Instant CREATED = Instant.parse("2026-12-11T04:00:01Z");
    private static final Instant EXPIRES = Instant.parse("2026-12-11T04:30:01Z");
    private static final Instant OBSERVED = Instant.parse("2026-12-11T04:00:00Z");
    private static final LocalDate DATE = LocalDate.parse("2026-12-11");
    private static final BankTerms.SlotAuthorization SLOT =
            new BankTerms.SlotAuthorization(id(8), DATE, BankTerms.Slot.MORNING);
    private static final BankTerms.Correction RECOUNT = new BankTerms.Correction(1, "Recount \"A\"");

    private static UUID id(int value) {
        return new UUID(0, value);
    }

    private static ApprovalVersion version(UUID school, int version, long targetRevision, long contactVersion,
                                           Instant expires, BankTerms terms) {
        return new ApprovalVersion(school, id(2), version, id(3), id(4), id(5), targetRevision,
                id(6), contactVersion, id(7), CREATED, expires, terms);
    }

    private static ApprovalVersion version(BankTerms terms) {
        return version(id(1), 3, 2, 4, EXPIRES, terms);
    }

    private static BankTerms.ObservationVerification observation(String amount, BankTerms.Correction correction) {
        return new BankTerms.ObservationVerification(id(9), id(8), DATE, BankTerms.Slot.MORNING,
                OBSERVED, new InrAmount(new BigDecimal(amount)), correction);
    }

    @Test void slotCanonicalVector() {
        assertEquals("e335645d9e4134aed09b436c4103ff6fc3cef648a780a9c9f9ea95149d407e4c",
                version(SLOT).digest());
    }

    @Test void correctedObservationCanonicalVector() {
        var corrected = version(observation("995.0", RECOUNT));
        assertEquals("e90985524d4ad9cac0d9346541e5acc93b276a638d343a6157fe19d8d9cf4d33", corrected.digest());
        assertEquals(corrected.digest(), version(observation("995.000", RECOUNT)).digest());
        assertEquals(corrected, version(observation("995.00", RECOUNT)));
    }

    @Test void unicodeCorrectionCanonicalVector() {
        var terms = observation("995.00", new BankTerms.Correction(1, "Review\n📋"));
        assertEquals("ba244f7623e37663224a0e3af8becf91a34b482d03846a040ba733e3aac8a263", version(terms).digest());
    }

    @Test void versionDigestBindsSchoolVersionContactAndTargetRevision() {
        String original = version(SLOT).digest();
        assertNotEquals(original, version(id(11), 3, 2, 4, EXPIRES, SLOT).digest());
        assertNotEquals(original, version(id(1), 4, 2, 4, EXPIRES, SLOT).digest());
        assertNotEquals(original, version(id(1), 3, 3, 4, EXPIRES, SLOT).digest());
        assertNotEquals(original, version(id(1), 3, 2, 5, EXPIRES, SLOT).digest());
        assertNotEquals(original, version(id(1), 3, 2, 4, EXPIRES.plusNanos(1), SLOT).digest());
    }

    @Test void changedMaterialRetainsOriginalFrozenTerms() {
        var first = version(observation("990.00", null));
        String firstDigest = first.digest();
        var corrected = version(observation("995.00", RECOUNT));
        assertNotEquals(firstDigest, corrected.digest());
        assertNotEquals(firstDigest, version(observation("995.00", null)).digest());
        assertNotEquals(corrected.digest(), version(observation("995.00", null)).digest());
        assertEquals(new BigDecimal("990.00"),
                ((BankTerms.ObservationVerification) first.terms()).observedAmount().value());
        assertEquals(firstDigest, first.digest());
    }

    @Test void authorizationAndVerificationBindDistinctPurposesAndSlots() {
        assertEquals(ApprovalKind.BANK_SLOT_AUTHORIZATION, version(SLOT).kind());
        assertEquals(ApprovalKind.BANK_OBSERVATION_VERIFICATION, version(observation("0.00", null)).kind());
        assertNotEquals(version(SLOT).digest(), version(observation("0.00", null)).digest());
        assertNotEquals(version(SLOT).digest(),
                version(new BankTerms.SlotAuthorization(id(8), DATE, BankTerms.Slot.EVENING)).digest());
    }

    @Test void rejectsMissingBindingAndNonpositiveVersions() {
        assertThrows(NullPointerException.class, () -> version(null));
        assertThrows(NullPointerException.class, () -> version(null, 3, 2, 4, EXPIRES, SLOT));
        assertThrows(IllegalArgumentException.class, () -> version(id(1), 0, 2, 4, EXPIRES, SLOT));
        assertThrows(IllegalArgumentException.class, () -> version(id(1), 3, 0, 4, EXPIRES, SLOT));
        assertThrows(IllegalArgumentException.class, () -> version(id(1), 3, 2, 0, EXPIRES, SLOT));
    }

    @Test void rejectsEmptyOrBackwardsValidityInterval() {
        assertThrows(IllegalArgumentException.class, () -> version(id(1), 3, 2, 4, CREATED, SLOT));
        assertThrows(IllegalArgumentException.class, () -> version(id(1), 3, 2, 4, CREATED.minusNanos(1), SLOT));
    }

    @Test void rejectsFutureObservationAndInvalidCorrectionPredecessor() {
        var future = new BankTerms.ObservationVerification(id(9), id(8), DATE, BankTerms.Slot.MORNING,
                CREATED.plusNanos(1), new InrAmount(BigDecimal.ONE));
        assertThrows(IllegalArgumentException.class, () -> version(future));
        assertThrows(IllegalArgumentException.class, () -> version(id(1), 3, 1, 4, EXPIRES, observation("995.00", RECOUNT)));
        assertThrows(IllegalArgumentException.class, () -> new BankTerms.Correction(0, "Recount"));
    }

    @Test void rejectsInvalidObservationAmounts() {
        assertThrows(ArithmeticException.class, () -> observation("995.001", null));
        assertThrows(IllegalArgumentException.class, () -> observation("100000000000000000.00", null));
        assertThrows(NullPointerException.class, () -> new BankTerms.ObservationVerification(id(9), id(8), DATE,
                BankTerms.Slot.MORNING, OBSERVED, null));
    }

    @Test void bindsCorrectionReasonExactlyAndRejectsMalformedText() {
        var first = new BankTerms.Correction(1, "A/B \"Δ\"");
        var second = new BankTerms.Correction(1, "A/B Δ");
        assertNotEquals(version(observation("995.00", first)).digest(), version(observation("995.00", second)).digest());
        assertThrows(IllegalArgumentException.class, () -> new BankTerms.Correction(1, "  "));
        assertThrows(IllegalArgumentException.class, () -> new BankTerms.Correction(1, "x".repeat(501)));
        assertThrows(IllegalArgumentException.class, () -> new BankTerms.Correction(1, String.valueOf((char) 0xd800)));
    }

    @Test void diagnosticTextRedactsFrozenFacts() {
        var terms = observation("995.00", RECOUNT);
        assertEquals("ApprovalVersion[redacted]", version(terms).toString());
        assertEquals("ObservationVerification[redacted]", terms.toString());
        assertEquals("Correction[redacted]", RECOUNT.toString());
        assertEquals("SlotAuthorization[redacted]", SLOT.toString());
    }
}
