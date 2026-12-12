"""Exercise the packaged image against a disposable local PostgreSQL cluster."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import socket
import subprocess
import time
import uuid

import flyway_runtime

network = "foundation-" + uuid.uuid4().hex
database = network + "-db"
app = network + "-app"
postgres = "postgres:17@sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c"
runtime = "schoolbilling-stage2:verify"


def docker(*args, variables=None, timeout=90):
    return subprocess.check_output(["docker", *args], env={**os.environ, **(variables or {})},
                                   text=True, stderr=subprocess.STDOUT, timeout=timeout).strip()


def wait_for(check, label):
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        try:
            if check():
                print("PASS", label, flush=True)
                return
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            pass
        time.sleep(1)
    raise SystemExit("Timeout during " + label)


def launch(name, image, variables, *options):
    env_args = [part for key in variables for part in ("-e", key)]
    docker("run", "-d", "--network", network, "--name", name, *options, *env_args, image, variables=variables)


def probe(name, status, state):
    result = docker("exec", app, "curl", "-sS", "-m", "15", "-w", "%{http_code}",
                    "http://127.0.0.1:8080/actuator/health/" + name, timeout=18)
    return result[-3:] == str(status) and json.loads(result[:-3]) == {"status": state}


def database_state():
    # No SQL text, connection details, role names or individual backend IDs in logs.
    try:
        result = docker("exec", database, "psql", "-XAt", "-U", "bootstrap_local",
                        "-d", "schoolbilling_local", "-c",
                        "SELECT count(*), count(*) FILTER (WHERE wait_event_type='Lock'), "
                        "count(*) FILTER (WHERE cardinality(pg_blocking_pids(pid)) > 0) "
                        "FROM pg_stat_activity WHERE datname=current_database() "
                        "AND usename='finance_migrator'", timeout=5)
        if re.fullmatch(r"\d+\|\d+\|\d+", result):
            sessions, waiting, blocked = result.split("|")
            print(f"PostgreSQL migrator sessions={sessions} lock_waits={waiting} blocked={blocked}", flush=True)
            return
    except (OSError, subprocess.SubprocessError):
        pass
    print("PostgreSQL activity unavailable", flush=True)


def verify_migrator(endpoint, password):
    port = re.fullmatch(r"127\.0\.0\.1:(\d{1,5})", endpoint)
    if not port or not 0 < int(port[1]) <= 65535:
        raise SystemExit("Expected a single loopback PostgreSQL port")
    try:
        with socket.create_connection(("127.0.0.1", int(port[1])), timeout=5):
            pass
        role = docker("exec", "-e", "PGPASSWORD", database, "psql", "-XAtw", "-h", "127.0.0.1",
                      "-U", "finance_migrator", "-d", "schoolbilling_local", "-c",
                      "SELECT current_user='finance_owner' AND has_schema_privilege('finance_history','CREATE')",
                      variables={"PGPASSWORD": password}, timeout=10)
    except (OSError, subprocess.SubprocessError):
        raise SystemExit("PostgreSQL loopback or migrator login failed") from None
    if role != "t":
        raise SystemExit("PostgreSQL migrator role/schema check failed")
    print("PASS PostgreSQL loopback, migrator and history schema", flush=True)


def cleanup():
    # Attempt every removal even if an earlier Docker call hangs.
    failed = False
    for command in (["rm", "-fv", app], ["rm", "-fv", database], ["network", "rm", network]):
        try:
            result = subprocess.run(["docker", *command], capture_output=True, timeout=20)
            # A failed launch can legitimately leave no container to remove.
            if result.returncode and not (command[0] == "rm" and b"No such container" in result.stderr):
                failed = True
        except (OSError, subprocess.TimeoutExpired):
            failed = True
    if failed:
        raise SystemExit("Disposable Docker cleanup incomplete")


if not docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}").startswith(("unix:", "npipe:")) or os.getenv("DOCKER_HOST"):
    raise SystemExit("Local Docker required")
passwords = {k: secrets.token_hex(32) for k in ("POSTGRES_PASSWORD","FINANCE_RUNTIME_PASSWORD","FINANCE_MIGRATION_PASSWORD")}
docker("network", "create", network)
try:
    roles = Path("ops/local/01-roles.sql").resolve()
    launch(database, postgres, {**passwords, "POSTGRES_DB": "schoolbilling_local", "POSTGRES_USER": "bootstrap_local"},
           "-p", "127.0.0.1::5432",
           "-v", f"{roles}:/docker-entrypoint-initdb.d/01-roles.sql:ro")
    wait_for(lambda: "accepting connections" in docker("exec", database, "pg_isready", "-h", "127.0.0.1",
             "-U", "bootstrap_local", "-d", "schoolbilling_local", timeout=6), "database startup")
    endpoint = docker("port", database, "5432/tcp")
    verify_migrator(endpoint, passwords["FINANCE_MIGRATION_PASSWORD"])
    migration = {"FLYWAY_URL": f"jdbc:postgresql://{endpoint}/schoolbilling_local"
                 "?connectTimeout=5&socketTimeout=30&options=-c%20lock_timeout%3D10000",
                 "FLYWAY_USER": "finance_migrator",
                 "FLYWAY_PASSWORD": passwords["FINANCE_MIGRATION_PASSWORD"]}
    flyway_runtime.migrate(migration, database_state)

    def psql(user, scripts):
        sql = "\n".join(Path(path).read_text(encoding="utf8") for path in scripts)
        return subprocess.check_output(["docker", "exec", "-i", database, "psql", "-XqAt", "-v",
                    "ON_ERROR_STOP=1", "-U", user, "-d", "schoolbilling_local"], input=sql, text=True,
                    stderr=subprocess.PIPE, timeout=30)

    psql("bootstrap_local", ["ops/local/seed.sql"])
    checks = psql("finance_runtime", ["src/main/resources/db/verify_runtime.sql", "ops/staging/isolation.sql"])
    if checks.splitlines() != ["t"] * 6:
        raise SystemExit("Synthetic isolation check failed")
    print("PASS staging SQL on local fixtures", flush=True)
    launch(app, runtime, {"SPRING_PROFILES_ACTIVE": "local", "DB_PASSWORD": passwords["FINANCE_RUNTIME_PASSWORD"],
           "DB_URL": f"jdbc:postgresql://{database}:5432/schoolbilling_local", "AUTH_ISSUER": "https://identity.invalid",
           "AUTH_JWKS_URI": "https://identity.invalid/keys", "AUTH_AUDIENCE": "authenticated",
           "CORS_ORIGIN": "https://client.invalid"}, "--read-only", "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
           "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--memory", "768m", "--cpus", "1",
           "--pids-limit", "160", "--stop-timeout", "35")
    wait_for(lambda: docker("inspect", "-f", "{{.State.Health.Status}}", app, timeout=5) == "healthy"
             and probe("readiness", 200, "UP"), "container probes")
    docker("exec", app, "sh", "-ec", 'test "$(id -u)" = 10001 && test "$(id -g)" = 10001 && '
           '! command -v javac && ! command -v mvn && ! touch /app/write-test')
    jar, = Path("target").glob("*.jar")
    if docker("exec", app, "sha256sum", "/app/app.jar").split()[0] != hashlib.sha256(jar.read_bytes()).hexdigest():
        raise SystemExit("Artifact mismatch")
    docker("stop", database)
    wait_for(lambda: probe("readiness", 503, "DOWN") and probe("liveness", 200, "UP"), "outage")
    docker("start", database)
    wait_for(lambda: probe("readiness", 200, "UP"), "recovery")
    docker("stop", app)
    logs = docker("logs", app)
    if any(value in logs for value in passwords.values()):
        raise SystemExit("Credential in logs")
    if "Graceful shutdown complete" not in logs or docker("inspect", "-f", "{{.State.ExitCode}}", app) not in ("0","143"):
        raise SystemExit("Graceful stop failed")
    print("PASS runtime restrictions, digest, log check and graceful shutdown")
finally:
    cleanup()
