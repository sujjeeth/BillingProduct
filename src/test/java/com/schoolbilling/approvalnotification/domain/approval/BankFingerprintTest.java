package com.schoolbilling.approvalnotification.domain.approval;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.APPROVE;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintSchema.*;
import static org.junit.jupiter.api.Assertions.*;

/** Compare production reconstruction and binding with independent canonical inputs. */
class BankFingerprintTest {
    private static final String OTHER = new UUID(1, 88).toString();
    private final Map<String, Object> envelope = fixture("v2-published");
    private final Map<String, Object> terms = child(envelope, "materialTerms");
    private final Map<String, Object> source = child(terms, "source");
    private final Map<String, Object> destination = child(terms, "destination");
    private final Map<String, Object> candidate = child(terms, "candidate");
    private final Map<String, Object> manifest = child(terms, "manifest");
    private final ApprovalVersion original = ApprovalVersion.fromCanonical(V2, resource("v2-move"));
    private final ChallengeBinding binding = challenge(original, APPROVE, original.expiresAt());

    private ApprovalVersion read() {
        return ApprovalVersion.fromCanonical(V2, sortedJson(envelope));
    }

    private void assertChanged() {
        var changed = read();
        assertNotEquals(original.digest(), changed.digest());
        assertEquals(sha256(ProposedBankVector.canonical(envelope)), changed.digest());
        assertTrue(binding.matchesVersion(original));
        assertFalse(binding.matchesVersion(changed));
    }

    private void change(Map<String, Object> object, String key, Object replacement) {
        var previous = object.replace(key, replacement);
        assertNotNull(previous, key);
        assertChanged();
        object.put(key, previous);
    }

    private void invalid(Map<String, Object> object, String key, Object replacement) {
        assertTrue(object.containsKey(key));
        var previous = object.put(key, replacement);
        assertThrows(IllegalArgumentException.class, this::read, key);
        object.put(key, previous);
    }

    private void refreshManifest() {
        terms.put("manifestDigest", sha256(ProposedBankVector.manifestBytes(manifest)));
    }

