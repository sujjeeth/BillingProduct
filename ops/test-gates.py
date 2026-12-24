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
    approval = (root / "target/surefire-reports" /
                "TEST-com.schoolbilling.approvalnotification.domain.approval.CorrectionVectorsTest.xml")
    approval_report = approval.read_bytes()
    guard = root / "target/surefire-reports/TEST-com.schoolbilling.SchoolOperationsTest.xml"
    operations = target.with_name("TEST-com.schoolbilling.OperationAccessIT.xml")
    guard_report = guard.read_bytes()
    operations_report = operations.read_bytes()
    original = target.read_bytes()
    for case in ("complete", "missing", "omitted", "skipped", "inconsistent", "failure", "error",
                 "missing migration suite", "missing identity suite", "missing authorization suite",
                 "missing security suite", "missing security case", "missing approval suite",
                 "missing approval case", "replaced approval invocation", "missing guard suite",
                 "missing operation suite", "missing operation case", "skipped operation",
                 "inconsistent operation count", "wrong guard identity", "missing inventory"):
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
        if case == "missing approval suite":
            approval.unlink()
        elif case in ("missing approval case", "replaced approval invocation"):
            partial = ET.fromstring(approval_report)
            if case == "missing approval case":
                partial.remove(next(row for row in partial.findall("testcase") if "[" not in row.attrib["name"]))
                partial.set("tests", str(len(partial.findall("testcase"))))
            else:
                rows = [row for row in partial.findall("testcase") if row.attrib["name"].endswith("]")]
                rows[0].set("name", rows[1].attrib["name"])
            approval.write_bytes(ET.tostring(partial))
        else:
            approval.write_bytes(approval_report)
        guard.write_bytes(guard_report)
        operations.write_bytes(operations_report)
        if case == "missing guard suite":
            guard.unlink()
        elif case == "missing operation suite":
            operations.unlink()
        elif case == "wrong guard identity":
            partial = ET.fromstring(guard_report)
            partial.set("name", "com.schoolbilling.ArchitectureTest")
            guard.write_bytes(ET.tostring(partial))
        elif case in ("missing operation case", "skipped operation", "inconsistent operation count"):
            partial = ET.fromstring(operations_report)
            if case == "missing operation case":
                partial.remove(partial.find("testcase"))
                partial.set("tests", str(len(partial.findall("testcase"))))
            elif case == "skipped operation":
                ET.SubElement(partial.find("testcase"), "skipped")
                partial.set("skipped", "1")
            else:
                partial.set("tests", str(len(partial.findall("testcase")) + 1))
            operations.write_bytes(ET.tostring(partial))
        result = subprocess.run([sys.executable, "-B", checker], cwd=root, capture_output=True)
        if (result.returncode == 0) != (case == "complete"):
            raise SystemExit(f"Unexpected evidence gate result for {case}")
        print("PASS", case)
