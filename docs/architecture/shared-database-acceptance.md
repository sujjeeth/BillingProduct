# Final shared database integration acceptance · S3.5

13 December 2026 · Sujjeeth · `feature/shared-database-acceptance` → `backend-dhanusri`

## Decision

The shared database foundation is suitable for local development and independent review. It provides school membership resolution, limited grant lookup, protected history and a verified V6 schema. It provides no financial posting, correspondent session, independent approval execution or banking connection. The five-school pilot remains a deployment target. Synthetic two-school tests do not establish pilot capacity.

| Decision | Scope |
|---|---|
| Local S3.5 | PASS for the candidate whose manifest and completed gate report match in `tmp/s35/evidence/`. Re-run all gates after any change |
| GitHub S3.5 | PENDING. Require authorized publication, verified PR checks, independent review of the final SHA and a successful integration run on the merged commit |
| Supabase staging | PENDING. No authorized project was exercised. Follow the [staging runbook](../stage2/environment.md#s35-synthetic-staging-execution) |
| Production | NOT APPROVED. No production access or release authorization |

## Architecture reconciliation

[PR #10](https://github.com/sujjeeth/BillingProduct/pull/10) merged `03cb99a4ceb30ba220f39ea72ec832807d206b1d` at [53241eddc7d8f0a3f2481326f4741b1ea2268e8e](https://github.com/sujjeeth/BillingProduct/commit/53241eddc7d8f0a3f2481326f4741b1ea2268e8e). The [parent push run](https://github.com/sujjeeth/BillingProduct/actions/runs/49075404458) passed on that exact SHA. Logs show 14 unit and 83 integration tests, zero failures, errors or skips, all six version checks, 722 reviewed Maven artifacts, disposable database and runtime gates, and successful artifact upload. Both hosted archives matched their reported digests. The JAR contained the reviewed DB resources and the same SBOM as the archive. The scan image ID matched provenance. This establishes the GitHub-hosted disposable baseline only.

The fetched integration branch was unprotected. GitHub returned no applicable rulesets or mandatory checks, and no submitted reviews on PR #10. Do not infer independent approval from a green run. Require a separate reviewer and record their decision against the final commit. Recommend branch protection requiring PRs, an independent approval, dismissal of stale approvals, the foundation check and controls on bypass and force pushes. No settings changed.

| Milestone | Reconciled implementation | Boundary |
|---|---|---|
| [S3.1](migration-acceptance.md) | Ordered V1–V3 identity, restricted view, immutable manifest, Java resource pins and bidirectional catalog comparison | Extend only through the [release procedure](migration-foundation.md#release-procedure) |
| [S3.2](identity-acceptance.md) | V4 adds protected operators, person links, membership events and versioned contacts. Immutable subject bindings survive upgrades | Email and mobile are delivery attributes, never person keys. Proof creation, normalization, HMAC custody, rotation, trusted onboarding and recovery require approval |
| [S3.3](authorization-acceptance.md) | V5 adds explicit, school-qualified grants and transactional events. One ACCOUNTANT assignment per school and user. No automatic grants | 80 exact identifiers. Three support lookup and 77 remain unavailable. No endpoint permission enforcement yet |
| [S3.4](database-security-acceptance.md) | V6 adds six restrictive policies and narrows the runtime audit projection. Account, school and assignment are rechecked on subsequent statements | No implicit school-wide audit read. No guarantee against arbitrary SQL or credential compromise |
| S3.5 | Reconciled the physical release, live API, implementation owners and recovery procedure. Added one combined test and mandatory report entry | No runtime change, new role, grant, dependency, endpoint, table or V7 |

Earlier documents describe their own milestones. The S2.1 count of 95 future tables predates V4 and V5. The current count is **104 designed, 14 implemented, 90 planned**. The ten ER diagrams represent 237 named references plus 100 inherited school references. The physical foreign-key count is 21. The release registry now marks V6 implemented and assigns operational, receipt and shared outbox work explicitly. The dictionary records the grant timestamp exception, active-person uniqueness and immutable current identity link.

### Release evidence

All six [registered script identities and normalized SHA-256 values](../../src/main/resources/db/migration-registry.tsv) match Git, the ordered Flyway rows and packaged resources. Signed CRC32 values for V1–V6 are `-1282904560`, `1733970145`, `-1600407665`, `2053485291`, `-1246074205`, `-1942384117`. The final script is `V6__live_school_authority.sql` with LF SHA-256 `e383ee6b6ef543766563761d46fa906015de91a6d82ffe98e993f9a9824db295`. All 15 fetched heads agree on their shared releases. None contains a competing V7. Unpublished work is outside that check. Sujjeeth reconciles proposals before assigning any number.

A fresh PostgreSQL 17 catalog matched all **356 entries**. These comprise two schemas, 68 relations, 112 columns, 85 constraints, 52 index definitions, 20 policies, 11 triggers, four invoker routines, one default ACL and one view definition. The 21 validated FKs include four composite tenant references. History, role graph, defaults and session checks also passed. The [effective role matrix](database-security.md#effective-privilege-matrix) applies unchanged. The runtime login has no elevated role. The isolated migrator can assume only the NOLOGIN owner. Infrastructure operators remain privileged.

## Physical inventory

All 14 tables have a UUID `id` primary key, finance_owner ownership and enabled, forced RLS. Every tenant table additionally has a direct school FK and unique (school_id, id). Other tenant references and uniqueness below include school unless marked global. V4 restricted relations have no runtime rights. The six V6 policies require a visible live accountant in addition to the original school predicate. [Exact column grants](database-security.md#tenant-isolation-matrix) and the [dictionary](dictionary.md) provide the field definitions. Evidence IDs refer to the scenario matrix below.

| Relation and version | Module, scope and purpose | Other relationships and uniqueness | Lifecycle, historical protection and runtime | Evidence |
|---|---|---|---|---|
| schools · V1 | tenant, global school directory | Global unique code | Active requested candidate, read id and status. Suspension denies authority. Retire grants before reactivation | 08, 12 |
| app_users · V1 | auth, global issuer mapping | Global unique auth_subject | Active subject projection. Immutable account binding. Suspension blocks access | 06, 10 |
| school_memberships · V1 | tenant, accountant assignment | Global user FK, unique user per school | Active matching school and user only. Fixed role and immutable linkage, retain departures | 07, 11 |
| school_settings · V1 | settings, tenant display preferences | One row per school | Live scoped read, versioned update of display name, version and timestamp. Atomic audit | 20, 27 |
| academic_years · V1 | settings, tenant academic calendar | Unique name, non-overlapping ranges | Planned, active or closed. Scoped read only, no runtime history edits | 08, 09 |
| financial_years · V1 | settings, tenant fiscal calendar | Unique label, non-overlapping ranges | Planned, active or closed. Live policy with no runtime grant | 23, 25 |
| classes · V1 | settings, tenant catalog | Unique name | Active flag, scoped reads only. No runtime deletion | 09, 24 |
| sections · V1 | settings, tenant class children | Composite class FK, unique class and name | Active flag, scoped reads and qualified parent. No runtime writes | 09, 24 |
| audit_logs · V1 | audit, tenant settings evidence | Composite membership FK. No business uniqueness beyond common keys | Own active membership only. Append five permitted fields and read three correlation fields. No rewrite | 27, 28 |
| platform_operators · V4 | tenant, global restricted operator capability | Global user FK, unique user and capability | ONBOARD or VERIFY_CONTACT. Retain revoked operator. No runtime access | 07, 18 |
| actor_identities · V4 | auth, global restricted person mapping | User and reviewing operator FKs, unique user. Proof may match across accounts | Immutable reviewed evidence. No runtime access or operational replacement | 13, 14 |
| membership_events · V4 | tenant, restricted assignment and grant evidence | Composite member and global operator FKs. Common keys only | Append-only attributed evidence. No runtime access. Grants and revocations generate transactional events | 07, 19 |
| management_contacts · V4 | approvalnotification, tenant signatory or recipient versions | Global operator verifier FK. Unique person/version, one active version per person and one active correspondent per school | Pending to active to superseded or revoked. Preserve versions. No runtime access | 13, 14 |
| membership_permissions · V5 | tenant, explicit accountant grants | Composite member and global granting operator FKs. One live row per member and permission | Only first revocation allowed. Retain history. Runtime reads only own active school, membership and operation | 15–19 |

## Shared persistence contract

[Database security](database-security.md) remains the single implementation contract. The server validates signed bearer identity, issuer, audience, time and AAL2. Select the school from the request only as a candidate. Use one fresh SchoolAccess transaction. Resolve active account, assignment and school, bind transaction-local keys, then use only the callback's verified membership and the same physical connection. Require explicit school and resource predicates even with RLS. Bind parameters and restrict identifiers to server-owned choices. Keep history immutable, append success evidence atomically, register all migrations and attest policy predicates, grants, keys, routines and owners. Exercise missing scope, foreign school, inactive actors, rollback, concurrency and drift with the restricted login.

The following example uses existing interfaces. It illustrates a lookup inside a callback. It does not add authorization to an endpoint.

```java
return access.readAsAccountant(verifiedSubject, requestedSchool, actor -> {
    if (actor.decide(Permission.SETTINGS_READ) != SchoolAccess.Decision.GRANTED) {
        throw new AccessDeniedException("School access denied");
    }
    return jdbc.sql("SELECT display_name FROM finance.school_settings WHERE school_id=?")
            .param(actor.membership().schoolId()).query(String.class).single();
});
```

Use a repository participant inside the callback. Calling a public service that opens SchoolAccess again would create a prohibited nested scope. Never carry a decision or callback into a suspended transaction, async task or retry. PostgreSQL custom settings can be changed by the runtime principal. This design confines verified API requests and ordinary query mistakes. It cannot authenticate arbitrary SQL or contain stolen database credentials. Startup checks the contract once, readiness checks on demand, and RLS applies at statement time. A probe cannot cancel a running statement.

The future school Audit Logs page is blocked. The current runtime can insert only school, membership, action, entity and correlation fields. It can read only its active membership's school, membership and correlation fields. S4 and S6 need a reviewed school reporting projection, separate AUDIT_READ enforcement, redaction, paging, export authorization and access evidence. Preserve V6 grants.

## Remaining architecture and sequencing

The [generated registry](migration-registry.md#ordered-ddl-and-directed-references) lists every planned table with module, implementation owner, scope, dependencies and group. The 90 remaining implementation assignments total 45 for Sujjeeth, 28 for Nishanth and 17 for Dhanusri. Count only creation rows. The seven late foreign-key rows add no tables. This is physical dependency order. A service milestone can define a port before every parent table exists. Authorization and business activation have separate gates.

| Ordered work packages | New tables | Required predecessor or decision |
|---|---:|---|
| identity → masters → authority → documents | 2 + 3 + 2 + 3 | Invitations and retention, employees, vendors and payment methods, independent management destinations and delivery policy, then private document bindings |
| decision → books → effects | 7 + 10 + 4 | Requests, immutable versions, tokens, sessions, challenges and decisions precede books. Order accounts and open financial days before financial events, journals, reversals and idempotency. Applications, outbox, workflow submissions and effect receipts follow their parents |
| actor-audit | 0 | Add operator, contact, event and job references only after their parents exist. Backfill verified actor and entity kinds. Validate exactly one actor before relaxing membership nullability |
| enrollment → messaging → payables → payroll → corrections | 5 + 3 + 6 + 8 + 3 | Academic placement, committed notifications, vendor liabilities and expenditure, employee structures and salary, then typed corrections, income and transfers |
| assessment → collection → transition | 7 + 7 + 3 | Enrollment and approved fee structures before collection, allocation, receipts, refunds and academic transitions |
| day → observation → observation-links | 1 + 9 + 0 | Statements, scoped bank policies, slots, proposals, revisions and review evidence. Finish the late links before any application can be consumed |
| closing → reporting | 3 + 4 | Reconciled balances, close dependencies and immutable report inputs, snapshots and corrections |

Break the manual observation cycle by adding approval_applications.bank_slot_id, approval_applications.bank_review_id and bank_observation_slots.effective_revision_id with their constraints at observation-links. Never expose a writable unvalidated pointer. The five nullable self-links in chart_of_accounts, fee_assignments, day_statements, bank_observation_revisions and report_runs can be declared inline. Validate same-school ancestry, ordering and loop prevention. No release numbers are reserved.

### Finance and manual verification prerequisites

- **S6** must define the attributed audit interface and immutable typed evidence. Stage the physical actor-audit links only when the S7 job and S8 event parents exist.
- **S7** must define scoped stable intent keys, conflict versus replay, atomic outbox, lease fencing and deduplicated effects. The registry places idempotency with books and effects after event identity. Do not insert an unconstrained event or job reference to satisfy milestone order.
- **S8** must provide the sole balanced double-entry command. Use BigDecimal and exact finite numeric(19,2), validate paise before coercion, lock the school period and obligations, and commit source, allocation, balanced journal, audit, outbox and applicable intent result together. Reject closed-day changes and cross-school postings. Corrections require explicit linked reversals or replacements. [Posting prerequisites](posting.md) and [business rules](business-rules.md) remain design and probe evidence.
- **Manual banking** uses the [S2 model](../operations/manual-bank-verification/README.md). An accountant proposes a slot. An independent correspondent authorizes the exact request, then application permits manual entry. Separate the ledger amount, observation at cutoff, verification state, correction lineage and discrepancy. Observation and acceptance have zero journal effect. No bank APIs, automatic imports, passwords, bank OTPs, payments, withdrawals or beneficiaries. Account scope, independent authority, immutable approvals, audit, replay protection, outbox, account/day locks and approved exception policies are still required.

## Developer readiness

| Developer | Ready for implementation or isolated testing | Contract-only work and blockers |
|---|---|---|
| Sujjeeth | Begin S4 permission checks and tests against the three existing identifiers. Maintain role, migration and evidence contracts | S4 activation needs approved allocation and locking. S5 proof and recovery depend on business policy. Define S6, S7 and S8 interfaces against the dependency sequence above. Student and fee domain tests may proceed in isolation. Deployment awaits hosted acceptance |
| Nishanth | Continue isolated approval domain, frozen version, state transition and port tests. Design authenticated frontend contracts against the six current API operations | Approval persistence, notification, manual observations and execution depend on S4 grants, S5 person and correspondent verification, S6 actor history, S7 idempotency and outbox, typed results and account/day locking. Financial effects require S8. Recovery and exception policy remain open |
| Dhanusri | Extend QA and build isolated employee, vendor, salary, expenditure and receipt domain tests. Prepare school-qualified master adapters against the shared contract | Live master persistence awaits coordinated masters DDL, permissions, field scope, archive and concurrency decisions. Payroll, vendor liabilities, settlements, expenditure and receipt issuance need approved source, document and posting contracts, S6–S8 and applicable S5 approval. Deployment awaits staging |

Read-only comparison found Nishanth's [API proposal](https://github.com/sujjeeth/BillingProduct/tree/b07b0d477fabf0120adf42042640e1641224acb2/docs/operations/approval), [domain](https://github.com/sujjeeth/BillingProduct/tree/5fd327e78ac2eaa7ce568a3eec22fa55b6813e18/src/main/java/com/schoolbilling/approvalnotification) and [persistence contract](https://github.com/sujjeeth/BillingProduct/blob/d2c6f4736ccb8aeb451ce10fb7c96760a635810f/docs/operations/approval/persistence-contracts.md). The repository port and in-memory reference tests have no production adapter here. Reconcile their V2 baseline with V6 before integration. Match every revision, cursor and receipt to verified scope. Freeze requester membership, person link, target, amount, contact generation and decision digest. Different accounts may represent the same person. SAME_PERSON and UNRESOLVED veto, and verified DIFFERENT_PERSON satisfies only one prerequisite. Recheck the actual signatory, authority and frozen facts under lock. Keep decision and application distinct.

[Dhanusri's QA branch](https://github.com/sujjeeth/BillingProduct/tree/e38c1588fb2a18559aef542da885ea0814a8192e/docs/qa) contains test plans and foundation checks. No employee, vendor, salary or expense persistence was found there. Employees remain separate from login identities. Use bound search values and pagination, school-prefixed unique codes and composite parent keys. Keep attribution and posted records after departure or archival. Test two schools with overlapping identifiers, same-school peers, denied writes, stale actors, replay and concurrency. See [developer handoffs](persistence-handoffs.md) for the adapter requirements. No developer branch was modified.

## S4 entry contract

The [OpenAPI contract](../openapi.json) contains six authenticated operations and two minimal public health probes. Every business operation requires a verified bearer token, AAL2, active local user, active school and active ACCOUNTANT assignment. Existing handlers use those membership controls. The following permission column is the S4 proposal. No S3.5 allocation or enforcement change occurred.

| Route | Current transaction and ownership | S4 permission | Negative checks and compatibility |
|---|---|---|---|
| GET /api/v1/me | Read. Resolve X-School-Id to the verified subject's assignment | Membership bootstrap only. No matching operation identifier exists | Missing or malformed selection, foreign school, revoked actor, stale JWT. Keep the minimal membership response usable before allocation |
| GET /api/v1/schools/{school}/settings | Read. Match path school and settings.school_id | SETTINGS_READ | Missing grant, wrong school, conflicting header and absent settings. Keep response shape |
| PUT /api/v1/schools/{school}/settings | Write. Match verified school and expected version, append actor audit in the transaction | SETTINGS_UPDATE | Missing or revoked write grant, read-only grant, foreign row, bad body, concurrent version conflict. Preserve 409 and single audit. Review returned fields independently |
| GET /api/v1/schools/{school}/academic-years | Read. Scope the calendar to school | ACADEMIC_CATALOG_READ | Denied grant, foreign selection, invalid page or size. Keep existing order and bounds |
| GET /api/v1/schools/{school}/classes | Read. Restrict classes to school | ACADEMIC_CATALOG_READ | Denied grant, duplicate foreign class names, invalid paging. Preserve stable order |
| GET /api/v1/schools/{school}/classes/{classId}/sections | Read. Bind both school and class | ACADEMIC_CATALOG_READ | Denied grant, other school's class, malformed UUID or paging. Preserve empty foreign-parent list for an authorized school |

1. Freeze an inventory of existing active assignments, actual job duties and necessary screens per school. Have each school authorize an explicit least-privilege allocation per membership. Consider UI reads separately from update and the settings payload returned by PUT. No role-derived defaults, automatic backfill or client-controlled permission.
2. Establish trusted onboarding and proof custody before any production grant. A separately authorized, independent operator must supply scoped grants, review evidence and record events through an approved path. Keep disabled or ambiguous accounts excluded. Reconcile proposed and actual active grants, preserve revocations and resolve differences with the school owner.
3. Rehearse under synthetic accounts with zero grants, every approved combination, multiple schools, revoked actors and expired callbacks. Check observed legacy actions against the proposed policy in a controlled non-enforcing rehearsal. Hold cutover until legitimate memberships and expected denials reconcile. Publish the change and recovery process to affected users.
4. Activate the server-owned checks at a coordinated release boundary. Deny missing, unavailable and unknown operations, stop on lookup errors and never fall back to membership for a protected operation. On discrepancy pause affected commands and reconcile through approved provisioning. Keep revocations effective.
5. For sensitive writes serialize revocation and command operations in one approved lock order. Start with school, user, membership, current grant and resource authority, then signatory, frozen request, business period, source and balances in stable key order. Reread and decide under lock, acquire conflicting locks on the revocation path and retain them until commit. An absent grant denies. Serialize a first grant on its parent. On a deadlock or serialization failure roll back, retry the whole idempotent transaction with bounded backoff and fresh authority. Test both commit orders and ensure losing transactions create no result, duplicate event or misleading success. Current lookups are statement-time only.

## Integration scenarios

The 40 rows map requirements to tests or separate checks. Several requirements share an executed method. [MigrationIT](../../src/test/java/com/schoolbilling/MigrationIT.java) is M, [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java) F, [IdentityIT](../../src/test/java/com/schoolbilling/IdentityIT.java) I, [AuthorizationIT](../../src/test/java/com/schoolbilling/AuthorizationIT.java) A and [DatabaseSecurityIT](../../src/test/java/com/schoolbilling/DatabaseSecurityIT.java) D.

| Scenario | Executable result or assertion |
|---|---|
| 01 Fresh install | F `migratesEmptyDatabaseAndValidatesSecondStartup` |
| 02 Historical upgrades | M `upgradesPopulatedV1ThroughBothViews`, M `upgradesPopulatedV2AfterInterruptionAndSerializesMigrators`, M `populatedV3RollsBackFailedIdentityUpgradeAndRetainsAttribution`, M `upgradesPopulatedV4WithoutImplicitPermissionsAfterRollback`, M `populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade` |
| 03 No pending changes | F `migratesEmptyDatabaseAndValidatesSecondStartup` |
| 04 Transactional rollback | M `rollsBackFailedTransactionalDdl` plus real collisions and retry in 02 |
| 05 Migration integrity | M `rejectsMissingUnexpectedAndMisidentifiedHistory` and MigrationContractTest `rejectsHistoricalEditsAndMissingFiles` |
| 06 Identity preservation | M `populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade` compares all tables, including subjects |
| 07 Assignment history | I `schoolQualifiedEventsPreserveHistoricalActorAfterDeparture` |
| 08 Valid school | F `acceptsSignedTokenAndDatabaseRole` |
| 09 Foreign school | F `runtimeCannotSelectInsertUpdateDeleteOtherTenant` and F `rejectsCrossSchoolCompositeForeignKey` |
| 10 Disabled account | F `rechecksMembershipSchoolAndUserStatus` |
| 11 Revoked membership | A `suspensionsBlockReuseUntilOldGrantsAreRetired` |
| 12 Inactive school | D `nextStatementRechecksAccountSchoolAndMembershipAfterSuspension` |
| 13 Same person | I `samePersonAcrossAccountsCannotEstablishIndependence` |
| 14 Unresolved and different people | I `ambiguousUnverifiedAndRetiredContactsCannotEstablishIndependence` |
| 15 Active grants | A `oneVerifiedSubjectKeepsGrantsAndAuditSeparateAcrossSchoolSwitches` |
| 16 Revocation | A `revocationRechecksLiveDataAndRetainsEvidence` |
| 17 Unavailable operations | A `exactCatalogAndFixedRoleDenyUnknownAndUnreleasedOperations` |
| 18 Unauthorized administration | A `restrictedSqlAndPooledSessionsDenyUnscopedAccess` |
| 19 Grant history | A `revocationRechecksLiveDataAndRetainsEvidence` and A `rolledBackPermissionAndLifecycleEventDisappearTogether` |
| 20 Transaction scope | D `suspendedOrAsyncCallbacksLackAuthorityAndSavepointsKeepOuterSchool`, F `enforcesReadOnlyAndRejectsNestedSchoolSwitch` and D `missingMalformedOrInconsistentScopeCannotReadBusinessRows` |
| 21 Pool reuse | F `clearsAllScopeKeysAfterServiceCommitRollbackAndDenial` and F `reusedConnectionResetsOnCommitAndRollback` |
| 22 Concurrent schools | D `simultaneousSchoolsUseSeparatePhysicalConnections` |
| 23 Restricted role | D `runtimeCannotChangeOwnershipAdministerRolesOrModifyObjects` and D `migratorAssumesOnlyNonLoginOwnerAndForcedPoliciesStillApply` |
| 24 RLS drift | M `rejectsPolicyDefinitionAndForceDrift` |
| 25 Effective privilege drift | M `rejectsRoleGraphAmbientDefaultsAndRestrictivePolicyDrift` |
| 26 Unexpected ownership | M `rejectsPrivilegesOwnershipAndRoutineDrift` |
| 27 Audit actor | D `auditCorrelationIsPrivateToItsActiveMembershipAndRollsBack` and F `updatesOnceAndAppendsCorrelatedAudit` |
| 28 History protection | F `runtimeIsRestrictedAndAuditAppendOnly` |
| 29 Typed input resistance | F `typedRequestInputsRejectSqlPunctuationWithoutEchoingValues` |
| 30 Redaction | F `validatesAndRedactsProblems` and smoke fixture credential log assertion |
| 31 Fail-closed startup | M `populatedV5RetainsGrantAndAuditThroughFailedPolicyUpgrade` |
| 32 Readiness on drift | F `readinessRejectsIdentityControlDrift` |
| 33 Restored readiness | F `permissionDriftTakesReadinessDownUntilRestored` |
| 34 Outage and recovery | F `recoversFromDatabaseOutage` and [smoke checks](../../ops/smoke.py) |
| 35 Runtime restrictions | Smoke verifies UID/GID, write denial, constrained launch, absent build tools and exact JAR digest |
| 36 Graceful shutdown | Smoke verifies shutdown completion and permitted exit status |
| 37 API compatibility | F `contractCoversApiOperations`, F `verifiesLiveOpenApiSchemas` and local Newman |
| 38 Dependency inventory | [Report checker](../../ops/check-reports.py), packaged CycloneDX comparison and [Maven inventory verification](../../ops/maven_cache.py) |
| 39 Mandatory CI evidence | [Evidence fixtures](../../ops/test-gates.py) and an adjusted-count XML copy omitting the new test were rejected when incomplete |
| 40 Sanitized evidence | [Two evidence regressions](../../ops/test-scan-evidence.py), the [blocking gate](../../ops/scan.py) and parent evidence archive |

## Verification and release gates

Local Java 21 clean verification passed all 97 parent methods plus one combined test, for **98 total**. The ten suite counts are MoneyTest 4, DeploymentTest 2, MigrationContractTest 3, HostedAuthTest 1, ArchitectureTest 4, IdentityIT 9, AuthorizationIT 10, DatabaseSecurityIT 8, MigrationIT 15 and FoundationIT 42. The additional test follows a decoded signed subject with active assignments in two schools, an actual settings update, live permission decisions and actor correlation reads across A → B → A on one PostgreSQL backend. Grants, audit visibility and cleared keys are checked after switching. It does not enable S4.

The [workflow](../../.github/workflows/verify.yml) invokes the bootstrap, resolution, Flyway runtime, cache, migration-plan and security evidence suites (21, 13, 10, 10, 8 and 2), clean verify, mandatory XML and SBOM checks, 13 evidence cases, PostgreSQL probes, image build, constrained runtime, inventory and blocking scans. The plan tests run through test-gates. The new required method is checked by name. Local Newman (37 requests, 111 assertions), workflow lint, whitespace, archive comparison and the isolated restore are separate checks. No hosted execution of those extra checks is inferred.

The local business probes passed 21 assertions and both concurrent transactions, ending at 20.00 and 100.00. They model future rules in disposable tables. The runtime passed startup, readiness, outage with live process, recovery, artifact digest, log checks and graceful shutdown. For the exact candidate, see the ignored local report, test list, SBOM, scan metadata, runtime log, manifest and changed-file inventory under `tmp/s35/evidence/`. Security acceptance requires completed source, full-history, dependency and image gates with zero detected secrets and zero HIGH or CRITICAL findings. Recheck lower and unclassified image findings during maintenance.

### Deployment and recovery

1. Authorize a synthetic target, validate prior release and exact image and schema identities, identify the restore point, verify backup checksums, test a separate restore and reconcile roles, identities, permissions, object versions and audit. Preserve independent evidence. [Recovery results and controlled history ACL step](recovery.md#v6-logical-restore-checkpoint).
2. Follow the [Supabase checklist](database-security.md#supabase-staging-checklist). Validate PostgreSQL 17 and btree_gist, verify-full TLS, direct migration endpoint, approved session mode separately, roles, grants, secrets, RLS, ownership and transaction-local keys. Quiesce mismatched applications, workers and delivery. Do not apply V7. At V6 expect validation and zero pending work.
3. Run the restricted catalog and isolation checks before deploying the matched artifact. Exercise readiness, synthetic authenticated requests, school isolation and audit after deployment. Verify the published security gate, inventory and digest. Keep traffic closed on failure. Isolate, preserve evidence, reconcile before retry and use an approved forward correction or a matched restore to a separate environment. Never edit migration history, auto-repair checksums or blindly downgrade.
4. The isolated restore found one exact ACL representation difference and the controlled provisioning step resolved it. It preserved all 14 table digests and all six migration rows. No hosted restore or cross-cluster role, provider Auth, Storage, key recovery, RPO or RTO proof exists. Supabase [database backups](https://supabase.com/docs/guides/platform/backups) cover Storage metadata only. Object content requires independent recovery.

### Open decisions

Obtain school approval of permission allocation, operator authority and exceptions, identity proof governance, correspondence and recovery rules, calendar and fiscal policies, receipt numbering, posting and reversal matrices, employee departure and retention, statutory review and backup objectives. The manual bank proposal still needs approval of recording windows, unavailable or negative observations, correction authority, closing exceptions, discrepancy treatment and delivery recovery. The existing approval port also needs agreement on canonical encoding, timestamp precision, identity and destination generations, typed non-posting results and revocation handling. None of these decisions can be inferred from a passing S3 test.
