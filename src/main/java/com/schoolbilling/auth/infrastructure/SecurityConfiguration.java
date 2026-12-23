package com.schoolbilling.auth.infrastructure;

import com.schoolbilling.shared.web.ApiProblems;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.core.env.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.*;

@Configuration(proxyBeanMethods=false)
class SecurityConfiguration {
    @Bean
    JwtDecoder decoder(@Value("${app.auth.issuer}") URI issuer, @Value("${app.auth.jwks}") URI jwks,
                       @Value("${app.auth.audience}") String audience, Environment env) {
        for (URI endpoint : List.of(issuer, jwks)) {
            boolean testLoopback = env.matchesProfiles("test & !prod & !staging") && "127.0.0.1".equals(endpoint.getHost());
            if (endpoint.getHost() == null || endpoint.getRawUserInfo()!=null || endpoint.getRawQuery()!=null
                    || endpoint.getRawFragment()!=null || !("https".equals(endpoint.getScheme()) ||
                    (testLoopback && "http".equals(endpoint.getScheme())))) {
                throw new IllegalArgumentException("A secure identity endpoint is required");
            }
        }
        if (audience.isBlank()) throw new IllegalArgumentException("JWT audience required");
        var decoder = NimbusJwtDecoder.withJwkSetUri(jwks.toString())
                .jwsAlgorithm(SignatureAlgorithm.RS256).jwsAlgorithm(SignatureAlgorithm.ES256).build();
        OAuth2TokenValidator<Jwt> claims = jwt -> {
            String subject = jwt.getSubject();
            boolean validSubject;
            try { validSubject = UUID.fromString(subject).toString().equalsIgnoreCase(subject); }
            catch (IllegalArgumentException | NullPointerException e) { validSubject = false; }
            // Reject expired credentials as 401 before the service guard, including within validator clock skew.
            if (validSubject && jwt.getExpiresAt() != null && jwt.getExpiresAt().isAfter(java.time.Instant.now())
                    && jwt.getAudience() != null && jwt.getAudience().contains(audience))
                return OAuth2TokenValidatorResult.success();
            return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"));
        };
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer.toString()), claims));
        return decoder;
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, ApiProblems errors, CorsConfigurationSource cors) throws Exception {
        return http.csrf(c -> c.disable()).cors(c -> c.configurationSource(cors))
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(c -> c.disable())
                .authorizeHttpRequests(a -> a.requestMatchers(org.springframework.http.HttpMethod.GET,
                        "/actuator/health/liveness", "/actuator/health/readiness").permitAll()
                    .requestMatchers("/api/v1/**").access((authentication, context) ->
                        new AuthorizationDecision(authentication.get() instanceof JwtAuthenticationToken token
                                && "aal2".equals(token.getToken().getClaimAsString("aal"))))
                    .anyRequest().denyAll())
                .exceptionHandling(e -> e.authenticationEntryPoint((q,s,x) -> errors.write(q,s,HttpStatus.UNAUTHORIZED,"UNAUTHORIZED"))
                    .accessDeniedHandler((q,s,x) -> errors.write(q,s,HttpStatus.FORBIDDEN,"FORBIDDEN")))
                .oauth2ResourceServer(o -> o.jwt(j -> {}).authenticationEntryPoint(
                        (q,s,x) -> errors.write(q,s,HttpStatus.UNAUTHORIZED,"UNAUTHORIZED")))
                .build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${app.cors-origin}") URI origin, Environment env) {
        if (origin.getHost() == null || origin.getRawUserInfo() != null || !origin.getRawPath().isEmpty()
                || origin.getQuery() != null || origin.getFragment() != null
                || !List.of("https","http").contains(origin.getScheme())
                || (env.matchesProfiles("prod | staging") && !"https".equals(origin.getScheme())))
            throw new IllegalArgumentException("Explicit secure origin required");
        var policy = new CorsConfiguration();
        policy.setAllowedOrigins(List.of(origin.toString()));
        policy.setAllowedMethods(List.of("GET","PUT"));
        policy.setAllowedHeaders(List.of("Authorization","Content-Type","X-School-Id"));
        policy.setExposedHeaders(List.of("X-Correlation-ID"));
        var routes = new UrlBasedCorsConfigurationSource();
        routes.registerCorsConfiguration("/api/**", policy);
        return routes;
    }
}
