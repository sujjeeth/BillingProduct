"""Scan the checkout, CycloneDX inventory and saved runtime image without a daemon mount."""
import json
import os
from pathlib import Path
import subprocess
import sys

scanner = "aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36"
root = Path.cwd()
target = root / "target"
volume = "schoolbilling-trivy-cache:/root/.cache/trivy"
image = "schoolbilling-stage2:verify"
archive = target / "runtime.tar"
high = ["--severity", "HIGH,CRITICAL"]


def scan(name, command, *args):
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
    if command == "image" and not {"os-pkgs", "lang-pkgs"} <= {r.get("Class") for r in results}:
        raise SystemExit("Missing OS or application scan")
    counts = {key: sum(len(r.get(key, [])) for r in results) for key in ("Vulnerabilities", "Secrets")}
    print(name, counts, flush=True)
    blocking = sum(v["Severity"] in ("HIGH", "CRITICAL") for r in results for v in r.get("Vulnerabilities", []))
    print(name, "HIGH or CRITICAL", blocking, flush=True)
    return blocking + counts["Secrets"]


findings = scan("source", "fs", "--scanners", "secret", "--skip-dirs", "/source/target",
                "--skip-dirs", "/source/.git", "--skip-files", "/source/.env", "/source")
if os.environ.get("GITHUB_ACTIONS") == "true":
    if subprocess.check_output(["git", "rev-parse", "--is-shallow-repository"]).strip() != b"false":
        raise SystemExit("History is incomplete")
    # Scan added and removed text from all fetched refs. Keep raw history out of build artifacts.
    history = target / "history.patch"
    try:
        with history.open("wb") as output:
            subprocess.run(["git", "log", "--all", "-p", "--no-ext-diff"], stdout=output, check=True)
        if not history.stat().st_size:
            raise SystemExit("No history to inspect")
        findings += scan("history", "fs", "--scanners", "secret", "/out/history.patch")
    finally:
        history.unlink(missing_ok=True)
findings += scan("dependencies", "sbom", "--scanners", "vuln", *high,
                 "/out/classes/META-INF/sbom/application.cdx.json")
try:
    subprocess.run(["docker", "save", "-o", archive, image], check=True)
    findings += scan("image", "image", "--input", "/out/runtime.tar", "--scanners", "vuln,secret",
                     "--list-all-pkgs")
finally:
    archive.unlink(missing_ok=True)
sys.exit(1 if findings else 0)
