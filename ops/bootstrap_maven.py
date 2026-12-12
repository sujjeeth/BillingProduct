"""Prepare a fresh Maven Wrapper 3.3.4 home. Never run Maven or retry a build here."""
import hashlib
import io
from datetime import timezone
from email.utils import parsedate_to_datetime
import math
import os
from pathlib import Path
import random
import re
import subprocess
import sys
import tempfile
import time
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = "apache-maven-3.9.11"
URL = f"https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.11/{DIST}-bin.zip"
ARCHIVE_URL = f"https://archive.apache.org/dist/maven/maven-3/3.9.11/binaries/{DIST}-bin.zip"
SOURCES = (URL, ARCHIVE_URL)
# Independently pinned from Apache's release archive. See docs/stage2/ci.md.
SHA512 = ("03e2d65d4483a3396980629f260e25cac0d8b6f7f2791e4dc20bc83f9514db8d"
          "0f05b0479e699a5f34679250c49c8e52e961262ded468a20de0be254d8207076")
DELAYS = (2, 4, 8)
BUDGET = 360


class BootstrapError(Exception):
    pass


def wrapper_config():
    lines = (ROOT / ".mvn/wrapper/maven-wrapper.properties").read_text(encoding="ascii").splitlines()
    config = dict(line.split("=", 1) for line in lines if "=" in line)
    pin = config.pop("distributionSha256Sum", "")
    if (len(lines) != 4 or not re.fullmatch("[0-9a-f]{64}", pin) or config != {
            "wrapperVersion": "3.3.4", "distributionType": "only-script", "distributionUrl": URL}):
        raise BootstrapError("Check the reviewed wrapper version, URL and SHA-256 pin")
    return pin


def wrapper_key(windows):
    # The two upstream only-script launchers derive different directories from the URL.
    if windows:
        return hashlib.sha256(URL.encode("ascii")).hexdigest()
    value = 0
    for byte in URL.encode("ascii"):
        value = (31 * value + byte) % (2 ** 32)
    return format(value, "x")


def remaining(deadline):
    seconds = deadline - time.monotonic()
    if seconds <= 0:
        raise BootstrapError("Total Maven bootstrap time budget exhausted")
    return seconds


def retry_after(headers, status):
    # Ignore intermediary responses (e.g. proxy CONNECT or 103 Early Hints).
    values = []
    final_status = None
    for line in headers.read_bytes().splitlines():
        if line.startswith(b"HTTP/"):
            parts = line.split()
            final_status = parts[1] if len(parts) >= 2 else None
            values.clear()
        elif line.partition(b":")[0].lower() == b"retry-after":
            values.append(line.partition(b":")[2].strip())
    if final_status != status.encode("ascii") or len(values) != 1:
        return None
    raw = values[0]
    if raw.isdigit():
        digits = raw.lstrip(b"0")
        # A huge server delay makes this origin unavailable for this invocation.
        return math.inf if len(digits) > 9 else int(digits or b"0")
    try:
        date = parsedate_to_datetime(raw.decode("ascii"))
        if date.tzinfo is None:
            # HTTP's legacy asctime form has no timezone and means GMT.
            date = date.replace(tzinfo=timezone.utc)
        return max(0, date.timestamp() - time.time())
    except (ValueError, UnicodeError, OverflowError, OSError):
        pass
    return None


