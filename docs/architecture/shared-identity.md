# Shared identity · S3.2

[Release V4](../../src/main/resources/db/migration/V4__shared_identity.sql) implements four existing dictionary entries. At V4 the application had 13 of 104 designed business tables. The [current registry](migration-registry.md) includes V5 permissions and V6 policy changes, with 14 implemented and 90 planned. No new credential, employee, contact channel, session or permission store is introduced.

## Which identity belongs where

| Identifier | Meaning and authority |
|---|---|
| `app_users.auth_subject` | UUID authenticated under the single configured Supabase issuer. Global uniqueness is unchanged. A JWT still requires verified signature, issuer, audience, expiry, subject syntax and AAL2. A changed name, email or mobile number cannot select a different account |
| `app_users.id` | Stable local account. One account may hold separately authorized memberships. Deactivating the account closes every school on the next resolution |
| `school_memberships.id` | Accountant attribution within one school. Unique assignment per school and user. Deactivate the assignment to remove access to just that school. Existing audit remains linked through both keys |
| `platform_operators.id` | Global onboarding or contact-verification capability, unique by user and capability. A revoked assignment is terminal. Holds no automatic school entitlement. It is independent of the accountant interface |
| `actor_identities.id` | Immutable reviewed link to one account. One link per user. A second account for the same human has a different link ID but must carry the same verified person proof |
| `membership_events.id` | School-qualified append-only record with membership, responsible onboarding operator, change code and protected before/after digests. Supports ASSIGNED, DEACTIVATED and REACTIVATED. New permission codes need a reviewed extension |
| `management_contacts.id` | One school-specific version of a correspondent or principal recipient. A person_key groups versions. Neither a school login nor an employee record is required. Previous versions remain for attribution |

V4 also protects the original user and membership rows with update/delete guards. It changes no existing fields or values. V1 account and membership status remain ACTIVE or INACTIVE. The invoker trigger permits these lifecycle updates while rejecting reassignment or deletion. Onboarding and contact reviewer capabilities require active operator and user records. An operator cannot link their own user account. The trusted process must also rule out a second operator account for the same person.

Contacts start PENDING without verification metadata. Only a VERIFY_CONTACT operator can be recorded on activation. An ACTIVE contact may become SUPERSEDED or REVOKED. A later version must preserve the previous school, person, kind and proof. Changing the person requires a separate lineage. Partial unique indexes prevent two active correspondents at one school or two active versions of a person_key. The design permits multiple principal recipients with different keys. Replacement tests exercise record lifecycle only. Independent signatory evidence, dual control, protected destination changes, notification and invalidation of outstanding sessions remain future work.

## Application boundary

[SchoolAccess](../../src/main/java/com/schoolbilling/tenant/SchoolAccess.java) retains the existing read and write contract. The two new accountant callbacks use [the same transaction](../../src/main/java/com/schoolbilling/tenant/infrastructure/DatabaseSchoolAccess.java) to resolve the current signed subject, requested school, active membership, role and account. The internal callback receives the account UUID and status plus the membership. Keep these values inside the verified transaction. Never serialize them into an API response. The `/api/v1/me` projection remains school ID, membership ID and role. Revocation takes effect on the next resolution even with an otherwise valid bearer token. In-flight operations require separate final authority checks for future sensitive commands.

[PersonComparison](../../src/main/java/com/schoolbilling/auth/PersonComparison.java) is a transaction-only JDBC comparison for a future isolated verifier. It binds the exact requested school, transaction scope, active accountant membership and user, reviewed actor link and active correspondent version. Only the equality result leaves PostgreSQL. SAME_PERSON and UNRESOLVED veto independence. DIFFERENT_PERSON is only one prerequisite. Propagate database failures and abort. The verifier must lock the trusted frozen request and current authority and verify its own session before a decision. No application service, endpoint, runtime permission, correspondent session or OTP flow is enabled.

### Proof assumptions requiring approval

