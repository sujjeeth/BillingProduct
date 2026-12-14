package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.shared.money.InrAmount;
import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Objects;
import java.util.UUID;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Strict inverse for canonical storage bytes only. Never use the result to authenticate caller input. */
final class BankFingerprintReader {
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    private BankFingerprintReader() {}

    static ApprovalVersion read(FingerprintSchema expected, byte[] bytes) {
        Objects.requireNonNull(expected);
        byte[] frozen = bytes.clone();
        try {
            var root = JSON.readTree(frozen);
            if (root == null || FingerprintSchema.fromId(text(root, "schema")) != expected) {
                throw new IllegalArgumentException("Wrong schema");
            }
            var target = id(root, "targetId");
            var material = root.required("materialTerms");
            BankTerms terms = switch (expected) {
                case V1 -> legacy(ApprovalKind.valueOf(text(root, "kind")), material);
                case V2 -> correction(target, material);
            };
            var version = new ApprovalVersion(id(root, "schoolId"), id(root, "requestId"),
                    Math.toIntExact(number(root, "version")), id(root, "requesterMembershipId"),
                    id(root, "requesterPersonId"), target, number(root, "targetRevision"),
                    id(root, "contactId"), number(root, "contactVersion"), id(root, "destinationId"),
                    instant(root, "createdAt"), instant(root, "expiresAt"), terms, expected);
            // Also verifies every derived field, exact nulls, ordering, currency, manifest digest
            // and the absence of unknown keys. Never discard or normalize stored evidence.
            if (!Arrays.equals(frozen, version.canonicalBytes())) {
                throw new IllegalArgumentException("Noncanonical envelope");
            }
            return version;
        } catch (JacksonException | DateTimeException | IllegalArgumentException | ArithmeticException invalid) {
            // Parser errors can contain sensitive material from the input.
            throw new IllegalArgumentException("Invalid canonical bank approval");
        }
    }

    private static BankTerms legacy(ApprovalKind kind, JsonNode terms) {
        var account = id(terms, "accountId");
        var date = LocalDate.parse(text(terms, "workingDate"));
        var slot = BankTerms.Slot.valueOf(text(terms, "slot"));
        return switch (kind) {
            case BANK_SLOT_AUTHORIZATION -> new BankTerms.SlotAuthorization(account, date, slot);
            case BANK_OBSERVATION_VERIFICATION -> {
                var prior = terms.get("correction");
                var correction = prior == null ? null : new BankTerms.Correction(
                        number(prior, "supersedesRevision"), text(prior, "reason"));
                yield new BankTerms.ObservationVerification(id(terms, "slotAuthorizationId"), account, date, slot,
                        instant(terms, "observedAt"), money(terms, "observedAmount"), correction);
            }
        };
    }

    private static BankCorrection correction(UUID target, JsonNode terms) {
        var mode = BankCorrection.Mode.valueOf(text(terms, "mode"));
        var candidate = terms.required("candidate");
        var historical = terms.required("historical");
        if (!historical.isBoolean()) throw new IllegalArgumentException("Invalid historical indicator");
        return new BankCorrection(target, mode, historical.booleanValue(), text(terms, "reason"),
                id(terms, "recorderPersonId"), side(terms.required("source")), side(terms.required("destination")),
                observation(terms.required("sourceRevision")),
                new BankCorrection.Candidate(observation(candidate), instant(candidate, "submittedAt"),
                        revision(candidate.required("predecessor"))),
                revision(terms.required("sourceSelectionAfter")), nullableId(terms, "lateAuthorityApplicationId"),
                nullableId(terms, "historicalPermissionGrantId"), manifest(terms.required("manifest")));
    }

    private static BankCorrection.Side side(JsonNode side) {
        return new BankCorrection.Side(id(side, "schoolId"), id(side, "accountId"), id(side, "dayId"),
                LocalDate.parse(text(side, "businessDate")), id(side, "slotId"),
                BankTerms.Slot.valueOf(text(side, "slot")), id(side, "policyId"), number(side, "policyRevision"),
                number(side, "aggregateVersion"), revision(side.required("effective")), id(side, "reservationId"),
                id(side, "slotAuthorityApplicationId"));
    }

    private static BankCorrection.Revision revision(JsonNode node) {
        return node.isNull() ? null : new BankCorrection.Revision(id(node, "id"), number(node, "revision"));
    }

    private static BankCorrection.Observation observation(JsonNode node) {
        return node.isNull() ? null : new BankCorrection.Observation(revision(node), money(node, "amount"),
                instant(node, "observedAt"));
    }

    private static CorrectionManifest manifest(JsonNode manifest) {
        var closings = manifest.required("closings");
        var reports = manifest.required("reports");
        if (!closings.isArray() || !reports.isArray()) throw new IllegalArgumentException("Manifest arrays required");
        return new CorrectionManifest(
                closings.valueStream().map(c -> new CorrectionManifest.Closing(id(c, "dayId"), id(c, "statementId"),
                        number(c, "statementRevision"), id(c, "snapshotId"), number(c, "cutoff"),
                        text(c, "snapshotDigest"))).toList(),
                reports.valueStream().map(r -> new CorrectionManifest.Report(id(r, "runId"), number(r, "reportRevision"),
                        id(r, "snapshotId"), text(r, "snapshotDigest"), text(r, "documentDigest"))).toList());
    }

    private static InrAmount money(JsonNode node, String key) {
        var value = text(node, key);
        if (!value.matches("-?[0-9]{1,17}\\.[0-9]{2}")) throw new IllegalArgumentException("Invalid INR");
        return new InrAmount(new BigDecimal(value));
    }

    private static long number(JsonNode node, String key) {
        var value = node.required(key);
        if (!value.isIntegralNumber() || !value.canConvertToLong()) throw new IllegalArgumentException("Invalid integer");
        return value.longValue();
    }

    private static String text(JsonNode node, String key) {
        var value = node.required(key);
        if (!value.isString()) throw new IllegalArgumentException("Expected string");
        return value.asString();
    }

    private static UUID nullableId(JsonNode node, String key) {
        return node.required(key).isNull() ? null : id(node, key);
    }

    private static UUID id(JsonNode node, String key) { return UUID.fromString(text(node, key)); }
    private static Instant instant(JsonNode node, String key) { return Instant.parse(text(node, key)); }
}
