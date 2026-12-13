"""Reject missing, skipped and internally inconsistent clean Maven reports."""
from pathlib import Path
import json
import xml.etree.ElementTree as ET
import migration_plan

required = {
    "auth.infrastructure.HostedAuthTest": {"rejectsHostedAuthDowngrades"},
    "shared.persistence.DeploymentTest": {"rejectsUnsafeProductionInputs", "enforcesHostedTrustAndPoolBounds"},
    "shared.persistence.MigrationContractTest": {
        "rejectsHistoricalEditsAndMissingFiles", "rejectsDuplicateOrOutOfOrderVersions",
        "rejectsMalformedRegistryAndVersionMismatch"},
    "DatabaseSecurityIT": set("""
        missingMalformedOrInconsistentScopeCannotReadBusinessRows
        runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects
        migratorAssumesOnlyNonLoginOwnerAndForcedPoliciesStillApply
        duplicateCatalogNamesStayWithinEachVerifiedSchool
        auditCorrelationIsPrivateToItsActiveMembershipAndRollsBack
        nextStatementRechecksAccountSchoolAndMembershipAfterSuspension
        simultaneousSchoolsUseSeparatePhysicalConnections
        suspendedOrAsyncCallbacksLackAuthorityAndSavepointsKeepOuterSchool
    """.split()),
    "AuthorizationIT": set("""
        oneVerifiedSubjectKeepsGrantsAndAuditSeparateAcrossSchoolSwitches
        rolledBackPermissionAndLifecycleEventDisappearTogether
        exactCatalogAndFixedRoleDenyUnknownAndUnreleasedOperations
        compatibilityAndGrantNeverConferApprovalOrPosting
        accountAliasesAndUnverifiedOperatorsCannotSelfAssign
        roleAndPermissionCannotCrossSchoolsOrMembers
        revocationRechecksLiveDataAndRetainsEvidence
        suspensionsBlockReuseUntilOldGrantsAreRetired
        restrictedSqlAndPooledSessionsDenyUnscopedAccess
        concurrentAssignmentsAndPermissionChangesHaveSingleWinners
    """.split()),
    "IdentityIT": set("""
        samePersonAcrossAccountsCannotEstablishIndependence
        ambiguousUnverifiedAndRetiredContactsCannotEstablishIndependence
        principalReplacementRetainsHistoryAndNeverGrantsDecisionAuthority
        immutableLinksRequireTrustedReviewerAndValidProof
        schoolQualifiedEventsPreserveHistoricalActorAfterDeparture
        runtimeCannotReadOrAdministerProtectedIdentities unresolvedAssuranceAndAccidentalGrantsFailClosed
        concurrentCreationAllowsOneAccountPerSubject concurrentLinkingAllowsOnlyOneReviewedMapping
    """.split()),
    "MigrationIT": set("""
        rejectsRoleGraphAmbientDefaultsAndRestrictivePolicyDrift populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade
        upgradesPopulatedV4WithoutImplicitPermissionsAfterRollback rejectsPermissionPolicyLifecycleAndGrantDrift
        rejectsIdentityPolicyPrivilegeAndTriggerDrift
        populatedV3RollsBackFailedIdentityUpgradeAndRetainsAttribution
        rejectsMissingUnexpectedAndMisidentifiedHistory rejectsTableColumnAndIndexDrift
        rejectsMissingUnvalidatedOrSingleColumnTenantKeys rejectsPolicyDefinitionAndForceDrift
        rejectsPrivilegesOwnershipAndRoutineDrift upgradesPopulatedV2AfterInterruptionAndSerializesMigrators
        upgradesPopulatedV1ThroughBothViews rollsBackFailedTransactionalDdl unavailableDatabasePreventsMigration
    """.split()),
    "MoneyTest": set("""preservesExactPaise rejectsFractionalPaise enforcesDatabasePrecision
        acceptsBothSignedPrecisionLimitsAndRejectsOneExtraPaise""".split()),
    "ArchitectureTest": {"webAdaptersCannotManageTransactionsOrPersistence", "modulesHaveNoCycles", "externalDependenciesUsePublicModuleInterfaces", "recognizesEveryApplicationModule"},
    "FoundationIT": set("""
        typedRequestInputsRejectSqlPunctuationWithoutEchoingValues rejectsAmbientPoolContextUntilRestored
        permissionDriftTakesReadinessDownUntilRestored
        identifiesOnlyByVerifiedSubjectAndKeepsAttributionInternal
        multipleSchoolsRequireIndependentActiveAssignments readinessRejectsIdentityControlDrift
        acceptsSignedTokenAndDatabaseRole rejectsMalformedAndMissingTokens rejectsExpiredAndMissingExpiry
        rejectsPrematureToken rejectsWrongIssuer rejectsWrongAudience rejectsInvalidSubject
        rejectsUntrustedSignatureAndAlgorithm requiresAccountantMfa deniesUnknownSchoolAndOtherSchoolApi
        rechecksMembershipSchoolAndUserStatus readsBoundedCatalogAndHidesForeignClass validatesAndRedactsProblems
        updatesOnceAndAppendsCorrelatedAudit runtimeCannotSelectInsertUpdateDeleteOtherTenant
        rejectsCrossSchoolCompositeForeignKey missingContextDeniesReadsWritesAndIdentityEnumeration
        reusedConnectionResetsOnCommitAndRollback enforcesReadOnlyAndRejectsNestedSchoolSwitch
        runtimeIsRestrictedAndAuditAppendOnly migratesEmptyDatabaseAndValidatesSecondStartup
        contractCoversApiOperations
        verifiesLiveOpenApiSchemas exposesOnlyMinimalHealth recoversFromDatabaseOutage
        refusesUnsafeDatabaseChanges detectsMigrationDrift allowsOnlyConfiguredCorsOrigin
        requiresBearerEvenWhenTokenIsInCookie rejectsMissingSelectionAndReplacesCallerCorrelation
        foreignPathCannotBeOverriddenBySchoolHeader scopesCatalogAndSectionParentsInBothDirections
        enforcesPaginationBoundsOnEveryCatalog validatesSettingsBoundariesBeforeChangingState
        competingSettingsWritesHaveOneWinnerAndOneAudit clearsAllScopeKeysAfterServiceCommitRollbackAndDenial
    """.split()),
}

