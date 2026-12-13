package com.schoolbilling;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.*;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.*;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import java.util.Date;
import java.util.function.Consumer;
import org.flywaydb.core.Flyway;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.*;

final class LocalFoundation implements AutoCloseable {
    static final UUID SCHOOL_A = id(101), SCHOOL_B = id(102), SUBJECT_A = id(301), SUBJECT_B = id(302);
    static UUID id(int number) {
        return UUID.fromString("00000000-0000-4000-8000-%012d".formatted(number));
    }

    final String runtimePassword = UUID.randomUUID().toString();
    final String migrationPassword = UUID.randomUUID().toString();
    final PostgreSQLContainer db;
    final RSAKey key;
    final HttpServer jwks;
    final String issuer;
    final Flyway flyway;
    final int initialMigrations;

    LocalFoundation() throws Exception {
        this("latest");
    }

    LocalFoundation(String target) throws Exception {
        db = new PostgreSQLContainer(DockerImageName.parse("postgres@sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c"))
                .withDatabaseName("schoolbilling_local").withUsername("bootstrap_local")
                .withPassword(UUID.randomUUID().toString())
                .withEnv("FINANCE_RUNTIME_PASSWORD",runtimePassword)
                .withEnv("FINANCE_MIGRATION_PASSWORD",migrationPassword)
                .withCopyFileToContainer(MountableFile.forHostPath("ops/local/01-roles.sql"),
                        "/docker-entrypoint-initdb.d/01-roles.sql");
        db.start();
        flyway = migrations().target(target).load();
        initialMigrations = flyway.migrate().migrationsExecuted;
        try (var bootstrap = bootstrap(); var statement = bootstrap.createStatement()) {
            statement.execute(Files.readString(Path.of("ops/local/seed.sql")));
        }
        key = new RSAKeyGenerator(2048).keyID("local-test").generate();
        jwks = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        issuer = "http://127.0.0.1:" + jwks.getAddress().getPort();
        jwks.createContext("/keys", exchange -> {
            byte[] body = new JWKSet(key.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");
            exchange.sendResponseHeaders(200,body.length);
            try (var stream = exchange.getResponseBody()) { stream.write(body); }
        });
        jwks.start();
    }

    org.flywaydb.core.api.configuration.FluentConfiguration migrations() {
        return Flyway.configure().dataSource(db.getJdbcUrl(), "finance_migrator", migrationPassword)
                .defaultSchema("finance_history").createSchemas(false).cleanDisabled(true)
                .outOfOrder(false).validateMigrationNaming(true);
    }

    Connection bootstrap() throws SQLException {
        return DriverManager.getConnection(db.getJdbcUrl(),db.getUsername(),db.getPassword());
    }

    String token(UUID subject, Consumer<JWTClaimsSet.Builder> change) throws Exception {
        var claims = new JWTClaimsSet.Builder().issuer(issuer).audience("authenticated").subject(subject.toString())
                .expirationTime(Date.from(Instant.now().plusSeconds(300))).claim("aal","aal2");
        change.accept(claims);
        var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(),claims.build());
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }

    void admin(String sql, Object... values) throws SQLException {
        try (var connection = bootstrap(); var statement = connection.prepareStatement(sql)) {
            for (int i=0; i<values.length; i++) statement.setObject(i+1, values[i]);
            statement.executeUpdate();
        }
    }

    public void close() { jwks.stop(0); db.stop(); }
}
