package com.schoolbilling.tenant;

import java.time.Instant;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Service;

/** Service entry for server-selected operations. Decisions are valid only at lookup time. */
@Service
public final class SchoolOperations {
    private final SchoolAccess access;

    public SchoolOperations(SchoolAccess access) {
        this.access = access;
    }

    public <T> T read(UUID subject, UUID school, Permission required,
                      Function<SchoolAccess.Membership, T> work) {
        verifyPrincipal(subject, school);
        if (required != Permission.SETTINGS_READ && required != Permission.ACADEMIC_CATALOG_READ) throw denied();
        return access.readAsAccountant(subject, school, authorized(school, required, work));
    }

    public <T> T write(UUID subject, UUID school, Permission required,
                       Function<SchoolAccess.Membership, T> work) {
        verifyPrincipal(subject, school);
        if (required != Permission.SETTINGS_UPDATE) throw denied();
        return access.writeAsAccountant(subject, school, authorized(school, required, work));
    }

    private static <T> Function<SchoolAccess.Accountant, T> authorized(
            UUID school, Permission required, Function<SchoolAccess.Membership, T> work) {
        return actor -> {
            var member = actor.membership();
            if (!school.equals(member.schoolId())) throw denied();
            var decision = actor.decide(required);
            if (decision == null) throw new IllegalStateException("Missing authorization decision");
            if (decision != SchoolAccess.Decision.GRANTED) throw denied();
            return work.apply(member);
        };
    }

    // A UUID supplied to a service is not an authentication credential.
    private static void verifyPrincipal(UUID subject, UUID school) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken token) || !token.isAuthenticated()) {
            throw denied();
        }
        var jwt = token.getToken();
        if (school == null || subject == null || !subject.toString().equalsIgnoreCase(jwt.getSubject())
                || !"aal2".equals(jwt.getClaimAsString("aal"))
                || jwt.getExpiresAt() == null || !jwt.getExpiresAt().isAfter(Instant.now())) {
            throw denied();
        }
    }

    private static AccessDeniedException denied() {
        return new AccessDeniedException("School access denied");
    }
}
