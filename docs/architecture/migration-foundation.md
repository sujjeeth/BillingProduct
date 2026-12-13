# Shared migration foundation · V6

See [final S3 integration acceptance](shared-database-acceptance.md) for the combined scenarios and recovery rehearsal.

The [release manifest](../../src/main/resources/db/migration-registry.tsv) identifies executable versions. The [dependency registry](migration-registry.md) records the DDL order, table owners, all named child-to-parent edges, tenant scope, access families and links to the per-table constraint and index specifications. Combine each row with the gates below and the [role matrix](security.md). Sujjeeth owns SQL integration, version allocation and approval. [Developer contracts](persistence-handoffs.md) define the next work.

## Release 6

[V6](../../src/main/resources/db/migration/V6__live_school_authority.sql) adds six restrictive policies to V1 tables and narrows the runtime audit projection. It preserves all previous policies, tables and data. Of 350 prior entries, 346 are unchanged and four audit ACL entries change. The [security contract](database-security.md) specifies the effective rights, deployment checks and tenant boundary. [Security evidence](database-security-acceptance.md) maps the release checks.

### Release 5 authorization

[Membership permissions](shared-authorization.md) adds one table, five indexes, seven columns, seven constraints, one scoped SELECT policy, five triggers and three invoker functions. The existing membership event check gains two permission event codes. The reviewed catalog retains 315 entries exactly, replaces one and adds 34.

### Release 4 identity

[Shared identity](shared-identity.md) adds four protected tables, 16 indexes, 30 columns, 30 constraints, four restrictive policies, six triggers and one invoker function. All 209 prior catalog entries remain. The protected function definition, configuration, grants and owner are included in the V4 316-entry contract.

### Release 3 history projection

V1 creates nine business tables. V2 creates a restricted view of successful and unsuccessful versioned history with three fields, filtering out unversioned rows. A substitution of a script with the same version and checksum, an extra repeatable row or a different installation order could escape that projection. [V3](../../src/main/resources/db/migration/V3__migration_identity.sql) replaces only the view, retaining its first three columns, adding rank, script, type and description and removing the filter. It keeps the owner and SELECT grant. The runtime cannot read the underlying history schema. No domain tables, application DML or new roles are needed.

[MigrationContract](../../src/main/java/com/schoolbilling/shared/persistence/MigrationContract.java) verifies packaged files before constructing the startup and readiness check. The application pins the release length and SHA-256 of the manifest and SQL after CRLF normalization. Each canonical version has an exact script name, Flyway signed line CRC32, LF-normalized SHA-256 and matching SQL identity. The CRC interoperates with Flyway. SHA-256 also detects line-boundary changes. The release and build provenance are the trust anchor. Changing pins requires independent review.

[verify_runtime.sql](../../src/main/resources/db/verify_runtime.sql) compares both directions using `EXCEPT ALL` so duplicates, nulls, failed rows, gaps and extra objects fail. One Boolean covers history and 356 expected catalog entries on PostgreSQL 17.

| Expected records | Required evidence |
|---|---|
| 2 schemas, 68 relations | finance and finance_history, 14 business tables, one private history table, the view and 52 indexes. Exact owners, persistence, ACLs and RLS flags |
| 112 columns, 85 constraints | Order, types, collation, defaults, nullability, identity, generation, column ACLs, validated definitions and deferral. Includes 21 current FKs and four composite tenant FKs |
| 52 index definitions | Columns, predicates, access method, uniqueness, primary/exclusion status, valid, ready and live flags |
| 20 policies, 1 view, 1 default ACL | Exact commands, roles, permissiveness, USING and WITH CHECK expressions, view definition and restricted owner defaults |

The contract approves exactly 11 triggers and four invoker functions for identity and permission history, event recording and reactivation. Internal triggers must remain enabled. The contract also checks role capabilities and memberships, schema creation, history isolation and unwanted rules, types, inheritance and other catalog changes. It rejects access by exposed anonymous or authenticated roles to either schema. A false result or a database exception prevents startup and takes readiness down. Keep traffic gated on readiness. A readiness probe cannot interrupt an already executing transaction. The comparison covers the managed schemas and specified role boundaries. Cluster administrators, unrelated provider objects, server configuration and deployment integrity require separate controls.

## Dependency decisions

