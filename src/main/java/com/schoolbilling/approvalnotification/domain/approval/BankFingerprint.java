package com.schoolbilling.approvalnotification.domain.approval;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import tools.jackson.core.json.JsonWriteFeature;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintSchema.V2;

/** Field allowlists keep domain evolution independent of the signed representation. */
final class BankFingerprint {
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
            .disable(JsonWriteFeature.ESCAPE_FORWARD_SLASHES, JsonWriteFeature.ESCAPE_NON_ASCII,
                    JsonWriteFeature.WRITE_HEX_UPPER_CASE)
            .build();

    private BankFingerprint() {}

    static byte[] envelopeBytes(ApprovalVersion version) {
        var schema = version.schema();
        var envelope = new TreeMap<String, Object>();
        envelope.put("schema", schema.id());
        envelope.put("schoolId", version.schoolId().toString());
        envelope.put("requestId", version.requestId().toString());
        envelope.put("version", version.version());
        envelope.put("requesterMembershipId", version.requesterMembershipId().toString());
        envelope.put("requesterPersonId", version.requesterPersonId().toString());
        envelope.put("targetId", version.targetId().toString());
        envelope.put("targetRevision", version.targetRevision());
        envelope.put("kind", version.kind().name());
        envelope.put("contactId", version.contactId().toString());
        envelope.put("contactVersion", version.contactVersion());
        envelope.put("destinationId", version.destinationId().toString());
        envelope.put("createdAt", schema.timestamp(version.createdAt()));
        envelope.put("expiresAt", schema.timestamp(version.expiresAt()));
        envelope.put("financialImpact", null);
        envelope.put("materialTerms", switch (schema) {
            case V1 -> legacy(version.terms());
            case V2 -> correction((BankCorrection) version.terms());
        });
        return encode(envelope);
    }

    private static byte[] encode(Map<String, Object> fields) {
        return JSON.writeValueAsString(fields).getBytes(StandardCharsets.UTF_8);
    }

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException("SHA-256 unavailable", unavailable);
        }
    }

    private static Map<String, Object> legacy(BankTerms terms) {
        var fields = new TreeMap<String, Object>();
        fields.put("accountId", terms.accountId().toString());
        fields.put("workingDate", terms.workingDate().toString());
        fields.put("slot", terms.slot().name());
        switch (terms) {
            case BankCorrection ignored -> throw new IllegalArgumentException("V2 terms in legacy payload");
            case BankTerms.SlotAuthorization ignored -> { /* The purpose is bound by the envelope kind. */ }
            case BankTerms.ObservationVerification observation -> {
                fields.put("slotAuthorizationId", observation.slotAuthorizationId().toString());
                fields.put("observedAt", observation.observedAt().toString());
                fields.put("observedAmount", observation.observedAmount().value().toPlainString());
                fields.put("currency", "INR");
                var correction = observation.correction();
                if (correction != null) {
                    fields.put("correction", new TreeMap<>(Map.of(
                            "supersedesRevision", correction.supersedesRevision(), "reason", correction.reason())));
                }
            }
        }
        return fields;
    }

    private static Map<String, Object> correction(BankCorrection change) {
        var fields = new TreeMap<String, Object>();
        fields.put("mode", change.mode().name());
        fields.put("historical", change.historical());
        fields.put("reason", change.reason());
        fields.put("recorderPersonId", change.recorderPersonId());
        fields.put("source", side(change.source()));
        fields.put("destination", side(change.destination()));
        fields.put("sourceRevision", observation(change.sourceRevision()));
        fields.put("candidate", candidate(change.candidate()));
        fields.put("sourceSelectionAfter", revision(change.sourceSelectionAfter()));
        fields.put("destinationSelectionAfter", revision(change.destinationSelectionAfter()));
        fields.put("lateAuthorityApplicationId", change.lateAuthorityApplicationId());
        fields.put("historicalPermissionGrantId", change.historicalPermissionGrantId());
        var manifest = manifest(change.manifest());
        fields.put("manifest", manifest);
        fields.put("manifestDigest", sha256(encode(manifest)));
        return fields;
    }

    private static Map<String, Object> side(BankCorrection.Side side) {
        var fields = new TreeMap<String, Object>();
        fields.put("schoolId", side.schoolId());
        fields.put("accountId", side.accountId());
        fields.put("dayId", side.dayId());
        fields.put("businessDate", side.businessDate().toString());
        fields.put("slotId", side.slotId());
        fields.put("slot", side.slot().name());
        fields.put("policyId", side.policyId());
        fields.put("policyRevision", side.policyRevision());
        fields.put("aggregateVersion", side.aggregateVersion());
        fields.put("effective", revision(side.effective()));
        fields.put("reservationId", side.reservationId());
        fields.put("slotAuthorityApplicationId", side.slotAuthorityApplicationId());
        return fields;
    }

    private static Map<String, Object> revision(BankCorrection.Revision reference) {
        return reference == null ? null : Map.of("id", reference.id(), "revision", reference.revision());
    }

    private static Map<String, Object> observation(BankCorrection.Observation observation) {
        if (observation == null) return null;
        var fields = new TreeMap<>(revision(observation.reference()));
        fields.put("amount", observation.amount().value().toPlainString());
        fields.put("observedAt", V2.timestamp(observation.observedAt()));
        return fields;
    }

    private static Map<String, Object> candidate(BankCorrection.Candidate candidate) {
        var fields = observation(candidate.observation());
        fields.put("currency", "INR");
        fields.put("submittedAt", V2.timestamp(candidate.submittedAt()));
        fields.put("predecessor", revision(candidate.predecessor()));
        return fields;
    }

    static byte[] manifestBytes(CorrectionManifest value) {
        return encode(manifest(value));
    }

    private static Map<String, Object> manifest(CorrectionManifest value) {
        return Map.of("closings", value.closings().stream().map(c -> Map.of(
                        "dayId", c.dayId(), "statementId", c.statementId(), "statementRevision", c.statementRevision(),
                        "snapshotId", c.snapshotId(), "cutoff", c.cutoff(), "snapshotDigest", c.snapshotDigest())).toList(),
                "reports", value.reports().stream().map(r -> Map.of(
                        "runId", r.runId(), "reportRevision", r.reportRevision(), "snapshotId", r.snapshotId(),
                        "snapshotDigest", r.snapshotDigest(), "documentDigest", r.documentDigest())).toList());
    }
}
