package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.auth.PersonComparison;
import com.schoolbilling.tenant.Permission;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

import static com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.Outcome.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalFixtures.*;
import static com.schoolbilling.approvalnotification.domain.approval.DecisionScope.Comparison;
import static com.schoolbilling.tenant.Permission.*;
import static org.junit.jupiter.api.Assertions.*;

/** Compatibility assertions only. The restricted verifier and database remain separate dependencies. */
class ApprovalV6CompatibilityTest {
    @Test void sameRetryKeyRemainsIndependentAcrossSchools() {
        var database = new ReferenceApprovalRepository.Database();
        var first = originalVersion();
        var other = new ApprovalVersion(id(101), id(102), 1, MEMBERSHIP, REQUESTER_PERSON,
                id(103), 1, id(104), 1, id(105), CREATED, EXPIRES,
                new BankTerms.SlotAuthorization(id(106), WORKING_DATE, BankTerms.Slot.EVENING));
        var a = new ReferenceApprovalRepository(database, SCHOOL, () -> CREATED);
        var b = new ReferenceApprovalRepository(database, other.schoolId(), () -> CREATED);
        var actorA = new Membership(SCHOOL, MEMBERSHIP, "ACCOUNTANT");
        var actorB = new Membership(other.schoolId(), MEMBERSHIP, "ACCOUNTANT");
        var ids = commandIds(107);

        assertEquals(SUCCESS, a.create(actorA, first, ids));
        assertEquals(NOT_FOUND, b.create(actorA, first, ids));
        assertEquals(SUCCESS, b.create(actorB, other, ids));
        assertEquals(REPLAY, a.create(actorA, first, ids));
        assertEquals(REPLAY, b.create(actorB, other, ids));
        assertTrue(a.find(SCHOOL, other.requestId()).isEmpty());
        assertTrue(b.find(other.schoolId(), first.requestId()).isEmpty());
        assertEquals(first, a.find(SCHOOL, REQUEST).orElseThrow().version());
        assertEquals(other, b.find(other.schoolId(), other.requestId()).orElseThrow().version());
    }

    @Test void sharedComparisonOutcomesOnlyEstablishIndependence() {
        for (var requester : PersonComparison.values()) {
            for (var recorder : PersonComparison.values()) {
                var first = Comparison.valueOf(requester.name());
                var second = Comparison.valueOf(recorder.name());
                if (requester == PersonComparison.DIFFERENT_PERSON && recorder == PersonComparison.DIFFERENT_PERSON) {
                    assertDoesNotThrow(() -> DecisionScope.requireIndependent(first, second));
                } else {
                    assertThrows(IllegalArgumentException.class, () -> DecisionScope.requireIndependent(first, second));
                }
            }
        }
        var scenario = new CorrectionScenario("move");
        assertThrows(SecurityException.class, () -> CorrectionReview.open(scenario.current, commandIds(110),
                CorrectionAuthority.unavailable(), scenario));
        assertEquals(0, scenario.applications);
    }

    @Test void approvalPermissionsRemainOutsideLiveLookup() {
        var live = Arrays.stream(Permission.values()).filter(p -> p.boundary() == Boundary.LIVE_LOOKUP)
                .collect(Collectors.toSet());
        assertEquals(Set.of(ACADEMIC_CATALOG_READ, SETTINGS_READ, SETTINGS_UPDATE), live);
        for (var p : Set.of(APPROVAL_REQUEST_READ, APPROVAL_REQUEST_CREATE, APPROVAL_REQUEST_CANCEL)) {
            assertEquals(Boundary.PLANNED, p.boundary());
        }
        assertEquals(Boundary.CORRESPONDENT, APPROVAL_APPROVE.boundary());
        assertEquals(Boundary.CORRESPONDENT, APPROVAL_REJECT.boundary());
        assertEquals(Boundary.ACCOUNT_SCOPE, BANK_CORRECTION_REQUEST.boundary());
    }
}
