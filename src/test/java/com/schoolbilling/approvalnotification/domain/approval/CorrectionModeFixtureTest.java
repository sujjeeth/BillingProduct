package com.schoolbilling.approvalnotification.domain.approval;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ProposedBankVector.*;
import static org.junit.jupiter.api.Assertions.*;

/** Counterfactual changes exercise binding only. No fixture authorizes a move or a historical entry. */
class CorrectionModeFixtureTest {
    enum Mode { AMOUNT, MOVE_ACCOUNT, MOVE_SLOT, MOVE_ACCOUNT_AND_SLOT, HISTORICAL_FIRST_ENTRY }

    private final Map<String, Object> envelope = fixture("v2-published");
    private final Map<String, Object> terms = child(envelope, "materialTerms");
    private final Map<String, Object> source = child(terms, "source");
    private final Map<String, Object> destination = child(terms, "destination");
    private final Map<String, Object> candidate = child(terms, "candidate");
    private final Map<String, Object> manifest = child(terms, "manifest");

    private void prepare(Mode mode) {
        terms.put("mode", mode.name());
        switch (mode) {
            case MOVE_ACCOUNT_AND_SLOT -> { /* The published example. */ }
            case MOVE_ACCOUNT -> destination.put("slot", source.get("slot"));
            case MOVE_SLOT -> {
                for (String key : List.of("accountId", "policyId", "policyRevision")) {
                    destination.put(key, source.get(key));
                }
            }
            case AMOUNT, HISTORICAL_FIRST_ENTRY -> {
                if (mode == Mode.AMOUNT) {
                    candidate.put("revision", 2);
                    envelope.put("targetRevision", 2);
                    child(terms, "destinationSelectionAfter").put("revision", 2);
                    var prior = child(terms, "sourceRevision");
                    candidate.put("predecessor", Map.of("id", prior.get("id"), "revision", prior.get("revision")));
                } else {
                    terms.put("sourceRevision", null);
                    source.put("effective", null);
                    terms.put("lateAuthorityApplicationId", source.get("slotAuthorityApplicationId"));
                }
                destination.clear();
                destination.putAll(parse(sortedJson(source)));
                terms.put("sourceSelectionAfter", new LinkedHashMap<>(child(terms, "destinationSelectionAfter")));
            }
        }
        if (source.get("accountId").equals(destination.get("accountId"))) {
            rows(manifest, "closings").removeLast();
        }
        if (mode != Mode.MOVE_ACCOUNT_AND_SLOT) {
            terms.put("reason", "Review " + mode.name());
        }
        bindManifest();
    }

    private void bindManifest() {
        terms.put("manifestDigest", sha256(manifestBytes(manifest)));
    }

    @ParameterizedTest
    @EnumSource(Mode.class)
    void expectedCoordinatesSelectionsAndIndependentRevisionNumbers(Mode mode) {
        prepare(mode);
        boolean accountMove = mode == Mode.MOVE_ACCOUNT || mode == Mode.MOVE_ACCOUNT_AND_SLOT;
        boolean slotMove = mode == Mode.MOVE_SLOT || mode == Mode.MOVE_ACCOUNT_AND_SLOT;
        assertEquals(accountMove, !source.get("accountId").equals(destination.get("accountId")));
        assertEquals(slotMove, !source.get("slot").equals(destination.get("slot")));
        for (String field : List.of("schoolId", "dayId", "businessDate")) {
            assertEquals(source.get(field), destination.get(field));
        }
        for (String field : List.of("slotId", "reservationId", "slotAuthorityApplicationId")) {
            assertEquals(accountMove || slotMove, !source.get(field).equals(destination.get(field)), field);
        }
        assertEquals(candidate.get("revision"), envelope.get("targetRevision"));
        var selection = child(terms, "destinationSelectionAfter");
        assertEquals(candidate.get("id"), selection.get("id"));
        assertEquals(candidate.get("revision"), selection.get("revision"));
        if (accountMove || slotMove) {
            assertNull(terms.get("sourceSelectionAfter"));
            assertNull(destination.get("effective"));
            assertEquals(1, child(terms, "sourceRevision").get("revision"));
            assertEquals(1, candidate.get("revision"));
        } else {
            assertEquals(selection, terms.get("sourceSelectionAfter"));
        }
        if (mode == Mode.AMOUNT) {
            var predecessor = child(terms, "sourceRevision");
            assertEquals(child(source, "effective").get("id"), predecessor.get("id"));
            assertEquals((int) predecessor.get("revision") + 1, candidate.get("revision"));
            var binding = candidate.remove("predecessor");
            assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
            candidate.put("predecessor", binding);
        }
        assertArrayEquals(sortedJson(envelope), canonical(envelope));
        var production = ApprovalVersion.fromCanonical(FingerprintSchema.V2, canonical(envelope));
        var change = assertInstanceOf(BankCorrection.class, production.terms());
        assertEquals(mode.name(), change.mode().name());
        assertEquals(sha256(sortedJson(envelope)), production.digest());
    }

