# Privacy, retention and recovery

## Classification and disposal

The dictionary assigns a primary retention class to each table. Apply the highest sensitivity of fields and linked evidence. A financial retention need for a transaction does not automatically justify retaining its original contact details, free-text correction reasons or failed upload.

| Class | Examples | Access, retention trigger and disposal |
|---|---|---|
| C · configuration | School calendars, categories, permission definitions | School/admin scope. Retire at replacement, preserve historical values referenced by financial evidence; delete unused drafts under approved schedule |
| P · personal information | Student/guardian identity, employee pay, signatory destination, private file | Field-level access by purpose, encryption for contact/compensation details, pseudonymize when relationship ends and approved need expires. Apply linked financial holds to the necessary subset |
| F · financial record | Posted journal, receipt snapshot, payroll, AP, authorized close, report | Immutable, scoped, traceable. Archive from period close. Delete only after the school's approved statutory/contractual term, incident and litigation holds are cleared and reconciliation remains supportable |
| A · authority and audit | Decision, privileged change, committed outbox identity and consent evidence | Append-only, independently protected copies. Keep evidence linked to the longest relevant financial or security obligation. Remove transient payload separately |
| S · short-lived security data | Invitation, session/token digest, OTP verifier, report grant | Immediately disable on expiry, use or revocation. Retain minimum security counters for abuse window, purge verifier/hash material under a short approved schedule; retain nonsecret decision evidence and outcome |
| B · manual bank evidence | Manual revisions, availability, authorization bindings, policy and correction evidence | Restrict by account and purpose. Retain original close/report snapshots, preserve referred evidence under hold and audit historical access. Confirm retention periods with the school |

Key management uses per-environment keys in a managed KMS/vault, AEAD with school/purpose/record/key version as associated data and separated rotation/recovery permissions. Deterministic lookup HMACs leak equality; namespace them by school and purpose except for the narrowly privileged person-matching directory. Require independent enrollment of accountable identities. Avoid Aadhaar, bank login credentials, government ID scans, full family profiles and full account numbers unless necessity and lawful handling are specifically reviewed. Mask contact details, separate employee pay from general catalog access, and never transmit PII to metrics or crash reporters.

Inventory each data flow, lawful purpose, school authorization, processor/subprocessor, storage location and deletion trigger. Handle access/correction/deletion requests through the school and trusted verification. Preserve posted amounts via compensating entries and redact unnecessary identities where permitted. Log approved deletion actions without the deleted content. A hold applies to primary rows, documents, derived exports and routine disposal. A restore must replay the deletion/hold register before reopening access. Keep a time-bound encrypted object manifest for backup-related erasure propagation.

## India review gates

- Have qualified counsel determine fiduciary/processor roles, purpose and notice, child-data handling, verifiable parental consent and any applicable educational exemptions, security safeguards, breach response, data-subject requests and phased commencement under the DPDP Act and Rules. Reassess by feature and deployment date. [MeitY rules, corrigendum and commencement timeline](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa)
- Counsel and the incident lead must assess applicability of CERT-In directions, reporting triggers and timelines, log retention/location and point of contact. Maintain an incident clock and external reporting decision record. [CERT-In directions](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf)
- An accountant and legal adviser must classify each school's legal form, tax registration, trust/society/company obligations, educational/state rules, payroll records and tax/audit disputes before assigning financial retention periods. Evaluate GST records and section 36 where the school is in scope. Preserve traceability across source documents and electronic books. [CBIC accounting records rules](https://cbic-gst.gov.in/accnt-record-rules.html)
- Approve retention and recipient entitlement for manual observations, correction reasons, report amendments and delivery evidence. Confirm messaging consent and verified destinations before external delivery.

## Backup and incident recovery

