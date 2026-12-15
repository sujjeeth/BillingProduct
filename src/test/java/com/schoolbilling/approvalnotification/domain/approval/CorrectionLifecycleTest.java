package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import static com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.Outcome.DENIED;
import static com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.Outcome.SUCCESS;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionAction.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionScope.Comparison.*;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.FingerprintSchema.*;
import static org.junit.jupiter.api.Assertions.*;

class CorrectionLifecycleTest {
    private final ApprovalVersion first = ApprovalVersion.fromCanonical(V2, resource("v2-move"));
    private final ApprovalRequest request = ApprovalRequest.create(first, commandIds(100));

    private ApprovalVersion next(int number, BankTerms terms, FingerprintSchema schema) {
        return new ApprovalVersion(first.schoolId(), first.requestId(), number, first.requesterMembershipId(),
                first.requesterPersonId(), first.targetId(), first.targetRevision(), first.contactId(),
                first.contactVersion() + 1, id(150), first.createdAt(), first.expiresAt(), terms, schema);
    }

    @Test void contactRenewalKeepsTheReservedChangeAndFencesPreviousProof() {
        var binding = challenge(first, APPROVE, first.expiresAt());
        var next = next(2, first.terms(), V2);
        request.supersede(next, first.createdAt());
        assertEquals(List.of(first, next), request.versions());
        assertNotEquals(first.digest(), next.digest());
        assertFalse(binding.matchesVersion(next));
        request.expire(next.expiresAt());
        assertEquals(EXPIRED, request.status());
        assertTrue(request.applicationStatus().isEmpty());
    }

    @Test void cannotUpgradeOrDowngradeEvenWhenLegacyTargetKindAndIdentifiersMatch() {
        var legacy = next(1, observation("995"), V1);
        var old = ApprovalRequest.create(legacy, commandIds(101));
        assertThrows(IllegalArgumentException.class, () -> old.supersede(next(2, first.terms(), V2), first.createdAt()));
        assertThrows(IllegalArgumentException.class,
                () -> request.supersede(next(2, legacy.terms(), V1), first.createdAt()));
        var sameEnvelope = next(1, first.terms(), V2);
        assertFalse(challenge(legacy, APPROVE, legacy.expiresAt()).matchesVersion(sameEnvelope));
        assertEquals(legacy, old.version());
        assertEquals(first, request.version());
    }

    @Test void changedAmountOrDependencyRequiresANewChangeAndRequest() {
        var fields = fixture("v2-published");
        var terms = child(fields, "materialTerms");
        var candidate = child(terms, "candidate");
        candidate.put("amount", "995.01");
        cannotRenew(ApprovalVersion.fromCanonical(V2, sortedJson(fields)));
        candidate.put("amount", "995.00");
        var manifest = child(terms, "manifest");
        rows(manifest, "reports").clear();
        terms.put("manifestDigest", sha256(ProposedBankVector.manifestBytes(manifest)));
        cannotRenew(ApprovalVersion.fromCanonical(V2, sortedJson(fields)));
        request.cancel(first.requesterMembershipId(), 1, "Withdraw stale proposal", first.createdAt());
        assertEquals(CANCELLED, request.status());
    }

    private void cannotRenew(ApprovalVersion altered) {
        var next = next(2, altered.terms(), V2);
        assertThrows(IllegalArgumentException.class, () -> request.supersede(next, first.createdAt()));
        assertEquals(List.of(first), request.versions());
    }

    @Test void independentlyVetoesEitherActorIncludingUnavailableComparisons() {
        for (var outcome : new DecisionScope.Comparison[]{SAME_PERSON, UNRESOLVED, null}) {
            assertThrows(IllegalArgumentException.class, () -> DecisionScope.requireIndependent(outcome, DIFFERENT_PERSON));
            assertThrows(IllegalArgumentException.class, () -> DecisionScope.requireIndependent(DIFFERENT_PERSON, outcome));
        }
        DecisionScope.requireIndependent(DIFFERENT_PERSON, DIFFERENT_PERSON);
        assertNotEquals(first.requesterPersonId(), SIGNATORY);
        assertFalse(scope(first).matches(first));
    }

    @ParameterizedTest
    @EnumSource(DecisionAction.class)
    void legacyScopeCannotIssueDecideOrApplyEvenForAnExactDigest(DecisionAction action) {
        var proof = challenge(first, action, first.expiresAt());
        var at = first.createdAt();
        var scope = scope(first);
        String reason = action == REJECT ? "Wrong account" : null;
        assertTrue(proof.matchesVersion(first));
        assertThrows(IllegalArgumentException.class, () -> proof.requireEligible(first, action, scope, at));
        assertThrows(IllegalArgumentException.class,
                () -> request.decide(DECISION, action, scope, proof, reason, commandIds(111), at));
        assertThrows(IllegalArgumentException.class, () -> new ApprovalRequest.Decision(DECISION, action,
                SIGNATORY, CHALLENGE, first, reason, commandIds(112), at));
        assertThrows(IllegalStateException.class, () -> request.recordApplied(DECISION, first, RESULT, at));
        assertEquals(PENDING, request.status());
        assertTrue(request.decision().isEmpty());
        assertTrue(request.applicationStatus().isEmpty());
    }

    @Test void referenceRepositoryDeniesV2ChallengeAndLeavesPendingReviewCancellable() {
        var repo = new ReferenceApprovalRepository(new ReferenceApprovalRepository.Database(), first.schoolId(),
                first::createdAt);
        var actor = new Membership(first.schoolId(), first.requesterMembershipId(), "ACCOUNTANT");
        var revision = ApprovalRepository.Revision.of(first);
        assertEquals(SUCCESS, repo.create(actor, first, commandIds(200)));
        assertEquals(DENIED, repo.issue(scope(first), revision, challenge(first, APPROVE, first.expiresAt()),
                commandIds(202)));
        assertEquals(SUCCESS, repo.cancel(actor, revision, "Cancel", commandIds(204)));
        assertEquals(CANCELLED, repo.find(first.schoolId(), first.requestId()).orElseThrow().status());
    }
}
