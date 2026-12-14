package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;

/**
 * A check of the published JSON shape only. Inputs are fresh test-owned maps. Sorting a
 * supplied manifest never grants permission to replace it or infer missing dependencies.
 */
final class ProposedBankVector {
    private static final Set<String> MODES = Set.of("AMOUNT", "MOVE_ACCOUNT", "MOVE_SLOT",
            "MOVE_ACCOUNT_AND_SLOT", "HISTORICAL_FIRST_ENTRY");
    private static final String SIDE = "accountId slotId policyId policyRevision schoolId dayId businessDate slot "
            + "aggregateVersion effective reservationId slotAuthorityApplicationId";
    private static final Comparator<Map<String, Object>> CLOSINGS = Comparator
            .comparing((Map<String, Object> row) -> (String) row.get("dayId"))
            .thenComparing(row -> (String) row.get("statementId"))
            .thenComparing(row -> (String) row.get("snapshotId"));
    private static final Comparator<Map<String, Object>> REPORTS = Comparator
            .comparing((Map<String, Object> row) -> (String) row.get("runId"))
            .thenComparingLong(row -> ((Number) row.get("reportRevision")).longValue())
            .thenComparing(row -> (String) row.get("snapshotId"));

    private ProposedBankVector() {}

    static byte[] canonical(Map<String, Object> envelope) {
        fields(envelope, "schema schoolId requestId version requesterMembershipId requesterPersonId targetId "
                + "targetRevision contactId contactVersion destinationId createdAt expiresAt kind financialImpact "
                + "materialTerms", "financialImpact");
        require("approval-bank-v2".equals(envelope.get("schema")), "schema");
        require("BANK_OBSERVATION_VERIFICATION".equals(envelope.get("kind")), "kind");
        require(envelope.get("financialImpact") == null, "financialImpact");

        var terms = child(envelope, "materialTerms");
        fields(terms, "mode historical reason recorderPersonId source destination sourceRevision candidate "
                + "sourceSelectionAfter destinationSelectionAfter lateAuthorityApplicationId "
                + "historicalPermissionGrantId manifest manifestDigest", "sourceRevision", "sourceSelectionAfter",
                "lateAuthorityApplicationId", "historicalPermissionGrantId");
        require(MODES.contains(terms.get("mode")), "mode");
        require(terms.get("historical") instanceof Boolean, "historical");
        require(terms.get("reason") instanceof String reason && !reason.isBlank(), "reason");
        for (String key : List.of("source", "destination")) {
            var side = child(terms, key);
            fields(side, SIDE, "effective");
            require(Set.of("MORNING", "EVENING").contains(side.get("slot")), "slot");
            if (side.get("effective") != null) fields(child(side, "effective"), "id revision");
        }
        if (terms.get("sourceRevision") != null) {
            fields(child(terms, "sourceRevision"), "id revision amount observedAt");
        }
        if (terms.get("sourceSelectionAfter") != null) {
            fields(child(terms, "sourceSelectionAfter"), "id revision");
        }
        fields(child(terms, "destinationSelectionAfter"), "id revision");
        var candidate = child(terms, "candidate");
        fields(candidate, "id revision predecessor amount currency observedAt submittedAt", "predecessor");
        require("INR".equals(candidate.get("currency")), "currency");
        // Only null was published. The AMOUNT predecessor is tested as a semantic reference separately.
        if (candidate.get("predecessor") != null || "AMOUNT".equals(terms.get("mode"))) {
            throw new UnsupportedOperationException("Non-null predecessor wire shape awaits review");
        }
        var manifest = child(terms, "manifest");
        byte[] bytes = manifestBytes(manifest);
        if (Boolean.TRUE.equals(terms.get("historical"))) {
            require(!rows(manifest, "closings").isEmpty(), "historical closing");
            require(terms.get("historicalPermissionGrantId") != null, "historical authority");
        }
        if ("HISTORICAL_FIRST_ENTRY".equals(terms.get("mode"))) {
            require(Boolean.TRUE.equals(terms.get("historical")) && terms.get("sourceRevision") == null
                    && child(terms, "source").get("effective") == null
                    && child(terms, "destination").get("effective") == null
                    && terms.get("lateAuthorityApplicationId") != null, "first entry");
        } else {
            require(terms.get("sourceRevision") != null, "sourceRevision");
        }
        require(sha256(bytes).equals(terms.get("manifestDigest")), "manifestDigest");
        return sortedJson(envelope);
    }

    static byte[] manifestBytes(Map<String, Object> manifest) {
        fields(manifest, "closings reports");
        var closings = rows(manifest, "closings");
        var reports = rows(manifest, "reports");
        closings.forEach(c -> fields(c, "dayId statementId statementRevision snapshotId cutoff snapshotDigest"));
        reports.forEach(r -> fields(r, "runId reportRevision snapshotId snapshotDigest documentDigest"));
        sortUnique(closings, CLOSINGS);
        sortUnique(reports, REPORTS);
        return sortedJson(manifest);
    }

    private static void sortUnique(List<Map<String, Object>> rows, Comparator<Map<String, Object>> order) {
        rows.sort(order);
        for (int i = 1; i < rows.size(); i++) {
            require(order.compare(rows.get(i - 1), rows.get(i)) != 0, "duplicate manifest identity");
        }
    }

    private static void fields(Map<String, Object> object, String names, String... nullable) {
        require(object.keySet().equals(Set.of(names.split(" "))), "missing or unknown field");
        var optional = Set.of(nullable);
        object.forEach((name, value) -> {
            if (value == null) {
                require(optional.contains(name), name);
            } else if (name.endsWith("Id") || name.equals("id")) {
                require(value instanceof String id && UUID.fromString(id).toString().equals(id), name);
            } else if (name.endsWith("Digest")) {
                require(value instanceof String digest && digest.matches("[0-9a-f]{64}"), name);
            } else if (name.endsWith("At")) {
                require(value instanceof String time && time.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:"
                        + "[0-9]{2}:[0-9]{2}\\.[0-9]{6}Z"), name);
                Instant.parse((String) value);
            } else if (name.equals("businessDate")) {
                require(value instanceof String date && LocalDate.parse(date).toString().equals(date), name);
            } else if (name.equals("amount")) {
                require(value instanceof String amount && amount.matches("-?[0-9]+\\.[0-9]{2}"), name);
            } else if (name.equals("version") || name.equals("revision") || name.equals("cutoff")
                    || (name.endsWith("Revision") && !name.equals("sourceRevision")) || name.endsWith("Version")) {
                require(value instanceof Integer || value instanceof Long, name);
            }
        });
    }

    private static void require(boolean condition, String field) {
        if (!condition) throw new IllegalArgumentException(field);
    }
}
