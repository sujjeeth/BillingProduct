"""Bounded Maven preflight and offline Flyway gates for the disposable smoke database."""
import os
from pathlib import Path
import signal
import subprocess
import threading
import time

import maven_cache


WRAPPER = [".\\mvnw.cmd"] if os.name == "nt" else ["sh", "./mvnw"]
PREFLIGHT_SECONDS = 180
MIGRATION_SECONDS = 120


def ci_repository(env):
    """Use exactly the same settings and local repository as clean verify."""
    path = env.get("CI_MAVEN_REPOSITORY")
    if not path and env.get("GITHUB_ACTIONS") != "true":
        return None
    expected = f"--settings .mvn/ci-settings.xml -Dmaven.repo.local={path}"
    if (not path or not Path(path).is_absolute() or not Path(path).is_dir()
            or env.get("MAVEN_ARGS") != expected):
        raise SystemExit("Flyway CI repository/settings mismatch")
    return Path(path)


def missing_artifacts(repo, entries):
    missing = 0
    for name, digest in entries.items():
        path = repo / name
        if not path.exists() and not path.is_symlink():
            missing += 1
            continue
        if not maven_cache.central_download(path):
            raise SystemExit("Flyway repository origin mismatch")
        maven_cache.verified_bytes(path, digest)
    return missing


# Maven errors can contain connection strings, SQL and credentials. Emit constants only.
SIGNALS = {
    b"scanning for projects": "project",
    b":info (": "info",
    b":migrate (": "migrate",
    b":validate (": "validate",
    b"database: jdbc:": "database-connected",
    b"successfully validated": "validated",
    b"successfully applied": "migrated",
    b"could not resolve": "resolution-error",
    b"has not been downloaded": "offline-miss",
    b"could not transfer": "transfer-error",
    b"status code: 429": "http-429",
    b"status code: 503": "http-503",
    b"checksum validation failed": "checksum-error",
    b"password authentication failed": "authentication-error",
    b"connection refused": "connection-refused",
    b"connect timed out": "connect-timeout",
    b"read timed out": "read-timeout",
    b"lock timeout": "lock-timeout",
    b"could not acquire": "lock-acquisition-error",
    b"validate failed": "validation-error",
    b"migration checksum mismatch": "migration-checksum-error",
}


def drain(stream, seen):
    with stream:
        for chunk in iter(lambda: stream.readline(8192), b""):
            lower = chunk.lower()
            for needle, label in SIGNALS.items():
                if needle in lower and label not in seen:
                    seen.append(label)
                    print("Flyway progress:", label, flush=True)


def stop_tree(process):
    """The shell wrapper may still own a running JVM when the deadline expires."""
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                           capture_output=True, timeout=10, check=True)
        else:
            try:
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    pass
                # A descendant can outlive a cooperative wrapper.
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
    finally:
        if process.poll() is None:
            process.kill()
        process.wait(timeout=5)


def run_phase(command, env, phase, seconds, diagnose):
    start = time.monotonic()
    print(f"Flyway {phase} started, deadline={seconds}s", flush=True)
    process = subprocess.Popen(command, env=env, stdin=subprocess.DEVNULL,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                               start_new_session=os.name != "nt")
    seen = []
    reader = threading.Thread(target=drain, args=(process.stdout, seen), daemon=True)
    reader.start()
    try:
        code = process.wait(timeout=seconds)
    except subprocess.TimeoutExpired:
        # Sample before teardown, while any blocked PostgreSQL backend is still visible.
        try:
            diagnose()
        finally:
            stop_tree(process)
        raise SystemExit(f"Flyway {phase} timed out after {seconds}s") from None
    except BaseException:
        stop_tree(process)
        raise
    finally:
        reader.join(timeout=2)
        print(f"Flyway {phase} elapsed={time.monotonic()-start:.1f}s "
              f"last={seen[-1] if seen else 'no-classified-output'}", flush=True)
    if code:
        diagnose()
        raise SystemExit(f"Flyway {phase} failed, exit={code}")


def migrate(credentials, diagnose):
    env = {**os.environ, **credentials}
    repo = ci_repository(env)
    entries = maven_cache.reviewed(maven_cache.LOCK)
    complete = False
    if repo is not None:
        missing = missing_artifacts(repo, entries)
        complete = missing == 0
        print(f"Flyway reviewed repository: {len(entries)-missing}/{len(entries)}", flush=True)
    base = WRAPPER + ["-B", "-ntp", "-Dflyway.lockRetryCount=10", "-Dflyway.connectRetries=0"]
    # The plugin is not loaded by clean verify. Resolve its realm and prove JDBC access
    # with a read-only goal. Never fall back to online migration after an offline error.
    run_phase(base + (["-o"] if complete else []) + ["flyway:info"], env,
              "offline-info" if complete else "resolve-info", PREFLIGHT_SECONDS, diagnose)
    if not complete and repo is not None and missing_artifacts(repo, entries):
        raise SystemExit("Incomplete reviewed Maven repository after Flyway preflight")
    run_phase(base + ["-o", "flyway:migrate", "flyway:validate"], env,
              "offline-migrate-validate", MIGRATION_SECONDS, diagnose)
