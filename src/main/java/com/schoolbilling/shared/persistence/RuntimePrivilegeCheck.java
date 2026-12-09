package com.schoolbilling.shared.persistence;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component("foundation")
class RuntimePrivilegeCheck implements ApplicationRunner, HealthIndicator {
    private final JdbcClient jdbc;
    private final String sql;
    RuntimePrivilegeCheck(JdbcClient jdbc) throws IOException {
        this.jdbc = jdbc;
        sql = new ClassPathResource("db/verify_runtime.sql").getContentAsString(StandardCharsets.UTF_8);
    }

    public void run(ApplicationArguments args) {
        if (!restricted()) throw new IllegalStateException("Database foundation verification failed");
    }

    private boolean restricted() {
        try { return Boolean.TRUE.equals(jdbc.sql(sql).query(Boolean.class).single()); }
        catch (org.springframework.dao.DataAccessException unavailable) { return false; }
    }

    public Health health() {
        return restricted() ? Health.up().build() : Health.down().build();
    }
}
