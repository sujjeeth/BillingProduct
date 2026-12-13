"""Offline collision, graph and immutable-release checks for the shared migration registry."""
import json
import unittest
from unittest.mock import patch

import migration_plan as plan


class MigrationPlanTests(unittest.TestCase):
    def test_reconciles_releases_and_every_planned_relation(self):
        plan.verify()

    def test_same_number_on_two_branches_requires_joint_resolution(self):
        baseline = plan.versions({"V1__school.sql": b"one\n"})
        lead = plan.versions({"V1__school.sql": b"one\r\n", "V2__actors.sql": b"two\n"})
        plan.compare(baseline, lead)
        for other in ({"V2__approval.sql": b"two\n"}, {"V2__actors.sql": b"different\n"}):
            with self.assertRaisesRegex(ValueError, "Conflicting V2"):
                plan.compare(lead, plan.versions(other))

    def test_duplicate_identifiers_and_unversioned_sql_rejected(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            plan.versions({"V4__first.sql": b"x", "V4__second.sql": b"y"})
        for name in ("V01__alias.sql", "V3_1__side.sql", "R__unregistered.sql", "beforeMigrate.sql"):
            with self.assertRaisesRegex(ValueError, "Noncanonical"):
                plan.versions({name: b"x"})

    def test_missing_parent_or_early_fk_rejected(self):
        for parent in ("unknown_table", "employees"):
            entries = plan.dictionary()
            entries["school_memberships"][2].append(("premature", parent, ""))
            with self.assertRaisesRegex(ValueError, "Unresolved parent"):
                plan.check_graph(entries)

    def test_cycle_requires_reviewed_link_barrier(self):
        with patch.dict(plan.LATE, {}, clear=True):
            with self.assertRaisesRegex(ValueError, "Unresolved parent"):
                plan.check_graph(plan.dictionary())

    def test_implemented_identity_group_must_match_attested_tables(self):
        with patch.dict(plan.GROUPS, {
                "V4": plan.GROUPS["V4"].replace("management_contacts", "invitations"),
                "identity": plan.GROUPS["identity"].replace("invitations", "management_contacts")}):
            with self.assertRaisesRegex(ValueError, "attested business tables"):
                plan.check_graph(plan.dictionary())

    def test_scope_rejects_attested_unqualified_keys_and_missing_force(self):
        sql = (plan.DB / "verify_runtime.sql").read_text(encoding="utf8")
        catalog = json.loads(sql.split("$contract$")[1])
        tables = {name.split(".")[1] for kind, name, fields in catalog
                  if kind == "relation" and name.startswith("finance.") and fields[0] == "r"}
        entries = plan.dictionary()
        plan.check_scope(catalog, entries, tables)
        for name, index, value, message in (
                ("finance.sections", 4, False, "forced RLS"),
                ("finance.sections.sections_school_id_class_id_fkey", 4,
                 "FOREIGN KEY (class_id) REFERENCES finance.classes(id)", "School-qualified")):
            changed = json.loads(sql.split("$contract$")[1])
            next(fields for _, key, fields in changed if key == name)[index] = value
            with self.assertRaisesRegex(ValueError, message):
                plan.check_scope(changed, entries, tables)

    def test_planned_authorization_cannot_masquerade_as_released(self):
        with patch.dict(plan.GROUPS, {
                "V5": "invitations",
                "identity": plan.GROUPS["identity"].replace("invitations", "membership_permissions")}):
            with self.assertRaisesRegex(ValueError, "attested business tables"):
                plan.check_graph(plan.dictionary())


if __name__ == "__main__":
    unittest.main()
