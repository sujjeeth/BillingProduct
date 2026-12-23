# Shared database security contract · V6

This is the implementation contract for every backend module. The [access design](security.md) defines future policy families. The [dictionary](dictionary.md) and [relationships](relationships.md) define the target model. The [migration procedure](migration-foundation.md) governs releases. Use the [control inventory and executable scenarios](database-security-acceptance.md) for review.

## Trusted transaction

1. A Spring Security resource server verifies the issuer, pinned JWKS endpoint, signature algorithm, signature, subject UUID, audience, expiry and time constraints. API calls require AAL2. Use the verified subject. Treat a header, route, body, UI selection, JWT role, client permission and object ID as untrusted input. No browser holds a database login.
2. Start protected operations through [SchoolOperations](permission-enforcement.md#service-boundary), which delegates to [SchoolAccess](../../src/main/java/com/schoolbilling/tenant/SchoolAccess.java). Pass the requested school as a candidate. [DatabaseSchoolAccess](../../src/main/java/com/schoolbilling/tenant/infrastructure/DatabaseSchoolAccess.java) requires a fresh READ COMMITTED transaction and refuses pre-existing scope. It binds `app.subject` and `app.request_school` with parameters, resolves the active user, school and ACCOUNTANT membership, then binds `app.school_id` from that membership. No membership means no callback. Never set session-wide authority.
3. Use only the same Spring transaction and physical connection. JDBC, Hibernate reads and the mandatory audit append join that transaction. OSIV and runtime Flyway are off. Read paths are read-only. Local settings expire on commit or rollback. A savepoint created inside the callback retains its outer scope on rollback. Earlier savepoints can undo later local settings. See [PostgreSQL SET](https://www.postgresql.org/docs/17/sql-set.html).
4. Reject nested entry. A suspended transaction's callback cannot decide in REQUIRES_NEW. The original synchronization must be current on the creating thread and the callback must remain open. Never pass authority to a task, listener, lazy query, cache or retry. Start each independent action outside the original transaction and authenticate and select again. Do not switch schools inside a savepoint. The immutable membership projection is attribution only.
5. A server-selected `actor.decide(Permission)` result of GRANTED is required for each protected operation. Deny unknown, unavailable, unresolved and failed checks. Only ACADEMIC_CATALOG_READ, SETTINGS_READ and SETTINGS_UPDATE support live grants. The 77 others remain unavailable. S4.2 enforces live grants in addition to active accountant checks. Identity bootstrap needs only the active assignment and verified AAL2 subject. Business RLS does not check grants or serialize revocation. [PersonComparison](../../src/main/java/com/schoolbilling/auth/PersonComparison.java) runs only in a separate trusted verifier transaction. Same or unresolved people veto independence. A different person still needs independent S5 authentication and authority.

### Trust boundary

The server is trusted to establish identity. A runtime PostgreSQL session **can set custom settings**. RLS constrains ordinary application query mistakes and the verified API flow. The candidate identity projections intentionally precede membership resolution. Neither these projections nor a school UUID authenticate anyone. Parameter binding, typed parsing and fixed query structure prevent request values from becoming executable SQL. RLS cannot authenticate arbitrary SQL or a stolen runtime credential. Restrict network paths, isolate and rotate credentials, disable debug and bind logging, revoke compromised logins, drain affected connections and review independently retained activity. Reject unexpected ambient keys and replace contaminated connections through controlled pool recovery. A clean probe samples one connection. It cannot certify every pooled session.

## Tenant isolation matrix

The [release catalog](../../src/main/resources/db/verify_runtime.sql) covers 14 business tables. All have owner finance_owner, enabled and forced RLS. There are four global roots, including two restricted administrative roots, and ten school-keyed tables. Each school-keyed table has a direct school FK. References to another tenant row use both school and ID. Global identity references use their direct key.

| Table | Scope and row rule | Effective finance_runtime rights |
|---|---|---|
| schools | Global school directory, active requested candidate only | Read id and status |
| app_users | Global identity, active matching subject only | Read id, auth_subject and status |
| school_memberships | Tenant, active match to both candidate projections | Read id, school_id, user_id, role and status |
| school_settings | Tenant, resolved school and live membership | Read all. Update display_name, version and updated_at |
| academic_years | Tenant, resolved school and live membership | Read all |
| financial_years | Tenant, same policy, no runtime grant | None |
| classes | Tenant, resolved school and live membership | Read all |
| sections | Tenant, same check and composite class FK | Read all |
| audit_logs | Tenant, resolved school and exact active membership, composite membership FK | Read school_id, membership_id and correlation_id. Insert those plus action and entity_id |
| platform_operators | Global restricted administration | None |
| actor_identities | Global restricted identity proof | None |
| membership_events | Restricted tenant history, composite membership FK | None |
| management_contacts | Restricted tenant signatory versions | None |
| membership_permissions | Tenant, own active unrevoked grant, composite membership FK | Read school_id, membership_id and permission |

The three candidate policies and V5 grant policy are permissive SELECT policies for finance_runtime only. Four V4 restrictive ALL policies deny reads and writes even under an accidental table grant. V1's six permissive current_school policies require the resolved school on reads and writes. [V6](../../src/main/resources/db/migration/V6__live_school_authority.sql) adds a restrictive ALL policy to each of those six tables. The membership subquery is itself RLS-filtered. The audit rule also matches membership_id. PostgreSQL combines permissive alternatives with OR and restrictive rules with AND. An ALL policy without a separate WITH CHECK uses its USING condition for new rows. No runtime tenant reassignment, DELETE, administrative grant, history rewrite, TRUNCATE, TRIGGER, REFERENCES or MAINTAIN is allowed. See [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).

The proposed school Audit Logs page cannot use the current runtime projection. S4 must define and enforce the unavailable AUDIT_READ capability and school and field restrictions. S6 must provide a separately reviewed reporting path with typed actor attribution, redaction, bounded pagination, export controls and access evidence. Test another membership, inactive actors, foreign rows and historical retention. Keep V6 reads limited to own correlation metadata.

## Effective privilege matrix

| Principal | Allow | Enforced exclusions and trust |
|---|---|---|
| finance_runtime | LOGIN, CONNECT, finance USAGE, matrix above, SELECT of seven migration metadata fields via finance.applied_migrations | NOINHERIT, no memberships or inbound grants of this role, no ownership, CREATE, TEMP, history schema access or execution of managed routines |
| finance_migrator | LOGIN, CONNECT, NOINHERIT, one SET-only grant of finance_owner. Default effective role is finance_owner | No ADMIN or inherited rights, other memberships, inbound members, database CREATE or TEMP. Bare login cannot create schema objects. Keep out of web and worker processes |
| finance_owner | NOLOGIN, owns both managed schemas, tables, indexes, history, view and four invoker routines. DDL via isolated migration session | No other memberships or CREATE outside the two schemas. No database CREATE or TEMP. Forced RLS applies to ordinary owner DML. A DDL owner can change protections, so guard the migration secret and review changes independently |
| PUBLIC and Data API roles | No application schema or object access | Exact ACLs and restricted function defaults. Reject anon and authenticated schema usage. Independently verify provider identities, service roles and exposed schema settings in staging |
| bootstrap_local | Disposable local setup and independent test assertions only | Privileged fixture account. Never a hosted application identity |

No managed role may have SUPERUSER, BYPASSRLS, CREATEDB, CREATEROLE or REPLICATION. The only allowed membership touching the three roles is the migrator-to-owner edge. Validate both directions including SET, INHERIT and ADMIN. This includes the effect of PUBLIC grants on CREATE and TEMP. The checker leaves platform-managed privileges untouched. See [PostgreSQL role membership](https://www.postgresql.org/docs/17/role-membership.html).

All four trigger functions are SECURITY INVOKER with pg_catalog search path, qualified application references, no dynamic statements and owner-only execution. Eleven triggers protect identity lineage, membership and grant history, event recording and reactivation. Provisioning has no runtime login. Lock-backed operator checks and transactional grant events remain in V4/V5. An administrative membership command must still record its own attributed event atomically. The system does not manufacture a membership event for every administrative SQL statement. Settings changes append an audit record in the same transaction. A privileged DBA remains a separate trust boundary. S6 must define multi-actor evidence, integrity retention and external copies.

## Persistence and review rules

Use typed UUID and bounded numeric inputs. Every query includes explicit school and object predicates even with RLS. For example, inside an approved callback use the following read shape with the verified membership.

```java
return jdbc.sql("""
        SELECT id, name FROM finance.classes
        WHERE school_id=? AND active=?
        ORDER BY display_order, name, id LIMIT ? OFFSET ?
        """).param(member.schoolId()).param(true).param(size).param((long) page * size)
        .query(Summary.class).list();
```

Adapt only after a module's permission and projection are approved. Validate page 0–10000 and size 1–100. Bind search terms with explicit wildcard semantics. Map sort keys, direction and identifiers to fixed server-owned alternatives. No dynamic request SQL. Current JDBC uses fixed text, positional parameters and bounded pagination. Hibernate uses a named school parameter. No current free-text search or caller-defined sort. Migration identifier loops use fixed lists and quoted identifiers. Provisioning uses psql literal quoting. Keep exception detail, raw SQL, parameters, credentials, personal proofs, financial values and authorization headers out of responses, logs and evidence. Use the server correlation and a bounded error category.

**Decision timing.** READ COMMITTED sees revocations committed before a subsequent statement. An in-flight statement can finish under its previous snapshot. A positive lookup cannot guarantee authority through commit. For sensitive writes agree one lock order with provisioning and revocation, including school, account, membership, live grant and resource scope, then signatory and frozen request where required, open period, source and balances. Use approved command privileges for conflicting row locks. Recheck status, permission, identity, revision, amount and period after locking. Keep locks until commit. An absent grant denies the action. Serialize changes to an absent relationship via the parent lock or uniqueness constraint. Test both race orders, deadlocks and bounded retries of the whole idempotent command. Current runtime has no such privileged posting path.

**Financial invariants.** Journals balance by school and event. Fee collections, immutable receipts, payroll, expenditure and vendor settlement use one school-qualified source and one authorized posting path. Enforce exact paise, period locks, immutable allocations, unique replay keys and atomic source, journal, audit and outbox. Freeze bank observations by account, slot and revision. A manual observation alone cannot post. Daily close rechecks both slots, balances, pending changes and approvals under lock. Corrections append linked reversals and replacements with separate authority. Preserve attribution after departure or revocation. See [business rules](business-rules.md) and [developer handoffs](persistence-handoffs.md).

| Automatically checked | Requires independent review |
|---|---|
| Migration manifest, file hashes, graph, released FK shape, validation, owner and forced RLS, exact live catalog, roles and history | New global scopes, policy semantics, default privileges, extension location, command identity, grant necessity and collision review |
| ArchUnit rejects persistence and transaction dependencies in web adapters. Named regressions enforce the current API, two-school, rollback, pool and drift cases | Every repository uses SchoolAccess or an explicitly reviewed independent boundary. Review SQL parameters, error paths, permissions, concurrent transitions, lock order and tests for each new table |
| Startup refuses mismatch. Each readiness request checks again and returns DOWN on mismatch or SQL failure | Route traffic using readiness, alert and isolate on failure. A probe does not stop an existing transaction. Grants, constraints and RLS enforce queries immediately under database snapshot rules |

## Supabase staging checklist

All hosted items remain pending. Use only an approved synthetic project and the [staging procedure](../stage2/environment.md).

- [ ] Match PostgreSQL 17, catalog rendering, trusted search path and [btree_gist](https://www.postgresql.org/docs/17/btree-gist.html) for UUID exclusion constraints. Confirm V1 resolves the installed operator classes. Review any provider differences before migration.
- [ ] Use direct port 5432 for Flyway. Test direct runtime routing and separately test shared session mode on 5432 with the project-qualified login if required. Transaction mode on 6543 is outside the approved JDBC configuration. Verify actual roles, prepared statements, timeouts, cancellation, session reuse, transaction-local keys and pool limits. [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [ ] Enforce TLS with a trusted, readable CA and verify-full hostname validation. Prove failure with a mismatched host and wrong CA. Rotate runtime and migration secrets independently and drain old sessions. [Supabase SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)
- [ ] Confirm the matrix, default role, PUBLIC, exposed schemas, provider grants, forced policies and administrative restrictions with the hosted DBA. Keep the project owner and service keys out of runtime. Do not copy local database-wide revocations into hosted provisioning. Stop on incompatible rights.
- [ ] Quiesce V5, validate prior history, take a tested backup, run migrate and validate, repeat for zero work, compare all rows and run the matching V6 runtime. Verify synthetic cross-school, outage and restoration cases before routing traffic. No mixed V5/V6 rollout.
- [ ] Rehearse a separate isolated restore, including role credentials, Auth links, revocations, key versions, object backups, audit reconciliation and disabled outbound delivery. Confirm recovery objectives with the owner. [Supabase backups](https://supabase.com/docs/guides/platform/backups) and [recovery plan](recovery.md)
