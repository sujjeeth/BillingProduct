package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static org.junit.jupiter.api.Assertions.*;

class LegacyBankFingerprintTest {
    private static UUID id(Map<String, Object> fields, String key) {
        return UUID.fromString((String) fields.get(key));
    }

    private static ApprovalVersion version(Map<String, Object> fields) {
        var material = child(fields, "materialTerms");
        var account = id(material, "accountId");
        var date = LocalDate.parse((String) material.get("workingDate"));
        var slot = BankTerms.Slot.valueOf((String) material.get("slot"));
        BankTerms terms;
        if ("BANK_SLOT_AUTHORIZATION".equals(fields.get("kind"))) {
            terms = new BankTerms.SlotAuthorization(account, date, slot);
        } else {
            BankTerms.Correction correction = null;
            if (material.containsKey("correction")) {
                var prior = child(material, "correction");
                correction = new BankTerms.Correction((int) prior.get("supersedesRevision"), (String) prior.get("reason"));
            }
            terms = new BankTerms.ObservationVerification(id(material, "slotAuthorizationId"), account, date, slot,
                    Instant.parse((String) material.get("observedAt")),
                    new InrAmount(new BigDecimal((String) material.get("observedAmount"))), correction);
        }
        return new ApprovalVersion(id(fields, "schoolId"), id(fields, "requestId"), (int) fields.get("version"),
                id(fields, "requesterMembershipId"), id(fields, "requesterPersonId"), id(fields, "targetId"),
                (int) fields.get("targetRevision"), id(fields, "contactId"), (int) fields.get("contactVersion"),
                id(fields, "destinationId"), Instant.parse((String) fields.get("createdAt")),
                Instant.parse((String) fields.get("expiresAt")), terms);
    }

    @ParameterizedTest
    @CsvSource({
            "v1-slot,        697, e335645d9e4134aed09b436c4103ff6fc3cef648a780a9c9f9ea95149d407e4c",
            "v1-observation, 843, fbf95a66d4cc8cb9b3f355159e21c9313154f3cbfea86f6076ce9222321a5512",
            "v1-correction,  906, e90985524d4ad9cac0d9346541e5acc93b276a638d343a6157fe19d8d9cf4d33",
            "v1-unicode,     905, ba244f7623e37663224a0e3af8becf91a34b482d03846a040ba733e3aac8a263"
    })
    void frozenBytesAndProductionDigestAgree(String name, int length, String expected) {
        var bytes = resource(name);
        var fields = parse(bytes);
        assertEquals(length, bytes.length);
        assertArrayEquals(bytes, sortedJson(fields));
        assertEquals(expected, sha256(bytes));
        assertEquals(expected, version(fields).digest());
        var production = version(fields);
        assertEquals(FingerprintSchema.V1, production.schema());
        assertArrayEquals(bytes, production.canonicalBytes());
        assertEquals(production, ApprovalVersion.fromCanonical(FingerprintSchema.V1, bytes));
        assertEquals("approval-bank-v1", fields.get("schema"));
        assertTrue(fields.containsKey("financialImpact"));
        assertNull(fields.get("financialImpact"));
        var material = child(fields, "materialTerms");
        if (!name.equals("v1-slot")) {
            assertEquals("INR", material.get("currency"));
            assertEquals("995.00", material.get("observedAmount"));
            assertEquals(!name.equals("v1-observation"), material.containsKey("correction"));
        }
    }

    @Test void eachIdentityRevisionAndClockFieldIsIndividuallyBound() {
        var envelope = fixture("v1-correction");
        for (var field : new String[]{"schoolId", "requestId", "requesterMembershipId", "requesterPersonId",
                "targetId", "contactId", "destinationId"}) {
            substitute(envelope, envelope, field, new UUID(1, 42).toString());
        }
        for (var field : new String[]{"version", "contactVersion", "targetRevision"}) {
            substitute(envelope, envelope, field, 5);
        }
        substitute(envelope, envelope, "createdAt", "2026-12-11T04:00:01.000000001Z");
        substitute(envelope, envelope, "expiresAt", "2026-12-11T04:30:01.123456Z");
    }

    @Test void bothKindsBindEveryCoordinateAndTheObservationBindsExactEvidence() {
        for (String name : new String[]{"v1-slot", "v1-observation", "v1-correction"}) {
            var envelope = fixture(name);
            var terms = child(envelope, "materialTerms");
            substitute(envelope, terms, "accountId", new UUID(1, 101).toString());
            substitute(envelope, terms, "workingDate", "2026-12-10");
            substitute(envelope, terms, "slot", "EVENING");
            if (!name.equals("v1-slot")) {
                substitute(envelope, terms, "slotAuthorizationId", new UUID(1, 102).toString());
                substitute(envelope, terms, "observedAt", "2026-12-11T03:59:59.999Z");
                substitute(envelope, terms, "observedAmount", "995.01");
                substitute(envelope, terms, "observedAmount", "0.00");
            }
        }
    }

    @Test void predecessorAndExactReasonCannotBeSubstituted() {
        var envelope = fixture("v1-correction");
        envelope.put("targetRevision", 3);
        var prior = child(child(envelope, "materialTerms"), "correction");
        substitute(envelope, prior, "supersedesRevision", 2);
        substitute(envelope, prior, "reason", "Recount \"A\" ");
    }

    private static void substitute(Map<String, Object> envelope, Map<String, Object> object, String field, Object value) {
        String original = version(envelope).digest();
        Object previous = object.replace(field, value);
        assertNotNull(previous, field);
        String changed = version(envelope).digest();
        assertNotEquals(original, changed, field);
        assertEquals(sha256(sortedJson(envelope)), changed, field);
        object.put(field, previous);
    }
}
