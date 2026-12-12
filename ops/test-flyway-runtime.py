"""Offline subprocess and repository fixtures. No public servers or real credentials."""
import contextlib
import hashlib
import io
import os
from pathlib import Path
import socket
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

import flyway_runtime as runtime
import maven_cache


class RepositoryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name).resolve()
        self.env = {"GITHUB_ACTIONS": "true", "CI_MAVEN_REPOSITORY": str(self.repo),
                    "MAVEN_ARGS": f"--settings .mvn/ci-settings.xml -Dmaven.repo.local={self.repo}",
                    "MAVEN_USER_HOME": str(self.repo / "wrapper")}
        self.name = "org/example/plugin/1/plugin-1.jar"
        self.entries = {self.name: hashlib.sha256(b"verified").hexdigest()}
        self.path = self.repo / self.name
        self.path.parent.mkdir(parents=True)
        self.marker = self.path.parent / "_remote.repositories"
        self.marker.write_text("plugin-1.jar>approved-central=\n")
        self.path.write_bytes(b"verified")
        self.credentials = {"FLYWAY_PASSWORD": "synthetic-fixture"}

    def invoke(self, phase):
        with patch.dict(os.environ, self.env, clear=True), \
                patch.object(maven_cache, "reviewed", return_value=self.entries), \
                patch.object(runtime, "run_phase", phase):
            runtime.migrate(self.credentials, Mock())

    def test_review_includes_plugin_core_database_and_driver(self):
        entries = maven_cache.reviewed(maven_cache.LOCK)
        versions = {}
        for artifact in ("flyway-maven-plugin", "flyway-core", "flyway-database-postgresql", "postgresql"):
            jar, = [Path(n) for n in entries if n.split("/")[-3] == artifact and n.endswith(".jar")]
            self.assertIn(jar.with_suffix(".pom").as_posix(), entries)
            versions[artifact] = jar.parent.name
        self.assertEqual(1, len({v for k, v in versions.items() if k.startswith("flyway-")}))

    def test_cache_hit_is_offline_and_preserves_maven_environment(self):
        phase = Mock()
        self.invoke(phase)
        info, migrate = [c.args for c in phase.call_args_list]
        self.assertEqual(["-o", "flyway:info"], info[0][-2:])
        self.assertEqual(["-o", "flyway:migrate", "flyway:validate"], migrate[0][-3:])
        self.assertLessEqual(info[3] + migrate[3], 300)
        for args in (info, migrate):
            self.assertEqual({**self.env, **self.credentials}, args[1])
            self.assertNotIn("synthetic-fixture", " ".join(args[0]))

    def test_partial_cache_resolves_once_before_offline_migration(self):
        self.path.unlink()
        phase = Mock(side_effect=lambda *args: self.path.write_bytes(b"verified"))
        self.invoke(phase)
        info, migrate = [c.args for c in phase.call_args_list]
        self.assertNotIn("-o", info[0])
        self.assertEqual("flyway:info", info[0][-1])
        self.assertEqual(["-o", "flyway:migrate", "flyway:validate"], migrate[0][-3:])

    def test_incomplete_resolution_blocks_migration(self):
        self.path.unlink()
        phase = Mock()
        with self.assertRaisesRegex(SystemExit, "Incomplete"):
            self.invoke(phase)
        phase.assert_called_once()

    def test_bad_hash_or_origin_never_runs_maven(self):
        phase = Mock()
        self.path.write_bytes(b"corrupt")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            self.invoke(phase)
        self.marker.write_text("plugin-1.jar>other=\n")
        with self.assertRaisesRegex(SystemExit, "origin"):
            self.invoke(phase)
        phase.assert_not_called()

    def test_ci_rejects_missing_or_different_repository(self):
        for env in ({"GITHUB_ACTIONS": "true"}, {**self.env, "MAVEN_ARGS": "-ntp"},
                    {**self.env, "CI_MAVEN_REPOSITORY": str(self.repo / "other")}):
            with self.assertRaisesRegex(SystemExit, "repository/settings"):
                runtime.ci_repository(env)

    def test_preflight_failure_never_retries_or_migrates(self):
        phase = Mock(side_effect=SystemExit("failed"))
        with self.assertRaises(SystemExit):
            self.invoke(phase)
        phase.assert_called_once()


class ProcessTests(unittest.TestCase):
    def test_nonzero_exit_preserves_only_classified_diagnostics(self):
        output = io.StringIO()
        diagnose = Mock()
        script = ("import sys; print('x'*100000); print('status code: 429 hidden-value'); "
                  "print('jdbc:private lock timeout hidden-value',file=sys.stderr); sys.exit(7)")
        with contextlib.redirect_stdout(output), self.assertRaisesRegex(SystemExit, "exit=7"):
            runtime.run_phase([sys.executable, "-c", script], os.environ, "fixture", 10, diagnose)
        diagnose.assert_called_once()
        self.assertIn("http-429", output.getvalue())
        self.assertIn("lock-timeout", output.getvalue())
        self.assertNotIn("hidden-value", output.getvalue())
        self.assertNotIn("jdbc:", output.getvalue())
        self.assertLess(len(output.getvalue()), 400)

    def test_success_is_quiet_about_raw_output(self):
        output = io.StringIO()
        diagnose = Mock()
        with contextlib.redirect_stdout(output):
            runtime.run_phase([sys.executable, "-c", "print('Successfully validated hidden-value')"],
                              os.environ, "fixture", 10, diagnose)
        diagnose.assert_not_called()
        self.assertIn("validated", output.getvalue())
        self.assertNotIn("hidden-value", output.getvalue())

    def test_timeout_samples_before_killing_wrapper_and_descendant(self):
        with tempfile.TemporaryDirectory() as temp:
            portfile = Path(temp) / "port"
            child = ("import socket,sys,time,pathlib; s=socket.socket(); "
                     "s.bind(('127.0.0.1',0)); s.listen(); "
                     "pathlib.Path(sys.argv[1]).write_text(str(s.getsockname()[1])); time.sleep(60)")
            wrapper = ("import subprocess,sys,time; "
                       "subprocess.Popen([sys.executable,'-c',sys.argv[1],sys.argv[2]]); time.sleep(60)")
            samples = []

            def sample():
                with socket.create_connection(("127.0.0.1", int(portfile.read_text())), timeout=1):
                    samples.append(True)

            with self.assertRaisesRegex(SystemExit, "timed out"):
                runtime.run_phase([sys.executable, "-c", wrapper, child, str(portfile)],
                                  os.environ, "fixture", 4, sample)
            self.assertEqual([True], samples)
            with self.assertRaises(OSError):
                sample()


if __name__ == "__main__":
    unittest.main()
