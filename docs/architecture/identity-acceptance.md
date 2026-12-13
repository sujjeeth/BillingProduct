# S3.2 local identity acceptance · 13 December 2026

The verified parent is [PR #7 merge c57a837](https://github.com/sujjeeth/BillingProduct/commit/c57a837181ed32770a97f20b53ad73b72a7a2827). Its [hosted integration workflow](https://github.com/sujjeeth/BillingProduct/actions/runs/49063148533) completed successfully. Twelve fetched branches had no competing V4. Hosted acceptance of feature/shared-identity-schema requires separate push and PR checks after publication.

[Release V4](../../src/main/resources/db/migration/V4__shared_identity.sql) has Flyway checksum `2053485291` and LF SHA-256 `7249826196cc76f9c98d8617096168fc45a9774bde1769019253e154b1cf853c`. All prior migrations are unchanged. The reference catalog retained every earlier entry and added 107. Thirteen physical business tables now match the [registry](migration-registry.md). No production data was used.

## Executed locally

| Gate | Evidence |
|---|---|
| Build controls | Maven 3.9.11 verified by bootstrap, Java 21. Bootstrap 21, resolution 13, Flyway 10, cache policy 10 and scan-evidence 2 passed |
| Graph | Original five plan tests plus the new implemented-table comparison passed. 104 tables, 237 explicit references, ten ER diagram blocks, 30 numbered rules |
| Maven | Normal clean verify passed 72 tests. 13 unit, 39 FoundationIT, 11 MigrationIT and 9 IdentityIT. All 58 earlier cases retained, 14 additional tests, no failures, errors or skips |
| Inventory | The initial offline build omitted the online-only CycloneDX goal and failed the evidence check. The normal build generated the 153-component inventory. Keep the standard workflow invocation |
| PostgreSQL | 21 business assertions. Two concurrent transactions succeeded with zero failures. A retained 20.00 and B retained 100.00 |
| Local Newman | Separate PostmanRun executed 37 requests and 111 assertions with zero failures |
| Workflow | actionlint 1.7.12 passed against the unchanged verification workflow |

The [mandatory checker](../../ops/check-reports.py) requires each new case by name. [Gate fixtures](../../ops/test-gates.py) exercise a missing identity report. Hosted CI already invokes Maven verify, both checkers and the plan tests. The independent local Newman run remains separate.

## Scenario coverage

F denotes [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java), I denotes [IdentityIT](../../src/test/java/com/schoolbilling/IdentityIT.java) and M denotes [MigrationIT](../../src/test/java/com/schoolbilling/MigrationIT.java). A scenario may exercise several assertions within one test. Bootstrap writes are synthetic fixtures in isolated PostgreSQL. Verifier comparisons use a fixture transaction to test the query while actual runtime access remains denied.

| Case | Executed assertion | Deferred work |
|---|---|---|
| 01 Accountant | F `identifiesOnlyByVerifiedSubjectAndKeepsAttributionInternal` resolves the original account, school and membership. Only the existing three fields leave the API | Fine-grained operation permission |
| 02 Unknown subject | F same test denies an unknown UUID with otherwise matching claims | — |
| 03 Duplicate subject | I `immutableLinksRequireTrustedReviewerAndValidProof` observes 23505 | — |
| 04 Duplicate link | I same test rejects a second proof for one user | Trusted supersession process |
| 05 Multiple accounts | I `samePersonAcrossAccountsCannotEstablishIndependence` maps two different active users to the same verified proof | Independent real-world proof collection |
| 06 Self-approval | I same test returns SAME_PERSON for both requester accounts against the same contact. A mismatched actor link is unresolved | S5 restricted session and actual decision refusal |
| 07 Same name | F signed claims with identical names retain distinct subjects and scoped membership | Real identity vetting |
| 08 Shared address | F matching email and phone confer no rights | Contact channel verification |
| 09 Email change | F changed email leaves the membership response unchanged | Provider change process |
| 10 Phone change | F changed phone leaves the membership response unchanged | Destination rotation |
| 11 Inactive account | F `rechecksMembershipSchoolAndUserStatus` blocks a valid prior token after deactivation. I tests operator revocation | Administrative command |
| 12 Inactive membership | F same test denies the inactive assignment | — |
| 13 Employment departure | I `schoolQualifiedEventsPreserveHistoricalActorAfterDeparture` explicitly deactivates an assignment and preserves history | HR departure, notification and revocation orchestration |
| 14 Correspondent replacement | I `ambiguousUnverifiedAndRetiredContactsCannotEstablishIndependence` checks single active authority, supersession and stale denial | Independent recovery and session invalidation |
| 15 Principal replacement | I `principalReplacementRetainsHistoryAndNeverGrantsDecisionAuthority` verifies terminal predecessor and recipient-only scope | Report access and delivery |
| 16 Past attribution | I joins the original audit, inactive membership and operator-attributed event after account suspension | Job and multi-actor audit expansion |
| 17 Multiple schools | F `multipleSchoolsRequireIndependentActiveAssignments` verifies two independent memberships and scoped deactivation | — |
| 18 Foreign school | F same test and `deniesUnknownSchoolAndOtherSchoolApi` deny unassigned access | — |
| 19 Composite FK | I event with a foreign membership fails with 23503 | — |
| 20 Missing context | I comparison returns UNRESOLVED. F `missingContextDeniesReadsWritesAndIdentityEnumeration` verifies runtime isolation | — |
| 21 Pool reuse | F `reusedConnectionResetsOnCommitAndRollback` and `clearsAllScopeKeysAfterServiceCommitRollbackAndDenial` pass | Hosted session-pool parity |
| 22 Concurrent account creation | I `concurrentCreationAllowsOneAccountPerSubject` observes exactly one success and one 23505 | — |
| 23 Concurrent link | I `concurrentLinkingAllowsOnlyOneReviewedMapping` observes exactly one success and one 23505 | — |
| 24 Reassignment | I rejects edited auth subject, membership user, proof, prior contact person and invalid reviewer | Dual-control reconciliation |
| 25 Ambiguous legacy | M sees no inferred links. I rejects missing or unrecognized assurance with UNRESOLVED | Human proof review |
| 26 V4 failure | M `populatedV3RollsBackFailedIdentityUpgradeAndRetainsAttribution` forces a function collision after table creation. 42723, no new tables, three history rows, original state retained | — |
| 27 Populated V3 | M removes only the fixture collision, applies the same V4 once, validates, repeats with zero pending and compares all nine original tables including audit | Staging restore |
| 28 Fresh install | F `migratesEmptyDatabaseAndValidatesSecondStartup` applies all four versions. I verifies the release count | — |
| 29 Missing policy | M observes rejected startup with missing actor policy. F `readinessRejectsIdentityControlDrift` verifies DOWN then recovery | — |
| 30 Excessive privilege | I `runtimeCannotReadOrAdministerProtectedIdentities` rejects reads, DML and DDL. I `unresolvedAssuranceAndAccidentalGrantsFailClosed` proves restrictive RLS despite temporary SELECT on populated tables. F detects the grant | — |
| 31 Historical deletion | I rejects deletion of user, membership, actor link, contact, operator and event | Reviewed retention process |
| 32 Drift | M `rejectsIdentityPolicyPrivilegeAndTriggerDrift` rejects altered V4 checksum, missing FK/index, modified function privileges or mode, trigger or RLS drift. Existing unexpected migration tests remain required | — |
| 33 Invalid JWT | F rejects expired, malformed, wrong issuer, audience, algorithm, missing assurance and invalid signature | — |
| 34 Previously valid token | F revokes one membership and reuses the same token. Only the other school remains accessible until account suspension | — |

## Final local artifacts and hosted gates

The local run keeps the sanitized security report, inventory, digest manifest and run summary in `tmp/s32/evidence/`. Confirm the summary matches the candidate and the final runtime build. The report checkout identifies the parent for uncommitted work. The source scan covers nonignored new files as well as tracked files. History covers fetched Git references. The packaged SBOM, restricted container lifecycle, full reviewed Maven inventory and all four blocking security checks are required.

Production operations remain closed pending the [identity controls](shared-identity.md), independent review, hosted verification, isolated Supabase role, TLS and RLS parity, recovery rehearsal and coordinated cutover. No employee workflow, job actor, endpoint for approvals, OTP or production correspondent authentication has been tested or enabled.
