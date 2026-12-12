"""Choose an exact cache key and whether this checkout requires a clean resolution."""
import hashlib
import os
from pathlib import Path
import re
import subprocess


INPUTS = (
    "mvnw", "mvnw.cmd", ".github/workflows/verify.yml",
    "ops/bootstrap_maven.py", "ops/ci_cache_policy.py", "ops/maven_cache.py",
    "ops/flyway_runtime.py", "ops/smoke.py",
)


def inputs(revision):
    tree = subprocess.check_output(["git", "ls-tree", "-r", "-z", "--full-tree", revision])
    result = {}
    for record in tree.split(b"\0"):
        if not record:
            continue
        meta, name = record.split(b"\t", 1)
        path = os.fsdecode(name)
        if path in INPUTS or path.startswith(".mvn/") or path.split("/")[-1] == "pom.xml":
            result[name] = meta
    return result


def policy(event, base, system, arch):
    current = inputs("HEAD")
    if not current:
        raise ValueError("No Maven inputs found")
    # The same path set drives change detection and the content key, including deletions.
    fingerprint = hashlib.sha256()
    for name, meta in current.items():
        if meta.split()[0] not in (b"100644", b"100755"):
            raise ValueError("Expected regular Maven inputs")
        fingerprint.update(name + b"\0")
        fingerprint.update(hashlib.sha256(Path(os.fsdecode(name)).read_bytes()).digest())
    key = f"central-v2-ubuntu24-{system}-{arch}-temurin21-mvn3911-{fingerprint.hexdigest()}"
    if event in ("schedule", "workflow_dispatch"):
        return key, event
    if event not in ("push", "pull_request"):
        raise ValueError("Unexpected workflow event")
    if not re.fullmatch("[0-9a-f]{40}", base) or base == "0" * 40:
        return key, "no-baseline"
    # A force-push can leave the previous commit outside the full checkout.
    if subprocess.run(["git", "cat-file", "-e", base + "^{commit}"], capture_output=True).returncode:
        return key, "unavailable-baseline"
    return key, "inputs-changed" if inputs(base) != current else "cache-first"


if __name__ == "__main__":
    key, reason = policy(os.environ["GITHUB_EVENT_NAME"], os.environ.get("BASE_SHA", ""),
                         os.environ["RUNNER_OS"], os.environ["RUNNER_ARCH"])
    print(f"Maven policy {reason}, key {key}")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf8") as output:
        print(f"key={key}", file=output)
        print(f"cold={str(reason != 'cache-first').lower()}", file=output)
