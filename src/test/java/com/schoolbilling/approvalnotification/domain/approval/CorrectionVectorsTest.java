package com.schoolbilling.approvalnotification.domain.approval;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintSchema.V2;
import static org.junit.jupiter.api.Assertions.*;

class CorrectionVectorsTest {
    @ParameterizedTest
    @CsvSource({
            "amount, AMOUNT, 2589, fb9b4b924fc744540507fbb43c41ceca604a63fe3c92188a64e529b1716fa251",
            "account, MOVE_ACCOUNT, 2481, b86bd80b46193c45232f199a906adc01de14f6be176156d47139a4dbf583a449",
            "slot, MOVE_SLOT, 3067, 57b201dd5f5016a82a42c615a5124b37f1b36f4b46d1a4ac613e69ac42dba206",
            "move, MOVE_ACCOUNT_AND_SLOT, 3337, b5d8509cc8f4566cd395df7cf8e272968a96c0394ece5d140bb1d74cb8e5bc16",
            "first, HISTORICAL_FIRST_ENTRY, 2944, 4bc0ff465efd6e17975bc8a214cb48a3a569c0def86e0f16721bce7b530c8598"
    })
    void matchesIndependentPythonBytesAndHashes(String name, BankCorrection.Mode mode, int length, String expected) {
        var bytes = resource("v2-" + name);
        assertEquals(length, bytes.length);
        assertEquals(expected, sha256(bytes));
        assertArrayEquals(bytes, ProposedBankVector.canonical(parse(bytes)));
        var version = ApprovalVersion.fromCanonical(V2, bytes);
        var change = assertInstanceOf(BankCorrection.class, version.terms());
        assertEquals(mode, change.mode());
        assertEquals(expected, version.digest());
        assertArrayEquals(bytes, version.canonicalBytes());
        assertEquals(change.manifest().digest(), child(parse(bytes), "materialTerms").get("manifestDigest"));
    }

    private static void invalid(Map<String, Object> input) {
        assertThrows(IllegalArgumentException.class, () -> ApprovalVersion.fromCanonical(V2, sortedJson(input)));
    }

    @Test void latestSubmissionIsNotNecessarilyTheVerifiedBaseline() {
        var input = fixture("v2-amount");
        var terms = child(input, "materialTerms");
        var candidate = child(terms, "candidate");
        var predecessor = child(candidate, "predecessor");
        var baseline = child(child(terms, "source"), "effective");
        assertEquals(1, baseline.get("revision"));
        assertEquals(2, predecessor.get("revision"));
        assertEquals(3, candidate.get("revision"));
        candidate.put("predecessor", baseline);
        invalid(input);
        candidate.put("predecessor", null);
        invalid(input);
        candidate.put("predecessor", predecessor);
        predecessor.put("revision", 1);
        invalid(input);
        predecessor.put("revision", 2);
        predecessor.put("id", ApprovalFixtures.id(900).toString());
        invalid(input);
        child(terms, "sourceRevision").put("id", predecessor.get("id"));
        var renewed = ApprovalVersion.fromCanonical(V2, sortedJson(input));
        assertNotEquals(sha256(resource("v2-amount")), renewed.digest());
    }

    @Test void movingAnUnverifiedRevisionMustPreserveTheOtherEffectiveSource() {
        var input = fixture("v2-slot");
        var terms = child(input, "materialTerms");
        terms.put("sourceSelectionAfter", null);
        invalid(input);
        terms.put("sourceSelectionAfter", terms.get("destinationSelectionAfter"));
        invalid(input);
        child(terms, "source").put("effective", null);
        invalid(input);
        terms.put("sourceSelectionAfter", null);
        assertDoesNotThrow(() -> ApprovalVersion.fromCanonical(V2, sortedJson(input)));
    }

    @Test void movingEffectiveSelectionBindsExactRemainingSourceOrGap() {
        var input = fixture("v2-account");
        var terms = child(input, "materialTerms");
        var remaining = child(terms, "sourceSelectionAfter");
        var original = ApprovalVersion.fromCanonical(V2, sortedJson(input));
        remaining.put("revision", 2);
        var altered = ApprovalVersion.fromCanonical(V2, sortedJson(input));
        assertNotEquals(original.digest(), altered.digest());
        remaining.put("revision", 3);
        invalid(input);
        remaining.put("revision", 1);
        remaining.put("id", child(terms, "sourceRevision").get("id"));
        invalid(input);
        terms.put("sourceSelectionAfter", terms.get("destinationSelectionAfter"));
        invalid(input);
        terms.put("sourceSelectionAfter", null);
        assertNotEquals(original.digest(), ApprovalVersion.fromCanonical(V2, sortedJson(input)).digest());
    }

    @Test void aLateCorrectionBindsTheIndependentDestinationGrant() {
        var input = fixture("v2-account");
        var terms = child(input, "materialTerms");
        terms.put("lateAuthorityApplicationId", child(terms, "source").get("slotAuthorityApplicationId"));
        invalid(input);
        terms.put("lateAuthorityApplicationId", child(terms, "destination").get("slotAuthorityApplicationId"));
        var late = ApprovalVersion.fromCanonical(V2, sortedJson(input));
        assertNotEquals(sha256(resource("v2-account")), late.digest());
    }
}
