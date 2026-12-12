"""Run the pinned Maven client against a loopback-only fixture repository, plus cache tests."""
import hashlib
from email.utils import formatdate
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
import time
import unittest
from zipfile import ZipFile

import maven_cache as cache

ROOT = Path(__file__).resolve().parents[1]
WRAPPER = [str(ROOT / "mvnw.cmd")] if os.name == "nt" else ["sh", str(ROOT / "mvnw")]
CENTRAL = "https://repo.maven.apache.org/maven2"
GROUP = "qa.fixture"
PLUGIN = "rate-plugin"
GOAL = f"{GROUP}:{PLUGIN}:1:probe"


def artifact(artifact_id, extension):
    return f"/qa/fixture/{artifact_id}/1/{artifact_id}-1.{extension}"


def pom(name, packaging="jar", parent="", extra=""):
    return (f"<project><modelVersion>4.0.0</modelVersion>{parent}<groupId>{GROUP}</groupId>"
            f"<artifactId>{name}</artifactId><version>1</version><packaging>{packaging}</packaging>{extra}</project>").encode()


def jar(entries):
    target = io.BytesIO()
    with ZipFile(target, "w") as bundle:
        for name, data in entries.items():
            bundle.writestr(name, data)
    return target.getvalue()


class Resolution(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name)
        version = subprocess.check_output(WRAPPER + ["-v"], cwd=ROOT, text=True)
        if "Apache Maven 3.9.11 " not in version:
            raise ValueError("Expected pinned Maven")
        home = Path(re.search(r"Maven home: (.+)", version).group(1).strip())
        if not (home / "lib/maven-resolver-transport-http-1.9.24.jar").is_file():
            raise ValueError("Unexpected Resolver")
        java = cls.root / "Probe.java"
        java.write_text('package qa; public class Probe extends org.apache.maven.plugin.AbstractMojo {'
                        'public void execute() throws org.apache.maven.plugin.MojoFailureException {'
                        'getLog().info("FIXTURE_EXECUTED"); if(Boolean.getBoolean("fixture.fail")) '
                        'throw new org.apache.maven.plugin.MojoFailureException("intentional failure");}}')
        subprocess.run(["javac", "-proc:none", "-cp", str(home / "lib/*"), "-d", str(cls.root), str(java)], check=True)
        descriptor = (f"<plugin><name>fixture</name><groupId>{GROUP}</groupId><artifactId>{PLUGIN}</artifactId>"
                      "<version>1</version><goalPrefix>rate</goalPrefix><mojos><mojo><goal>probe</goal>"
                      "<implementation>qa.Probe</implementation><language>java</language>"
                      "<requiresDependencyResolution>compile</requiresDependencyResolution>"
                      "<instantiationStrategy>per-lookup</instantiationStrategy>"
                      "</mojo></mojos></plugin>")
        empty = jar({})
        cls.artifacts = {artifact("parent", "pom"): pom("parent", "pom"),
                         artifact(PLUGIN, "pom"): pom(PLUGIN, "maven-plugin"),
                         artifact(PLUGIN, "jar"): jar({"META-INF/maven/plugin.xml": descriptor,
                                                       "qa/Probe.class": (cls.root / "qa/Probe.class").read_bytes()}),
                         artifact("dependency", "pom"): pom("dependency"),
                         artifact("dependency", "jar"): empty,
                         "/org/codehaus/plexus/plexus-utils/1.1/plexus-utils-1.1.jar": empty}
        cls.artifacts.update({p + ".sha1": hashlib.sha1(b).hexdigest().encode() for p, b in cls.artifacts.items()})
        parent = "<parent><groupId>qa.fixture</groupId><artifactId>parent</artifactId><version>1</version><relativePath/></parent>"
        dep = "<dependencies><dependency><groupId>qa.fixture</groupId><artifactId>dependency</artifactId><version>1</version></dependency></dependencies>"
        (cls.root / "pom.xml").write_bytes(pom("project", parent=parent, extra=dep))
        (cls.root / ".mvn").mkdir()
        shutil.copy(ROOT / ".mvn/maven.config", cls.root / ".mvn")
        cls.events = []
        cls.throttle = {}
        cls.broken = set()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                cls.events.append((self.path, time.monotonic()))
                failures, delay = cls.throttle.get(self.path, (0, 0))
                if failures:
                    cls.throttle[self.path] = (failures - 1, delay)
                    self.send_response(429)
                    if delay is not None:
                        self.send_header("Retry-After", str(delay))
                    self.end_headers()
                    return
                data = cls.artifacts.get(self.path)
                if data is None:
                    self.send_error(404)
                    return
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"0" * 40 if self.path in cls.broken else data)

            def log_message(self, *args):
                pass

        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.addClassCleanup(cls.server.server_close)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.addClassCleanup(cls.server.shutdown)
        settings = (ROOT / ".mvn/ci-settings.xml").read_text()
        if settings.count(CENTRAL) != 1 or "<mirrorOf>*</mirrorOf>" not in settings:
            raise ValueError("Expected exclusive Central mirror")
        (cls.root / "settings.xml").write_text(settings.replace(CENTRAL, f"http://127.0.0.1:{cls.server.server_port}"))

    def setUp(self):
        self.events.clear()
        self.throttle.clear()
        self.broken.clear()

    def invoke(self, *goals):
        with tempfile.TemporaryDirectory(dir=self.root) as repo:
            result = subprocess.run(WRAPPER + ["-B", "-ntp", "-X", "-s", "settings.xml",
                                    "-f", "pom.xml", f"-Dmaven.repo.local={repo}", *goals],
                                    cwd=self.root, timeout=90, capture_output=True, text=True,
                                    env={k: v for k, v in os.environ.items() if k != "MAVEN_ARGS"})
        output = result.stdout + result.stderr
        self.assertIn("HttpTransporter", output)
        return result.returncode, output

    def test_parent_dependency_and_plugin_recover_after_retry_after(self):
        paths = [artifact("parent", "pom"), artifact("dependency", "jar"), artifact(PLUGIN, "jar")]
        self.throttle.update({p: (1, 1) for p in paths})
        code, out = self.invoke(GOAL)
        self.assertEqual(0, code, "\n".join(line[:220] for line in out.splitlines() if line.startswith("[ERROR]"))[:1500])
        self.assertIn("FIXTURE_EXECUTED", out)
        for path in paths:
            times = [t for p, t in self.events if p == path]
            self.assertEqual(2, len(times), path)
            self.assertGreaterEqual(times[1] - times[0], 0.95)

    def test_retry_exhaustion(self):
        path = artifact("parent", "pom")
        self.throttle[path] = (10, 1)
        code, out = self.invoke("validate")
        self.assertNotEqual(0, code)
        self.assertIn("429", out)
        self.assertEqual(4, sum(p == path for p, _ in self.events))

    def test_over_max_retry_after_aborts(self):
        path = artifact("parent", "pom")
        for delay in (121, formatdate(time.time() + 600, usegmt=True)):
            with self.subTest(delay=delay):
                self.events.clear()
                self.throttle[path] = (10, delay)
                code, _ = self.invoke("validate")
                self.assertNotEqual(0, code)
                self.assertEqual(1, sum(p == path for p, _ in self.events))

    def test_linear_backoff_without_usable_retry_after(self):
        path = artifact("parent", "pom")
        for delay in (None, "invalid"):
            with self.subTest(delay=delay):
                self.events.clear()
                self.throttle[path] = (2, delay)
                code, _ = self.invoke("-Daether.connector.http.retryHandler.interval=250", "validate")
                self.assertEqual(0, code)
                times = [t for p, t in self.events if p == path]
                self.assertEqual(3, len(times))
                self.assertGreaterEqual(times[1] - times[0], 0.24)
                self.assertGreaterEqual(times[2] - times[1], 0.49)

    def test_checksum_mismatch_blocks(self):
        self.broken.add(artifact("parent", "pom") + ".sha1")
        code, out = self.invoke("validate")
        self.assertNotEqual(0, code)
        self.assertIn("Checksum", out)

    def test_non_network_failure_propagates_once(self):
        code, out = self.invoke("-Dfixture.fail=true", GOAL)
        self.assertNotEqual(0, code)
        self.assertIn("intentional failure", out)
        self.assertEqual(1, out.count("FIXTURE_EXECUTED"))

    def pinned_parent(self, repo, entries):
        cache.configure_checksums(repo, entries)
        env = {k: v for k, v in os.environ.items() if k != "MAVEN_ARGS"}
        env["MAVEN_OPTS"] = " ".join(cache.TRUSTED_CHECKSUMS)
        return subprocess.run(WRAPPER + ["-B", "-ntp", "-s", "settings.xml",
                              f"-Dmaven.repo.local={repo}", "validate"], cwd=self.root,
                              env=env, capture_output=True, text=True, timeout=90)

    def test_verified_parent_hit_avoids_http_after_cold_429(self):
        path = artifact("parent", "pom")
        entries = {path[1:]: hashlib.sha256(self.artifacts[path]).hexdigest()}
        self.throttle[path] = (1, 1)
        with tempfile.TemporaryDirectory(dir=self.root) as temp:
            cold, bundle, warm = (Path(temp) / name for name in ("cold", "bundle", "warm"))
            cache.restore(cold, bundle, entries, False)
            self.assertEqual(0, self.pinned_parent(cold, entries).returncode)
            self.assertEqual(2, sum(p == path for p, _ in self.events))
            cache.pack(cold, bundle, entries)
            self.assertEqual(1, cache.restore(warm, bundle, entries, True))
            self.events.clear()
            self.assertEqual(0, self.pinned_parent(warm, entries).returncode)
            self.assertEqual([], self.events)

    def test_trusted_checksum_rejects_unknown_or_changed_parent(self):
        # The fixture server still supplies a correct transport checksum in both cases.
        for key in (artifact("dependency", "pom"), artifact("parent", "pom")):
            with tempfile.TemporaryDirectory(dir=self.root) as temp:
                result = self.pinned_parent(Path(temp), {key[1:]: "0" * 64})
                self.assertNotEqual(0, result.returncode)
                self.assertIn("checksum", (result.stdout + result.stderr).lower())


class CacheTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.repo, self.bundle = root / "repository", root / "cache"
        self.name = "org/example/lib/1/lib-1.jar"
        self.pin = hashlib.sha256(b"release").hexdigest()
        self.entries = {self.name: self.pin}

    def test_valid_restore_excludes_unrelated_files(self):
        src = self.repo.parent / "seed"
        path = src / self.name
        path.parent.mkdir(parents=True)
        path.write_bytes(b"release")
        (path.parent / "_remote.repositories").write_text("lib-1.jar>approved-central=\n")
        (path.parent / "settings.xml").write_text("fixture")
        cache.pack(src, self.bundle, self.entries)
        self.assertEqual([self.pin], [p.name for p in self.bundle.iterdir()])
        self.assertEqual(1, cache.restore(self.repo, self.bundle, self.entries, True))
        self.assertTrue(cache.central_download(self.repo / self.name))

    def test_cache_miss(self):
        self.assertEqual(0, cache.restore(self.repo, self.bundle, self.entries, False))
        self.assertEqual([], list(self.repo.iterdir()))

    def test_corrupt_cache_never_becomes_live(self):
        self.bundle.mkdir()
        (self.bundle / self.pin).write_bytes(b"corrupt")
        with self.assertRaisesRegex(ValueError, "mismatch"):
            cache.restore(self.repo, self.bundle, self.entries, True)
        self.assertFalse(self.repo.exists())

    def test_unreviewed_file_rejected(self):
        self.bundle.mkdir()
        (self.bundle / "settings.xml").write_text("fixture")
        with self.assertRaisesRegex(ValueError, "Unreviewed"):
            cache.restore(self.repo, self.bundle, self.entries, True)

    def test_publication_is_restricted_to_integration_push(self):
        workflow = (ROOT / ".github/workflows/verify.yml").read_text()
        steps = workflow.split("      - name:")
        writers = [s for s in steps if "actions/cache/save@" in s or "ops/maven_cache.py pack " in s]
        self.assertEqual(2, len(writers))
        for step in writers:
            self.assertIn("if: github.event_name == 'push' && github.ref == 'refs/heads/backend-dhanusri' "
                          "&& steps.dependencies.outputs.cache-hit != 'true'\n", step)
        self.assertNotRegex(workflow, r"uses: actions/cache@|pull_request_target")
        self.assertIn("uses: actions/cache/restore@", workflow)


if __name__ == "__main__":
    unittest.main()
