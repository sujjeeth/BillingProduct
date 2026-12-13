# API coordination, performance and migration sequence

## Frontend contract

The existing [OpenAPI contract](../openapi.json) remains the live Stage 1 interface. The following additions are proposed contracts for subsequent implementations. Publish a versioned OpenAPI change and synthetic examples to the frontend owner before introducing a new resource. Contract tests must cover methods, schemas, fields, error envelopes and money serialization.

| Concern | Convention |
|---|---|
| Identity/scope | /api/v1/me with X-School-Id resolves one verified membership. Resource routes under /api/v1/schools/{school} take untrusted path selection. Today require a verified bearer token, AAL2 and active user, school and accountant membership. [S4](shared-database-acceptance.md#s4-entry-contract) adds explicit operation checks. Separate correspondent sessions and principal report access remain planned |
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

The [migration registry](migration-registry.md) gives the executable dependency order, including late foreign keys and staged audit changes. V1 through V6 are immutable. V6 adds [live membership and audit isolation](database-security.md). V5 adds [school membership permissions](shared-authorization.md) to the [shared identity controls](shared-identity.md). Follow the [migration standard, package gates and cutover procedure](migration-foundation.md) before implementing any target catalog or enabling a command. The [developer handoffs](persistence-handoffs.md) separate work that can start now from changes waiting on shared contracts.
