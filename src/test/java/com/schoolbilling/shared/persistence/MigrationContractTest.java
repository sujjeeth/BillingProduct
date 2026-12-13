package com.schoolbilling.shared.persistence;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class MigrationContractTest {
    private String registry;
    private String sql;
    private final Map<String, String> scripts = new HashMap<>();

    @BeforeEach void load() throws Exception {
        Path db = Path.of("src/main/resources/db");
        registry = Files.readString(db.resolve("migration-registry.tsv")).replace("\r\n", "\n");
        sql = MigrationContract.load();
        try (var files = Files.list(db.resolve("migration"))) {
            for (var file : files.toList()) {
                scripts.put(file.getFileName().toString(), Files.readString(file).replace("\r\n", "\n"));
            }
        }
        MigrationContract.validate(registry, sql, scripts);
    }

    @Test void rejectsHistoricalEditsAndMissingFiles() {
        String first = "V1__foundation.sql";
        String original = scripts.put(first, scripts.get(first) + "\n");
        // Flyway's line-based CRC alone cannot detect this edit.
        assertThrows(IllegalStateException.class, () -> MigrationContract.validate(registry, sql, scripts));
        scripts.put(first, original);
        scripts.remove("V2__foundation_attestation.sql");
        assertThrows(IllegalStateException.class, () -> MigrationContract.validate(registry, sql, scripts));
    }

    @Test void rejectsDuplicateOrOutOfOrderVersions() {
        String[] rows = registry.split("\n");
        for (String invalid : new String[] {
                String.join("\n", rows[0], rows[1], rows[1], rows[3], rows[4], rows[5], rows[6]),
                String.join("\n", rows[0], rows[2], rows[1], rows[3], rows[4], rows[5], rows[6])}) {
            assertThrows(IllegalStateException.class, () -> MigrationContract.validate(invalid, sql, scripts));
        }
    }

    @Test void rejectsMalformedRegistryAndVersionMismatch() {
        assertThrows(IllegalStateException.class, () -> MigrationContract.validate(
                registry.replace("1733970145", "unreviewed"), sql, scripts));
        assertThrows(IllegalStateException.class, () -> MigrationContract.validate(
                registry, sql.replace("V3__migration_identity.sql", "V4__other.sql"), scripts));
        scripts.put("V7__unauthorized.sql", "SELECT 1;");
        assertThrows(IllegalStateException.class, () -> MigrationContract.validate(registry, sql, scripts));
    }
}