    @ParameterizedTest
    @EnumSource(Mode.class)
    void substitutionsCannotKeepTheFingerprintOfTheReviewedFields(Mode mode) {
        prepare(mode);
        for (String field : List.of("schoolId", "requestId", "version", "requesterPersonId",
                "requesterMembershipId", "targetId", "targetRevision", "contactId", "contactVersion", "destinationId")) {
            change(envelope, field);
        }
        for (String field : List.of("recorderPersonId", "historical", "reason", "historicalPermissionGrantId",
                "lateAuthorityApplicationId", "sourceSelectionAfter")) {
            change(terms, field);
        }
        for (var side : List.of(source, destination)) {
            for (String field : List.of("schoolId", "accountId", "dayId", "businessDate", "slotId", "slot",
                    "policyId", "policyRevision", "aggregateVersion", "reservationId", "slotAuthorityApplicationId")) {
                change(side, field);
            }
            if (side.get("effective") == null) change(side, "effective");
            else {
                change(child(side, "effective"), "id");
                change(child(side, "effective"), "revision");
            }
        }
        if (terms.get("sourceRevision") == null) change(terms, "sourceRevision");
        else {
            var prior = child(terms, "sourceRevision");
            for (String field : List.of("id", "revision", "amount", "observedAt")) change(prior, field);
        }
        for (String field : List.of("id", "revision", "amount", "observedAt", "submittedAt")) change(candidate, field);
        change(child(terms, "destinationSelectionAfter"), "id");
        change(child(terms, "destinationSelectionAfter"), "revision");
        for (String key : List.of("closings", "reports")) {
            for (var row : List.copyOf(rows(manifest, key))) {
                for (String field : row.keySet()) change(row, field);
            }
        }
    }

    private void change(Map<String, Object> object, String field) {
        assertTrue(object.containsKey(field), field);
        var old = object.get(field);
        Object replacement = switch (old) {
            case Integer n -> n + 1;
            case Boolean flag -> !flag;
            case String s when field.endsWith("Id") || field.equals("id") -> "00000000-0000-4000-8000-000000000099";
            case String s when field.endsWith("Digest") -> "a".repeat(64);
            case String s when field.endsWith("At") -> "2026-12-10T11:00:00.000001Z";
            case String s when field.equals("businessDate") -> "2026-12-09";
            case String s when field.equals("slot") -> s.equals("MORNING") ? "EVENING" : "MORNING";
            case String s when field.equals("amount") -> "994.99";
            case String s -> s + " ";
            case Map<?, ?> ignored -> null;
            case null -> field.endsWith("Id") ? "00000000-0000-4000-8000-000000000099"
                    : Map.of("id", candidate.get("id"), "revision", 1);
            default -> throw new AssertionError(field);
        };
        var original = sha256(sortedJson(envelope));
        object.put(field, replacement);
        bindManifest();
        var changed = sha256(sortedJson(envelope));
        assertNotEquals(original, changed, field);
        if (terms.get("mode").equals("HISTORICAL_FIRST_ENTRY") &&
                (field.equals("sourceRevision") || field.equals("effective") || field.equals("historical"))) {
            assertThrows(IllegalArgumentException.class, () -> canonical(envelope), field);
        } else {
            assertEquals(changed, sha256(canonical(envelope)), field);
        }
        object.put(field, old);
        bindManifest();
        assertEquals(original, sha256(sortedJson(envelope)), field);
    }

    @Test void historicalFirstEntryDistinguishesMissingEvidenceFromAnExplicitZero() {
        prepare(Mode.HISTORICAL_FIRST_ENTRY);
        assertNull(terms.get("sourceRevision"));
        assertNull(candidate.get("predecessor"));
        assertNull(source.get("effective"));
        assertNull(destination.get("effective"));
        var observed = sha256(canonical(envelope));
        candidate.put("amount", "0.00");
        assertNotEquals(observed, sha256(canonical(envelope)));
        var version = ApprovalVersion.fromCanonical(FingerprintSchema.V2, canonical(envelope));
        var correction = assertInstanceOf(BankCorrection.class, version.terms());
        assertNull(correction.sourceRevision());
        assertEquals("0.00", correction.candidate().observation().amount().value().toPlainString());
        assertNull(terms.get("sourceRevision"));
        terms.put("lateAuthorityApplicationId", null);
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
    }

    @Test void openCorrectionKeepsExplicitEmptyCollectionsAndNullAuthorities() {
        prepare(Mode.MOVE_ACCOUNT);
        terms.put("historical", false);
        terms.put("historicalPermissionGrantId", null);
        rows(manifest, "closings").clear();
        rows(manifest, "reports").clear();
        bindManifest();
        assertNull(terms.get("lateAuthorityApplicationId"));
        assertArrayEquals(sortedJson(envelope), canonical(envelope));
        var version = ApprovalVersion.fromCanonical(FingerprintSchema.V2, canonical(envelope));
        assertFalse(assertInstanceOf(BankCorrection.class, version.terms()).historical());
        manifest.remove("closings");
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
    }
}
