package com.schoolbilling.shared.persistence;

import java.nio.file.Path;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class DeploymentTest {
    private MockEnvironment production() {
        var env = new MockEnvironment();
        env.setActiveProfiles("prod");
        return env.withProperty("DB_URL","jdbc:postgresql://db.example.org:5432/postgres")
                .withProperty("DB_PASSWORD",UUID.randomUUID().toString())
                .withProperty("DB_CA_CERT",Path.of("pom.xml").toAbsolutePath().toString());
    }

    @Test void rejectsUnsafeProductionInputs() {
        for (String key : List.of("DB_URL","DB_PASSWORD","DB_CA_CERT")) {
            var env = production().withProperty(key," ");
            assertThrows(IllegalArgumentException.class,() -> new DeploymentConfiguration(env).hostedDataSource(env));
        }
        for (String url : List.of("jdbc:postgresql://db.example.org:6543/postgres",
                "jdbc:postgresql://db.example.org/postgres?sslmode=disable","jdbc:postgresql://postgres@db.example.org/postgres")) {
            var env = production().withProperty("DB_URL",url);
            assertThrows(IllegalArgumentException.class,() -> new DeploymentConfiguration(env).hostedDataSource(env));
        }
        for (var entry : Map.of("DB_USERNAME","postgres","DB_POOL_SIZE","6","DB_CA_CERT","missing").entrySet()) {
            var env = production().withProperty(entry.getKey(),entry.getValue());
            assertThrows(IllegalArgumentException.class,() -> new DeploymentConfiguration(env).hostedDataSource(env));
        }
        var mixed = production();
        mixed.addActiveProfile("test");
        assertThrows(IllegalArgumentException.class,() -> new DeploymentConfiguration(mixed));
        assertThrows(IllegalArgumentException.class,() -> new DeploymentConfiguration(new MockEnvironment()));
    }

    @Test void enforcesHostedTrustAndPoolBounds() {
        var env = production().withProperty("spring.datasource.hikari.data-source-properties.sslmode","disable");
        try (var ds = new DeploymentConfiguration(env).hostedDataSource(env)) {
            assertEquals("finance_runtime",ds.getUsername());
            assertEquals("verify-full",ds.getDataSourceProperties().getProperty("sslmode"));
            assertEquals(env.getProperty("DB_CA_CERT"),ds.getDataSourceProperties().getProperty("sslrootcert"));
            assertEquals(5,ds.getMaximumPoolSize());
        }
    }
}
