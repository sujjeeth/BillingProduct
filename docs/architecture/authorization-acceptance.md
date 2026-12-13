# S3.3 local authorization acceptance · 13 December 2026

The verified parent [bedacaf](https://github.com/sujjeeth/BillingProduct/commit/bedacaf5221a747b98cab71dc224791fbb518656) merged PR #8. [Integration run 49066719121](https://github.com/sujjeeth/BillingProduct/actions/runs/49066719121) passed. Of 13 fetched branches, two carried V4 and none carried V5. This working copy is on feature/shared-authorization-schema. Its hosted acceptance requires a new push and PR run.

V5__membership_permissions.sql has signed Flyway checksum `-1246074205` and normalized SHA-256 `c80059c303cd54c4e18d15aa632829b5b86ccc1b0cbf16dbf49b8f05b4d3645e`. The approved release has 14 business tables and 350 catalog entries. Review the [control design](shared-authorization.md) and [grant catalog](../../src/main/java/com/schoolbilling/tenant/Permission.java).

## Verification path

- The [hosted workflow](../../.github/workflows/verify.yml) invokes clean verify, [check-reports.py](../../ops/check-reports.py) and [test-gates.py](../../ops/test-gates.py). The last invokes [test-migration-plan.py](../../ops/test-migration-plan.py) with check=True. The parent log contains the invocation and six plan tests. Seven pass locally with the new V5 group check. The branch workflow is unchanged.
- Java 21 clean verify passed all 83 required names with zero errors, failures or skips. The 72 baseline tests remain mandatory. Additions comprise eight AuthorizationIT tests, two MigrationIT tests and a FoundationIT readiness test. The checker tests covered one complete fixture and ten negative fixtures including a missing authorization report.
- Bootstrap 21, dependency resolution 13, Flyway runtime 10, cache policy 10 and scan evidence 2 passed. The isolated PostgreSQL business model passed 21 assertions, with both concurrent transactions processed and remaining balances 20.00 and 100.00. Workflow lint passed with actionlint 1.7.12. CycloneDX generated 153 components.
- Runtime, inventory, Newman and fresh security evidence are retained separately in `tmp/s33/evidence/`. The local scanner uses the uncommitted candidate and full fetched history. Checkout metadata names the parent. Verify the candidate digest and final build configuration alongside that ID.

## Scenario coverage

A = [AuthorizationIT](../../src/test/java/com/schoolbilling/AuthorizationIT.java), M = [MigrationIT](../../src/test/java/com/schoolbilling/MigrationIT.java), F = [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java), I = [IdentityIT](../../src/test/java/com/schoolbilling/IdentityIT.java). Multiple rows may refer to one test. Administrative setup uses synthetic operators on disposable PostgreSQL. Scope checks use the application login.

| Case | Executed assertion or model decision |
|---|---|
| 01 Authorized | A `compatibilityAndGrantNeverConferApprovalOrPosting` finds an explicit active settings read grant and checks both write and catalog lookups |
| 02 Missing grant | A same test observes DENIED before assignment, while the V1 membership lookup still works |
| 03 Unknown | A `exactCatalogAndFixedRoleDenyUnknownAndUnreleasedOperations` rejects unknown, altered case, whitespace, wildcard and null identifiers |
| 04 Duplicate definition | Enum names are unique at Java compilation. A checks the exact supported set and round-trips all identifiers. No writable permission catalog exists |
| 05 Duplicate role | A checks the complete role enum is ACCOUNTANT alone. A duplicate enum declaration cannot compile. No dynamic role creation exists |
| 06 Duplicate assignment | A `roleAndPermissionCannotCrossSchoolsOrMembers` observes SQLSTATE 23505 for a duplicate user and school |
| 07 Multiple roles | Inapplicable to the approved fixed role. A rejects a second role type. F `multipleSchoolsRequireIndependentActiveAssignments` tests legitimate membership in two schools |
| 08 Foreign assignment | A rejects foreign operator scope and mismatched membership even when scope is changed. M checks the composite FK is required |
| 09 Foreign role | A rejects access before the second school assigns its own membership |
| 10 Leakage | A verifies zero visible grants in a second school and for a different accountant at the same school |
| 11 Inactive membership | A `suspensionsBlockReuseUntilOldGrantsAreRetired` rejects new grants and access during suspension |
| 12 Revoked account | A same test denies account suspension and blocks restoring stale grants. F checks signed-token rejection |
| 13 Revoked assignment | A blocks reactivation until remaining grants are revoked. F verifies membership-specific loss of access |
| 14 Removed operation | A `revocationRechecksLiveDataAndRetainsEvidence` denies the next lookup after revocation. Regrant creates a new ID |
| 15 Prior token | A reuses the same decoded JWT carrying false administrator and approval claims after revocation and observes denial. F tests actual HTTP membership suspension |
| 16 Role creation | A rejects an unsupported role. Runtime cannot insert operators, change membership role or assume the owner role |
| 17 Unauthorized grant | A `restrictedSqlAndPooledSessionsDenyUnscopedAccess` rejects direct runtime grant writes, deletion, truncation and DDL |
| 18 Escalation | A rejects client-supplied authority, reserved codes, unverified operators, mismatched issuer and missing administrative context |
| 19 Self-assigned approval | A `accountAliasesAndUnverifiedOperatorsCannotSelfAssign` denies even a read grant to oneself. A rejects storage and lookup of correspondent decision authority |
| 20 Same person | A rejects a separate operator account with the same identity proof. I `samePersonAcrossAccountsCannotEstablishIndependence` verifies SAME_PERSON |
| 21 Unresolved | I `ambiguousUnverifiedAndRetiredContactsCannotEstablishIndependence` returns UNRESOLVED without verified linkage. A denies missing operator proof |
| 22 Concurrent assignment | A `concurrentAssignmentsAndPermissionChangesHaveSingleWinners` observes one membership insert and one uniqueness conflict |
| 23 Concurrent grant and revoke | A same test observes one grant, one revocation and exactly two committed events |
| 24 Stale information | A rechecks after another connection commits revocation. A previous callback cannot authorize during a later transaction |
| 25 Missing context | A runtime projection without a school transaction returns zero grants. An unscoped administrative write is rejected |
| 26 Pool reuse | A queries after returning the single pooled connection. F `clearsAllScopeKeysAfterServiceCommitRollbackAndDenial` checks the transaction keys |
| 27 Direct SQL | A denies grantor reads and runtime mutation with 42501. Scoped SELECT exposes only live grants of the selected membership |
| 28 Excessive privilege | M `rejectsPermissionPolicyLifecycleAndGrantDrift` rejects broad write and grantor column access. F `permissionDriftTakesReadinessDownUntilRestored` checks readiness failure and recovery |
| 29 Missing policy | M drops the policy on an isolated fixture and verifies actual application startup fails |
| 30 Force disabled | M rejects NO FORCE. F confirms readiness returns only after restoration |
| 31 Historical deletion | A rejects physical deletion and reopening a retired grant. The original membership survives. Grant and revoke digests link the attributed events |
| 32 Fresh database | F `migratesEmptyDatabaseAndValidatesSecondStartup` applies all five versions, validates and repeats with zero pending |
| 33 Populated V4 | M `upgradesPopulatedV4WithoutImplicitPermissionsAfterRollback` compares every prior table, including identity, membership history and audit, after upgrade. No grants inserted |
| 34 Failed upgrade | M forces a late function collision with 42723. Table, guard and event constraint changes roll back. Four history rows and original data survive before the clean retry |
| 35 Drift | M rejects altered V5 checksum, permissive policy, missing index, changed function mode, altered search path and disabled trigger |
| 36 Permission without approval | A holds all three live grants and cannot post, decide or apply a protected operation. Unreleased financial permissions cannot be stored. Actual permission-plus-approval command execution is deferred |

## Explicit limits

A successful lookup does not prove the future business action is allowed. S4 must cover real endpoint enforcement, resource checks, provisioned operator-to-school authority, revocation during locked writes and the compatibility cutover. S5 must verify independent sessions, proof of current signatory authority, challenge consumption, immutable request binding and decision/application separation. No real financial grants, correspondent login, production approval, posting or hosted deployment are asserted here.
