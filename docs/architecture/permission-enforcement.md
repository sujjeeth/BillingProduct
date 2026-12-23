# S4.1–S4.2 · Permission enforcement and allocation

**Implementation candidate for review.** S4.1 defined the policy. S4.2 enforces current grants at five service entries. Identity bootstrap and two health probes stay usable. **Production deployment is NOT APPROVED.** The five-school pilot still needs reviewed allocations including editor exposure, S4.3 serialization, S4.4 administration, S4.5 combined acceptance, independent review, Supabase staging and onboarding approval.

[Endpoints](#endpoint-contract) · [Guard](#service-boundary) · [Allocation](#allocation-manifest) · [Locks](#write-serialization) · [Administration](#restricted-administration) · [Test plan](#acceptance-matrix) · [Rollout](#release-and-recovery)

## Baseline and limits

PR [#11](https://github.com/sujjeeth/BillingProduct/pull/11) integrated `b6ab1d0853a3279a76da3c0cb99ab2787ad7d01d` into `backend-dhanusri`. [Run 49079893352](https://github.com/sujjeeth/BillingProduct/actions/runs/49079893352) passed the foundation job with 14 unit and 84 integration tests. This is S3.5 evidence. No submitted independent review, authorized Supabase staging result or production approval is established.

- [V1–V6](migration-registry.md) implement 14 of 104 tables, leaving 90 planned. V1 establishes the active identity chain, catalogs and accountant audit. V2/V3 expose migration identity through a view. V4 protects actor links, contacts and history. V5 adds grants and events with **no backfill**. V6 rechecks live membership on six business tables and restricts audit reads to the actor's school, membership and correlation. [Runtime attestation](../../src/main/resources/db/verify_runtime.sql) covers 356 entries including 20 policies and 21 foreign keys. All 14 tables force RLS.
- The [operation matrix](shared-authorization.md#operation-catalog) maps all 80 exact [Java identifiers](../../src/main/java/com/schoolbilling/tenant/Permission.java) to actions and boundaries. The three `LIVE_LOOKUP` values match the [V5 CHECK](../../src/main/resources/db/migration/V5__membership_permissions.sql). The other 77 are unavailable and cannot be stored (66 planned, five account-scoped, four operator, two correspondent). Unmapped actions stay closed pending review of vocabulary, policy, schema, grants, tests and deployment.
- One active `ACCOUNTANT` assignment per school and user. Preserve the issuer's subject mapping and immutable membership attribution. No role inheritance, custom roles, universal administrator, parent or student login. The [runtime login](database-security.md#trusted-transaction) can set custom PostgreSQL settings. RLS limits query scope but cannot establish a person's identity from arbitrary SQL. Protect the trusted process and its credentials. Current business RLS does not enforce V5 grants.

## Endpoint contract

[Spring Security](../../src/main/java/com/schoolbilling/auth/infrastructure/SecurityConfiguration.java) verifies a stateless signed bearer JWT (RS256/ES256, configured issuer and keys, audience, mandatory expiry with no grace after expiration, time checks and canonical UUID subject). All six require AAL2 and live local account, school and accountant membership. A missing or invalid bearer gets 401. Insufficient assurance or membership gets 403. A missing business grant also gets 403 on every protected route below. A valid JWT and membership alone suffice for identity bootstrap.

[OpenAPI](../openapi.json) and both controllers agree. In the table **S** expands to `/api/v1/schools/{school}`. Path IDs are UUIDs. A header cannot override a path. All lists accept `page` 0–10000 (default 0) and `size` 1–100 (default 25). [IdentityController](../../src/main/java/com/schoolbilling/auth/api/IdentityController.java) calls SchoolAccess directly. [SettingsController](../../src/main/java/com/schoolbilling/settings/api/SettingsController.java) delegates the other five to SchoolSettings implemented by [DatabaseSettings](../../src/main/java/com/schoolbilling/settings/infrastructure/DatabaseSettings.java). Each read uses a fresh read-only transaction without a business audit insert. The write uses a fresh read-write transaction. Test IDs reference [current coverage](../qa/api-test-matrix.md). The last column lists regression and follow-up cases. S4.2 tests concurrent read revocation and rollback. S4.3 owns serialization through write commit.

| Method, operation and input | S4 prerequisite | Service, ownership, persistence and success | Existing tests | Additional checks |
|---|---|---|---|---|
| GET `/api/v1/me` · membership · required UUID `X-School-Id` | Membership only | `read` joins subject, school and assignment. 200 schoolId, membershipId, role only | A01–07, N01/05, T01 | Zero grants, then suspend with same JWT |
| GET `S/settings` · settings | SETTINGS_READ | `get` via `read`. JPA SettingsRow by resolved school. 200 displayName, currency, timezone, version. Absent row 404 | S01/03, N02, T02, J03 | Update-only denied, authorized empty fixture 404 |
| PUT `S/settings` · updateSettings · required JSON displayName (nonblank, ≤120) and version (nonnegative int64) | SETTINGS_UPDATE | `update` via `write`. JDBC strips name, compares school and version, increments version, updates timestamp, obtains row ID, appends one mandatory `SETTINGS_UPDATED` audit and rereads in scope. 200 same view. No matching version/row gives 409 | S02, T03, V05–10, J06/07 | Read-only denied before conflict disclosure. Race revocation. Audit failure rolls back |
| GET `S/academic-years` · academicYears | ACADEMIC_CATALOG_READ | `years` via `read`. JDBC academic_years by school ordered by starts_on, id. 200 AcademicYear[] | C01, V01/04, J05 | Deny settings-only access. Distinguish duplicate year names |
| GET `S/classes` · classes | ACADEMIC_CATALOG_READ | `classes` via `read`. JDBC classes by school ordered by display_order, name, id. 200 SchoolClass[] | C02/04, T04, V02, J04/05 | Revoke between pages, isolate duplicate names |
| GET `S/classes/{classId}/sections` · sections | ACADEMIC_CATALOG_READ | `sections` via `read`. JDBC sections by school **and** class ordered by name, id. 200 Section[], including `[]` for absent/foreign class in authorized school | C03, N03, T05/06, V03, J04/05 | Deny before parent lookup, repeat in both schools |

**Infrastructure.** Only GET `/actuator/health/liveness` (livenessState) and GET `/actuator/health/readiness` (readinessState plus foundation verification) are public probes. Keep status-only health JSON, 200 when healthy and 503 when down, no accountant context, operation or business event. H01/02, FoundationIT and smoke cover minimal responses and outage recovery. Preserve configured-origin CORS preflight for API GET/PUT, denial outside the allowed surfaces and normal MVC method handling. Do not expose extra Actuator, documentation or administration routes.

## Service boundary

[SchoolOperations](../../src/main/java/com/schoolbilling/tenant/SchoolOperations.java) in `com.schoolbilling.tenant` wraps [SchoolAccess](../../src/main/java/com/schoolbilling/tenant/SchoolAccess.java). The five public methods in the package-private DatabaseSettings select fixed permissions. The guard requires an authenticated Spring Security JWT, matching subject, AAL2 and unexpired token, including on direct calls. The resource server verifies signatures and claims. A UUID alone never authenticates. Never fabricate an authentication object or accept permission names from clients. `read` uses `readAsAccountant` and `write` uses `writeAsAccountant`. The callback receives only the verified membership after every required grant succeeds.

**Owner decision for S4.2.** Follow S4.1. PUT checks SETTINGS_UPDATE alone before comparing versions, mutating or auditing. The draft's additional SETTINGS_READ check was rejected. GET independently requires SETTINGS_READ. Neither grant implies the other. Without update authority, even a stale edit returns 403. With update authority, a stale version returns 409 and a current version returns the existing full view including currency, timezone and the incremented version. **Keep update-only allocations on hold** pending explicit review of this exposure. P08–09 exercise the distinction only in the disposable fixture.

[DatabaseSchoolAccess](../../src/main/java/com/schoolbilling/tenant/infrastructure/DatabaseSchoolAccess.java) already rejects nested entry and ambient subject, candidate school, resolved school or operator. In one READ COMMITTED transaction it binds `app.subject` and `app.request_school` locally, resolves the active assignment, then binds `app.school_id`. Only the creating thread, open callback and original transaction synchronization may decide. Never reuse a projection, decision, suspended callback, pooled session or JWT claim as a grant.

Use the public service guard for school-bound work. Keep the accountant decision inside it. For instance, `operations.read(subject, school, Permission.SETTINGS_READ, query)` takes a server-defined query that uses the resolved membership on the transaction connection. [ArchitectureTest](../../src/test/java/com/schoolbilling/ArchitectureTest.java) checks the five method calls and restricts raw external SchoolAccess calls to identity bootstrap. [OperationAccessIT](../../src/test/java/com/schoolbilling/OperationAccessIT.java) also calls the service directly and through another bean. There is no proxy-only permission check. Keep [audit](../../src/main/java/com/schoolbilling/audit/infrastructure/DatabaseAuditTrail.java) mandatory on the same transaction.

- Scope every query, parent, mutation, replay and return field to the verified school and resource. Materialize DTOs before exit. No secondary connection, lazy export, caller-supplied permission, nested school switch or frontend authority. Each independent retry, chunk or worker needs fresh authorization through its own approved entry point. Ordinary reads decide immediately before data access and may finish in flight. Sensitive disclosures and writes require the [stronger protocol](#write-serialization).
- `GRANTED` means an unrevoked, RLS-visible row exists for this membership, school and exact permission at lookup. Ownership, state and approval remain separate. `DENIED` includes absent/revoked grants, null or stale callbacks. `UNAVAILABLE` covers known inactive boundaries on a valid actor. `Permission.find` is exact and case-sensitive. Reject unknown/null names and missing mappings, never default to bootstrap. The guard rejects null permissions, unsupported operations and grants used in the wrong transaction mode. A null decision or SQL failure aborts with a generic 500. Only GRANTED may enter protected work. A grant can be revoked after a successful check. The next lookup sees a committed revocation. No commit-time guarantee exists.

### HTTP and frontend behavior

Preserve [Problem Details](../../src/main/java/com/schoolbilling/shared/web/ApiProblems.java), `application/problem+json`, status, title, generic detail, `urn:schoolbilling:problem:<code>`, code, UUID instance and matching server `X-Correlation-ID` / correlationId. Never return or log proof material, submitted values, membership diagnostics, grant lists or SQL.

| Condition | Result and client action |
|---|---|
| No bearer, invalid signature/claims or expired | 401 UNAUTHORIZED with Bearer challenge. Clear private views and reauthenticate |
| AAL1, unknown/inactive/foreign school, missing or inactive user or assignment, denied, revoked, unknown or unavailable action on an existing handler | Uniform 403 FORBIDDEN. Clear stale capabilities and affected data. Recheck selection and bootstrap once, avoid retry loops. No invented routes for unavailable modules |
| Malformed header, UUID, body or page | Preserve 400 BAD_REQUEST and safe field names where supplied. Structural validation may precede the service guard. Unsupported methods retain MVC behavior (N04) |
| Authorized lookup or version miss | Preserve the table's 404, empty list and 409 semantics. Refresh version only with separate read authority |
| Authorization lookup, transaction or guard infrastructure failure | Abort and roll back. Keep current generic 500 INTERNAL_SERVER_ERROR for unexpected service failures. Treat health failure separately. Record bounded internal reason and correlation. No fail-open or speculative write retry |

Existing sessions acquire no grandfathered rights. Re-evaluate on every request even with the same valid JWT. Clear views on logout, school switch and denied access. Disable unknown actions and refresh on selection, resumption and grant change. If needed, separately review a school-scoped, private no-store capability projection such as `{"operations":["SETTINGS_READ"]}` for the current verified member only. It can leak responsibilities and go stale. Never use it to authorize, list other schools or extend `/me` silently. No such endpoint exists.

## Allocation manifest

**Proposed S4.4 control, synthetic data only.** V5 allocated nothing automatically. Inventory every active school, account and membership with its actual approved duties, review existing live and suspended grants separately, then freeze a versioned manifest per school. Include an explicit empty set for intentional bootstrap-only access. Missing inventory, disputed identity or unclear duties block that allocation. Never infer rights from historic use, token, role, another school or job title.

| School | Account | Membership | Verified duty / evidence reference | Proposed exact set | Scoped issuer / independent reviewer | State / verification |
|---|---|---|---|---|---|---|
| A | U1 | M1 | Inspect display settings / duty-01 | SETTINGS_READ | O1 / R1 | Proposed, pending GET allow and PUT deny |
| B | U1 | M2 | Plan classes / duty-02 | ACADEMIC_CATALOG_READ | O2 / R2 | Proposed, pending three lists and settings denial |
| A | U2 | M3 | Maintain display name / duty-03 | SETTINGS_READ, SETTINGS_UPDATE | O1 / R1 | Proposed, pending version and audit checks |
| A | U3 | M4 | No assigned business duty / duty-04 | ∅ | O1 / R1 | Proposed, pending bootstrap and five denials |

1. A restricted inventory owner records stable IDs, snapshot time, current grant IDs, exact desired set, additions, retained IDs and specific revocations. Require a school mandate reference, purpose, validity, manifest version/digest and independent sign-off bound to that exact change. Separate requester, beneficiary, issuer and reviewer. Any change invalidates review. Keep live manifests in controlled storage outside Git.
2. Review reads separately. Withhold update-only allocations. Require explicit approval for each duty and the editor’s access to returned fields before rollout.

3. Use only the restricted command below. Recheck the snapshot under lock, apply the approved delta, preserve history, and attach event references and resulting grant IDs to the execution record. Never silently reinstate a revoked grant by replaying an old manifest.
4. Compare the approved and actual sets of (school, account, membership, permission) **both ways**, including intentional empty memberships. Check active mapping, unique live rows, exact retained/retired IDs, correct issuer and event counts/digests. Investigate suspended grants and every discrepancy. Record reviewer, evidence, reconciliation time and authorized/denied smoke results before marking verified and eligible for activation.
5. New hires, transfers, changed duties and reactivation repeat this process. Start empty, authorize each school separately, recertify periodically and retire access on departure. Never copy previous allocations. No grace grant or emergency accountant bypass.

## Write serialization

**S4.3 proposal.** A V5 lookup and V6 statement checks leave a gap before commit. In an isolated migrated PostgreSQL 17 fixture, `finance_runtime` lacked UPDATE on every column of schools, app_users, school_memberships and membership_permissions. Zero-row `FOR SHARE` checks each returned SQLSTATE 42501. V5 exposes only school_id, membership_id and permission to runtime. The existing invoker triggers lock during administration only. [Locking SELECT requires UPDATE privilege](https://www.postgresql.org/docs/17/sql-select.html). A [shared row lock](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS) conflicts with status and revocation updates. KEY SHARE is insufficient for non-key changes.

**Proposed boundary.** Retain the existing runtime ACLs on tables. Review a single narrowly typed, write-transaction-only [SECURITY DEFINER routine](https://www.postgresql.org/docs/17/sql-createfunction.html#SQL-CREATEFUNCTION-SECURITY) to lock the bound authority rows. Fixed SQL, qualified objects, fixed `pg_catalog, pg_temp` search path, no caller-controlled SQL or identity setters, no data return beyond success/failure. Start with settings update only. Match the exact local subject, candidate, resolved school, membership and server action. Reject operator context, nulls, mismatches and any missing row. The routine locks prerequisites, the existing `decide` remains the application decision.

Use a dedicated NOLOGIN, non-owner of tables, non-superuser, NOBYPASSRLS principal with no runtime membership edge. Minimize column SELECT and locking-required column privileges **only** for that principal. Specify and test its own [forced RLS policies](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) for SELECT and locking UPDATE visibility, with scoped USING and denial of actual new row versions. V6 policies target runtime and do not automatically cover a definer. Deny direct DML paths, proof access and arbitrary lock targets. Revoke PUBLIC execute in the creation transaction, grant only exact routine EXECUTE to runtime. Attest owner, definition, ACLs, policies, roles, defaults and restricted call surface in a new reviewed release. Verify on PG17 and Supabase, including lock contention and cross-tenant denial. No privilege change or routine ships here.

**Alternatives.** A final unlocked SELECT still races. Transaction-level advisory locks could coordinate a closed set of writers without row UPDATE grants, but require every administrative, recovery and maintenance writer to take identical namespaced keys, including absent rows. Uncoordinated SQL would evade them. Prefer real row conflicts. A dedicated settings command could encapsulate locks, mutation and audit together if direct runtime DML is later removed. Both alternatives need separate review. Block activation if the chosen design cannot demonstrate least privilege.

### Lock order and decision point

1. After fresh SchoolAccess resolution, collect immutable candidate keys. In one read-write transaction acquire rows in order **school → users → operator, proof and mandate rows if applicable → membership → live permission → resource authority**. Sort by stable UUID within each class and by exact permission then ID for grants. Resolve all participants up front. Take the strongest needed mode first, using distinct ordered statements. Never rely on join plan order. No lock upgrades, skipped rows, savepoint release of the guard or external calls under lock.
2. Business writes take SHARE on each authority row. Administration prelocks the same parents in the same order **before** executing V4/V5 trigger-bearing DML. Take UPDATE on changed rows. Grants, revocations and scope changes serialize on the membership with UPDATE, including the first grant where there is no child to lock. Revoke by original grant ID. For a status change lock its row exclusively. Global user suspension locks the user directly without later acquiring schools. School suspension locks the school first. Retire affected grants in ordered scoped transactions while suspended. Reactivation exclusively locks the parent and checks all its assignments again. Never restrict a global check to one school.
3. After any wait, use a **fresh statement** at [READ COMMITTED](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED) to re-resolve current keys and states. The routine compares candidate and locked grant IDs internally. Never expose grant history to runtime. Abort on changed binding, absent or replaced required grant, or lost authority. For settings, lock the scoped settings row after authority and retain the versioned update and mandatory audit. Before effects, recheck the locked subject, active user, school, assignment, role and exact grant through `actor.decide` in the original transaction. Recheck target scope, expected version and any other preconditions under their locks. Never authorize from the pre-lock snapshot.
4. **Linearization point for authority** is the successful final live decision with all required authority rows locked and verified. Keep locks through commit or rollback. Visibility of the effect and effectiveness of revocation each begin at their own commit. No promise of cancelling an already guarded write. Abort the entire command on unexpected state, timeout or error. Disallow authority changes inside the business transaction.
5. Proposed initial test limits are 1 s per lock wait, 3 s per statement and 5 s total transaction budget, with a bounded request deadline including pool wait. Enforce remaining time on each step and cancel/roll back on expiry. Tune under load before approval. On 40P01/40001 retry at most once with jitter **only** for a proven idempotent whole command within the original budget and with fresh authentication, transaction and decision. No automatic settings PUT replay. Unknown commit requires authorized reconciliation. Never retry a denial as a transient failure.

| Order | Required outcome |
|---|---|
| A · revocation commits before guard | No active grant at recheck. Deny, no change or success audit |
| B · writer guards first | Revoker waits or times out and rolls back. Writer may commit once if valid. After a subsequent successful revoke, new calls deny |
| C · waiter observes changed authority | Re-read after the wait, reject stale scope or status. A rolled-back revocation alone removes no rights |
| D · guard fails or times out | Roll back, report generic failure, release locks and discard unusable connections |
| E · retry after revocation | Resolve from scratch. Deny even with an old JWT, callback, idempotency key or prior result |

## Restricted administration

**S4.4 proposal, no provisioning endpoint or login today.** Use a separate authenticated control plane with purpose-specific command execution, isolated credentials and independently reviewed database rights. No raw operator DML, runtime membership in privileged roles, owner login or DBA-based application path. Require current active operator account and ONBOARD capability **plus** externally established, revocable authority for this school and action. The school mandate source, its transactional binding and governance are unresolved. Fail closed until approved and coordinated with the same locks. Never treat `app.operator_id`, `app.school_id` or an operator record as authentication.

- Authorize each grant, revocation, replay and history read. Verify distinct trusted people for target, issuer and independent sign-off under a common proof scheme and key epoch. Reject self, aliases, unresolved or disputed proof, expired mandate and replay against changed state. [V4 identity](shared-identity.md) and V5 check operator/target constraints. They cannot prove school delegation or a second approval. Keep approval evidence bound to the exact manifest and command. Do not reuse accountant or correspondent authority.
- Under the common guard set local operator and school from authenticated scope. New grant ID, exact code, matching composite school/member, active target and one live row per tuple. Serialize concurrent attempts and retain the unique index. Return the same authorized receipt only for identical recorded intent, otherwise conflict. No duplicate success event.
- Revoke the expected active ID once with `revoked_at IS NULL`. A zero-row retry must verify prior disposition before reporting an already completed action. Never revoke a replacement. V5 records server times and appends PERMISSION_GRANTED or PERMISSION_REVOKED with operator and digests atomically. Roll back both on error. Preserve immutable history, restrict history projections, separately correlate command, reviewer, reason and outcome.
- Allow suspension even with live grants. Revoke while inactive under verified authority. Block reactivation until old grants retire, then require fresh review and new IDs. Operator departure prevents new actions and prompts review of previously issued grants. Membership changes need explicit ASSIGNED, DEACTIVATED or REACTIVATED events in the same transaction. Bare status updates provide no such automatic record. Define separate evidence for account and school changes.
- The future command principal must satisfy invoker trigger queries, row locks, event inserts and complete reactivation checks under forced RLS. A filtered view that misses surviving grants is unacceptable. Verify minimum privileges, denial of direct access and attestation before release. If trustworthy revocation or proof recovery is unavailable, keep access suspended and escalate to independent governance.

## Financial and approval boundaries

Future contract only. For each sensitive accountant command follow the [business rules](business-rules.md) and [central posting protocol](posting.md#command-transaction).

1. Authenticate the actor, verify current school membership and establish trusted transaction context through SchoolAccess. Never impersonate a requester in a worker or decision service.
2. Require the exact operation, school-owned targets and field scope. Validate period, source state, allocations, exact INR (BigDecimal, finite numeric(19,2), no excess paise), intent and required independent approval.
3. Lock authority, idempotency and applicable financial state as below. Recheck all prior conditions under lock, including contact generation, frozen terms, request revision, expiry and unused approval. Never disclose a stored result before fresh authorization.
4. Only the owning command may perform the operation. S8 alone posts balanced double-entry events. Commit source, allocations, journal, required receipt, application result, audit, idempotency result and outbox atomically. Roll back together. Publish after commit. Corrections require authorized linked reversals or replacements. No direct book edits or automatic payouts.

**Order to ratify before joint implementation.** The [S3.5 outline](shared-database-acceptance.md#s4-entry-contract) lists signatory/request before period. Detailed posting and [manual verification](../operations/manual-bank-verification/README.md) require day fences before approval effects. Use the common S4 authority prefix, then intent, school posting counter when applicable, fiscal year, days by date and ID, affected slots by UUID, publication fences (including gaps) and report heads, request/version, contact, session/challenge, decision/application, financial accounts, ordered sources/allocations and sequence last. Acquire all involved keys at each rank in stable order. Decision-only and rotation paths skip unused ranks and cannot take an earlier lock later. Rediscovering an earlier dependency requires rollback and a fresh attempt. Freeze references before locking and validate them again afterwards. No mixed ordering. This proposal changes no executable command.

**Independence.** [PersonComparison](../../src/main/java/com/schoolbilling/auth/PersonComparison.java) belongs inside a restricted verifier transaction, unavailable to runtime. Match the exact active school, requester membership, reviewed person link and correspondent version. SAME_PERSON and UNRESOLVED veto. DIFFERENT_PERSON satisfies only identity separation. Require S5 independent authentication, current mandate, verified recipient, bound decision/action, session and challenge, immutable request digest and target revision under lock. A requester grant, email delivery or principal status never approves or applies anything. [Decision](authorization.md) and one-time application have separate authority. No OTP or correspondent implementation here.

### Manual bank evidence

All five account-scoped identifiers remain unavailable. For every accountant action, read, replay and later effect check the school, membership, exact current operation and linked [bank_account_permissions](dictionary.md#bank_account_permissions) for each active school BANK account. That relation and financial_accounts are planned. A book read never confers observation rights.

| Future step | Required boundary |
|---|---|
| Request MORNING or EVENING observation | BANK_SLOT_REQUEST and APPROVAL_REQUEST_CREATE. Freeze school, account, day and slot. Independent approval and separate application authorize that slot |
| Enter and submit | BANK_OBSERVATION_DRAFT for own/delegated editable draft. BANK_OBSERVATION_SUBMIT and APPROVAL_REQUEST_CREATE for sealed evidence. The server creates the exact review in the submission transaction. Require applied slot authority at submission and applicable late authority. Freeze amount, time, recorder and revision |
| View | BANK_OBSERVATION_READ plus account scope. Separate book balance, observed amount, cutoff, verification, discrepancy and effective revision. Missing is never zero |
| Verify exact revision | S5 restricted correspondent APPROVAL_APPROVE or APPROVAL_REJECT on frozen review. Verify independence from both recorder and requester. Only successful application makes evidence effective |
| Request correction | BANK_CORRECTION_REQUEST and APPROVAL_REQUEST_CREATE. Preserve prior evidence. Freeze reason, predecessor, expected versions and both account scopes and reservations for a move. Require vacant authorized destination and additional historical authority where applicable |
| Approve or reject correction | Independent exact-version decision. Rejection leaves prior effective evidence unchanged. Changed terms need new review |
| Apply approved correction | Dedicated daily operations command, no accountant apply identifier. Recheck authority, decision, both slots, close/report dependencies and effective baseline. Apply once atomically or mark stale without changing evidence. Preserve correction lineage |

No external bank connection, bank credentials, banking OTP collection, payment initiation or withdrawal. Observations, decisions, discrepancies and corrections never create journals. Any accounting correction needs a separately approved posting command.

## Developer handoffs

- **Sujjeeth** owns the guard, allocation governance, lock order, release attestation and migration numbering. Coordinate [shared persistence](persistence-handoffs.md) and require independent review.
- **Nishanth** should integrate against the six authenticated operations and [HTTP behavior](#http-and-frontend-behavior). The [frontend adapter](https://github.com/sujjeeth/BillingProduct/tree/6506d58cc91c50e337bd73c4a579199ce2af526c/src/features/auth) and [V2 approval domain](https://github.com/sujjeeth/BillingProduct/blob/caae12d63c68941ae723a8c9eb024dc5fb8ca0c1/docs/operations/approval/v2-domain.md) provide no deployed authority. Reconcile the branch’s V1/V2 migrations with V6 before integration. On withdrawal block further use, preserve completed decisions and reauthorize receipt access. Pair APPROVAL_REQUEST_READ, APPROVAL_REQUEST_CREATE or APPROVAL_REQUEST_CANCEL with current target rights, school-qualified references, original requester as applicable, and frozen versions. Test 403 before disclosure and exact account/revision restrictions above. Keep independent S5 verifier, S6 contact/job audit, S7 intent/outbox and typed application results as dependencies. Never apply from a UI status.
- **Dhanusri** should separate EMPLOYEE_READ and VENDOR_READ from create, update and archive. Use restricted projections, school plus ID, expected version and immutable history. Masters grant no login, payroll or payment rights. Test ledger read, salary terms, accrual, pay and correction requests independently. Separate direct expenditure, invoice recognition, payable view, settlement and credit requests. Never expense a settled invoice twice. Use same-code masters across two schools, foreign IDs, revoked grants, competing versions, rollback and immutable receipt fixtures. Run [approval races C1–C8](https://github.com/sujjeeth/BillingProduct/blob/caae12d63c68941ae723a8c9eb024dc5fb8ca0c1/docs/operations/approval/approval-integration-acceptance.md#race-matrix--risk-01) in both orders when persistence is available. Keep commands unavailable pending DDL, field/archive policy, S5 where required, S6 audit, S7 replay/outbox and S8 accounting.

### Reusing the guard

Keep N-AP1 and D-M1 domain rules independent. A future application service can inject SchoolOperations and supply a server-owned query scoped by `member.schoolId()`. These **illustrations all deny today**. They confer no write, approval, payment or posting rights.

```java
operations.read(subject, school, Permission.STUDENT_READ, students);
operations.read(subject, school, Permission.FEE_LEDGER_READ, feeLedger);
operations.read(subject, school, Permission.EMPLOYEE_READ, employees);
operations.read(subject, school, Permission.VENDOR_READ, vendors);
operations.read(subject, school, Permission.APPROVAL_REQUEST_READ, requests);
```

Use [OperationGrants](../../src/test/java/com/schoolbilling/OperationGrants.java) only inside disposable LocalFoundation tests. Start with zero grants. Issue only the needed live actions, revoke against the same school and member, retry the same signed JWT and compare committed settings, version and audit independently. Retire the test operator's grants between cases. The normal seed contains no grants. See [Newman instructions](../../qa/postman/README.md).

## Acceptance matrix

**S4.1 design scenarios.** S4.2 exercises 01–15, 18, 19 and 34 through [guard tests](../../src/test/java/com/schoolbilling/SchoolOperationsTest.java), OperationAccessIT, existing regression suites and the runtime smoke check. For 01, verify PUT with SETTINGS_UPDATE alone and verify GET independently. Rows assigned to later stages remain open. Existing [S3.5 tests](shared-database-acceptance.md#integration-scenarios) cover lookup, history, isolation and API behavior before enforcement. Reuse [LocalFoundation](../../src/test/java/com/schoolbilling/LocalFoundation.java), real signed test JWTs and PostgreSQL with synthetic A/B, U1 in both, a second member in A and distinct operator, reviewer and alias fixtures. Use fixture administration for setup and independent assertions only. Exercise real HTTP, internal service and restricted command principals. Reset each case. For every denial assert redaction, no protected response, no mutation, no success audit or outbox and clean pool state.

For races use two physical connections and explicit barriers before guard, after guard, before commit and after release. Confirm the expected blocker via the test observer, bound every wait, release in finally and check durable rows from a third transaction. Run commit and rollback variants without timing sleeps. Include deadlock, cancelled connection, fresh retry and cross-school progress controls. Exercise each grant combination for all five routes with current and already-issued JWTs.

| ID | Stage | Arrange and act → required observation |
|---|---|---|
| 01 | S4.2 | Grant only mapped permission, call each valid operation → 200 with exact projection, PUT increments once and audits once |
| 02 | S4.2 | Omit mapped grant or supply unrelated grant → 403 before data query |
| 03 | S4.2 | Revoke live grant, repeat operation → 403 |
| 04 | S4.2 | Resolve unknown, null or case variant and omit a route mapping → reject, no callback work |
| 05 | S4.2 | Exercise each of 77 inactive identifiers through guard → UNAVAILABLE, no execution |
| 06 | S4.2 | Disable user with live grant → 403 in both schools |
| 07 | S4.2 | Disable school A → 403 there, B unaffected |
| 08 | S4.2 | Inactivate membership only → 403 there, no grant restoration on reactivation |
| 09 | S4.2 | Reuse valid signed JWT after each revocation → next affected call denied |
| 10 | S4.2 | Grant A only and select B, also try another A member → no inherited access |
| 11 | S4.2 | U1 has different grants in A and B, switch A → B → A → only assigned actions succeed |
| 12 | S4.2 | Supply B class under permitted A → 200 empty. Select unauthorized B path → 403 |
| 13 | S4.2 | Direct request without valid authentication → 401 and challenge. AAL1 → 403 |
| 14 | S4.2 | Invoke hidden PUT with read grant and client authority hints → 403, no edit |
| 15 | S4.2 | Invoke service directly, via another bean and self-call without grant or with mismatched subject → denied. Architecture rule rejects bypass paths |
| 16 | S4.4 | Upgrade populated membership without allocation → five denied actions in guarded fixture |
| 17 | S4.4 | Apply reviewed manifest then use existing account → exact approved set works |
| 18 | S4.2 | Active member with zero grants calls me → 200 with only three membership fields |
| 19 | S4.2 | No JWT or grants, check both probes and simulate DB outage → minimal health, live stays up, readiness fails then recovers |
| 20 | S4.4 | Submit duplicate grants → one live row and event, replay or conflict by intent |
| 21 | S4.4 | Runtime, inactive operator or operator outside mandate attempts administration → refused |
| 22 | S4.4 | Operator targets own user or signs own allocation → refused |
| 23 | S4.4 | Different account for same verified person → refuse grant and independent review |
| 24 | S4.4 | Missing proof or incomparable key epochs → refuse, escalate securely |
| 25 | S4.3 | Revoke first while writer waits → commit causes 403, rollback permits fresh recheck |
| 26 | S4.3 | Guard PUT first, revoke concurrently → revoker waits, writer commits once or rolls back, post-revoke retry denied |
| 27 | S4.3 | Race user suspension in both orders → guard winner may finish, suspension winner blocks both schools |
| 28 | S4.3 | Race assignment suspension in both orders → serialized outcome limited to that member |
| 29 | S4.3 | Race school suspension in both orders → serialized outcome limited to that school |
| 30 | S4.3 | Hold authority past budget → bounded failure, no residual locks or partial write |
| 31 | S4.4 | Race first grants, revoke twice and reissue → one event per change, stale revoke cannot retire replacement |
| 32 | S4.3 | Fail after settings update or during audit → unchanged version, no success record, locks released |
| 33 | S4.3 | Reuse one pooled backend after success, denial, timeout and rollback → all four keys clear, next tenant isolated |
| 34 | S4.2 | Reuse closed, suspended or cross-thread callback → DENIED |
| 35 | S4.3 | Fail authority query, routine or connection before effect → safe failure and rollback, no fallback |
| 36 | S4.5 | Offer requester grant as approval → rejected, no verifier or effect reachable. Positive decisions wait for S5 |
| 37 | S4.5 | Try financial identifiers with all three live grants → unavailable, no posting |
| 38 | S4.4 | Grant, revoke, suspend, retire and regrant → original IDs, actor and event digests intact, new ID distinct |
| 39 | S4.5 | Replay OpenAPI, Newman and existing regressions with explicit fixtures → retain DTOs, health, correlation, validation, paging, 404, 405 and 409 |
| 40 | S4.5 | Inject missing, extra, duplicate, stale and mismatched allocation evidence → stop rollout, reconcile and retest exact set |

## Release and recovery

| Stage | Dependency and exit contract |
|---|---|
| S4.2 | Review the implemented service guard, fixed route bindings, full PUT response, allocation hold and denial tests. Explicitly seed only approved synthetic grants for existing positive fixtures. Preserve zero-grant negatives, direct service tests, Newman and all mandatory methods. Keep this candidate out of deployed traffic |
| S4.3 | Extend that guard with reviewed lock privileges, attestation, shared lifecycle order, timeout handling and deterministic two-session tests. Validate both commit orders, triggers and cleanup before enabling writes |
| S4.4 | Requires the S4.3 protocol and approved governance. Deliver restricted lifecycle, historical evidence, reviewed manifests, reconciliation and new-account/recovery procedures. Retest races through actual restricted commands |
| S4.5 | Combine all three in an isolated candidate. Run full regression, database, runtime, SBOM and security gates, all planned cases and developer QA. Require authorized Supabase staging, reviewed deployment/rollback rehearsal, independent PR approval and successful hosted PR and integrated foundation checks |

1. Inventory and review all five schools. Rehearse synthetic allocations, switch schools and compare legacy workflows against the candidate offline. Confirm authorized Supabase roles, TLS, pool behavior, triggers, RLS and restore using the [staging checklist](database-security.md#supabase-staging-checklist). Local staging SQL does not constitute hosted acceptance.
2. Obtain release approval, notify affected staff, freeze changes, verify restore point and drain legacy instances and workers. Under restricted authority apply the approved manifest, reconcile, then verify legitimate access and expected denials against the isolated candidate before routing traffic. Check exact migration identity, readiness, guard availability and absence of mixed versions. Do not deploy a membership fallback.
3. Admit traffic only after sign-off. Smoke-test allowed and disallowed operations per school with controlled identities and authorized test data. Monitor bounded denial categories, latency, lock waits, error rates, audit completeness and allocation drift. Protect telemetry and use server correlation for investigations.
4. On suspected excess access, lockout, drift or guard failure stop affected traffic, contain compromised identities, drain sessions, preserve evidence and notify the security lead and school authority. Investigate scope, reconcile revocations and repair through approved commands. Only revert to an equally enforcing compatible release. At first cutover keep the affected service unavailable and fix forward if none exists. Never restore old permissions from a backup or erase grant history. After isolated recovery replay and reconcile later revocations before reopening. Repeat readiness, smoke tests and independent review.

### Decisions still open

School owners and Sujjeeth must settle duty lists, editor return-field exposure, school delegation source, proof custody/rotation, reviewer authority, operator provisioning, removal, dispute recovery and recertification. Database and security reviewers must approve routine ownership, RLS, lock budgets and cross-module order. Product owners still need to approve capability disclosure, sensitive projections, manual bank exception and historical correction rules, independent assurance and financial policies. No implicit policy fills those gaps.

At baseline inspection GitHub reported no protection, applicable branch rules, repository rulesets or required checks on `backend-dhanusri`. Require pull requests, at least one independent approval, stale approval dismissal, current integration base and a required `foundation` check. Block force pushes and deletion. Include administrators and restrict any exceptional bypass to independently authorized, audited recovery. No repository settings changed.
