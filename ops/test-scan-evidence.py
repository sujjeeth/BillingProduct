"""Exercise the blocking decision and the public evidence boundary using synthetic reports."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import scan


class ScanEvidenceTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.target = Path(temporary.name)
        self.public = self.target / "security-evidence.json"
        for name, value in (("target", self.target), ("evidence_path", self.public), ("evidence", {"scans": {}})):
            replacement = patch.object(scan, name, value)
            replacement.start()
            self.addCleanup(replacement.stop)

    def test_blocked_package_and_secret_are_diagnosable_without_secret_content(self):
        private = "private-fixture-content"
        packages = [{"VulnerabilityID": "CVE-2026-136270", "PkgName": name,
                     "InstalledVersion": "2.43-2ubuntu2.7", "FixedVersion": "2.43-2ubuntu2.8",
                     "Severity": "HIGH", "SeveritySource": "ubuntu"}
                    for name in ("libc-bin", "libc-gconv-modules-extra", "libc6", "locales")]
        report = {"SchemaVersion": 2, "ArtifactName": private, "Metadata": {"ImageID": "synthetic"},
                  "Results": [{"Type": "ubuntu", "Class": "os-pkgs", "Vulnerabilities": packages},
                              {"Type": "jar", "Class": "lang-pkgs"},
                              {"Class": "secret", "Target": private,
                               "Secrets": [{"Match": private, "Code": {"Lines": [private]}}]}]}
        with patch.object(subprocess, "run", side_effect=lambda *args, **kwargs:
                          (self.target / "image.json").write_text(json.dumps(report))):
            self.assertEqual(5, scan.scan("test", "image", "image"))
        saved = self.public.read_text()
        self.assertNotIn(private, saved)
        image = json.loads(saved)["scans"]["image"]
        self.assertEqual("blocked", image["status"])
        self.assertEqual({"HIGH": 4}, image["severityCounts"])
        self.assertEqual(1, image["secrets"])
        self.assertEqual("2.43-2ubuntu2.8", image["packages"][0]["fixed"])

    def test_scanner_error_replaces_stale_success_with_incomplete(self):
        self.public.write_text('{"status":"passed"}')
        with patch.object(subprocess, "run", side_effect=subprocess.CalledProcessError(2, "trivy")):
            with self.assertRaises(subprocess.CalledProcessError):
                scan.scan("test", "dependencies", "sbom")
        self.assertEqual({"status": "incomplete"}, json.loads(self.public.read_text())["scans"]["dependencies"])


if __name__ == "__main__":
    unittest.main()