Use one restricted, version-controlled HMAC-SHA-256 scheme over a canonical independently verified person identifier, with a separately protected key and the same comparison domain across accounts and recipients. Never derive the identifier from a name, phone, email, employee number, issuer subject or account UUID. V4 requires 32 bytes. The comparison accepts only the `TRUSTED_REGISTRATION` assurance code for the requesting link. Other well-formed assurance codes are unresolved. The code is a proposed technical convention. A stored digest or code alone cannot establish how an identity was verified.

Before provisioning real links, approve the evidence sources, normalization, collision and alias review, assurance requirements, approved reviewer roles, recovery, key custody and retention. There is no per-row key epoch field in the approved dictionary. Block comparisons and provisioning during rotation or whenever proof compatibility is uncertain. An approved forward migration and independent review must address mixed epochs, corrections and supersession. Never overwrite an actor link to bypass the one-user constraint. No production comparison path can be enabled while this trust model is unsettled.

## Database access and attribution

All four tables are owned by finance_owner. RLS is enabled and forced even for the two global tables. Each has an explicit restrictive runtime policy with false read and write predicates and no permissive policy. No runtime identity administration, direct read, DDL, or execute grant is added. The V1 scoped identity bootstrap projection remains available. Event FKs use `(school_id,membership_id)` for the tenant parent and direct UUIDs only for global targets. RLS still hides populated tables under a simulated accidental SELECT grant.

The six history triggers use a single SECURITY INVOKER function with a fixed pg_catalog search path, qualified references and owner-only execution. No privileged provisioning service ships here. Only trusted synthetic fixture setup uses the local bootstrap administrator. The proposed command boundary must derive the operator ID from a fresh trusted principal, authorize the purpose and insert history and state atomically. The database validates the referenced actor and constraints. It cannot infer the human behind an administrative SQL session. A bare administrative status update does not generate an event automatically.

Retain accountant attribution in audit_logs. Operator-attributed changes use membership_events. Future job attribution requires the approved workflow_submissions and multi-actor audit expansion. Do not impersonate an accountant or reuse an operator to represent a job. No credential, raw proof input, contact address, OTP or token belongs in these tables, logs or evidence.

## V3 upgrade and administrative reconciliation

1. In an approved isolated environment inventory account, unique subject, school membership and historical audit counts. Verify a restorable backup and validate the V3 history first. Protect all exports. This change was tested with synthetic data only.
2. Quiesce V3 instances and workers. V3 expects exactly three successful versions and V4 expects four. Use the controlled [release procedure](migration-foundation.md#upgrade-and-recovery). Preserve every account ID, auth_subject, membership ID, school association and audit reference. V4 adds empty identity tables. No inference or automatic account merge occurs.
3. Compare the pre-upgrade rows and audit references under audited authority. A missing actor link is unresolved. Existing active accountants may continue the current interface. Block separation-sensitive operations until evidence exists. Quarantine conflicting or missing issuer mappings for independent review. Suspend affected accounts or memberships through the authorized process if their rights are uncertain.
4. For future reconciliation require independent evidence and approval, resolve the exact account and reviewer, verify capability, and record a controlled, correlated change with an approved provisioning procedure. For aliases, create separate account links to the same verified proof. Reject mismatches and ambiguous identity. Confirm the operator, subject and contact version again before committing. No production reconciliation procedure is deployed in this release.
5. Revalidate Flyway, the 316 catalog entries, runtime and readiness. Restore traffic only after checks pass. On a failure retain the previous release, verify transactional rollback and investigate. Never rewrite history or auto-repair checksums.

## Historical S3.3 entry gate

Ready to design and test server-owned operation permissions, scoped operator provisioning and event history. The minimum next review must settle capability vocabulary, dual control, authoritative lifecycle commands, grant/revocation concurrency and audit evidence. Employee association, S5 correspondent authentication, principal delivery, full approval persistence, multi-actor audit, idempotency, workflow execution and financial posting remain gated. See [developer handoffs](persistence-handoffs.md) and [test evidence](identity-acceptance.md).
