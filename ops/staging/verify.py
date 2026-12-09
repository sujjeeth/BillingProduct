"""Run read-only probes on an explicitly selected synthetic Supabase project."""
import os
from pathlib import Path
import re
import subprocess


def required(key):
    value = os.getenv(key, "")
    if not value.strip():
        raise SystemExit("Missing " + key)
    return value


if required("SPRING_PROFILES_ACTIVE") != "staging":
    raise SystemExit("Staging only")
project = required("STAGING_PROJECT_REF")
if not re.fullmatch("[a-z0-9]+", project) or required("CONFIRM_SYNTHETIC_STAGING") != project:
    raise SystemExit("Select and confirm the synthetic staging project")
ca = Path(required("DB_CA_CERT"))
if not ca.is_absolute() or not ca.is_file():
    raise SystemExit("Supply the trusted staging CA")
host = required("STAGING_DB_HOST")
pool = bool(re.fullmatch(r"[a-z0-9-]+[.]pooler[.]supabase[.]com", host))
if not pool and host != f"db.{project}.supabase.co":
    raise SystemExit("Unexpected endpoint")
base = {k: v for k, v in os.environ.items() if k in ("PATH","Path","SystemRoot","TEMP","TMP","HOME","USERPROFILE")}


def verify(role, password, sql, expected):
    env = dict(base, PGHOST=host, PGPORT="5432", PGDATABASE="postgres", PGSSLMODE="verify-full",
               PGSSLROOTCERT=str(ca), PGCONNECT_TIMEOUT="8", PGUSER=role + ("." + project if pool else ""),
               PGPASSWORD=required(password), PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=10000")
    try:
        result = subprocess.run(["psql","-X","-w","-qAt","-v","ON_ERROR_STOP=1"], input=sql,
                                env=env, text=True, capture_output=True, timeout=45)
    except (OSError, subprocess.TimeoutExpired):
        raise SystemExit("Staging client unavailable or timed out") from None
    if result.returncode or result.stdout.splitlines() != ["t"] * expected:
        raise SystemExit("FAIL staging checks for " + role)
    print("PASS", role, expected, "checks")


root = Path(__file__).resolve().parents[2]
verify("finance_migrator", "STAGING_MIGRATION_PASSWORD", """
SELECT session_user='finance_migrator' AND current_user='finance_owner'
    AND has_schema_privilege('finance_history','USAGE')
    AND has_schema_privilege('finance','CREATE');
""", 1)
verify("finance_runtime", "DB_PASSWORD", (root / "src/main/resources/db/verify_runtime.sql").read_text()
       + (root / "ops/staging/isolation.sql").read_text(), 6)
