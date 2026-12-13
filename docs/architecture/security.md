# Access design and verification target

For the current runtime and all new modules, follow the [database security contract](database-security.md). The future role and policy families below describe the target design. Validate every grant against the current release.

## Role and privilege matrix

Role names below beyond V1 describe proposed principals. Default ACL is no access. Apply REVOKE for existing objects and ALTER DEFAULT PRIVILEGES FOR each creating role for future objects, including PUBLIC function execution. Finance, history, integration evidence and restricted views stay outside the Supabase exposed schemas. Explicitly deny anon/authenticated direct business writes, sequence use and routine execution. Restrict CREATE on all search-path schemas and TEMP/CREATE at database level after hosted service compatibility checks.

| Principal | Scope and grants | Exclusions and checks |
|---|---|---|
| finance_owner / finance_migrator | Existing NOLOGIN owner, separate LOGIN able to assume owner for reviewed Flyway work | Isolate migration secret; no web/worker membership. Test ownership, default privileges, RLS flags and role graph after each migration |
| finance_runtime | V1 candidate-identity SELECT, approved tenant catalog reads, restricted settings updates and audit columns; future operation-specific EXECUTE | No ledger table DML, approval decision privilege, DDL, TRUNCATE, role grants, token/destination secrets or bank credentials |
| finance_command, proposed NOLOGIN | Own fixed, reviewed posting routines, grant required columns on specific ledger/source/audit/outbox tables | Neither schema/table owner nor BYPASSRLS; FORCE policies with verified school; cannot change authority, call providers or edit old entries |
| approval verifier login / NOLOGIN routine owner | Scoped token exchange, bounded challenge verification and immutable decision insert through routines | No posting grants, no proof values returned. Accountant runtime cannot invoke decision function. Separate service credential, process trust boundary and routing |
| onboarding/recovery operator | Identity and permission provisioning and recovery procedures with dual control | No ordinary data-plane read, posting, approval decision or ability to silently replace signatory |
| dispatch coordinator | Bounded eligible tenant identifiers only via reviewed routine, then tenant-scoped outbox claim | No SELECT across business tables; tenant discovery exposes only enabled tenant IDs and queue readiness |
| worker identities | Separate report/document, notification and non-posting observation application capabilities. Verify persisted work, school, current grant, both account scopes and intended effect before binding context | No generic tenant override, posting or decision privilege. Scope each fenced write to its typed result |
| finance_audit_writer / evidence reader | Minimal insert for command roles; separately authorized scoped audit reads and evidence export | No ordinary mutation privileges; preserve evidence copies independently from DB administrators |
| backup administrator / restore operator | Approved infrastructure backup and isolated restore through managed privileged path | Credentials sealed and monitored; restored services start with outbound integrations disabled |
| Browser, anonymous and authenticated Supabase Data API users | Supabase Auth, narrow Spring API, purpose-specific private artifact retrieval | No direct business tables, private schema, routine or general storage/service role key |

## Policy families assigned to every dictionary entry

All tenant row predicates use a parameterized transaction-local verified school and the same transaction-bound JDBC connection. Common predicate S is `school_id = nullif(current_setting('app.school_id',true),'')::uuid`. Every explicit SELECT/DELETE policy uses USING; INSERT uses WITH CHECK; UPDATE requires both. Add policies only for commands actually granted. No default broad ALL or write-capable PUBLIC policy. Monitor permissive policies whose OR combination widens scope. For data available only via commands or views, WITH CHECK still applies to the effective command principal.

| Family | Visibility | Mutation |
|---|---|---|
| I, identity | Global schools filtered by candidate ID and active status, app_users by verified subject, membership by both. At most one eligible pair | Onboarding capability only. Include most recent active permission grants in protected write check |
| O, control | Explicit privileged purpose. Global operator/person mapping tables default deny; tenant control rows additionally require S | Operator procedures, independent verifier for sensitive changes, auditable history |
| T, tenant catalogs and people | S plus operation/field permission. PII via projections; forbid bulk export as general list | Named commands only; limited V1 settings CAS grants remain until migrated |
| L, ledger and domain | S plus module/period permission. Money fields restricted to accountant/report job when required | Posting command applies stronger predicates and locks; no ordinary direct DML |
| Q, approval/contact | Accountant sees redacted request/status; verifier reads one token-bound version/recipient. Principal sees authorized reports only | Only scoped verifier may consume/decide, operator may rotate contact under recovery rules |
| B, manual bank evidence | Scoped AAL2 accountant and exact account permission. Independent correspondent sees only the frozen terms for their restricted, verified session | Owner commands append evidence. Application under day/slot locks can select an approved revision. Database roles deny direct journal DML and hard deletion. Recheck both slots and historical report entitlement |
| W, outbox/inbox | S plus lease/job identity, narrow redacted status to API | Posting inserts committed event; assigned worker changes only leased operational fields; deduplicated callback verifies provider registration |
| D, reports/documents | S plus resource-purpose and recipient authorization; recheck on download | Authorized producer can stage/finalize typed artifact. Frozen snapshots and finalized files cannot be overwritten |
| A, audit | Restricted projections for scoped accountant/security investigator; no raw OTP or PII | Append atomic audit with verified actor and correlation; hold/retention controlled separately |

