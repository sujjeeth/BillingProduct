# API coordination, performance and migration sequence

## Frontend contract

The existing [OpenAPI contract](../openapi.json) remains the live Stage 1 interface. The following additions are proposed contracts for subsequent implementations. Publish a versioned OpenAPI change and synthetic examples to the frontend owner before introducing a new resource. Contract tests must cover methods, schemas, fields, error envelopes and money serialization.

| Concern | Convention |
|---|---|
| Identity/scope | /api/v1/me with X-School-Id resolves one verified membership. Resource routes under /api/v1/schools/{school} take untrusted path selection. Bearer project token, AAL2 and active school/accountant permissions required. Scoped correspondent session belongs to a separate approval surface. Principal has authorized report access only |
| Value representation | Money is an INR decimal string such as "1250.00"; reject fractional paise, exponents and out-of-range values before DB numeric cast. UUIDs for IDs, ISO YYYY-MM-DD for business dates, RFC 3339 UTC instants for events. Default fiscal year April–March subject to school/accountant sign-off; academic calendar configured independently |
| Reads | Existing page/size starts at 0/25, cap 100 and deterministic ID tiebreak. New high-volume ledgers use opaque cursor bound to tenant, filters, sort and report cutoff. Bound date ranges, select fields and filter/sort using allowlists; no client SQL. Return explicit source/cutoff and freshness for bank data |
| Mutations | Idempotency-Key: client-generated UUID for each financial intent; reuse on retry. Persist server business reference independent of key and actor. Same key+body returns original authorized result; different body or stale resource version returns 409. Use version/If-Match for ordinary edits; V1 settings uses body.version |
| Outcomes | 201/200 with immutable result ID for committed operations; 202 with status location only for async work. OTP confirmation returns decision state separately from execution state. GET has no financial/decision side effect. A timeout may require lookup before replay |
| Errors | application/problem+json with type, title, status, safe detail, instance, code, correlationId and safe field names. 400 invalid input, 401 invalid identity, 403 insufficient authorization/MFA, 404 scoped missing object, 409 duplicate/stale/closed period, 429 rate-limited; no SQL, row existence across tenants, OTP or secret |
| State interpretation | Decision PENDING/APPROVED/REJECTED/EXPIRED; application PENDING/APPLIED/STALE/FAILED. Job QUEUED/RUNNING/READY/FAILED/NEEDS_RECONCILIATION as public projection over leases/submissions. Notification ACCEPTED and DELIVERED are distinct. Publish transitions and safe retry options per kind |

## Index and workload plan

All physical key/index definitions appear in the [dictionary](dictionary.md). Add nonredundant supporting indexes based on plan evidence. Prefix tenant keys consistently. Benchmark under the actual restricted role with transaction-local context and forced RLS. Use EXPLAIN (ANALYZE, BUFFERS) with synthetic representative data; inspect row estimates, heap reads, sorts, lock waits and write overhead.

| Query | Path / candidate index | Validation |
|---|---|---|
| Admission/employee lookup and name prefix | (school_id,admission_no/code), (school_id,lower(name) text_pattern_ops,id) | Check case/Unicode normalization with actual locale and stable page sort; defer fuzzy/trigram index until justified |
| Open fees by student/class/due date | Enrollment student/year key → assignment enrollment → installment (school_id,due_on,id); indexed FK on allocation.installment_id | Sum authoritative applications/refunds/concessions with cutoff before filtering due. Benchmark overdue and partial payments |
| Vendor ageing / payroll balance | Invoice (school_id,vendor_id,due_on,id); allocation invoice/record FK; salary period/employee uniqueness | Check hot vendor, partially paid invoices and credit notes |
| Financial history/trial balance | Add financial_events(school_id,financial_date,posted_seq), journal line (school_id,account_id,journal_id), join to event watermark | Compare book activity and opening balance at compact and year-long windows |
| Daily report / audit / pending approval | Report kind/to_on, audit (school_id,occurred_at,id), request (school_id,status,created_at,id) | Specialist views read only their purposes. Add a partial PENDING index if selectivity warrants replacing the broad index |
| Dispatch and manual verification | Index slots by school/day/account, revisions by slot/number, active reservations by slot, report inputs by slot/snapshot and pending deliveries by lease | Measure concurrent corrections across two accounts, revocation, historical report impact lookup and backlog per school |

