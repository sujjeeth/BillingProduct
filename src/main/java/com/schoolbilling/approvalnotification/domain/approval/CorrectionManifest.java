package com.schoolbilling.approvalnotification.domain.approval;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * The reporting owner supplies the complete frozen set, including formerly missing inputs.
 * An explicit empty list records completed discovery. The digest is always computed locally.
 */
public record CorrectionManifest(List<Closing> closings, List<Report> reports) {
    private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");
    // UUID.compareTo compares signed longs. The wire order is canonical UUID text order.
    private static final Comparator<Closing> CLOSE_ORDER = Comparator
            .comparing((Closing c) -> c.dayId().toString())
            .thenComparing(c -> c.statementId().toString())
            .thenComparing(c -> c.snapshotId().toString());
    private static final Comparator<Report> REPORT_ORDER = Comparator
            .comparing((Report r) -> r.runId().toString())
            .thenComparingLong(Report::reportRevision)
            .thenComparing(r -> r.snapshotId().toString());

    public record Closing(UUID dayId, UUID statementId, long statementRevision, UUID snapshotId,
                          long cutoff, String snapshotDigest) {
        public Closing {
            Objects.requireNonNull(dayId);
            Objects.requireNonNull(statementId);
            Objects.requireNonNull(snapshotId);
            if (statementRevision < 1 || cutoff < 0 || !SHA256.matcher(snapshotDigest).matches()) {
                throw new IllegalArgumentException("Invalid frozen close");
            }
        }

        @Override public String toString() { return "Closing[redacted]"; }
    }

    public record Report(UUID runId, long reportRevision, UUID snapshotId,
                         String snapshotDigest, String documentDigest) {
        public Report {
            Objects.requireNonNull(runId);
            Objects.requireNonNull(snapshotId);
            if (reportRevision < 1 || !SHA256.matcher(snapshotDigest).matches()
                    || !SHA256.matcher(documentDigest).matches()) {
                throw new IllegalArgumentException("Invalid frozen report");
            }
        }

        @Override public String toString() { return "Report[redacted]"; }
    }

    public CorrectionManifest {
        closings = sortedUnique(closings, CLOSE_ORDER);
        reports = sortedUnique(reports, REPORT_ORDER);
    }

    private static <T> List<T> sortedUnique(List<T> entries, Comparator<T> order) {
        var sorted = new ArrayList<>(List.copyOf(entries));
        sorted.sort(order);
        for (int i = 1; i < sorted.size(); i++) {
            if (order.compare(sorted.get(i - 1), sorted.get(i)) == 0) {
                throw new IllegalArgumentException("Duplicate dependency identity");
            }
        }
        return List.copyOf(sorted);
    }

    public byte[] canonicalBytes() { return BankFingerprint.manifestBytes(this); }
    public String digest() { return BankFingerprint.sha256(canonicalBytes()); }

    @Override public String toString() { return "CorrectionManifest[redacted]"; }
}
