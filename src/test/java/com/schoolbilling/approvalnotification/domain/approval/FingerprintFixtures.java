package com.schoolbilling.approvalnotification.domain.approval;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonWriteFeature;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** Reads synthetic objects and fixed byte oracles. No dependency on production serialization. */
final class FingerprintFixtures {
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
            .disable(JsonWriteFeature.ESCAPE_FORWARD_SLASHES, JsonWriteFeature.ESCAPE_NON_ASCII)
            .build();

    private FingerprintFixtures() {}

    static byte[] resource(String name) {
        try (var stream = FingerprintFixtures.class.getResourceAsStream("/approval/" + name + ".json")) {
            return Objects.requireNonNull(stream, name).readAllBytes();
        } catch (IOException error) {
            throw new AssertionError(name, error);
        }
    }

    static Map<String, Object> parse(byte[] bytes) {
        return JSON.readValue(bytes, new TypeReference<Map<String, Object>>() {});
    }

    static Map<String, Object> fixture(String name) {
        return parse(resource(name));
    }

    static byte[] sortedJson(Object value) {
        return JSON.writeValueAsString(value).getBytes(StandardCharsets.UTF_8);
    }

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException error) {
            throw new AssertionError(error);
        }
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> child(Map<String, Object> parent, String field) {
        if (!(parent.get(field) instanceof Map<?, ?> value)) throw new IllegalArgumentException(field);
        return (Map<String, Object>) value;
    }

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> rows(Map<String, Object> parent, String field) {
        if (!(parent.get(field) instanceof List<?> values) || !values.stream().allMatch(Map.class::isInstance)) {
            throw new IllegalArgumentException(field);
        }
        return (List<Map<String, Object>>) values;
    }
}
