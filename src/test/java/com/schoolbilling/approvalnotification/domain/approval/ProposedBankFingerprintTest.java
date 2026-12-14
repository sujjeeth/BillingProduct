package com.schoolbilling.approvalnotification.domain.approval;

import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.core.JacksonException;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ProposedBankVector.*;
import static org.junit.jupiter.api.Assertions.*;

class ProposedBankFingerprintTest {
    private static final String EXPECTED = "b5d8509cc8f4566cd395df7cf8e272968a96c0394ece5d140bb1d74cb8e5bc16";
    private static final String MANIFEST = "94cb5e46b6bdf3285c436a3fa25a75301a5ffb5c65c205d8b671189818911be9";
    private final Map<String, Object> envelope = fixture("v2-published");
    private final Map<String, Object> terms = child(envelope, "materialTerms");
    private final Map<String, Object> manifest = child(terms, "manifest");
    private final Map<String, Object> candidate = child(terms, "candidate");

    @Test void reproducesBothPublishedHashesAndEveryCanonicalByteFromUnsortedInput() {
        assertEquals("schema", envelope.keySet().iterator().next());
        assertEquals(MANIFEST, terms.get("manifestDigest"));
        var bytes = canonical(envelope);
        assertEquals(3337, bytes.length);
        assertArrayEquals(resource("v2-move"), bytes);
        assertEquals(EXPECTED, sha256(bytes));
        assertEquals(860, manifestBytes(manifest).length);
        assertEquals(MANIFEST, sha256(manifestBytes(manifest)));
        var production = ApprovalVersion.fromCanonical(FingerprintSchema.V2, bytes);
        var frozen = assertInstanceOf(BankCorrection.class, production.terms()).manifest();
        assertArrayEquals(bytes, production.canonicalBytes());
        assertEquals(EXPECTED, production.digest());
        assertArrayEquals(manifestBytes(manifest), frozen.canonicalBytes());
        assertEquals(MANIFEST, frozen.digest());
        assertEquals("990.00", child(terms, "sourceRevision").get("amount"));
        assertEquals("995.00", candidate.get("amount"));
        assertEquals("2026-12-12T04:00:00.000000Z", candidate.get("submittedAt"));
        assertTrue(candidate.containsKey("predecessor"));
        assertNull(candidate.get("predecessor"));
        assertNull(terms.get("lateAuthorityApplicationId"));
        assertNull(child(terms, "destination").get("effective"));
        assertNull(terms.get("sourceSelectionAfter"));
        assertNull(envelope.get("financialImpact"));
    }

    @Test void preservesWhitespaceAndUnicodeReasonInUtf8WithoutNormalization() {
        terms.put("reason", " Vérifié ₹ ");
        var bytes = canonical(envelope);
        assertTrue(new String(bytes, StandardCharsets.UTF_8).contains("\"reason\":\" Vérifié ₹ \""));
        terms.put("reason", " Ve\u0301rifie\u0301 ₹ ");
        assertNotEquals(sha256(bytes), sha256(canonical(envelope)));
    }

    @Test void sortsClosingsEvenWhenInputIsReversedAndReportsByNumericRevision() {
        Collections.reverse(rows(manifest, "closings"));
        assertArrayEquals(resource("v2-move"), canonical(envelope));
        var reports = rows(manifest, "reports");
        var revisionTen = new LinkedHashMap<>(reports.getFirst());
        revisionTen.put("reportRevision", 10);
        revisionTen.put("snapshotId", "00000000-0000-4000-8000-000000000019");
        reports.add(revisionTen);
        byte[] sorted = manifestBytes(manifest);
        assertEquals(2, reports.getFirst().get("reportRevision"));
        Collections.reverse(reports);
        assertArrayEquals(sorted, manifestBytes(manifest));
    }

    @ParameterizedTest
    @ValueSource(strings = {"closings", "reports"})
    void rejectsDuplicateIdentityEvenWithDifferentDigest(String collection) {
        var entries = rows(manifest, collection);
        var duplicate = new LinkedHashMap<>(entries.getFirst());
        duplicate.put("snapshotDigest", "a".repeat(64));
        entries.add(duplicate);
        assertThrows(IllegalArgumentException.class, () -> manifestBytes(manifest));
    }

