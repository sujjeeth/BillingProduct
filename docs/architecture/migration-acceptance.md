# S3.1 local verification · 13 December 2026

Baseline [3ff90e9](https://github.com/sujjeeth/BillingProduct/commit/3ff90e94ff3e18f72a4f7dad6e035c1e13958aa2) on backend-dhanusri passed [integration run 49013438912](https://github.com/sujjeeth/BillingProduct/actions/runs/49013438912). The local feature/shared-database-foundation working copy adds V3. The baseline run supplies no hosted result for these changes.

## Local evidence

| Verification | Observed result |
|---|---|
| Maven bootstrap, resolution, Flyway runtime, cache policy, scan evidence fixtures | 21 + 13 + 10 + 10 + 2 passed |
| Migration plan | Five offline tests passed. Compared all 11 fetched origin branches. Ten contained the same V1/V2, frontend contained neither. No competing V3 found |
| Architecture | 104 dictionary entries, 237 explicit references reconciled against ER text, ten diagram blocks, 30 numbered rules. Nine implemented tables and 95 future. No new business tables |
| Java 21 clean verify | 13 unit and 45 integration tests passed, zero skipped, errors or failures. All 46 original names plus three contract tests and nine database tests required |
| Mandatory evidence | Complete reports and CycloneDX inventory accepted. Eight negative cases rejected, including missing MigrationIT and missing SBOM |
| Disposable SQL business scenarios | 21 assertion notices passed. Two concurrent transactions completed, zero failed. Remaining A 20.00 and B 100.00 |
| Newman | Separate PostmanRun passed 37 requests and 111 assertions with zero failures |
| Pinned container | Fresh build. Offline info and migrate/validate with 722 reviewed artifacts. Staging queries on local fixtures, restricted probes, outage and recovery, image identity, log check and graceful shutdown passed |
| Workflow | actionlint passed on unchanged verify.yml |

Run the same commands as [verify.yml](../../.github/workflows/verify.yml) from a clean build. Additionally run `mvnw.cmd -B -ntp -Dtest=PostmanRun test` with the local Newman tools. The test runner adds a separate report. It does not change the clean suite count. Check `target/newman-summary.log`, both Maven report directories and `target/classes/META-INF/sbom/application.cdx.json`.

For the local security gate, use an exact copy of tracked and nonignored new files plus that SBOM, the actual full Git history and the rebuilt image. Enable the existing history path for the local run. Retain sanitized `target/security-evidence.json` and `target/s31-verification.md` outside version control. Verify each of source, history, dependencies and image completed successfully with fresh databases. The checkout field for uncommitted changes identifies the parent. Compare the recorded working-tree digest and image ID too. Security acceptance requires those results and a clean whitespace check. Hosted verification must repeat on the eventual feature commit and PR against backend-dhanusri.

## Executed edge cases

F = [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java), M = [MigrationIT](../../src/test/java/com/schoolbilling/MigrationIT.java), C = [MigrationContractTest](../../src/test/java/com/schoolbilling/shared/persistence/MigrationContractTest.java), P = [migration plan tests](../../ops/test-migration-plan.py). Several methods exercise independent failure fixtures. These rows identify scenarios, not additional test counts.

| Case | Test and result |
|---|---|
| 01 Empty install | F `migratesEmptyDatabaseAndValidatesSecondStartup` applied three, validated and repeated with zero pending |
| 02 Earlier releases | M `upgradesPopulatedV1ThroughBothViews` applied two. M `upgradesPopulatedV2AfterInterruptionAndSerializesMigrators` applied one |
| 03 Historical checksum | F `detectsMigrationDrift` failed validation and readiness after changing V1 checksum. C `rejectsHistoricalEditsAndMissingFiles` detected a newline-only file edit |
| 04 Missing migration | M `rejectsMissingUnexpectedAndMisidentifiedHistory` removed V2 history. C also removed its packaged script. Both rejected |
| 05 Unexpected migration | M same history test rejected extra unversioned history and an unexpected version. C rejected an extra file |
| 06 Missing table | M `rejectsTableColumnAndIndexDrift` rejected missing sections |
| 07 Unauthorized table | M same test rejected extra table, sequence, index and view |
| 08 Missing tenant FK | M `rejectsMissingUnvalidatedOrSingleColumnTenantKeys` rejected missing, single-key and unvalidated constraints and disabled FK triggers |
| 09 Cross-school FK | F `rejectsCrossSchoolCompositeForeignKey` rejected foreign membership with SQLSTATE 23503 |
| 10 Policy missing | M `rejectsPolicyDefinitionAndForceDrift` rejected missing policy, changed command predicates, wrong role and extra policy |
| 11 RLS off | M same test rejected DISABLE ROW LEVEL SECURITY |
| 12 Force off | M same test rejected NO FORCE. F `refusesUnsafeDatabaseChanges` also observed readiness down then recovered |
| 13 Excessive privilege | M `rejectsPrivilegesOwnershipAndRoutineDrift` rejected excessive column, PUBLIC and history access. F checked BYPASSRLS |
| 14 Wrong owner | M same test rejected changed table, schema and view owners, a filtered view and an unapproved SECURITY DEFINER function |
| 15 Failed DDL | M `rollsBackFailedTransactionalDdl` observed 22012 after creating a probe table. Table absent, history unchanged, validation passed. Test-only temporary script |
| 16 Concurrent migration | M V2 upgrade synchronized two actual Flyway runners. Together they executed V3 once |
| 17 Duplicate ID | P `test_duplicate_identifiers_and_unversioned_sql_rejected` and C `rejectsDuplicateOrOutOfOrderVersions` blocked duplicate scripts and repeated registry rows |
| 18 Out of order | C same test rejected swapped rows before application. M rejected a changed installed rank. Flyway fixtures disable out-of-order execution |
| 19 Database unavailable | M `unavailableDatabasePreventsMigration` denied connections with 55000 then restored access and attested |
| 20 Incomplete startup | M V2 upgrade launched the real application and required the foundation startup failure before upgrade |
| 21 School preservation | M both upgrades compared every row in the nine populated tables in deterministic order |
| 22 Other school | F `runtimeCannotSelectInsertUpdateDeleteOtherTenant` and `deniesUnknownSchoolAndOtherSchoolApi` passed |
| 23 Missing context | F `missingContextDeniesReadsWritesAndIdentityEnumeration` passed |
| 24 Connection reuse | F `reusedConnectionResetsOnCommitAndRollback` and `clearsAllScopeKeysAfterServiceCommitRollbackAndDenial` passed |
| 25 Runtime DDL | F `runtimeIsRestrictedAndAuditAppendOnly` denied role changes, CREATE, ALTER and audit mutation |
| 26 Interrupted upgrade | M V2 upgrade held the view lock, observed 57014, verified two history rows, original three-column view and data, then safely retried |
| 27 Audit history | M seeded two historical audit rows for each prior release and verified full equality through upgrade |
| 28 Contract mismatch | C `rejectsMalformedRegistryAndVersionMismatch` rejected inconsistent SQL identity. M rejected a V2 database under release 3 |
| 29 Invalid registry | C same test rejected malformed checksum and unregistered packaged SQL |
| 30 Developer collision | P `test_same_number_on_two_branches_requires_joint_resolution` used controlled branch maps with different filenames or bytes for one number. Real fetched refs had no collision |

The SQL business probes use a disposable model. They do not certify production behavior for the proposed tables. The remaining gates include hosted push and PR checks, independent review, isolated Supabase TLS and role parity, tested backup restore, coordinated cutover and the domain-specific [package tests](migration-foundation.md#package-gates). No staging or production database was migrated.