The dictionary yields 104 relations, 14 existing and 90 future. Its 237 explicit references plus 100 implicit school references give 337 designed edges. Four global roots use direct IDs. The global identity mappings must default deny. All other entities carry a school key. The generator compares the explicit edges with the nine detail ER diagrams, checks node coverage across ten diagrams and verifies BR-01 through BR-30. This is structural reconciliation. The business probes exercise a subset of rule behavior.

Five nullable self-references can be declared inline. Validate same-school ancestry and prevent loops in `chart_of_accounts.parent_id`, `fee_assignments.supersedes_id`, `day_statements.predecessor_id`, `bank_observation_revisions.predecessor_id` and `report_runs.predecessor_run_id`. Lock the relevant lineage before choosing a predecessor. Immutable replacements must point to earlier revisions.

One cycle spans `approval_applications`, `bank_observation_slots`, `bank_observation_revisions`, `bank_observation_changes` and `bank_observation_reviews`. Introduce the three late columns and their composite FKs together at `observation-links`. A pending application can exist before a revision. Resolve each typed result and transition under one transaction before publishing. Likewise, defer four additions to V1 audit until all actor and event parents exist. Never leave a writable bare UUID while waiting for a parent. FK deferral alone cannot resolve missing tables. The registry checks every parent before use, including both link stages.

## Package gates

The following order permits DDL. A module can design contracts in parallel. A table grants no access until the command, actor, audit, recovery and evidence requirements pass. For every package run fresh and prior-release upgrades, unchanged-data checks, drift, missing-context, cross-school and pool-reuse tests, validate all constraints, inspect grants and plans for tenant queries, and publish a reviewed attestation diff. Use the exact fields and indexes linked for each relation in the registry.

| Package | Prerequisite and additional exit test |
|---|---|
| V4 | V1 users and memberships, V3 history. Validate immutable bindings, independent proof prerequisites and protected event attribution |
| V5 | V4 identity links and operator credentials. Test explicit grant, self-grant denial, revocation, tenant scoping and no implicit access on upgrade |
| V6 | V5. Check rejection of partial context, live suspension, private audit attribution, policy rollback and retry with populated data |
| identity | V4 operator and history tables. Test verified person equality, denied and revoked capabilities, operator separation and invitation expiry |
| masters | Schools, identity and field policy. Test scoped employee/vendor codes, nonposting edits, payment method lifecycle and stale writes |
| authority | Independent trusted proof and operators. Test one active correspondent, restricted destinations and rotation invalidation |
| documents | Membership and purpose. Test private object binding, issuance sequence, expiry and immutable finalization |
| decision | Contacts, membership and artifacts. Test frozen request versions, challenge consumption, expiry, supersession and one decision per version |
| books | Years, master references and decisions. Test day locks, unique intents, typed sources, exact balanced posting, reversals and empty or incomplete event rejection at commit |
| effects | Decision and event identities. Test exactly one application, outbox deduplication, worker lease expiry, submission retry and effect receipts without reposting |
| actor-audit | Contact, operator, workflow submission and event exist. Backfill ACCOUNTANT and verified entity kinds, validate one matching actor and existing rows before relaxing membership nullability. Preserve correlation and append-only grants |
| enrollment | Academic years and scoped catalogs. Test guardians, class/section scope, unique placement and replay-safe import |
| messaging | Contacts, documents and committed outbox. Test scoped delivery attempts, verified callback deduplication and redaction |
| payables | Vendor, books, documents and approval gates. Test exclusive direct expense or invoice recognition, credits, allocations and AP reconciliation |
| payroll | Employee, books, documents and decision gates. Check structure dates, component sums, partial pay and payroll payable control |
| corrections | Original allocations and posting authority. Test typed linkage to the original, residual limits, balanced transfer and no double reversal |
| assessment | Enrollment, decisions and fee schedules. Test obligations, exact rounding, installment limits and stale cohort rejection |
| collection | Assessment, books and methods. Test payment allocation, cheque status, original receipt, refund limits and immutable corrections |
| transition | Prior enrollment and fee obligations. Test preview, unique mappings, partial completion, safe resume and prior-year collection |
| day | Open day and approved closure authority. Test cutoff, predecessor and reproducible statement revisions |
| observation | Manual-only S2.1 policy approval, account scope, open day and independent authority. Test expected slots, immutable candidates, reservations and correction races |
| observation-links | Add slot effective revision and the two typed application targets. Test closed graph, one consumption and zero journal impact before enabling commands |
| closing | Authorized observations and day statements. Test change dependencies, close exceptions and immutable cutoffs |
| reporting | Documents, snapshots, approvals and closing evidence. Test predecessor lineage, recorded inputs, entitlement at download and report reproduction |

