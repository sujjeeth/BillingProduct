package com.schoolbilling.auth.infrastructure;

import java.net.URI;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.assertThrows;

class HostedAuthTest {
    @Test void rejectsHostedAuthDowngrades() {
        var config = new SecurityConfiguration();
        var env = new MockEnvironment();
        var secure = URI.create("https://auth.example.org");
        var loopback = URI.create("http://127.0.0.1");
        for (String profile : new String[]{"prod","staging"}) {
            env.setActiveProfiles(profile);
            assertThrows(IllegalArgumentException.class,() -> config.decoder(loopback,secure,"authenticated",env));
            assertThrows(IllegalArgumentException.class,() -> config.decoder(secure,loopback,"authenticated",env));
            assertThrows(IllegalArgumentException.class,() -> config.decoder(secure,secure," ",env));
            assertThrows(IllegalArgumentException.class,() -> config.corsConfigurationSource(loopback,env));
            assertThrows(IllegalArgumentException.class,() -> config.corsConfigurationSource(URI.create("https://*.example.org"),env));
        }
    }
}
