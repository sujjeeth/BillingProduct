"""Exercise negative paths on copies of clean build evidence."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

checker = Path(__file__).with_name("check-reports.py").resolve()
subprocess.run([sys.executable, "-B", checker.with_name("test-migration-plan.py")], check=True)
with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    for source in [*Path("target").glob("*-reports/TEST-*.xml"),
                   Path("target/classes/META-INF/sbom/application.cdx.json")]:
        (root / source.parent).mkdir(parents=True, exist_ok=True)
        shutil.copy(source, root / source)
    target = root / "target/failsafe-reports/TEST-com.schoolbilling.FoundationIT.xml"
    migrations = target.with_name("TEST-com.schoolbilling.MigrationIT.xml")
    migration_report = migrations.read_bytes()
    identities = target.with_name("TEST-com.schoolbilling.IdentityIT.xml")
    identity_report = identities.read_bytes()
    authorization = target.with_name("TEST-com.schoolbilling.AuthorizationIT.xml")
    authorization_report = authorization.read_bytes()
    security = target.with_name("TEST-com.schoolbilling.DatabaseSecurityIT.xml")
    security_report = security.read_bytes()
    original = target.read_bytes()
    for case in ("complete", "missing", "omitted", "skipped", "inconsistent", "failure", "error",
                 "missing migration suite", "missing identity suite", "missing authorization suite",
                 "missing security suite", "missing security case", "missing inventory"):
        tree = ET.fromstring(original)
        if case == "omitted":
            tree.remove(tree.find("testcase"))
            tree.set("tests", str(len(tree.findall("testcase"))))
        elif case in ("skipped", "failure", "error"):
            ET.SubElement(tree.find("testcase"), case)
        elif case == "inconsistent":
            tree.set("tests", "0")
        elif case == "missing inventory":
            (root / "target/classes/META-INF/sbom/application.cdx.json").unlink()
        target.write_bytes(ET.tostring(tree))
        if case == "missing":
            target.unlink()
        if case == "missing migration suite":
            migrations.unlink()
        else:
            migrations.write_bytes(migration_report)
        if case == "missing identity suite":
            identities.unlink()
        else:
            identities.write_bytes(identity_report)
        if case == "missing authorization suite":
            authorization.unlink()
        else:
            authorization.write_bytes(authorization_report)
        if case == "missing security suite":
            security.unlink()
        elif case == "missing security case":
            partial = ET.fromstring(security_report)
            partial.remove(partial.find("testcase"))
            partial.set("tests", str(len(partial.findall("testcase"))))
            security.write_bytes(ET.tostring(partial))
        else:
            security.write_bytes(security_report)
        result = subprocess.run([sys.executable, "-B", checker], cwd=root, capture_output=True)
        if (result.returncode == 0) != (case == "complete"):
            raise SystemExit(f"Unexpected evidence gate result for {case}")
        print("PASS", case)
