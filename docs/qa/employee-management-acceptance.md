# Employee Management acceptance criteria

Dhanusri can review these proposed cases with Sujjeeth before implementation. All are PLANNED. The [dictionary](../architecture/dictionary.md#employees) proposes an employee master in salary with a school-scoped code, name, optional designation, joining date and active flag. It suggests a lowercase name index plus ID and the lifecycle active → left → archived. [BR-27](../architecture/business-rules.md#br-27--maintain-vendoremployee-master-and-payment-methods) requires school-specific codes, version checks and protection of historical use. No employee table, route or employee-specific permission is delivered in the foundation.

## Decisions for Sujjeeth

- **Schema and ownership.** Confirm module boundary, ID type, school key, tenant-safe references and row policies, access grants, mandatory fields, lengths, allowed characters, trimmed/case-normalized codes, uniqueness after archival, validation of joining dates and privacy classification. Decide whether employees can link to login identities. Keep bank details outside this profile.
- **Lifecycle and history.** A Boolean alone cannot distinguish left from archived. Approve states, transition authority, effective dates, date ordering, reason requirements, backdating, rehire and retention. Define how employment intervals and corrections preserve prior payroll and prevent overlap.
- **Permissions.** Approve a role/action matrix for create, read, list, edit, leave, archive, rehire, history and export. Specify MFA, separate approval if needed, sensitive-field visibility, denial semantics and whether codes are editable.
- **API and consistency.** Agree on paths, DTOs, error codes, stale-version response, retry identity, search normalization, stable order, page bounds, archive visibility, duplicate handling and conflict resolution with payroll.
- **Audit.** Approve immutable evidence fields, allowed redacted changes, protected reads, denied attempts, actor, school, reason, version, correlation, effective time, retention and access. Define transaction boundaries for history and success audit, with separate failure evidence.

## Proposed tests

Use isolated schools A and B and synthetic profiles. Grant only the action under test. Expected outcomes describe behavior pending approval. HTTP statuses remain open.

ID | Feature | Preconditions | Test inputs | Expected result | Related rule | Actual | Status | Evidence to collect | Defect
---|---|---|---|---|---|---|---|---|---
E01 | Registration | Authorized A editor | Create EMP-01, Test Person, valid join date, no designation | One scoped employee with stable identity and initial version | BR-27 | Unexecuted | PLANNED | Created row and audit | —
E02 | Retrieval | A employee exists | Read by ID as authorized A user | Only approved fields match saved values, no bank or login secrets | BR-27, BR-14 | Unexecuted | PLANNED | Redacted response | —
E03 | Profile update | Known version | Edit designation with current version | Only permitted fields change, version advances, identity remains stable | BR-27 | Unexecuted | PLANNED | Version diff | —
E04 | Employment status | Active employee with payroll reference | Record departure then archive, attempt invalid transition | Enforce approved transition order and preserve past payroll | BR-27, BR-07 | Unexecuted | PLANNED | Status history and payroll reference | —
E05 | Employment history | Two dated employment changes | Read timeline, try overlapping or reversed interval | Chronological prior states remain reconstructible, reject invalid dates | BR-27 | Unexecuted | PLANNED | Timeline and rejection | —
E06 | Search | Two A matches, one B match | Search common name prefix in mixed case | Apply approved matching policy, return only A results | BR-27, BR-14 | Unexecuted | PLANNED | Matching IDs | —
E07 | Pagination | A has repeated names over two pages | Read adjacent pages then exceed agreed limits | Stable tie-breaker, no lost or repeated IDs, invalid limits rejected | BR-27 | Unexecuted | PLANNED | Ordered IDs and validation | —
E08 | Validation | A editor | Try blank code, whitespace name, invalid date and extra field | Reject invalid inputs without partial records or reflected private data | BR-27 | Unexecuted | PLANNED | Field errors and row count | —
E09 | Duplicate identifiers | A code exists | Try normalized duplicate in A, same code in B, parallel create in A | One per school under agreed normalization, no cross-school conflict disclosure | BR-27, BR-14 | Unexecuted | PLANNED | Scoped unique counts | —
E10 | Tenant isolation | B employee exists | A reads, edits and requests history by B ID | Deny without details, B record and history unchanged | BR-14 | Unexecuted | PLANNED | Before/after and denial | —
E11 | Authorization | Read-only or revoked actor | Create, edit and archive, then retry after revocation | Reject each unauthorized action, no persistence | BR-23, BR-27 | Unexecuted | PLANNED | Permission decision | —
E12 | Audit logging | Authorized profile change | Perform accepted edit then rejected one | One protected success audit with actor, scope, time, version and correlation, no false success | BR-27 | Unexecuted | PLANNED | Redacted event and access check | —
E13 | Concurrent updates | Two editors hold same version | Submit competing names | One winner, stale writer must refresh, one new history version and success audit | BR-27 | Unexecuted | PLANNED | Both results and persisted version | —
E14 | History protection | Finalized payroll exists | Attempt retroactive master or pay change | Past postings and frozen payroll mapping remain unchanged | BR-07, BR-27 | Unexecuted | PLANNED | Payroll snapshot comparison | —

Approve these decisions and add the reviewed migration, permissions, OpenAPI contract and disposable fixtures before converting rows into executable tests. No schema or API is proposed as already available.
