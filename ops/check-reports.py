"""Reject missing, skipped and internally inconsistent clean Maven reports."""
from pathlib import Path
import json
import xml.etree.ElementTree as ET
import migration_plan

APPROVAL = "approvalnotification.domain.approval."


def invocations(signature, count):
    """Require each indexed Surefire invocation so duplicate rows cannot hide a missing case."""
    return {f"{signature}[{i}]" for i in range(1, count + 1)}


required = {
    "SchoolOperationsTest": set("""
        checksExactGrantsBeforeReturningMembership
        grantsCannotBeUsedInTheWrongTransactionMode
        denialAndUnavailableNeverRunWork
        missingAndUnknownMappingsFailClosed
        unexpectedDecisionOrLookupFailureAborts
        missingExpiredOrMismatchedPrincipalCannotEnter
    """.split()),
    "OperationAccessIT": set("""
        zeroGrantsAllowOnlyIdentityEvenWithClaimedPrivileges
        settingsRequireOnlyTheMappedGrantBeforeMutationOrConflict
        concurrentReadRevocationTakesEffectOnlyAfterCommit
        invalidCredentialsAndMissingMembershipNeverReachTheWrite
        catalogChecksAllListsOnEveryRequestIncludingRevocation
        sameJwtAndPooledBackendNeverCarryGrantsAcrossMembersOrSchools
        suspensionIsLiveAndRetiredGrantsStayRetired
        unauthorizedSettingsLookupDoesNotRevealAnAbsentRow
        directAndInternalCallsRequireBoundPrincipalAndLiveGrants
        allUnavailableOperationsDenyInTheRealCallback
        lookupFailureAndFailedAuditRollBackAndClearTheConnection
    """.split()),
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
    "ArchitectureTest": {"webAdaptersCannotManageTransactionsOrPersistence", "modulesHaveNoCycles", "externalDependenciesUsePublicModuleInterfaces", "recognizesEveryApplicationModule",
                         "businessServicesCannotBypassSchoolOperations"},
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
    APPROVAL + "ApprovalLifecycleRegressionTest": set("""
        cancellationReplayAfterDeadlineCannotReopenOrExpireTheLineage
        expiryCleanupCannotCloseASuccessorUsingTheOldRevision
        aSameActionResendFencesTheEarlierChallengeEvenWithNewCommandKeys
        concurrentDecisionRetriesForOneChallengeRecoverOneReceipt
        olderTargetCannotReplaceOrReceiveApprovalForTheCurrentRevision
        rejectionAndChangedReasonReplayLeavePriorEvidenceUntouched
        correctionBecomesAnOwnerResultOnlyUponApplicationAndExactlyOnce
        failedOwnerReadOrApplyCannotLeaveASuccessReceipt
    """.split()),
    APPROVAL + "ApprovalRequestTest": set("""
        createsPendingRequest refusesLaterVersionAtCreation approvalStartsPendingApplication rejectionIsTerminal
        missingRejectionReasonChangesNothing rejectsInvalidReasonWithoutChangingState
        cancellationRequiresOriginalRequesterAndCurrentVersion expiryBoundaryRejectsLateDecision
        allowsDecisionImmediatelyBeforeExpiry refusesDuplicateOrOppositeDecision
        supersedesWithoutChangingPreviouslyReviewedTerms enforcesSuccessorOrder
        recordsApplicationSeparatelyAndRefusesSecondResult
        applicationRejectsMissingOrMismatchedDecisionAndVersion staleTargetCannotApply
        originalDecisionCannotApplyChangedTerms recordsPermanentFailure transientFailureAllowsRetry
        rejectsBackdatedApplication manualSlotApprovalCannotDecideSubmittedObservation
    """.split()),
    APPROVAL + "ApprovalV6CompatibilityTest": {
        "sameRetryKeyRemainsIndependentAcrossSchools", "sharedComparisonOutcomesOnlyEstablishIndependence",
        "approvalPermissionsRemainOutsideLiveLookup"},
    APPROVAL + "ApprovalVersionTest": set("""
        slotCanonicalVector correctedObservationCanonicalVector unicodeCorrectionCanonicalVector
        versionDigestBindsSchoolVersionContactAndTargetRevision changedMaterialRetainsOriginalFrozenTerms
        authorizationAndVerificationBindDistinctPurposesAndSlots rejectsMissingBindingAndNonpositiveVersions
        rejectsEmptyOrBackwardsValidityInterval rejectsFutureObservationAndInvalidCorrectionPredecessor
        rejectsInvalidObservationAmounts bindsCorrectionReasonExactlyAndRejectsMalformedText
        diagnosticTextRedactsFrozenFacts
    """.split()),
    APPROVAL + "BankCorrectionTest": set("""
        buildsThePublishedEnvelopeDirectlyFromTypedFacts
        copiesAndSortsBothSetsWithoutMutatingInputsOrExposingInternalBytes
        rejectsDuplicateTupleIdentitiesEvenWhenOtherEvidenceChanges
        destinationHistoryUsesItsOwnCounterAndCandidateMustBeFresh
        amountSeparatesTheLatestSubmissionFromTheEffectiveBaselineButCannotBeIssued
        staleOrInconsistentRevisionIdentitiesAreRejected
        rejectsDifferentOuterTargetRevisionSchoolOrPrematureReview
        rejectsSubMicrosecondEvidenceWithoutRoundingAndFutureObservations
    """.split()) | invocations("combinedCoordinatesCannotMasqueradeAsASingleMove(Mode)", 2),
    APPROVAL + "BankFingerprintTest": set("""
        supportedSchemasCannotBeInterchangedOrInferred bindsBothSidesAndEveryOuterActorOrVersion
        rejectsMixedSchoolDayAndCoordinateFactsEvenWithValidTypes
        bindsDistinctSubmittedAndEffectiveRevisionsAndTheExactCandidate
        staleDigestIsRejectedAndRefreezingChangesTheChallengeForEveryDependency
        historicalFlagRequiresGrantAndTheRightClosedDay
        historicalFirstEntryRequiresAGapAndIndependentlyBoundLateAuthority
        cannotSupplyUnconfirmedPredecessorOrRemainingSelection exactMoneyNullsPrecisionAndWireTypesAreMandatory
        rejectsExtraFieldsDuplicatedKeysTrailingDataAndUnsortedStoredBytes
    """.split()) | invocations("rejectsUnsupportedIdentifiers(String)", 4),
    APPROVAL + "ChallengeBindingTest": set("""
        bindsExplicitAction expiresAtChallengeDeadline refusesPreCreationUseAndOverlongChallenge
        redactsDecisionInputsInDiagnostics
    """.split()) | (
        invocations("rejectsMismatchedScope(String, DecisionScope)", 9)
        | invocations("rejectsMismatchedChallenge(String, ChallengeBinding)", 7)),
    APPROVAL + "CorrectionApplicationTest": set("""
        changedUseOrCallerCannotConsumeOrRetrieveReceipt applicationDeadlineIsExclusive
        aMissingMoveReservationInvalidatesBothSidesAndCannotBeRestoredByReplay
        unrelatedEvidenceIsDeniedWithoutInvalidatingAnotherTenant
        pendingWithdrawalNeedsCurrentAuthorityAndNoReplacementFacts
        rotationAfterCommitCannotRewriteTheResultOrDiscloseItsReceipt
        unknownOutcomeRetainsReservationsUntilAConfirmedRollbackAndExactRetry
        confirmedPermanentFailureReleasesOnlyAfterDurableLookup
        withdrawalDuringAmbiguityWaitsForLookupAndFencesRolledBackUse
        aCommittedReceiptWinsEvenIfTheContactWasWithdrawnDuringRecovery
        recoveryCannotAcceptANewEffectAfterWithdrawal unrelatedReceiptsAndRollbackEvidenceNeverFreeReservations
        noOwnerReentryCanConsumeOrReleaseAnInFlightAttempt twoLocalDeliveryAttemptsWithOneKeyReachTheOwnerOnce
    """.split()) | (
        invocations("approveOnlyOpensPendingAndOneTypedResultReleasesAllHolds(String)", 5)
        | invocations("frozenSnapshotSubstitutionCannotReachTheOwner(String)", 6)
        | invocations("withdrawalAfterDecisionPreservesTheDecisionAndFencesAllUse(Invalidation)", 5)),
    APPROVAL + "CorrectionAuthorityTest": set("""
        noServiceOrIncompleteServiceFailsClosed sameIdentifierOrMissingComparisonCannotOverrideTheVeto
        aVerifierThatCannotRevalidateTheDecisionCannotApplyIt
        swappingTheOwnersOfTwoSignedSnapshotsCannotPassWithAnUnchangedAccountSet
        wrongPurposeForeignSchoolAndInsufficientAccountCoverageAreDenied
        failedAccessDoesNotReadProtectedRowsOrAttemptProof
        bothAppliedSlotGrantsAndTrueRemainingSelectionAreRequired
        aHistoricalFlagCannotOverrideTheLockedDayOrTheActualClosingInventory
        lateGrantCannotBeInferredFromOrdinaryOrHistoricalPermission
        delegationIsDirectScopedTimeBoundAndPinnedAcrossAttempts
        wrongRecipientSessionAndExpiryBlockUseBeforeRecordingDecision
        sameSessionReplacementAndRenewalFenceEarlierProofWithoutReleasingHolds
        expiredAndCancelledRequestsReleaseOnlyOnce aSessionCannotChangeIdentityOrMoveItsClockBackwards
        additionalRenewalsCannotRecycleAReviewAndRequireANewVerifiedSession
        onlyTheOriginalAuthorizedCancellationCanReplay
        exactDecisionReplayRequiresFreshProtectedAccessAndCannotChangeActionOrRecipient
        refusalRequiresItsOwnProofAndProtectedReasonAndReleasesBothSlots
    """.split()) | (
        invocations("vetoesEachHumanAtIssueAndAgainAtDecision(Comparison)", 2)
        | invocations("rechecksBothIdentitiesAtUseWithoutReplayingProof(Comparison)", 2)
        | invocations("oppositeSessionChoiceCanNeverOverrideTheWinner(DecisionAction)", 2)
        | invocations("oneOrBothReservationsMustExistBeforeOpeningAndRemainLiveUntilDecision(String)", 5)),
    APPROVAL + "CorrectionCutoverTest": set("""
        onlyLegacyCorrectionsAreFencedOnSchoolCutover
        retirementLeavesOriginalEvidenceAndDoesNotTransferChallengeOrRequest
        noCutoverBypassForMissingCancellationAuthorityOrWrongGeneration
        sameSlotCannotHideADifferentOriginalSubmission decisionWinningTheRaceBlocksCutoverUntilReconciled
    """.split()),
    APPROVAL + "CorrectionLifecycleTest": set("""
        contactRenewalKeepsTheReservedChangeAndFencesPreviousProof
        cannotUpgradeOrDowngradeEvenWhenLegacyTargetKindAndIdentifiersMatch
        changedAmountOrDependencyRequiresANewChangeAndRequest
        independentlyVetoesEitherActorIncludingUnavailableComparisons
        referenceRepositoryDeniesV2ChallengeAndLeavesPendingReviewCancellable
    """.split()) | invocations("legacyScopeCannotIssueDecideOrApplyEvenForAnExactDigest(DecisionAction)", 2),
    APPROVAL + "CorrectionModeFixtureTest": set("""
        historicalFirstEntryDistinguishesMissingEvidenceFromAnExplicitZero
        openCorrectionKeepsExplicitEmptyCollectionsAndNullAuthorities
    """.split()) | (
        invocations("expectedCoordinatesSelectionsAndIndependentRevisionNumbers(Mode)", 5)
        | invocations("substitutionsCannotKeepTheFingerprintOfTheReviewedFields(Mode)", 5)),
    APPROVAL + "CorrectionVectorsTest": set("""
        latestSubmissionIsNotNecessarilyTheVerifiedBaseline
        movingAnUnverifiedRevisionMustPreserveTheOtherEffectiveSource
        movingEffectiveSelectionBindsExactRemainingSourceOrGap aLateCorrectionBindsTheIndependentDestinationGrant
    """.split()) | invocations("matchesIndependentPythonBytesAndHashes(String, Mode, int, String)", 5),
    APPROVAL + "LegacyBankFingerprintTest": set("""
        eachIdentityRevisionAndClockFieldIsIndividuallyBound
        bothKindsBindEveryCoordinateAndTheObservationBindsExactEvidence
        predecessorAndExactReasonCannotBeSubstituted
    """.split()) | invocations("frozenBytesAndProductionDigestAgree(String, int, String)", 4),
    APPROVAL + "ProposedBankFingerprintTest": set("""
        reproducesBothPublishedHashesAndEveryCanonicalByteFromUnsortedInput
        preservesWhitespaceAndUnicodeReasonInUtf8WithoutNormalization
        sortsClosingsEvenWhenInputIsReversedAndReportsByNumericRevision
        tamperedManifestCannotKeepTheOriginalDigest addingOrRemovingAReportRequiresANewManifestAndEnvelope
        historicalBaselineCannotBeEmptyOrPartial explicitNullIsDistinctFromAnOmittedKeyOrMissingRequiredValue
        rejectsUnknownSchemaModeFieldsAndMalformedIdentifiers
        rejectsNonCanonicalMonetaryAndTimestampFormsBeforeHashing
        malformedDuplicateOrTrailingJsonCannotBecomeCanonicalInput
        unpublishedPredecessorShapeCannotBeMistakenForAnApprovedWireFormat
    """.split()) | invocations("rejectsDuplicateIdentityEvenWithDifferentDigest(String)", 2),
    APPROVAL + "ReferenceApprovalRepositoryTest": set("""
        preservesOriginalReceiptAndRejectsChangedIntentOrDuplicateId unknownRequestCannotBeMutatedOrApplied
        missingSchoolAndInvalidRevisionFailClosed
        otherSchoolCannotReadOrChangeEvenWithValidIdentifiersAndActorReferences
        challengeCannotAuthorizeAnotherSchoolsLocalRequest keysetPagesAreBoundedLiveAndTenantScopedBeforeLimiting
        supersessionPreservesHistoryAndFencesOldChallengeAndUpdates requesterCannotApproveOrCancelAsSomeoneElse
        changedAmountOrTargetRevisionCannotReceivePendingDecision
        onlyLatestChallengeCanDecideAndRejectionCannotBeApplied deadlineOfChallengeCanPrecedeRequestDeadline
        cancellationIsFinalAndOnlyExactRetryReplays approvalOpensOnePendingApplicationAndReplayCannotChangeIt
        appliedReceiptResolvesLostResponseWithoutReenteringOwner
        wrongDecisionVersionOrSchoolCannotApplyOrInvalidate
        tenThousandCannotAuthorizeTwentyThousandEvenAtTheSameRevision
        confirmedObsolescencePreservesDecisionAndPermanentlyInvalidatesUse
        rotatedContactCannotUseAnExistingAuthorization
        ownerFailureLeavesNoReceiptOrPreConsumptionAndRetryCanSucceed
        confirmedPermanentFailureClosesApplicationWithoutResult
        independentSessionsCompetingForOppositeDecisionsHaveOneWinner cancellationAndDecisionAreMutuallyExclusive
        revisionAndDecisionCannotBothWin expiryWinsAtDeadlineEvenBeforeWorkerRuns
        ownerCutoffBlocksUseWhileCleanupCannotRewriteDecision
        requestDeadlineAloneCannotExpireAnAlreadyApprovedDecision useCutoffIsCheckedAfterWaitingForTheTargetLock
        invalidationAndApplicationCannotOverwriteOneAnother competingConsumersInvokeTheOwnerExactlyOnce
        concurrentDeliveryOfSameIntentRecoversOneResult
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
