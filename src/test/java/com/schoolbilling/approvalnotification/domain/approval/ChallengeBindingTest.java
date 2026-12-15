package com.schoolbilling.approvalnotification.domain.approval;

import java.time.Instant;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.APPROVE;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.REJECT;
import static org.junit.jupiter.api.Assertions.*;

class ChallengeBindingTest {
    private final ApprovalVersion version = originalVersion();
    private final DecisionScope validScope = scope(version);
    private final ChallengeBinding approval = challenge(version, APPROVE, EXPIRES);

    @Test
    @DisplayName("A31 · A live challenge matches only the selected decision")
    void bindsExplicitAction() {
        assertDoesNotThrow(() -> approval.requireEligible(version, APPROVE, validScope, DECIDED));
        assertThrows(IllegalArgumentException.class,
                () -> approval.requireEligible(version, REJECT, validScope, DECIDED));
    }

    static Stream<Arguments> mismatchedScopes() {
        var kind = ApprovalKind.BANK_OBSERVATION_VERIFICATION;
        var otherKind = ApprovalKind.BANK_SLOT_AUTHORIZATION;
        long revision = 4;
        return Stream.of(
                Arguments.of("A06 same proofed person", new DecisionScope(SCHOOL, REQUESTER_PERSON, CONTACT, 1, DESTINATION, SESSION, kind, TARGET, revision)),
                Arguments.of("A08 foreign school", new DecisionScope(id(51), SIGNATORY, CONTACT, 1, DESTINATION, SESSION, kind, TARGET, revision)),
                Arguments.of("A17 other contact", new DecisionScope(SCHOOL, SIGNATORY, id(52), 1, DESTINATION, SESSION, kind, TARGET, revision)),
                Arguments.of("A17 rotated generation", new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 2, DESTINATION, SESSION, kind, TARGET, revision)),
                Arguments.of("A31 other destination", new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 1, id(53), SESSION, kind, TARGET, revision)),
                Arguments.of("A31 other session", new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 1, DESTINATION, id(54), kind, TARGET, revision)),
                Arguments.of("A31 different operation", new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 1, DESTINATION, SESSION, otherKind, TARGET, revision)),
                Arguments.of("A31 different target", new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 1, DESTINATION, SESSION, kind, id(55), revision)),
                Arguments.of("A15 changed target revision", new DecisionScope(SCHOOL, SIGNATORY, CONTACT, 1, DESTINATION, SESSION, kind, TARGET, revision + 1)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("mismatchedScopes")
    @DisplayName("A06/A08/A15/A17/A31 · Refuse mismatched signatory and operation facts")
    void rejectsMismatchedScope(String scenario, DecisionScope scope) {
        assertThrows(IllegalArgumentException.class, () -> approval.requireEligible(version, APPROVE, scope, DECIDED), scenario);
    }

    static Stream<Arguments> mismatchedChallenges() {
        String digest = originalVersion().digest();
        String otherDigest = version(1, 4, CREATED, observation("995.00")).digest();
        return Stream.of(
                Arguments.of("A08 other school", new ChallengeBinding(CHALLENGE, SESSION, id(61), REQUEST, 1, digest, CONTACT, 1, DESTINATION, APPROVE, EXPIRES)),
                Arguments.of("A31 different lineage", new ChallengeBinding(CHALLENGE, SESSION, SCHOOL, id(62), 1, digest, CONTACT, 1, DESTINATION, APPROVE, EXPIRES)),
                Arguments.of("A15 different request version", new ChallengeBinding(CHALLENGE, SESSION, SCHOOL, REQUEST, 2, digest, CONTACT, 1, DESTINATION, APPROVE, EXPIRES)),
                Arguments.of("A15 other material terms", new ChallengeBinding(CHALLENGE, SESSION, SCHOOL, REQUEST, 1, otherDigest, CONTACT, 1, DESTINATION, APPROVE, EXPIRES)),
                Arguments.of("A17 different signatory contact", new ChallengeBinding(CHALLENGE, SESSION, SCHOOL, REQUEST, 1, digest, id(63), 1, DESTINATION, APPROVE, EXPIRES)),
                Arguments.of("A17 replaced contact generation", new ChallengeBinding(CHALLENGE, SESSION, SCHOOL, REQUEST, 1, digest, CONTACT, 2, DESTINATION, APPROVE, EXPIRES)),
                Arguments.of("A31 changed purpose destination", new ChallengeBinding(CHALLENGE, SESSION, SCHOOL, REQUEST, 1, digest, CONTACT, 1, id(64), APPROVE, EXPIRES)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("mismatchedChallenges")
    @DisplayName("A08/A15/A17/A31 · A challenge is scoped to one destination and revision")
    void rejectsMismatchedChallenge(String scenario, ChallengeBinding challenge) {
        assertThrows(IllegalArgumentException.class, () -> challenge.requireEligible(version, APPROVE, validScope, DECIDED), scenario);
    }

    @Test
    @DisplayName("A10 · A challenge expires exactly at its deadline")
    void expiresAtChallengeDeadline() {
        Instant deadline = DECIDED;
        var shortLived = challenge(version, APPROVE, deadline);
        assertDoesNotThrow(() -> shortLived.requireEligible(version, APPROVE, validScope, deadline.minusNanos(1)));
        assertThrows(IllegalArgumentException.class, () -> shortLived.requireEligible(version, APPROVE, validScope, deadline));
        assertThrows(IllegalArgumentException.class, () -> shortLived.requireEligible(version, APPROVE, validScope, deadline.plusNanos(1)));
    }

    @Test
    @DisplayName("A09/A10 · Challenge validity stays inside the frozen review window")
    void refusesPreCreationUseAndOverlongChallenge() {
        assertThrows(IllegalArgumentException.class,
                () -> approval.requireEligible(version, APPROVE, validScope, CREATED.minusNanos(1)));
        var overlong = challenge(version, APPROVE, EXPIRES.plusNanos(1));
        assertThrows(IllegalArgumentException.class,
                () -> overlong.requireEligible(version, APPROVE, validScope, DECIDED));
    }

    @Test
    @DisplayName("A27 · Binding diagnostics conceal the recipient, person and digest")
    void redactsDecisionInputsInDiagnostics() {
        var wrongAction = assertThrows(IllegalArgumentException.class,
                () -> approval.requireEligible(version, REJECT, validScope, DECIDED));
        String diagnostic = approval + " " + validScope + " " + wrongAction.getMessage();
        assertFalse(diagnostic.contains(DESTINATION.toString()));
        assertFalse(diagnostic.contains(SIGNATORY.toString()));
        assertFalse(diagnostic.contains(version.digest()));
    }
}
