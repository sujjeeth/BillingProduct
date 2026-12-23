package com.schoolbilling;

import com.schoolbilling.tenant.Permission;
import com.schoolbilling.tenant.SchoolAccess;
import com.schoolbilling.tenant.SchoolOperations;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;

import static com.schoolbilling.tenant.Permission.*;
import static com.schoolbilling.tenant.SchoolAccess.Decision.*;
import static org.junit.jupiter.api.Assertions.*;

class SchoolOperationsTest {
    private final UUID subject = UUID.randomUUID(), school = UUID.randomUUID();
    private final SchoolAccess.Membership member = new SchoolAccess.Membership(school, UUID.randomUUID(), "ACCOUNTANT");
    private final List<Permission> lookedUp = new ArrayList<>();
    private Function<Permission, SchoolAccess.Decision> lookup = p -> GRANTED;
    private final SchoolAccess.Accountant actor = new SchoolAccess.Accountant() {
        public UUID userId() { return subject; }
        public SchoolAccess.Membership membership() { return member; }
        public SchoolAccess.AccountStatus status() { return SchoolAccess.AccountStatus.ACTIVE; }
        public SchoolAccess.Role role() { return SchoolAccess.Role.ACCOUNTANT; }
        public SchoolAccess.Decision decide(Permission permission) {
            lookedUp.add(permission);
            return lookup.apply(permission);
        }
    };
    private final SchoolOperations guard = new SchoolOperations(new SchoolAccess() {
        public <T> T readAsAccountant(UUID user, UUID selection, Function<Accountant,T> operation) {
            assertEquals(subject, user);
            assertEquals(school, selection);
            return operation.apply(actor);
        }
        public <T> T writeAsAccountant(UUID user, UUID selection, Function<Accountant,T> operation) {
            assertEquals(subject, user);
            assertEquals(school, selection);
            return operation.apply(actor);
        }
    });

    private VerifiedPrincipal principal(String assurance, Instant expiry) {
        return new VerifiedPrincipal(Jwt.withTokenValue("fixture").header("alg","RS256")
                .subject(subject.toString()).claim("aal", assurance).expiresAt(expiry).build());
    }

    private VerifiedPrincipal principal() {
        return principal("aal2", Instant.now().plusSeconds(120));
    }

    @Test void checksExactGrantsBeforeReturningMembership() {
        try (var ignored = principal()) {
            assertSame(member, guard.read(subject, school, ACADEMIC_CATALOG_READ, m -> m));
            assertEquals("ok", guard.write(subject, school, SETTINGS_UPDATE, m -> {
                assertSame(member, m);
                assertEquals(List.of(ACADEMIC_CATALOG_READ, SETTINGS_UPDATE), lookedUp);
                return "ok";
            }));
        }
    }

    @Test void denialAndUnavailableNeverRunWork() {
        try (var ignored = principal()) {
            for (var denied : List.of(DENIED, UNAVAILABLE)) {
                lookup = p -> denied;
                assertThrows(AccessDeniedException.class, () ->
                        guard.read(subject, school, SETTINGS_READ, m -> fail()));
                assertThrows(AccessDeniedException.class, () ->
                        guard.write(subject, school, SETTINGS_UPDATE, m -> fail()));
            }
        }
    }

    @Test void missingAndUnknownMappingsFailClosed() {
        try (var ignored = principal()) {
            for (var name : Arrays.asList(null, "settings_read", "UNKNOWN", " SETTINGS_READ")) {
                assertThrows(AccessDeniedException.class, () ->
                        guard.read(subject, school, Permission.find(name).orElse(null), m -> fail()));
            }
            assertThrows(AccessDeniedException.class, () -> guard.write(subject, school, null, m -> fail()));
            assertThrows(AccessDeniedException.class, () -> guard.read(subject, null, SETTINGS_READ, m -> fail()));
            assertTrue(lookedUp.isEmpty());
        }
    }

    @Test void unexpectedDecisionOrLookupFailureAborts() {
        try (var ignored = principal()) {
            lookup = p -> null;
            assertThrows(IllegalStateException.class, () -> guard.read(subject, school, SETTINGS_READ, m -> fail()));
            var outage = new IllegalStateException("unavailable");
            lookup = p -> { throw outage; };
            assertSame(outage, assertThrows(IllegalStateException.class, () ->
                    guard.write(subject, school, SETTINGS_UPDATE, m -> fail())));
        }
    }

    @Test void grantsCannotBeUsedInTheWrongTransactionMode() {
        try (var ignored = principal()) {
            assertThrows(AccessDeniedException.class, () -> guard.read(subject, school, SETTINGS_UPDATE, m -> fail()));
            for (var permission : List.of(SETTINGS_READ, ACADEMIC_CATALOG_READ)) {
                assertThrows(AccessDeniedException.class, () -> guard.write(subject, school, permission, m -> fail()));
            }
            assertTrue(lookedUp.isEmpty());
        }
    }

    @Test void missingExpiredOrMismatchedPrincipalCannotEnter() {
        assertThrows(AccessDeniedException.class, () -> guard.read(subject, school, SETTINGS_READ, m -> fail()));
        try (var ignored = principal("aal1", Instant.now().plusSeconds(120))) {
            assertThrows(AccessDeniedException.class, () -> guard.read(subject, school, SETTINGS_READ, m -> fail()));
        }
        try (var ignored = principal("aal2", Instant.now().minusSeconds(1))) {
            assertThrows(AccessDeniedException.class, () -> guard.read(subject, school, SETTINGS_READ, m -> fail()));
        }
        try (var ignored = principal()) {
            assertThrows(AccessDeniedException.class, () ->
                    guard.read(UUID.randomUUID(), school, SETTINGS_READ, m -> fail()));
            org.springframework.security.core.context.SecurityContextHolder.getContext()
                    .getAuthentication().setAuthenticated(false);
            assertThrows(AccessDeniedException.class, () -> guard.read(subject, school, SETTINGS_READ, m -> fail()));
        }
        assertTrue(lookedUp.isEmpty());
    }
}
