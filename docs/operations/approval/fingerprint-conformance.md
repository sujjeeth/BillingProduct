# Bank approval fingerprint conformance

Stage 1.3A.2A · Nishanth · 14 December 2026

The [legacy vectors](implementation-roadmap.md#provisional-canonical-digest) at `d2c6f47` and the [proposed correction vector](https://github.com/sujjeeth/BillingProduct/blob/b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d/docs/operations/manual-bank-verification/approval-change-request.md#conformance-vector-for-cross-team-review) at `b6ab1d0` have different purposes. Retain v1 for existing evidence and routine operations. Only tests read the v2 fixture. No new correction behavior is enabled.

## Fixed oracles

The [test resources](../../../src/test/resources/approval) contain compact UTF-8 JSON with no BOM or trailing newline, except for the readable copy of the published input. The expected bytes were built independently of Java with Python's standard JSON serialization, using sorted keys at every level, unescaped Unicode and compact separators. SHA-256 was computed over those bytes. No test generates its expected bytes or digest from production code.

| Fixture | Bytes | SHA-256 |
|---|---:|---|
| v1-slot | 697 | `e335645d9e4134aed09b436c4103ff6fc3cef648a780a9c9f9ea95149d407e4c` |
| v1-observation | 843 | `fbf95a66d4cc8cb9b3f355159e21c9313154f3cbfea86f6076ce9222321a5512` |
| v1-correction | 906 | `e90985524d4ad9cac0d9346541e5acc93b276a638d343a6157fe19d8d9cf4d33` |
| v1-unicode | 905 | `ba244f7623e37663224a0e3af8becf91a34b482d03846a040ba733e3aac8a263` |
| v2 manifest only | 860 | `94cb5e46b6bdf3285c436a3fa25a75301a5ffb5c65c205d8b671189818911be9` |
| v2-move | 3,337 | `b5d8509cc8f4566cd395df7cf8e272968a96c0394ece5d140bb1d74cb8e5bc16` |

For v1 the routine observation is an additional independent vector derived from the published inputs by omitting correction. The other three hashes match the existing vectors. [LegacyBankFingerprintTest](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/LegacyBankFingerprintTest.java) checks byte equality against the frozen JSON and compares the real `ApprovalVersion.digest()` with each fixed hash. Production exposes only the digest, so its internal byte stream is verified through SHA-256. Keep v1 timestamp formatting and absent correction behavior. Never reinterpret a saved v1 digest or reuse its proof for a different schema.

## Proposed v2 example

Extract the JSON block under “Conformance vector for cross-team review” from the pinned change request into `v2-published.json`. The source uses field presentation order. The fixture verifier orders object keys, sorts closings by day/statement/snapshot ID and reports by run ID/numeric revision/snapshot ID, rejects duplicate tuple identities, checks the supplied manifest digest and compares every encoded byte to `v2-move.json`. The manifest covers only the closings and reports arrays. Reordering does not authorize adding or removing a dependency.

Check lower-case hyphenated UUIDs, UTC times with exactly six fractional digits, two-place INR strings and explicit nulls. Preserve the reason exactly. Distinguish a missing key from a null value and a completed empty dependency search from an omitted array. Reject malformed JSON, duplicate object keys, extra fields, unknown modes or schema, incomplete entries, floating-point numbers in integer fields, excessive precision and stale hashes. The reference checks the published shape. Business eligibility and completeness of the server-discovered set require independent checks.

| Mode | Binding tested |
|---|---|
| AMOUNT | One slot and reservation, exact earlier submitted revision, current effective baseline and next candidate. Only the known fields participate in the sensitivity projection. |
| MOVE_ACCOUNT | Different accounts, same day and slot label, distinct authorities and reservations. |
| MOVE_SLOT | Same account and day, different slot identities, labels and authorities. |
| MOVE_ACCOUNT_AND_SLOT | Published historical example with two close snapshots and independent revision numbers of 1 on both sides. |
| HISTORICAL_FIRST_ENTRY | One slot, absent prior revision and baseline, explicit null predecessor, independent late and historical authority references. Zero is an observed amount. |

[Mode fixtures](../../../src/test/java/com/schoolbilling/approvalnotification/domain/approval/CorrectionModeFixtureTest.java) perturb both sides, actors, request, change, policy, authority, reservation, revision, amount, reason, recipient generation and every closing/report tuple field. Deliberately inconsistent changes test sensitivity. They cannot establish entitlement or eligibility. Only the published combined move has a cross-team v2 byte oracle.

**Open wire decisions.** The published candidate has a null predecessor. The non-null predecessor representation for an in-place correction is unspecified. Keep that relationship in the semantic fixture, omit the unknown field from the AMOUNT projection and refuse full encoding. Obtain an agreed AMOUNT example with a prior rejected revision distinct from the effective baseline. Obtain cross-team vectors for the other three unpublished modes, a remaining source selection, Unicode escaping, signed zero and the tie/duplicate rules for different revisions of the same logical report. Test those across consumers before adopting a production schema. A two-slot move cannot compare its source revision number to a destination-local counter.

Run the existing Java 21 wrapper with `mvnw.cmd -B -ntp clean verify`. Check all Surefire and Failsafe reports. The existing [repository contract](persistence-contracts.md) remains the baseline. See the [V6 decision register](v6-compatibility.md) and [future acceptance scenarios](approval-integration-acceptance.md).