All manual-bank behavior stays gated on policy approval and the [51 planned cases](../qa/manual-bank-correction-cases.md). No provider banking connection is in scope. Workflow delivery requires a separately accepted integration. Workers consume committed effects and cannot post ledger changes.

## Release procedure

1. Fetch current integration and active proposals. Inspect the deployed successful history through the authorized migration runner. Compare scripts using `python -B ops/migration_plan.py --compare origin/backend-dhanusri --compare origin/feature/approval-persistence-contracts` and repeat for all competing refs. The comparison rejects different names or bytes for a common version. It cannot see unpublished work. Sujjeeth resolves collisions and allocates the next contiguous integer only after reconciliation. Rebase and renumber only proposals never applied or published as a release. Preserve all released rows.
2. Use `V<number>__lower_snake_case.sql`, UTF-8 without BOM and LF. Run as the isolated migrator assuming the NOLOGIN owner. Restrict search_path to trusted schemas, qualify objects, use transactional DDL and bounded lock/statement deadlines. Keep clean, out-of-order execution, baseline-on-migrate and automatic repair disabled. No callbacks, repeatables, destructive rewrites or unreviewed extensions. Provision roles and btree_gist separately.
3. Name new objects deterministically with table, columns and purpose, e.g. `employees_school_code_uk`, `salary_records_school_employee_fk`, `salary_records_net_ck` and `salary_records_school_employee_idx`. Review names for uniqueness within PostgreSQL's 63-byte limit. Require `UNIQUE(school_id,id)`, direct school FK and composite tenant references with NO ACTION. Index referencing prefixes. Stage additive columns, backfill under controlled authority, check duplicates/overlaps and validate all constraints before cutover. Large nontransactional indexes or destructive work require a separately approved recovery and release plan.
4. Enable and force RLS, deny PUBLIC and provision the smallest named privileges atomically. Use the linked policy family with USING and WITH CHECK as applicable. No direct posting grants. Any future privileged routine needs a separate reviewed contract for identity, signature, body, owner, language, fixed trusted search_path, execution permissions, volatility and security mode. Retain denial of all other routines and test altered implementations.
5. Use Java BigDecimal, finite `numeric(19,2)` and exact scale checks before PostgreSQL coercion. Reject fractional paise, overflow and non-finite values. No floating-point amounts. Persist instants as `timestamptz` and exchange UTC. Derive an explicit local business `date` from the school's approved time zone and cutoff, validate the open period and preserve the original date on replay.
6. Append the reviewed manifest row and matching history tuple. On a fresh disposable PostgreSQL 17 database apply the complete chain, then inspect the `actual` CTE as finance_runtime. For review only, replace the comma before `approved` and the remaining query with the SELECT below. Compare to the previous catalog, DDL and independent upgrade. Copy only approved differences into the SQL array. Never generate expectations from a deployed database. Update `RELEASE`, `REGISTRY_SHA` and `CATALOG_SHA` together after review.
7. Adjust registry status and graph, regenerate only the Markdown with `python -B ops/migration_plan.py --write`, run the checker without flags, and require named positive and negative tests in `ops/check-reports.py`. Verify the clean build, SBOM, staging queries, constrained runtime and unchanged blocking security gates before integration.

```sql
SELECT jsonb_build_array(kind, object_name, definition)::text
FROM actual ORDER BY kind COLLATE "C", object_name COLLATE "C";
```

## Upgrade and recovery

A V5 application expects five versions and the V6 application expects six. Quiesce traffic and workers, take and test a restorable backup, validate the prior release and stop old instances. Run `flyway:migrate flyway:validate` on the direct migration connection, repeat for zero pending work, run the restricted check and start only the matching build. Compare school totals and historical audit before admitting traffic. A mixed rolling deployment needs separately reviewed compatibility work.

On interruption keep traffic closed. Confirm the lock holder, transaction outcome, history and prior view. Resolve contention before retrying unchanged transactional DDL. Stop on unexpected history, an invalid index, unexplained catalog differences or incomplete data. Investigate with sanitized evidence and use an approved forward fix or restore the matched database and application in isolation. Never delete history, rewrite released scripts or automatically repair checksums. Rehearse on [synthetic staging](../stage2/environment.md) before deployment. Provider roles, search path, extension placement, ACL order and PostgreSQL deparser changes can cause safe rejection. Review differences individually.
