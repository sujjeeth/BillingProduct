"""Validate the released scripts, compare branch proposals and render the dependency registry."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess
import zlib

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "src/main/resources/db"
ARCH = ROOT / "docs/architecture"
PLAN = ARCH / "migration-registry.md"
GLOBAL = {"schools", "app_users", "actor_identities", "platform_operators"}

# Only numbered groups have executable table DDL. The other names are unallocated work packages.
GROUPS = {
    "V1": "schools app_users school_memberships school_settings academic_years financial_years classes sections audit_logs",
    "V4": "platform_operators actor_identities membership_events management_contacts",
    "V5": "membership_permissions",
    "identity": "invitations retention_holds",
    "masters": "employees vendors payment_methods",
    "authority": "contact_destinations communication_policies",
    "documents": "documents document_sequences document_access_grants",
    "decision": "approval_requests approval_versions approval_tokens approval_sessions approval_challenges approval_decisions contact_changes",
    "books": "chart_of_accounts financial_accounts financial_days posting_counters financial_events journal_entries journal_lines journal_reversals idempotency_requests categories",
    "effects": "approval_applications outbox_events workflow_submissions effect_receipts",
    "enrollment": "students guardians student_enrollments import_batches import_rows",
    "messaging": "notification_requests delivery_attempts provider_events",
    "payables": "expenses vendor_invoices purchase_sources vendor_credits vendor_payments vendor_payment_allocations",
    "payroll": "salary_structures salary_structure_items payroll_periods salary_records salary_components salary_adjustments salary_payments salary_allocations",
    "corrections": "subledger_corrections income_records internal_transfers",
    "assessment": "fee_structures fee_structure_items fee_installment_templates fee_assignments fee_installments concession_awards fee_concessions",
    "collection": "fee_payments payment_allocations cheques refunds refund_allocations receipts fee_adjustments",
    "transition": "promotion_mappings academic_transitions academic_transition_items",
    "day": "day_statements",
    "observation": "bank_account_permissions bank_observation_policies bank_observation_slots bank_observation_drafts bank_observation_revisions bank_observation_unavailability bank_observation_changes bank_observation_reservations bank_observation_reviews",
    "closing": "balance_snapshots reconciliation_records bank_change_closings",
    "reporting": "report_runs report_snapshots report_observation_inputs bank_change_reports",
}

# Add these columns and FKs together at the indicated barrier. Never expose an unconstrained ID.
LATE = {
    ("audit_logs", "operator_id"): "actor-audit",
    ("audit_logs", "contact_id"): "actor-audit",
    ("audit_logs", "financial_event_id"): "actor-audit",
    ("audit_logs", "job_id"): "actor-audit",
    ("approval_applications", "bank_slot_id"): "observation-links",
    ("approval_applications", "bank_review_id"): "observation-links",
    ("bank_observation_slots", "effective_revision_id"): "observation-links",
}
BARRIERS = {"effects": "actor-audit", "observation": "observation-links"}
MODULE_LEADS = {"salary": "Dhanusri", "expenditure": "Dhanusri",
                "approvalnotification": "Nishanth", "dailyoperations": "Nishanth"}
# Shared infrastructure and receipt implementation cross the module defaults.
TABLE_LEADS = {"outbox_events": "Sujjeeth", "receipts": "Dhanusri"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def versions(files):
    result = {}
    for script, content in files.items():
        match = re.fullmatch(r"V([1-9]\d*)__([a-z][a-z0-9_]*)\.sql", script)
        require(match, f"Noncanonical migration name: {script}")
        number = int(match[1])
        require(number not in result, f"Duplicate V{number}")
        result[number] = (script, content.replace(b"\r\n", b"\n"))
    return result


def compare(left, right):
    for version in left.keys() & right.keys():
        require(left[version] == right[version], f"Conflicting V{version} on developer branches")


def branch_files(ref):
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_./-]*", ref), "Invalid comparison ref")
    sha = subprocess.check_output(["git", "rev-parse", "--verify", ref + "^{commit}"], cwd=ROOT, text=True).strip()
    directory = (DB / "migration").relative_to(ROOT).as_posix()
    paths = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", sha, directory], cwd=ROOT, text=True)
    files = {p.removeprefix(directory + "/"): subprocess.check_output(["git", "show", sha + ":" + p], cwd=ROOT)
             for p in paths.splitlines()}
    return versions(files)


def release():
    files = {}
    for path in (DB / "migration").iterdir():
        require(path.is_file() and not path.is_symlink(), "Only regular versioned migrations allowed")
        files[path.name] = path.read_bytes()
    scripts = versions(files)
    registry = (DB / "migration-registry.tsv").read_text(encoding="ascii")
    rows = registry.splitlines()
    java = (ROOT / "src/main/java/com/schoolbilling/shared/persistence/MigrationContract.java").read_text(encoding="utf8")
    require(f"int RELEASE = {len(scripts)};" in java, "Unapproved release size")
    for field, data in [("REGISTRY_SHA", registry), ("CATALOG_SHA", (DB / "verify_runtime.sql").read_text(encoding="utf8"))]:
        digest = hashlib.sha256(data.encode("utf8")).hexdigest()
        require(f'String {field} = "{digest}";' in java, "Unapproved " + field)
    require(rows[0] == "version\tscript\tflyway_crc32\tsha256_lf", "Invalid registry header")
    require(len(rows) == len(scripts) + 1, "Missing or unapproved migration")
    for number, row in enumerate(rows[1:], 1):
        require(number in scripts, "Out-of-order or missing release")
        name, body = scripts[number]
        crc = zlib.crc32(body.replace(b"\n", b""))
        if crc >= 2**31:
            crc -= 2**32
        expected = f"{number}\t{name}\t{crc}\t{hashlib.sha256(body).hexdigest()}"
        require(row == expected, f"Migration identity or digest mismatch at V{number}")
    return scripts


def dictionary():
    text = (ARCH / "dictionary.md").read_text(encoding="utf8")
    entries = {}
    for name, section in re.findall(r"^### (\w+)\n(.*?)(?=^#{2,3} |\Z)", text, re.S | re.M):
        require(name not in entries, "Duplicate table " + name)
        metadata = re.search(r"Module \*\*(\w+)\*\*\. Access \*\*(\w)\*\*", section)
        require(metadata and "**Keys, indexes and rules**" in section, "Missing table controls for " + name)
        edges = [edge for line in section.splitlines() if line.startswith(("- **Columns", "- **Target additions"))
                 for edge in re.findall(r"(\w+)→(\w+)(\??)", line)]
        entries[name] = (*metadata.groups(), edges)
    return entries


def check_scope(catalog, entries, implemented):
    """Compare the attested FK definitions to the released portion of the dictionary."""
    expected = Counter()
    for table in implemented:
        if table not in GLOBAL:
            expected[table, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"] += 1
        for field, parent, _ in entries[table][2]:
            if (table, field) in LATE:
                continue
            prefix = "" if parent in GLOBAL else "school_id, "
            expected[table, f"FOREIGN KEY ({prefix}{field}) REFERENCES finance.{parent}({prefix}id)"] += 1
    actual = Counter()
    for kind, name, definition in catalog:
        if not name.startswith("finance."):
            continue
        table = name.split(".")[1]
        if kind == "constraint" and definition[0] == "f":
            require(definition[1], "Unvalidated FK " + name)
            actual[table, definition[4]] += 1
        if kind == "relation" and table in implemented:
            require(definition[1] == "finance_owner" and definition[3] and definition[4],
                    "Missing owner or forced RLS on " + name)
    require(actual == expected, "School-qualified FKs disagree with the released dictionary")


def check_graph(entries):
    order = [name for names in GROUPS.values() for name in names.split()]
    require(Counter(order) == Counter(entries.keys()) and len(order) == 104, "Plan and dictionary disagree")
    catalog = json.loads((DB / "verify_runtime.sql").read_text(encoding="utf8").split("$contract$")[1])
    physical = {name.removeprefix("finance.") for kind, name, definition in catalog
                if kind == "relation" and name.startswith("finance.") and definition[0] == "r"}
    implemented = {name for group, names in GROUPS.items() if group in ("V1", "V4", "V5") for name in names.split()}
    require(physical == implemented, "Implemented groups disagree with attested business tables")
    actual = Counter()
    ready = set()
    applied = set()
    for group, names in GROUPS.items():
        for child in names.split():
            ready.add(child)
            for field, parent, nullable in entries[child][2]:
                actual[(child, field, parent)] += 1
                if (child, field) in LATE:
                    require(nullable, "Review staged non-null FK " + field)
                else:
                    require(parent in ready, f"Unresolved parent {child}.{field} → {parent}")
        if group in BARRIERS:
            for (child, field), step in LATE.items():
                if step == BARRIERS[group]:
                    require(child in ready and any(k == field and p in ready for k, p, _ in entries[child][2]),
                            "Invalid link barrier " + field)
                    applied.add((child, field))
    require(applied == LATE.keys(), "Unapplied link barrier")
    check_scope(catalog, entries, implemented)
    diagrams = (ARCH / "relationships.md").read_text(encoding="utf8")
    blocks = re.findall(r"```mermaid\n(.*?)\n```", diagrams, re.S)
    represented = Counter((c, k, p) for b in blocks[1:]
                          for p, c, k in re.findall(r"^  (\w+) [|o{]+--[|o{]+ (\w+) : (\w+)$", b, re.M))
    require(len(blocks) == 10 and len(actual) == 237 and actual == represented, "ER references disagree")
    require(set(re.findall(r"^  (\w+)$", diagrams, re.M)) == set(entries), "ER nodes disagree")
    rules = (ARCH / "business-rules.md").read_text(encoding="utf8")
    require(re.findall(r"^### BR-(\d+) ", rules, re.M) == [f"{i:02}" for i in range(1, 31)],
            "Business rule registry changed")


def render(entries):
    check_graph(entries)
    lines = [
        "# Migration registry and dependency graph", "",
        "Generated by [migration_plan.py](../../ops/migration_plan.py). Review the [release procedure and gates](migration-foundation.md) with this file. Sujjeeth owns all Flyway numbers, sequencing and integration approval. Lead identifies the implementation owner. Sujjeeth coordinates shared contracts and the late FK barriers. Planned IDs are work packages with no reserved version.", "",
        "## Releases", "",
        "The [immutable release list](../../src/main/resources/db/migration-registry.tsv) holds each script, Flyway checksum and normalized SHA-256. The [attestation contract](../../src/main/resources/db/verify_runtime.sql) lists exact live grants, policy expressions, indexes and constraints.", "",
        "| ID | Owner and module | Dependencies and effects | Verification and status |",
        "|---|---|---|---|",
        "| V1 | Sujjeeth · foundation | Provision roles, schemas and btree_gist first. Nine relations below, nine forced policies, ten FKs. | Implemented. Fresh install, tenant and runtime tests. |",
        "| V2 | Sujjeeth · shared | V1 and private Flyway history. Restricted applied_migrations view and default function ACL. No table, index or new row policy. | Implemented. Two-version upgrade fixture. |",
        "| V3 | Sujjeeth · shared | V2. Replace the owner view to expose ordered identity without filtering. Preserve SELECT only. No new table, index or row policy. | Implemented. Validate exact history, interrupted upgrade, concurrent retry and preservation. |",
        "| V4 | Sujjeeth · tenant, auth, approvalnotification | V3. Four protected relations, immutable attribution triggers on both account and membership, restricted lifecycle guards. No runtime grants. | Implemented. Verify populated V3 rollback and upgrade, actor separation, concurrent linking and revocation. [Identity controls](shared-identity.md) |",
        "| V5 | Sujjeeth · tenant | V4. membership_permissions with composite school and membership FK, operator FK, live uniqueness and history indexes. Extend membership_events codes and guard reactivation. Forced current-grant SELECT only on three columns. | Implemented. [Permission catalog and checks](shared-authorization.md). Test populated V4 upgrade, independent operator, revocation, races, drift and isolation. |",
        "| V6 | Sujjeeth · tenant and audit | V5. Add six restrictive membership policies and limit runtime audit reads to own correlation metadata. No new tables. | Implemented. [Database security contract](database-security.md). Verify populated V5 rollback and retry, pool reuse, revocation, grants and attribution. |",
        "", "## Ordered DDL and directed references", "",
        "104 business relations, 14 implemented and 90 planned. Each row points to its parents. A trailing ? marks a nullable target. The 237 named references include self links and staged additions. Each of the 100 school rows also inherits school_id → schools, bringing the design to 337. Global targets use a direct ID. Every other parent needs the matching school_id. V1 audit membership becomes nullable only after actor-audit.", "",
        "Inside each package create rows in listed order. The linked dictionary entry is normative for that table’s required keys, indexes, checks and lifecycle. Add missing child FK indexes. Apply the [policy family](security.md#policy-families-assigned-to-every-dictionary-entry) and [verification gate](migration-foundation.md#package-gates) before exposing a command. Future runtime privileges start at zero. No implicit writes or policy grants.", "",
        "| ID and status | Relation and constraints | Module · lead | Scope · RLS | Column → parent |",
        "|---|---|---|---|---|",
    ]
    for group, names in GROUPS.items():
        for name in names.split():
            module, family, edges = entries[name]
            status = "implemented" if group in ("V1", "V4", "V5") else "planned"
            lead = "Sujjeeth" if status == "implemented" else TABLE_LEADS.get(name, MODULE_LEADS.get(module, "Sujjeeth"))
            scope = "global" if name in GLOBAL else "school"
            links = [f"{field} → {parent}{optional}" for field, parent, optional in edges
                     if (name, field) not in LATE]
            lines.append(f"| {group} · {status} | [{name}](dictionary.md#{name}) | {module} · {lead} "
                         f"| {scope} · {family} | {', '.join(links) or '—'} |")
        if group in BARRIERS:
            for (name, field), step in LATE.items():
                if step == BARRIERS[group]:
                    module, family, edges = entries[name]
                    parent = next(p for k, p, _ in edges if k == field)
                    lines.append(f"| {step} · planned | [{name}](dictionary.md#{name}) | {module} · Sujjeeth "
                                 f"| school · {family} | Add {field} → {parent}? |")
    return "\n".join(lines) + "\n"


def verify(write=False, refs=()):
    scripts = release()
    for ref in refs:
        compare(scripts, branch_files(ref))
    content = render(dictionary())
    if write:
        PLAN.write_bytes(content.encode("utf8"))
    require(PLAN.read_text(encoding="utf8") == content, "Stale migration registry. Review then regenerate with --write")
    print(f"Verified {len(scripts)} migrations, 104 tables, 237 named references, 10 ER diagrams, 30 rules")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="regenerate only the proposed Markdown graph")
    parser.add_argument("--compare", action="append", default=[], help="compare numbered scripts with a fetched ref")
    args = parser.parse_args()
    verify(args.write, args.compare)