**Proposed targets for owner review** are RPO ≤15 minutes and RTO ≤4 hours. Measure DB, object, key and identity dependencies together. Supabase database backups cover database metadata; Storage objects require their own backup. Confirm plan features, verified backup export, recovery window, region and cost before purchase. [Supabase backups](https://supabase.com/docs/guides/platform/backups)

1. Maintain DB PITR plus periodic independent encrypted logical/physical backups as supported. Store immutable copies in an independently administered account/region under approved residency rules. Protect backup access with MFA, dual control, rotation and alerting. Capture migration checksums, grants, roles and non-secret configuration manifests. Record recovery instructions for auth identity mapping and KMS keys with restricted, tested escrow.
2. Version and back up immutable private objects separately. Manifest keys, tenant IDs, size, checksum, storage version and associated database watermarks. Verify object inventory and sample decryption continuously. Coordinate DB cutoff with a recoverable object version. Queue unmaterialized files for deterministic rebuild where a frozen snapshot exists.
3. On incident isolate affected school/role and fence observation applications, approval challenges and notification/outbox dispatch. Preserve evidence under hold, record discovery timeline, rotate compromised secrets/keys, revoke sessions and provider credentials and involve incident/legal owners. Restore to a **separate** isolated environment, initially denying inbound customers and external egress. Capture actual last-good timestamp and loss window.
4. Restore schema/data, then verify ownership/RLS and least privilege **before** allowing application connections. Restore identity references, key versions and object manifests. Reapply revocations, deletion tombstones and holds after the target recovery point. Inspect postings against trial balance, AR/AP/payroll against controls, receipt sequence uniqueness, effective observations versus immutable decisions and report inputs and journal/receipt/document hashes.
5. A rollback in time may forget an already delivered message, already accepted engine run or bank observation. Compare delivery-provider receipts, versioned observation evidence, independent audit copies and stable effect keys. Quarantine uncertain external effects. Reset leases only after reconciliation. Keep test destinations and outbound sending disabled until the incident owner signs the cutover.
6. Tenant-specific restore uses a full isolated restore followed by a dependency-ordered school export, reference and digest checks and a reviewed compensating import. Never rewind the shared production database to recover one school. Exercise quarterly and after material infrastructure/schema changes, record actual RPO/RTO, lost-object count, cross-school denial tests and sign-offs. Test corrupted backups, missing object versions and key recovery as well as successful restores.

## V6 logical restore checkpoint

S3.5 rehearsed a custom-format PostgreSQL 17 dump in a disposable cluster. The separate target was an empty database created from template0 with the original managed roles available and the database CONNECT, CREATE and TEMP provisioning applied. No active school database was overwritten. The archive checksum was compared before and after restore and the contents list was checked. The restore used [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html) with `--exit-on-error --single-transaction`, preserving ownership and ACLs. Do not omit grants or transfer ownership to the restore login.

All 14 ordered table digests and six history identities matched, including two synthetic audit rows. The first restricted schema check returned false. The only catalog difference was the finance_history schema ACL. Its explicit owner-only ACL became NULL, which represents PostgreSQL's implicit schema default. Effective rights agreed, but the exact release contract requires the explicitly provisioned form.

**Controlled recovery only.** On an authorized isolated restore, compare the source manifest, ACLs and entire restored catalog first. If this is the sole difference, the source had the explicit owner-only schema default and the restored owner and role graph match, run this block through the isolated migration login acting as finance_owner with psql error-stop enabled. This repeats the managed schema provisioning step. It does not repair Flyway or change the acceptance contract. Stop for independent review on any other discrepancy.

```sql
BEGIN;
DO $restore$
DECLARE
    history pg_catalog.pg_namespace%ROWTYPE;
BEGIN
    SELECT * INTO STRICT history FROM pg_catalog.pg_namespace WHERE nspname='finance_history';
    IF current_user <> 'finance_owner' OR history.nspowner <> 'finance_owner'::regrole
       OR coalesce(history.nspacl, acldefault('n', history.nspowner)) <> acldefault('n', history.nspowner) THEN
        RAISE EXCEPTION 'Unexpected history schema owner or privileges';
    END IF;
    IF history.nspacl IS NULL THEN
        REVOKE ALL ON SCHEMA finance_history FROM PUBLIC;
    END IF;
END
$restore$;
COMMIT;
```

Recheck the archive, ordered data digests, all six migration rows, the 356-entry catalog, runtime access, migration identity, application startup and readiness before release. On the local restore the block was run twice and all catalog entries matched after each run. All six runtime SQL results passed and the migration login resolved to finance_owner. Application startup, outage and recovery were tested separately against the smoke fixture. This exercise reused roles in one cluster. Cross-cluster provisioning, real Auth and object recovery, key recovery, PITR and measured recovery objectives remain open.
