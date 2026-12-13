# S3.4 database security evidence · 13 December 2026

The [successful integration run](https://github.com/sujjeeth/BillingProduct/actions/runs/49070104143) verified [042e216](https://github.com/sujjeeth/BillingProduct/commit/042e216d44792d90fd0058fd1b3ee6b7f3d2135b) on backend-dhanusri after PR #9. The working tree started clean. The remote comparison covered 14 heads, including both active developer references. No shared version conflicted and none used V6. Unpublished work is outside this comparison.

The verified parent has 104 designed, 14 implemented and 90 remaining business tables, five scripts, 350 catalog entries, 80 permissions with three assignable, 83 required Java tests (13 unit and 70 integration), seven migration-plan tests and 722 reviewed artifacts. V6 leaves table, permission and artifact counts unchanged. See the [security contract and matrices](database-security.md).

## Control inventory

| Requirement | Previous control | Existing verification | Review result | Change | Deployment dependency |
|---|---|---|---|---|---|
| Trusted actor | Signed AAL2 JWT and database membership | FoundationIT authentication and revoked status cases | Retain | Explicit statement isolation | Approved issuer, JWKS, audience and MFA assurance |
| School isolation | Candidate RLS and V1 resolved-school filter | FoundationIT foreign school operations | 1 | V6 active membership predicate | Coordinated V6 cutover |
| Historical attribution | Composite membership FK and append-only runtime | FoundationIT settings correlation, IdentityIT departure | 2 | Active actor projection and insert restriction | Independent retention and S6 |
| Role separation | Login flags, outgoing membership, exact application ACLs | MigrationIT privileges, FoundationIT runtime denials | 3 | Exact incoming and outgoing graph and effective CREATE and TEMP checks | Hosted DBA review |
| Transaction scope | Transaction-local keys, live thread and callback | FoundationIT single session reuse, AuthorizationIT expired callback | 4 | Reject ambient keys and require owning synchronization | Session-compatible pool and controlled recycling |
| Query structure | UUID parsing, bound JDBC, named JPQL and fixed ordering | FoundationIT input bounds and redaction | Retain | Typed punctuation tests and ArchUnit web boundary | Disable sensitive logging |
| RLS drift | Exact predicates, command, roles, mode, ACLs and FORCE flags | MigrationIT policy changes and readiness probes | Retain | Include V6 restrictive rules and projection | Continuous readiness routing |
| Migration integrity | Ordered Flyway identity, normalized hashes and catalog | MigrationContractTest and MigrationIT | 5 | Require released tenant keys and forced RLS in the plan | Independent review of new pins |
| Lifecycle | V4/V5 invoker guards and atomic grant events | IdentityIT, AuthorizationIT and MigrationIT | Retain | Prove event rollback and direct invocation denial | Scoped operator provisioning |
| Independent authority | Exact permission catalog, account and person separation | AuthorizationIT and IdentityIT | Retain | No new permissions or role | S4 enforcement, S5 verification and future locked commands |

## Weakness register

Severity is local engineering priority under the documented trust model. These observations concern control coverage. No production exposure or malicious activity was established.

| ID | Severity | Evidence and impact | Disposition |
|---|---|---|---|
| 1 | Medium | Six V1 policies compared only the resolved school. A committed suspension during an open callback was absent from the next catalog or settings statement's predicate. The service already checked membership on entry. | V6 keeps all six filters and requires a visible active accountant membership too. Recheck after separate account, membership and school suspensions |
| 2 | Medium | V1 granted whole-table audit SELECT within the school and accepted the school's membership FK without binding it to the current actor. The settings service already supplies the correct actor. | Restrict reads to own three correlation fields. Bind the row to the live membership for read and insert. Preserve prior audit data |
| 3 | Medium | The previous membership query considered who the managed principals could assume. An extra member of a managed role or additional migration-side CREATE and TEMP rights could escape that check. | Check the complete edge set touching managed roles and effective creation rights. Reject unexpected defaults. No hosted privileges changed |
| 4 | Low | The callback checked thread, open state and any active transaction. Suspension required a distinct scope check. Transaction-local settings revert to prior session values, so a nonempty session default is unsuitable. | Tie decisions to the original Spring synchronization. Reject pre-bound scope at entry and check applicable defaults and the probed connection |
| 5 | Low | The graph checked table coverage and dependencies. It lacked a separate comparison of every released FK shape with the approved tenant model. | Compare all 21 FKs including four composite references. Reject unvalidated keys, missing forced RLS and changed owners |
| 6 | Informational | Session settings are controlled by the trusted runtime. Statement snapshots and periodic probes have timing limits. | Keep credentials isolated and apply the [sensitive write protocol](database-security.md) before enabling financial commands |

## Migration evidence

The [V6 script](../../src/main/resources/db/migration/V6__live_school_authority.sql) has Flyway checksum `-1942384117` and LF SHA-256 `e383ee6b6ef543766563761d46fa906015de91a6d82ffe98e993f9a9824db295`. V1 through V5 are unchanged. Retain 346 exact entries, narrow four audit ACL entries and add six policies for 356 entries. Role and setting predicates run outside the catalog array. No new table, function, extension, role, permission or dependency.

The populated V5 case includes all 14 tables, a live explicit grant, its event, identity evidence, a contact and existing audit. A final policy-name collision raises 42710. The transaction restores all six policy positions, the original audit grant, prior data and five history rows. Removing only the fixture conflict allows one migration, validation, zero pending work and an identical data snapshot. V6 rejects startup on V5 or an altered V6 policy. Earlier upgrade, interruption and concurrent migrator tests remain mandatory.

## Scenario coverage

These 55 requirements share executable methods. All have an applicable local assertion. The two input cases use inert SQL punctuation in typed identifiers and numeric parameters. No dynamic search, sorting or generic SQL endpoint exists. Full financial, correspondent and multi-actor workflows are deferred. No hosted execution is implied.

- D = [DatabaseSecurityIT](../../src/test/java/com/schoolbilling/DatabaseSecurityIT.java), restricted runtime and separate migrator checks.
- F = [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java), HTTP, one-connection pool and database checks.
- A = [AuthorizationIT](../../src/test/java/com/schoolbilling/AuthorizationIT.java), grant catalog and lifecycle.
- I = [IdentityIT](../../src/test/java/com/schoolbilling/IdentityIT.java), independent identity and history.
- M = [MigrationIT](../../src/test/java/com/schoolbilling/MigrationIT.java), isolated catalog mutations, startup, upgrades and rollback. Setup uses a disposable administrator. Separate runtime connections and scoped session authorization check the contract.

| Requirement | Executable evidence |
|---|---|
| 01 Own school | F `acceptsSignedTokenAndDatabaseRole` |
| 02 Other school | F `foreignPathCannotBeOverriddenBySchoolHeader` |
| 03 Foreign SELECT | D `duplicateCatalogNamesStayWithinEachVerifiedSchool` |
| 04 Foreign INSERT | F `runtimeCannotSelectInsertUpdateDeleteOtherTenant` |
| 05 Foreign UPDATE | F `runtimeCannotSelectInsertUpdateDeleteOtherTenant` |
| 06 Foreign DELETE | F `runtimeCannotSelectInsertUpdateDeleteOtherTenant` |
| 07 Ownership change | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` |
| 08 Composite FK | F `rejectsCrossSchoolCompositeForeignKey` checks runtime 42501, independent FK 23503 |
| 09 Duplicate identifiers | D `duplicateCatalogNamesStayWithinEachVerifiedSchool` checks overlapping names and year |
| 10 Missing context | F `missingContextDeniesReadsWritesAndIdentityEnumeration` |
| 11 Malformed context | D `missingMalformedOrInconsistentScopeCannotReadBusinessRows` checks 22P02 |
| 12 Unauthorized selection | F `deniesUnknownSchoolAndOtherSchoolApi` |
| 13 Disabled account | D `nextStatementRechecksAccountSchoolAndMembershipAfterSuspension` |
| 14 Revoked membership | A `suspensionsBlockReuseUntilOldGrantsAreRetired` |
| 15 Inactive school | D `nextStatementRechecksAccountSchoolAndMembershipAfterSuspension` |
| 16 Same signed token | F `rechecksMembershipSchoolAndUserStatus` |
| 17 Revoked grant | A `revocationRechecksLiveDataAndRetainsEvidence` |
| 18 Unknown permission | A `exactCatalogAndFixedRoleDenyUnknownAndUnreleasedOperations` |
| 19 Unavailable permission | A `exactCatalogAndFixedRoleDenyUnknownAndUnreleasedOperations` covers all 77 |
| 20 Same person | A `accountAliasesAndUnverifiedOperatorsCannotSelfAssign` and I `samePersonAcrossAccountsCannotEstablishIndependence` |
| 21 Unresolved person | I `ambiguousUnverifiedAndRetiredContactsCannotEstablishIndependence` |
| 22 Role switching | F `runtimeIsRestrictedAndAuditAppendOnly` and D `migratorAssumesOnlyNonLoginOwnerAndForcedPoliciesStillApply` |
| 23 Role creation | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` |
| 24 Schema modification | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` |
| 25 Table creation | F `runtimeIsRestrictedAndAuditAppendOnly` |
| 26 Trigger modification | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` |
| 27 Direct routine execution | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` covers all four |
| 28 PUBLIC privileges | M `rejectsPrivilegesOwnershipAndRoutineDrift` |
| 29 Inherited and inbound grants | M `rejectsRoleGraphAmbientDefaultsAndRestrictivePolicyDrift` |
| 30 Excess table grant | F `refusesUnsafeDatabaseChanges` |
| 31 Excess column grant | M `rejectsPermissionPolicyLifecycleAndGrantDrift` |
| 32 Missing policy | M `populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade` |
| 33 Weakened predicates | M `rejectsPolicyDefinitionAndForceDrift` checks USING and WITH CHECK |
| 34 Permissive replacement or addition | M `rejectsRoleGraphAmbientDefaultsAndRestrictivePolicyDrift` |
| 35 Disabled RLS | M `rejectsPolicyDefinitionAndForceDrift` |
| 36 Disabled FORCE | F `permissionDriftTakesReadinessDownUntilRestored` |
| 37 History modification | F `runtimeIsRestrictedAndAuditAppendOnly` and A `revocationRechecksLiveDataAndRetainsEvidence` |
| 38 History deletion | I `schoolQualifiedEventsPreserveHistoricalActorAfterDeparture` |
| 39 Foreign historical attribution | F `rejectsCrossSchoolCompositeForeignKey` and D `auditCorrelationIsPrivateToItsActiveMembershipAndRollsBack` |
| 40 Commit reuse | F `reusedConnectionResetsOnCommitAndRollback` |
| 41 Rollback reuse | F `reusedConnectionResetsOnCommitAndRollback` |
| 42 Exception reuse | F `clearsAllScopeKeysAfterServiceCommitRollbackAndDenial` |
| 43 Concurrent schools | D `simultaneousSchoolsUseSeparatePhysicalConnections` synchronizes both callbacks |
| 44 Expired callback | A `revocationRechecksLiveDataAndRetainsEvidence` |
| 45 Nested switch, suspension and async | F `enforcesReadOnlyAndRejectsNestedSchoolSwitch` and D `suspendedOrAsyncCallbacksLackAuthorityAndSavepointsKeepOuterSchool` |
| 46 Request identifiers | F `typedRequestInputsRejectSqlPunctuationWithoutEchoingValues` |
| 47 Supported query parameters | F `typedRequestInputsRejectSqlPunctuationWithoutEchoingValues` checks page and size |
| 48 Ownership drift | M `rejectsPrivilegesOwnershipAndRoutineDrift` |
| 49 Unauthorized objects | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` and M `rejectsTableColumnAndIndexDrift` |
| 50 Migration identity | M `rejectsMissingUnexpectedAndMisidentifiedHistory` |
| 51 Unsafe startup | M `populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade` |
| 52 Readiness down | F `rejectsAmbientPoolContextUntilRestored` |
| 53 Restored readiness | F `permissionDriftTakesReadinessDownUntilRestored` |
| 54 Outage and recovery | F `recoversFromDatabaseOutage` and [runtime smoke](../../ops/smoke.py) |
| 55 Fresh and populated installs | F `migratesEmptyDatabaseAndValidatesSecondStartup` and M `populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade` |

## Execution and acceptance

Local clean verify ran all 83 prior methods and 14 additional methods, totaling 14 unit and 83 integration tests. The suite includes A `rolledBackPermissionAndLifecycleEventDisappearTogether` and ArchUnit web boundary checks. The [workflow](../../.github/workflows/verify.yml) invokes Failsafe and Surefire, the [mandatory report inventory](../../ops/check-reports.py) and [evidence regression checks](../../ops/test-gates.py). Missing security suite and omitted security method cases both fail closed. The eight migration-plan tests include all seven historical tests. Newman remains a separate local collection.

The uncommitted source manifest, changed paths, runtime evidence, SBOM, security result and exact test inventory belong in `tmp/s34/evidence/`. Use the matching local verification report for gate status and digests. Before S3.5 integration require independent review, an authorized publication, successful push and PR verification of the candidate and a successful integration run on backend-dhanusri. The existing parent run covers V5 only. The [Supabase checklist](database-security.md#supabase-staging-checklist) remains open.
