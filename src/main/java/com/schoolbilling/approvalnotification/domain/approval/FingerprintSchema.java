package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.util.Locale;

/** Persist the exact identifier with each immutable request version. */
public enum FingerprintSchema {
    V1("approval-bank-v1"),
    V2("approval-bank-v2");

    private static final DateTimeFormatter MICROS =
            new DateTimeFormatterBuilder().appendInstant(6).toFormatter(Locale.ROOT);
    private final String id;

    FingerprintSchema(String id) { this.id = id; }

    public String id() { return id; }

    public static FingerprintSchema fromId(String id) {
        for (var schema : values()) {
            if (schema.id.equals(id)) return schema;
        }
        throw new IllegalArgumentException("Unsupported approval fingerprint schema");
    }

    String timestamp(Instant value) {
        return switch (this) {
            case V1 -> value.toString();
            case V2 -> {
                requireMicroseconds(value);
                yield MICROS.format(value);
            }
        };
    }

    static void requireMicroseconds(Instant value) {
        if (value.getNano() % 1_000 != 0) {
            throw new IllegalArgumentException("V2 requires whole microseconds");
        }
    }
}