    @Test void tamperedManifestCannotKeepTheOriginalDigest() {
        rows(manifest, "reports").getFirst().put("documentDigest", "b".repeat(64));
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
        terms.put("manifestDigest", sha256(manifestBytes(manifest)));
        assertNotEquals(MANIFEST, terms.get("manifestDigest"));
        assertNotEquals(EXPECTED, sha256(canonical(envelope)));
    }

    @Test void addingOrRemovingAReportRequiresANewManifestAndEnvelope() {
        var reports = rows(manifest, "reports");
        var extra = new LinkedHashMap<>(reports.getFirst());
        extra.put("runId", "00000000-0000-4000-8000-000000000034");
        extra.put("snapshotId", "00000000-0000-4000-8000-000000000035");
        reports.add(extra);
        terms.put("manifestDigest", sha256(manifestBytes(manifest)));
        var expanded = sha256(canonical(envelope));
        assertNotEquals(EXPECTED, expanded);
        reports.clear();
        terms.put("manifestDigest", sha256(manifestBytes(manifest)));
        var empty = sha256(canonical(envelope));
        assertNotEquals(EXPECTED, empty);
        assertNotEquals(expanded, empty);
        manifest.remove("reports");
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
    }

    @Test void historicalBaselineCannotBeEmptyOrPartial() {
        var close = rows(manifest, "closings").getFirst();
        close.remove("snapshotDigest");
        assertThrows(IllegalArgumentException.class, () -> manifestBytes(manifest));
        rows(manifest, "closings").clear();
        terms.put("manifestDigest", sha256(manifestBytes(manifest)));
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
    }

    @Test void explicitNullIsDistinctFromAnOmittedKeyOrMissingRequiredValue() {
        for (String key : List.of("lateAuthorityApplicationId", "sourceSelectionAfter")) {
            terms.remove(key);
            assertThrows(IllegalArgumentException.class, () -> canonical(envelope), key);
            terms.put(key, null);
        }
        reject(candidate, "amount", null);
        reject(terms, "sourceRevision", null);
        reject(terms, "manifest", null);
        reject(envelope, "financialImpact", "0.00");
        reject(terms, "historicalPermissionGrantId", null);
        candidate.remove("predecessor");
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
    }

    @Test void rejectsUnknownSchemaModeFieldsAndMalformedIdentifiers() {
        reject(envelope, "schema", "approval-bank-v1");
        reject(envelope, "schema", "approval-bank-v99");
        reject(terms, "mode", "move_slot");
        reject(envelope, "targetId", "00000000-0000-4000-8000-00000000000D");
        reject(envelope, "schoolId", "0-0-0-0-1");
        reject(child(terms, "source"), "slot", "morning");
        reject(envelope, "version", 1.0);
        reject(terms, "manifestDigest", "123");
        candidate.put("unreviewed", true);
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
        candidate.remove("unreviewed");
        envelope.put("other", null);
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope));
    }

    @Test void rejectsNonCanonicalMonetaryAndTimestampFormsBeforeHashing() {
        for (var invalid : List.of(995.00, 995, "995", "995.0", "995.000", "9.95E2", "NaN")) {
            reject(candidate, "amount", invalid);
        }
        reject(candidate, "currency", "USD");
        for (String time : List.of("04:00:00Z", "04:00:00.123Z", "04:00:00.1234567Z",
                "04:00:00.123456000Z", "04:00:00.000000+00:00")) {
            reject(candidate, "observedAt", "2026-12-10T" + time);
        }
        candidate.put("observedAt", "2026-12-10T11:00:00.123456Z");
        assertNotEquals(EXPECTED, sha256(canonical(envelope)));
    }

    @Test void malformedDuplicateOrTrailingJsonCannotBecomeCanonicalInput() {
        for (String raw : List.of("{", "{\"schema\":1,\"schema\":2}", "{} {}")) {
            assertThrows(JacksonException.class, () -> parse(raw.getBytes(StandardCharsets.UTF_8)));
        }
    }

    @Test void unpublishedPredecessorShapeCannotBeMistakenForAnApprovedWireFormat() {
        candidate.put("predecessor", child(terms, "sourceRevision").get("id"));
        assertThrows(UnsupportedOperationException.class, () -> canonical(envelope));
    }

    private void reject(Map<String, Object> object, String field, Object value) {
        var saved = object.replace(field, value);
        assertThrows(IllegalArgumentException.class, () -> canonical(envelope), field);
        object.put(field, saved);
        assertEquals(EXPECTED, sha256(canonical(envelope)));
    }
}