On V1 global identity tables the candidate settings differ from S by design. Future token entrypoints need a bounded global digest lookup before school selection. Use an isolated indexed token directory or a locked-down lookup routine with a dedicated SELECT-only policy comparing a validated 32-byte digest supplied through transaction-local binding. Return only school/version and exchange eligibility, then bind school and recheck under row lock. Never grant a lookup role unrestricted readable financial rows. Keep link existence and failure responses indistinguishable. Document and test this exception separately from the accountant lookup.

## Enforcement surfaces

- Views use security_invoker=true and appropriate base-column privileges whenever practical. If granted via a privileged projection role, ensure that effective role is non-owner, cannot bypass forced policies and cannot reach broader data. Review view chains, materialized views and caches for tenant filters. No direct materialized-view grants. Reauthorize exports and paginate in one bounded scope.
- SECURITY DEFINER routines require explicit argument types and immutable purpose, fixed search_path (pg_catalog, trusted schema, pg_temp last), schema-qualified references, no user-controlled identifiers, PUBLIC EXECUTE revoked and a limited nonlogin function owner. Review trigger functions, pg_catalog role membership including inherited SET options, sequences, functions, revoked default schema privileges, extensions and security-invoker view behavior on the hosted major. Privileged migration scripts can change policies; privileged change audit and backup evidence must have a separate trust boundary.
- Begin a fresh transaction for each HTTP action, read-only fetch, export chunk and worker step. Bootstrap verified identity and selection first, bind S, execute scoped query and commit/rollback. Reject nested switches. For a new independent transaction reauthorize afresh. No session SET, thread-local identity as DB authority, tenant value in JDBC startup settings or long-lived OSIV. Parameterized SQL plus explicit predicates protects against query mistakes. Arbitrary execution as the trusted server remains a material compromise.
- Pin issuer/JWKS/audience by environment. MFA, time validation, active membership and revocation checks also apply to exports and privileged reads. Keep current MFA freshness policy explicit for significant actions. Cookie-bound approval sessions require SameSite, Secure, HttpOnly, CSRF token and Origin checking. Set limits on body, page size, export volume, concurrent challenges and cost per tenant. Partition telemetry access and strip rows, tokens, statement text, destination data and financial payloads from logs.
- Private documents use school/UUID/version paths, MIME sniffing, size limits, quarantine, checksum and encrypted storage. Only an authorized backend can issue short-lived scoped reads; signed URLs remain bearer until expiry. For high-risk management reports recheck the verified recipient at download via an authenticated proxy. Stream safely with no-store and content disposition. Escape spreadsheet formula prefixes on export and parse uploads in bounded isolated workers. Expiry or a webhook claiming delivery cannot establish identity.
- The V1 runtime checker assumes zero role memberships, forced RLS on all finance tables, and reads a specific audit permission set. Future role additions, append-only procedures or audit actor expansion must change this contract deliberately in new migrations and tests. Keep runtime membership-free by granting EXECUTE directly.

## Verification standard

Target all applicable **OWASP ASVS 5.0.0 L1 and L2 requirements** and additional transaction authorization, privileged recovery and immutable evidence checks. Security lead imports the exact versioned checklist, records each requirement ID, applicability or justified exclusion, design owner, executable evidence link, reviewer and result. Browser security requirements also cover the companion approval UI. Pending implementation controls remain open. No certification follows from this specification. [ASVS release and checklist](https://asvs.owasp.org/downloads/)

| Control area | Required evidence |
|---|---|
| Authentication, token lifecycle, session binding | Signed token rejection cases, rotation overlap, offboarding/revocation latency, MFA and approval session lifecycle |
| Authorization and API object properties | Two-school matrix for every route, field and bulk/export path; request and response schemas; mass-assignment rejection |
| Input, files, privacy and crypto | Parameter binding review, bounded upload/export, tenant-bound encryption, key rotation and redacted logs under failure |
| Logical integrity and business abuse | Concurrent settlement and close, approval replay, attempt/resend quotas, contact recovery and verified account scope, immutable correction terms and independent historical authority |
| Configuration, supply chain and infrastructure | Hosted ACL inspection, public Data API and storage checks, CI gates, SBOM, secret scan and signed build provenance |
| Logging, resource use and exceptional paths | Audit completeness, checkout of privileged events, alert delivery, per-tenant quotas, restore and retry drills |

Map these suites also to the OWASP API Security Top 10, including object/field/function authorization, resource consumption, inventory, sensitive workflows and unsafe provider responses. Independent assessors review hosted configuration and application results before live data. [OWASP API Security](https://owasp.org/www-project-api-security/)
