package com.schoolbilling;

import java.util.List;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** Scope an already decoded fixture JWT to a direct call just as the resource server does. */
final class VerifiedPrincipal implements AutoCloseable {
    VerifiedPrincipal(Jwt jwt) {
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new JwtAuthenticationToken(jwt, List.of()));
        SecurityContextHolder.setContext(context);
    }

    @Override public void close() {
        SecurityContextHolder.clearContext();
    }
}