Start at five schools and repeat at twenty. Planning fixture per school is 1,000 students, about 12 collections per student per year, multiple installments per payment, 100 employees, 2–5 cash/bank accounts and one year of history. Scale unevenly with one school responsible for half of peak activity. Run 1/5/20 concurrent collection attempts at the same school, concurrent attempts across schools, close versus payment, year-end reports while normal writes continue, delayed provider retries and large exports with quotas. Record throughput, p50/p95/p99, correctness, pool wait, hot locks, plans, dead tuples, storage growth and oldest queued job. No performance target is demonstrated by the mechanism probes.

Use direct Postgres or the Supabase session pooler with verified TLS and an explicit restricted login. Start with the existing Hikari maximum of five per app instance. Budget across web instances, separate bounded worker pools, migration and maintenance reserves against the staging plan limit. Verify connection reuse, prepared statements, extension schema, transaction-local settings and host-specific role semantics in staging. Evaluate transaction pooling separately only after compatibility tests. Prefer ordinary tenant-first B-trees and operational vacuum monitoring; defer partitioning until table growth and maintenance windows justify its FK/unique/retention costs. [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Flyway release sequence

After the enrollment/fee slice, introduce immutable promotion mapping, transition run and pupil item tables with the conditional unique constraints in the dictionary. Add concession award headers and detail validation before exposing group awards. Migrate synthetic and staging fixtures through prior-year collection and a failed/resumed transition. Publish Settings preview/status contracts only after their domain and authorization gates pass.

These are migration **groups**, with version numbers assigned at implementation after checking live history. Only V1 exists today. Provision extension/role ownership separately with a privileged DBA. Add schema-qualified tables, restrictive default privileges, FORCE RLS, policies and grants in one reviewed change before exposing any application code.

| Sequence | Expand and validate | Exit gate |
|---|---|---|
| V1 baseline parity | Reuse current schools/users/memberships/settings/calendars/classes/sections/audit. Compare Flyway checksums and Hibernate mappings | Empty install and upgrade from V1; no rewrite of existing migrations |
| Identity and signatories | Permissions/history, restricted person linkage, contacts/destinations and independent recovery; add nullable multi-actor audit fields, backfill accountant rows, then validate exactly-one-actor and command grants | Existing clients still work; audit FK, role matrix and bootstrap test pass |
| Authorization and documents | Private artifact identity, approval version/session/decision and typed targets initially only for enabled features. Store retry quotas and signed evidence | Review contact rotation, decision-only permission, file ownership, expiry, replay and expiry cleanup |
| Accounting core | Chart, accounts, years/days, counters, events, journals, command routines, idempotency, outbox, audit event FK and numbering. Add cyclic typed relationships after both tables exist with deferrable constraints | Reject incomplete event at commit; tests for posting/reversal/closing races before enabling any financial command |
| School business records | Academic enrollment, fee versions/obligations/collections, vendor/payroll and other sources in dependency order. Install typed-source validator branch before each command | Opening data reconciled; accountant accepts posting matrix and corrections; no double posting |
| Operational approvals and reporting | Day snapshots, exception/reopen rules, report cutoffs, approved document links and communication receipts | Reproduce signed report revisions and verify recipient isolation |
| Manual observations and corrections | Introduce account scopes/policies, expected slots, immutable candidates, typed reviews, reservations and historical report dependencies. Install cyclic FKs after both sides exist. Bind late authority and close exceptions | Approve S2.1 contracts first. Validate all 51 planned scenarios with real scoped PostgreSQL transactions, including zero-journal comparisons |
| Delivery integrations | Durable submission/effect identities and narrow document, messaging and report workers | Verify independent worker gates and pilot deterministic receipt rendering |

Run on a disposable database then a sanitized V1 snapshot. Introduce nullable columns before backfill, batch by school+ID, validate NOT VALID FKs/CHECKs before enforcing required values. Preflight duplicates and overlaps before UNIQUE/EXCLUDE changes; create large indexes concurrently via explicit nontransactional Flyway migrations and inspect invalid indexes on retries. Test old/new app coexistence, validate ACLs and data counts after each step. Take a restorable backup and test forward-fix in staging. A destructive rollback or production migration requires a separate reviewed release. No migrations are supplied for the target financial catalog in this phase.
