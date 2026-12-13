package com.schoolbilling.shared.persistence;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.zip.CRC32;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

/** Release metadata is reviewed with the application. Never derive expected state from the live DB. */
final class MigrationContract {
    static final int RELEASE = 6;
    private static final String REGISTRY_SHA = "043b50a2cbf32e511cd6eab6cc876f08c47218974509af4ad837024f8865d0c0";
    private static final String CATALOG_SHA = "4d163df414cecad015c5f581119c6c5ec005afe239ac7eac32e0ac607c9d5f85";

    private MigrationContract() {}

    static String load() throws IOException {
        String registry = read(new ClassPathResource("db/migration-registry.tsv"));
        String sql = read(new ClassPathResource("db/verify_runtime.sql"));
        Map<String, String> scripts = new HashMap<>();
        for (Resource file : new PathMatchingResourcePatternResolver().getResources("classpath*:db/migration/*")) {
            require(scripts.putIfAbsent(file.getFilename(), read(file)) == null);
        }
        validate(registry, sql, scripts);
        require(sha256(registry).equals(REGISTRY_SHA) && sha256(sql).equals(CATALOG_SHA));
        return sql;
    }

    static void validate(String registry, String sql, Map<String, String> scripts) {
        var rows = registry.lines().toList();
        require(rows.size() == RELEASE + 1 && scripts.size() == RELEASE);
        require(rows.getFirst().equals("version\tscript\tflyway_crc32\tsha256_lf"));
        for (int version = 1; version <= RELEASE; version++) {
            String[] fields = rows.get(version).split("\t", -1);
            require(fields.length == 4 && fields[0].equals(Integer.toString(version)));
            String file = fields[1];
            require(file.matches("V" + version + "__[a-z][a-z0-9_]*\\.sql"));
            String body = scripts.get(file);
            require(body != null && sha256(body).equals(fields[3]));
            CRC32 crc = new CRC32();
            body.lines().forEach(line -> crc.update(line.getBytes(StandardCharsets.UTF_8)));
            require(Integer.toString((int) crc.getValue()).equals(fields[2]));
            String description = file.substring(file.indexOf("__") + 2, file.length() - 4).replace('_', ' ');
            require(sql.contains("(%d, '%d', '%s', 'SQL', '%s', %s, true)"
                    .formatted(version, version, file, description, fields[2])));
        }
    }

    private static String read(Resource resource) throws IOException {
        return resource.getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static void require(boolean valid) {
        if (!valid) throw new IllegalStateException("Unapproved migration or schema contract");
    }
}