for suite, expected in required.items():
    folder = "failsafe" if suite.endswith("IT") else "surefire"
    path = Path(f"target/{folder}-reports/TEST-com.schoolbilling.{suite}.xml")
    report = ET.parse(path).getroot()
    cases = report.findall("testcase")
    if report.get("name") != "com.schoolbilling." + suite or any(
            case.get("classname") != report.get("name") for case in cases):
        raise SystemExit(f"Wrong suite identity in {path}")
    names = {case.attrib["name"].removesuffix("()") for case in cases}
    missing = expected - names
    if missing:
        raise SystemExit(f"{suite} missing {sorted(missing)}")
    print(f"{suite}: {len(cases)} executed")

for path in Path("target").glob("*-reports/TEST-*.xml"):
    report = ET.parse(path).getroot()
    if (int(report.attrib["tests"]) != len(report.findall("testcase"))
            or any(int(report.attrib[key]) for key in ("errors", "failures", "skipped"))
            or any(report.findall(f"testcase/{tag}") for tag in ("error", "failure", "skipped", "flakyFailure", "flakyError"))):
        raise SystemExit(f"Incomplete or failing suite in {path}")

bom = json.loads(Path("target/classes/META-INF/sbom/application.cdx.json").read_text(encoding="utf-8"))
if not any(c["name"] == "spring-security-core" for c in bom["components"]):
    raise SystemExit("Incomplete dependency inventory")
migration_plan.verify()