def download(archive, pin, deadline):
    attempts = len(DELAYS) + 1
    available = dict.fromkeys(SOURCES, 0.0)
    headers = archive.with_suffix(".headers")
    previous = None
    for attempt in range(1, attempts + 1):
        now = time.monotonic()
        # Prefer the other official origin after a transient failure when both are ready.
        source = min(SOURCES, key=lambda url: (max(now, available[url]), url == previous))
        wait = max(0, available[source] - now)
        if previous is not None:
            base = DELAYS[attempt - 2]
            wait = max(wait, base + random.uniform(0, base))
        if wait >= remaining(deadline):
            raise BootstrapError("No official source can be retried within the total Maven bootstrap time budget")
        if wait:
            print(f"Next official source {source} in {wait:.1f}s", file=sys.stderr, flush=True)
            time.sleep(wait)
        archive.unlink(missing_ok=True)
        headers.unlink(missing_ok=True)
        timeout = remaining(deadline)
        limit = min(90, timeout) if source == URL else timeout
        # Disable curlrc and redirects. Never log response bodies, proxy settings or stderr.
        try:
            result = subprocess.run([
                "curl", "-q", "--silent", "--fail", "--proto", "=https", "--connect-timeout", "10",
                "--max-time", str(limit), "--max-filesize", "12000000", "--write-out", "%{http_code}",
                "--dump-header", str(headers), "--output", str(archive), source,
            ], capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired:
            raise BootstrapError("Total Maven bootstrap time budget exhausted during transfer") from None
        remaining(deadline)
        code = result.returncode
        status = result.stdout if re.fullmatch("[0-9]{3}", result.stdout) else "000"
        if code == 0 and status == "200":
            data = archive.read_bytes()
            if hashlib.sha512(data).hexdigest() != SHA512 or hashlib.sha256(data).hexdigest() != pin:
                raise BootstrapError("Maven ZIP checksum mismatch. Refusing to install")
            print(f"Verified {DIST} from {source} against Apache SHA-512 and wrapper SHA-256 {pin}", flush=True)
            return data

        # DNS, connection, partial transfer, timeout, empty response and transport resets.
        transient = code in (5, 6, 7, 16, 18, 28, 52, 55, 56, 92) or (
            code == 22 and status in ("408", "429", "500", "502", "503", "504"))
        message = f"{source} attempt {attempt}/{attempts} failed (curl {code}, HTTP {status})"
        if not transient or attempt == attempts:
            raise BootstrapError(message + (", retries exhausted" if transient else ", not retryable"))
        delay = retry_after(headers, status) if code == 22 else None
        if status == "429":
            delay = max(60, delay or 0)
        available[source] = time.monotonic() + (delay or 0)
        previous = source
        print(message, file=sys.stderr, flush=True)


def bootstrap(home):
    deadline = time.monotonic() + BUDGET
    pin = wrapper_config()
    if os.getenv("MVNW_REPOURL"):
        raise BootstrapError("Unset MVNW_REPOURL for the verified bootstrap")
    if not home.is_absolute() or home.is_symlink():
        raise BootstrapError("Use a fresh absolute MAVEN_USER_HOME")
    home.mkdir(mode=0o700, parents=True, exist_ok=True)
    if any(home.iterdir()):
        raise BootstrapError("MAVEN_USER_HOME must be empty. Refusing an existing distribution")
    with tempfile.TemporaryDirectory(dir=home) as work:
        stage = Path(work)
        archive = stage / "maven.zip"
        with zipfile.ZipFile(io.BytesIO(download(archive, pin, deadline))) as bundle:
            remaining(deadline)
            bundle.extractall(stage)
        tree = stage / DIST
        for name in ("mvn", "mvn.cmd"):
            if not (tree / "bin" / name).is_file():
                raise BootstrapError("Incomplete Maven distribution")
        if os.name != "nt":
            (tree / "bin/mvn").chmod(0o755)
        destination = home / "wrapper/dists" / DIST / wrapper_key(os.name == "nt")
        remaining(deadline)
        destination.parent.mkdir(parents=True)
        tree.rename(destination)


if __name__ == "__main__":
    try:
        bootstrap(Path(os.getenv("MAVEN_USER_HOME", "")))
    except BootstrapError as error:
        sys.exit(f"Maven bootstrap failed: {error}")
    except (OSError, zipfile.BadZipFile) as error:
        sys.exit(f"Maven bootstrap failed: {type(error).__name__}. Check curl, storage and ZIP integrity.")
