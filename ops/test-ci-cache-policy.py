"""Regression checks for CI cache decisions, integrity and workflow gates."""
import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import ci_cache_policy as policy
import maven_cache as cache


ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / ".github/workflows/verify.yml").read_text(encoding="utf8")
BASE = "a" * 40
POM = "org/example/release/1/release-1.pom"
JAR = "org/example/release/1/release-1.jar"


def decide(event, changed=False):
    tree = {b"pom.xml": b"100644 blob " + b"a" * 40}
    old = {} if changed else tree
    with patch.object(policy, "inputs", side_effect=[tree, old]), \
            patch.object(policy.subprocess, "run") as check:
        check.return_value.returncode = 0
        return policy.policy(event, BASE, "Linux", "X64")


class PolicyTests(unittest.TestCase):
    def test_integration_push_hit(self):
        key, reason = decide("push")
        self.assertEqual("cache-first", reason)
        self.assertEqual("hit", cache.restore_mode("false", key, key, "true"))
        self.assertNotIn("lookup-only:", WORKFLOW)
        self.assertIn("if: steps.policy.outputs.cold == 'false'", WORKFLOW)

    def test_integration_push_miss(self):
        key, _ = decide("push")
        for hit in ("false", ""):
            self.assertEqual("miss", cache.restore_mode("false", key, "", hit))

    def test_pr_exact_key_and_merge_candidate(self):
        key, reason = decide("pull_request")
        self.assertEqual((key, reason), decide("push"))
        self.assertEqual("hit", cache.restore_mode("false", key, key, "true"))
        self.assertIn("|| github.sha }}", WORKFLOW)
        self.assertNotIn("pull_request.head.sha", WORKFLOW)
        self.assertNotIn("restore-keys:", WORKFLOW)
        for match, hit in ((key + "-stale", "false"), ("wrong", "true"), ("", "true")):
            with self.assertRaises(ValueError):
                cache.restore_mode("false", key, match, hit)

    def test_inventory_declarations_wrapper_and_resolver_changes_force_cold(self):
        for name in (".mvn/ci-dependencies.sha256", "pom.xml", "nested/pom.xml", "mvnw.cmd",
                     ".mvn/wrapper/maven-wrapper.properties", ".mvn/ci-settings.xml",
                     ".mvn/maven.config", "ops/maven_cache.py", "ops/bootstrap_maven.py",
                     "ops/ci_cache_policy.py", "ops/flyway_runtime.py", ".github/workflows/verify.yml"):
            tree = b"100644 blob abc\t" + name.encode() + b"\0" + b"100644 blob def\tdocs/foo.md\0"
            with patch.object(policy.subprocess, "check_output", return_value=tree):
                self.assertEqual([name.encode()], list(policy.inputs(BASE)))
        for event in ("push", "pull_request"):
            self.assertEqual("inputs-changed", decide(event, changed=True)[1])
        with patch.object(Path, "read_bytes", return_value=b"changed"):
            changed = decide("push")[0]
        self.assertNotEqual(changed, decide("push")[0])

    def test_scheduled_and_manual_are_always_cold(self):
        for event in ("workflow_dispatch", "schedule"):
            key, reason = decide(event)
            self.assertEqual(event, reason)
            self.assertEqual("miss", cache.restore_mode("true", key, "", ""))
            with self.assertRaises(ValueError):
                cache.restore_mode("true", key, key, "true")
        self.assertIn("cron: '17 3 * * 1'", WORKFLOW)
        self.assertIn("github.event_name == 'schedule' && 'refs/heads/backend-dhanusri'", WORKFLOW)

    def test_missing_baseline_never_uses_cache(self):
        for sha in ("", "0" * 40):
            self.assertEqual("no-baseline", policy.policy("push", sha, "Linux", "X64")[1])
        with patch.object(policy, "inputs", return_value={b"pom.xml": b"100644 blob abc"}), \
                patch.object(policy.subprocess, "run") as check:
            check.return_value.returncode = 1
            self.assertEqual("unavailable-baseline", policy.policy("push", BASE, "Linux", "X64")[1])

    def test_publication_requires_successful_integration_push(self):
        guard = ("if: github.event_name == 'push' && github.ref == 'refs/heads/backend-dhanusri' "
                 "&& steps.dependencies.outputs.cache-hit != 'true'")
        self.assertEqual(2, WORKFLOW.count(guard))
        self.assertEqual(2, WORKFLOW.count("key: ${{ steps.policy.outputs.key }}"))
        self.assertNotIn("continue-on-error", WORKFLOW)
        self.assertNotIn("pull_request_target", WORKFLOW)
        steps = ("sh ./mvnw -B -ntp clean verify", "ops/check-reports.py", "probes/run.ps1",
                 "ops/smoke.py", "ops/maven_cache.py verify", "ops/scan.py", "name: verified-foundation",
                 "ops/maven_cache.py pack", "actions/cache/save@")
        self.assertEqual(sorted(map(WORKFLOW.index, steps)), list(map(WORKFLOW.index, steps)))


class BundleTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.repo, self.bundle = self.root / "repo", self.root / "bundle"
        self.entries = {name: hashlib.sha256(name.encode()).hexdigest() for name in (POM, JAR)}
        self.bundle.mkdir()
        for name, digest in self.entries.items():
            (self.bundle / digest).write_bytes(name.encode())

    def test_complete_bundle_restores_verified_origin_and_rebuilds_pins(self):
        self.assertEqual(2, cache.restore(self.repo, self.bundle, self.entries, True))
        cache.configure_checksums(self.repo, self.entries)
        pins = self.repo / ".checksums/checksums-approved-central.sha256"
        self.assertEqual(self.entries, cache.reviewed(pins))
        cache.verify_repository(self.repo, self.entries)

    def test_missing_unknown_and_corrupt_files_never_install(self):
        blob = self.bundle / self.entries[JAR]
        blob.unlink()
        for change in ("missing", "unknown", "corrupt"):
            if change == "unknown":
                (self.bundle / "extra").write_bytes(b"extra")
            elif change == "corrupt":
                (self.bundle / "extra").unlink()
                blob.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                cache.restore(self.repo, self.bundle, self.entries, True)
            self.assertFalse(self.repo.exists())

    def test_unreviewed_or_tampered_repository_cannot_be_published(self):
        cache.restore(self.repo, self.bundle, self.entries, True)
        extra = self.repo / "unreviewed.jar"
        extra.write_bytes(b"extra")
        for change in ("extra", "modified", "absent"):
            if change == "modified":
                extra.unlink()
                (self.repo / JAR).write_bytes(b"changed")
            elif change == "absent":
                (self.repo / JAR).unlink()
            out = self.root / "published"
            with self.assertRaises(ValueError):
                cache.pack(self.repo, out, self.entries)
            self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
