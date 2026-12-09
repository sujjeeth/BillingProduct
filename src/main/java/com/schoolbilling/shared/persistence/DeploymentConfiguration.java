package com.schoolbilling.shared.persistence;

import com.zaxxer.hikari.HikariDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;

@Configuration(proxyBeanMethods = false)
class DeploymentConfiguration {
    private static final Pattern HOSTED_URL = Pattern.compile(
            "jdbc:postgresql://([A-Za-z0-9.-]+)(?::5432)?/[A-Za-z0-9_]+");

    DeploymentConfiguration(Environment env) {
        var profiles = env.getActiveProfiles();
        if (profiles.length != 1 || !Set.of("local","test","staging","prod").contains(profiles[0])
                || ("test".equals(profiles[0]) && !new ClassPathResource("application-test.properties").exists()))
            throw new IllegalArgumentException("Select one supported deployment profile");
    }

    // Use only the explicit hosted inputs. Driver URL parameters and generic pool overrides
    // must never replace the trust configuration or the login used for authorization.
    @Bean @Profile({"staging","prod"})
    HikariDataSource hostedDataSource(Environment env) {
        String url = required(env,"DB_URL");
        String login = env.getProperty("DB_USERNAME","finance_runtime");
        String password = required(env,"DB_PASSWORD");
        var endpoint = HOSTED_URL.matcher(url);
        if (!endpoint.matches()) throw new IllegalArgumentException("Invalid hosted PostgreSQL endpoint");
        String host = endpoint.group(1);
        boolean sessionPool = host.endsWith(".pooler.supabase.com");
        if (sessionPool ? !login.matches("finance_runtime[.][a-z0-9]+") : !login.equals("finance_runtime"))
            throw new IllegalArgumentException("Restricted runtime login required");
        Path ca = Path.of(required(env,"DB_CA_CERT"));
        if (!ca.isAbsolute() || !Files.isRegularFile(ca) || !Files.isReadable(ca))
            throw new IllegalArgumentException("Readable absolute database CA path required");
        int size = env.getProperty("DB_POOL_SIZE",Integer.class,5);
        if (size < 1 || size > 5) throw new IllegalArgumentException("Runtime pool size must be 1 to 5");
        var ds = new HikariDataSource();
        ds.setJdbcUrl(url);
        ds.setUsername(login);
        ds.setPassword(password);
        ds.setMaximumPoolSize(size);
        ds.setMinimumIdle(1);
        ds.setConnectionTimeout(3000);
        ds.setValidationTimeout(1000);
        ds.addDataSourceProperty("connectTimeout","3");
        ds.addDataSourceProperty("socketTimeout","10");
        ds.addDataSourceProperty("sslmode","verify-full");
        ds.addDataSourceProperty("sslrootcert",ca.toString());
        return ds;
    }

    private static String required(Environment env, String key) {
        String value = env.getProperty(key);
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Missing " + key);
        return value;
    }
}