    @Test void supportedSchemasCannotBeInterchangedOrInferred() {
        assertEquals(V1, fromId("approval-bank-v1"));
        assertEquals(V2, fromId("approval-bank-v2"));
        assertThrows(IllegalArgumentException.class, () -> fromId(null));
        assertThrows(IllegalArgumentException.class, () -> ApprovalVersion.fromCanonical(V1, resource("v2-move")));
        assertThrows(IllegalArgumentException.class, () -> ApprovalVersion.fromCanonical(V2, resource("v1-observation")));
        assertThrows(IllegalArgumentException.class, () -> version(1, 1, CREATED, original.terms()));
        assertThrows(IllegalArgumentException.class, () -> new ApprovalVersion(SCHOOL, REQUEST, 1, MEMBERSHIP,
                REQUESTER_PERSON, TARGET, 1, CONTACT, 1, DESTINATION, CREATED, EXPIRES, observation("990.00"), V2));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "approval-bank-v3", "APPROVAL-BANK-V2", "approval-bank-v2 "})
    void rejectsUnsupportedIdentifiers(String schema) {
        assertThrows(IllegalArgumentException.class, () -> fromId(schema));
        invalid(envelope, "schema", schema);
    }

    @Test void bindsBothSidesAndEveryOuterActorOrVersion() {
        for (var side : List.of(source, destination)) {
            for (var key : List.of("accountId", "slotId", "policyId", "reservationId", "slotAuthorityApplicationId")) {
                change(side, key, OTHER);
            }
            change(side, "aggregateVersion", 22);
            change(side, "policyRevision", 12);
        }
        for (var key : List.of("requestId", "requesterMembershipId", "requesterPersonId",
                "targetId", "contactId", "destinationId")) {
            change(envelope, key, OTHER);
        }
        change(envelope, "contactVersion", 3);
        change(envelope, "version", 2);
        change(terms, "recorderPersonId", OTHER);
        change(terms, "historicalPermissionGrantId", OTHER);
        change(terms, "reason", " Vérifié ₹ / 📋 ");
    }

    @Test void rejectsMixedSchoolDayAndCoordinateFactsEvenWithValidTypes() {
        invalid(envelope, "schoolId", OTHER);
        invalid(source, "schoolId", OTHER);
        invalid(destination, "dayId", OTHER);
        invalid(destination, "businessDate", "2026-12-11");
        invalid(destination, "slot", source.get("slot"));
        invalid(destination, "effective", source.get("effective"));
        for (String key : List.of("accountId", "slotId", "reservationId", "slotAuthorityApplicationId")) {
            invalid(destination, key, source.get(key));
        }
        for (var side : List.of(source, destination)) side.put("businessDate", "2026-12-11");
        assertChanged();
        for (var object : List.of(source, destination, envelope)) object.put("schoolId", OTHER);
        assertChanged();
    }

    @Test void bindsDistinctSubmittedAndEffectiveRevisionsAndTheExactCandidate() {
        var submitted = child(terms, "sourceRevision");
        var after = child(terms, "destinationSelectionAfter");
        change(submitted, "amount", "989.99");
        change(candidate, "amount", "995.01");
        change(candidate, "amount", "0.00");
        change(candidate, "observedAt", "2026-12-10T11:00:00.000001Z");
        change(candidate, "submittedAt", "2026-12-12T03:59:59.999999Z");
        invalid(after, "id", OTHER);
        invalid(candidate, "revision", 2);
        invalid(envelope, "targetRevision", 2);
        submitted.put("id", OTHER);
        submitted.put("revision", 3);
        terms.put("sourceSelectionAfter", source.get("effective"));
        assertChanged();
        change(child(source, "effective"), "id", id(75).toString());
        candidate.put("id", id(90).toString());
        after.put("id", id(90).toString());
        assertChanged();
        candidate.put("revision", 2);
        after.put("revision", 2);
        envelope.put("targetRevision", 2);
        assertChanged(); // A destination-local revision may be lower than the source submission.
    }

    @Test void staleDigestIsRejectedAndRefreezingChangesTheChallengeForEveryDependency() {
        for (var list : List.of("closings", "reports")) {
            var row = rows(manifest, list).getFirst();
            for (String field : List.copyOf(row.keySet())) {
                if (field.equals("dayId")) continue;
                Object prior = row.get(field);
                row.put(field, field.endsWith("Digest") ? "a".repeat(64)
                        : field.endsWith("Id") ? OTHER : 1000);
                assertThrows(IllegalArgumentException.class, this::read, field);
                refreshManifest();
                assertChanged();
                row.put(field, prior);
                refreshManifest();
                assertEquals(original, read());
            }
        }
        var reports = rows(manifest, "reports");
        var added = new LinkedHashMap<>(reports.getFirst());
        added.put("runId", OTHER);
        added.put("snapshotId", id(101).toString());
        reports.add(added);
        refreshManifest();
        assertChanged();
        reports.clear();
        refreshManifest();
        assertChanged();
    }

    @Test void historicalFlagRequiresGrantAndTheRightClosedDay() {
        invalid(terms, "historical", false);
        invalid(terms, "historicalPermissionGrantId", null);
        var close = rows(manifest, "closings").getFirst();
        close.put("dayId", OTHER);
        refreshManifest();
        assertThrows(IllegalArgumentException.class, this::read);
        rows(manifest, "closings").clear();
        refreshManifest();
        assertThrows(IllegalArgumentException.class, this::read);
    }

    @Test void historicalFirstEntryRequiresAGapAndIndependentlyBoundLateAuthority() {
        terms.put("mode", "HISTORICAL_FIRST_ENTRY");
        terms.put("sourceRevision", null);
        source.put("effective", null);
        terms.put("destination", source);
        terms.put("sourceSelectionAfter", terms.get("destinationSelectionAfter"));
        rows(manifest, "closings").removeLast();
        refreshManifest();
        assertThrows(IllegalArgumentException.class, this::read);
        terms.put("lateAuthorityApplicationId", source.get("slotAuthorityApplicationId"));
        assertChanged();
        invalid(terms, "lateAuthorityApplicationId", OTHER);
        invalid(terms, "sourceSelectionAfter", null);
        invalid(source, "effective", terms.get("destinationSelectionAfter"));
        invalid(terms, "sourceRevision", candidate);
        candidate.put("revision", 2);
        child(terms, "destinationSelectionAfter").put("revision", 2);
        envelope.put("targetRevision", 2);
        assertThrows(IllegalArgumentException.class, this::read);
    }

    @Test void cannotSupplyUnconfirmedPredecessorOrRemainingSelection() {
        candidate.put("predecessor", OTHER);
        assertThrows(IllegalArgumentException.class, this::read);
        candidate.put("predecessor", null);
        terms.put("sourceSelectionAfter", Map.of("id", OTHER, "revision", 2));
        assertThrows(IllegalArgumentException.class, this::read);
    }

    @Test void exactMoneyNullsPrecisionAndWireTypesAreMandatory() {
        for (Object bad : List.of("995", "995.0", "995.000", "9.95E2", "0995.00", "100000000000000000.00", 995)) {
            invalid(candidate, "amount", bad);
        }
        invalid(candidate, "currency", "USD");
        invalid(candidate, "submittedAt", "2026-12-12T04:00:00.0000001Z");
        invalid(envelope, "expiresAt", "2026-12-12T04:30:00Z");
        invalid(envelope, "version", "1");
        invalid(envelope, "kind", "BANK_SLOT_AUTHORIZATION");
        invalid(envelope, "financialImpact", "0.00");
        invalid(terms, "reason", " ");
        invalid(terms, "mode", "UNKNOWN");
        invalid(terms, "historical", "true");
        invalid(manifest, "reports", null);
        invalid(terms, "manifestDigest", "0".repeat(64));
        candidate.remove("predecessor");
        assertThrows(IllegalArgumentException.class, this::read);
    }

    @Test void rejectsExtraFieldsDuplicatedKeysTrailingDataAndUnsortedStoredBytes() {
        String bytes = new String(resource("v2-move"), StandardCharsets.UTF_8);
        for (var invalid : List.of("", "{", bytes + "{}", bytes + "\n", "{\"version\":1," + bytes.substring(1))) {
            assertThrows(IllegalArgumentException.class,
                    () -> ApprovalVersion.fromCanonical(V2, invalid.getBytes(StandardCharsets.UTF_8)));
        }
        assertThrows(IllegalArgumentException.class, () -> ApprovalVersion.fromCanonical(V2, resource("v2-published")));
        candidate.put("unreviewed", null);
        assertThrows(IllegalArgumentException.class, this::read);
    }
}
