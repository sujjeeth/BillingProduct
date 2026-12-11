"""Scan the checkout, CycloneDX inventory and saved runtime image without a daemon mount."""
from collections import Counter
import json
import os
from pathlib import Path
import subprocess
import sys

scanner = "aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36"
root = Path.cwd()
target = root / "target"
image = "schoolbilling-stage2:verify"
archive = target / "runtime.tar"
high = ["--severity", "HIGH,CRITICAL"]
evidence_path = target / "security-evidence.json"
evidence = {"scanner": scanner, "scans": {}}


def save_evidence():
    temporary = evidence_path.with_suffix(".tmp")
    temporary.write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf8")
    temporary.replace(evidence_path)


def summarize(data):
    # Raw Trivy secrets contain matches and code snippets. Publish counts only.
    packages = []
    secrets = 0
    for result in data.get("Results", []):
        secrets += len(result.get("Secrets", []))
        for vuln in result.get("Vulnerabilities", []):
            packages.append({
                "inventory": result["Type"],
                "id": vuln["VulnerabilityID"],
                "package": vuln["PkgName"],
                "installed": vuln["InstalledVersion"],
                "fixed": vuln.get("FixedVersion"),
                "severity": vuln["Severity"],
                "severitySource": vuln.get("SeveritySource"),
                "advisorySource": vuln.get("DataSource", {}).get("ID"),
            })
    counts = Counter(package["severity"] for package in packages)
    blocked = secrets + counts["HIGH"] + counts["CRITICAL"]
    return {"status": "blocked" if blocked else "passed", "severityCounts": dict(counts),
            "secrets": secrets, "packages": packages}, blocked


def scan(volume, name, command, *args):
    evidence["scans"][name] = {"status": "incomplete"}
    save_evidence()
    report = target / (name + ".json")
    report.unlink(missing_ok=True)
    mounts = ["-v", volume, "-v", f"{target}:/out"]
    if command == "fs":
        mounts.extend(["-v", f"{root}:/source:ro", "--network", "none"])
    subprocess.run(["docker", "run", "--rm", *mounts, scanner, command, "--no-progress",
                    "--format", "json", "--output", "/out/" + report.name, *args], check=True)
    data = json.loads(report.read_text(encoding="utf8"))
    results = data.get("Results", [])
    if data.get("SchemaVersion") != 2 or not data.get("ArtifactName"):
        raise SystemExit("Invalid scanner report")
    if command == "sbom" and not any(r.get("Type") == "jar" for r in results):
        raise SystemExit("Missing Java inventory scan")
    if command == "image" and not (any(r.get("Class") == "os-pkgs" for r in results)
                                   and any(r.get("Type") == "jar" for r in results)):
        raise SystemExit("Missing OS or application scan")
    summary, blocking = summarize(data)
    evidence["scans"][name] = summary
    if command == "image":
        evidence["imageID"] = data["Metadata"]["ImageID"]
    save_evidence()
    print(name, summary["status"], summary["severityCounts"], "secrets", summary["secrets"], flush=True)
    return blocking


def scan_history(volume):
    if subprocess.check_output(["git", "rev-parse", "--is-shallow-repository"]).strip() != b"false":
        raise SystemExit("History is incomplete")
    # Scan added and removed text from all fetched refs. Keep raw history out of build artifacts.
    history = target / "history.patch"
    try:
        with history.open("wb") as output:
            subprocess.run(["git", "log", "--all", "-p", "--no-ext-diff"], stdout=output, check=True)
        if not history.stat().st_size:
            raise SystemExit("No history to inspect")
        return scan(volume, "history", "fs", "--scanners", "secret", "/out/history.patch")
    finally:
        history.unlink(missing_ok=True)


def main():
    evidence["status"] = "incomplete"
    evidence["base"] = next(line.split()[1] for line in (root / "Dockerfile").read_text().splitlines()
                            if line.startswith("FROM "))
    evidence["checkout"] = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    target.mkdir(exist_ok=True)
    save_evidence()
    # Each release check resolves the registries' current databases, even on a warm developer host.
    cache = subprocess.check_output(["docker", "volume", "create"], text=True).strip()
    volume = cache + ":/root/.cache/trivy"
    try:
        findings = scan(volume, "source", "fs", "--scanners", "secret", "--skip-dirs", "/source/target",
                        "--skip-dirs", "/source/.git", "--skip-files", "/source/.env", "/source")
        if os.environ.get("GITHUB_ACTIONS") == "true":
            findings += scan_history(volume)
        trivy = ["docker", "run", "--rm", "-v", volume, scanner]
        for database in ("--download-db-only", "--download-java-db-only"):
            subprocess.run([*trivy, "image", "--no-progress", database], check=True)
        metadata = json.loads(subprocess.check_output([*trivy, "version", "--format", "json"]))
        evidence["version"] = metadata["Version"]
        evidence["databases"] = {name: {key: metadata[name][key] for key in ("Version", "UpdatedAt", "DownloadedAt")}
                                 for name in ("VulnerabilityDB", "JavaDB")}
        save_evidence()
        findings += scan(volume, "dependencies", "sbom", "--scanners", "vuln", *high,
                         "/out/classes/META-INF/sbom/application.cdx.json")
        subprocess.run(["docker", "save", "-o", archive, image], check=True)
        findings += scan(volume, "image", "image", "--input", "/out/runtime.tar", "--scanners", "vuln,secret",
                         "--list-all-pkgs")
        evidence["status"] = "blocked" if findings else "passed"
        save_evidence()
        return int(bool(findings))
    finally:
        archive.unlink(missing_ok=True)
        subprocess.run(["docker", "volume", "rm", cache], check=True, stdout=subprocess.DEVNULL)


if __name__ == "__main__":
    sys.exit(main())
