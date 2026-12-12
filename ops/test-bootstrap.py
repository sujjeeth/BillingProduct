"""Exercise the bootstrap using synthetic ZIPs, curl responses and a controlled clock."""
import contextlib
from email.utils import formatdate
import hashlib
import io
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import bootstrap_maven as mvn

REAL_CONFIG = mvn.wrapper_config


class BootstrapTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.tree = self.home / "wrapper/dists" / mvn.DIST / mvn.wrapper_key(os.name == "nt")
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as bundle:
            for name in ("mvn", "mvn.cmd"):
                bundle.writestr(f"{mvn.DIST}/bin/{name}", "test launcher")
        self.data = stream.getvalue()
        self.pin = hashlib.sha256(self.data).hexdigest()
        self.outcomes = []
        self.requests = []
        self.elapsed = 0
        self.log = io.StringIO()
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(contextlib.redirect_stderr(self.log))
        stack.enter_context(contextlib.redirect_stdout(self.log))
        stack.enter_context(patch.dict(os.environ, MVNW_REPOURL=""))
        stack.enter_context(patch.object(mvn, "SHA512", hashlib.sha512(self.data).hexdigest()))
        self.config = stack.enter_context(patch.object(mvn, "wrapper_config", return_value=self.pin))
        stack.enter_context(patch.object(mvn.time, "monotonic", side_effect=lambda: self.elapsed))
        stack.enter_context(patch.object(mvn.time, "time", side_effect=lambda: 1700000000 + self.elapsed))
        self.jitter = stack.enter_context(patch.object(mvn.random, "uniform", return_value=0))
        self.sleep = stack.enter_context(patch.object(mvn.time, "sleep", side_effect=self.advance))
        self.curl = stack.enter_context(patch.object(subprocess, "run", side_effect=self.fetch))

    def advance(self, seconds):
        self.elapsed += seconds

    def fetch(self, args, **options):
        self.assertEqual(["curl", "-q"], args[:2])
        self.assertIn(args[-1], (mvn.URL, mvn.ARCHIVE_URL))
        self.requests.append((args[-1], self.elapsed))
        self.assertEqual("10", args[args.index("--connect-timeout") + 1])
        limit = 90 if args[-1] == mvn.URL else mvn.BUDGET
        self.assertEqual(min(limit, mvn.BUDGET - self.elapsed), float(args[args.index("--max-time") + 1]))
        self.assertEqual(mvn.BUDGET - self.elapsed, options["timeout"])
        self.assertNotIn("--insecure", args)
        self.assertNotIn("--location", args)
        target = Path(args[args.index("--output") + 1])
        self.assertFalse(target.exists(), "partial download reused")
        code, status, payload, *extra = self.outcomes.pop(0)
        headers = Path(args[args.index("--dump-header") + 1])
        self.assertFalse(headers.exists(), "old headers reused")
        headers.write_bytes(b"HTTP/2 " + status.encode() + b"\r\n" +
                            (extra[0] if extra else b"") + b"\r\n")
        target.write_bytes(payload)
        return subprocess.CompletedProcess(args, code, status, "private diagnostic")

    def test_first_download(self):
        self.outcomes = [(0, "200", self.data)]
        mvn.bootstrap(self.home)
        self.assertEqual("test launcher", (self.tree / "bin/mvn").read_text())
        self.assertEqual([self.home / "wrapper"], list(self.home.iterdir()))
        self.sleep.assert_not_called()
        self.curl.assert_called_once()
        self.assertEqual([(mvn.URL, 0)], self.requests)

    def test_transient_failure_then_success(self):
        self.outcomes = [(22, "503", b""), (22, "429", b""), (0, "200", self.data)]
        mvn.bootstrap(self.home)
        self.assertEqual([2, 4], [call.args[0] for call in self.sleep.call_args_list])
        self.assertTrue((self.tree / "bin/mvn.cmd").is_file())

    def test_interrupted_transfer_restarts_from_empty_file(self):
        self.outcomes = [(18, "200", self.data[:200]), (0, "200", self.data)]
        mvn.bootstrap(self.home)
        self.assertEqual(2, self.curl.call_count)
        self.assertTrue(self.tree.is_dir())

    def test_retry_exhaustion_is_bounded_and_sanitized(self):
        self.outcomes = [(28, "000", b"partial")] * 4
        with self.assertRaisesRegex(mvn.BootstrapError, "4/4.*curl 28.*retries exhausted") as caught:
            mvn.bootstrap(self.home)
        self.assertEqual([2, 4, 8], [call.args[0] for call in self.sleep.call_args_list])
        self.assertNotIn("private diagnostic", self.log.getvalue() + str(caught.exception))
        self.assertFalse(any(self.home.iterdir()))

    def test_permanent_errors_stop_immediately(self):
        for code, status in [(22, "404"), (60, "000"), (0, "302")]:
            self.outcomes = [(code, status, b"private diagnostic")]
            with self.assertRaisesRegex(mvn.BootstrapError, "1/4.*not retryable"):
                mvn.bootstrap(self.home)
            self.assertFalse(any(self.home.iterdir()))
        self.sleep.assert_not_called()

    def test_corrupt_or_truncated_success_never_extracts(self):
        for data in (self.data[:-1], self.data + b"unexpected"):
            self.outcomes = [(0, "200", data)]
            self.config.return_value = hashlib.sha256(data).hexdigest()
            with self.assertRaisesRegex(mvn.BootstrapError, "checksum mismatch"):
                mvn.bootstrap(self.home)
            self.assertFalse(any(self.home.iterdir()))
        self.sleep.assert_not_called()

    def test_bad_wrapper_checksum_rejected_even_with_valid_apache_digest(self):
        self.config.return_value = "0" * 64
        self.outcomes = [(0, "200", self.data)]
        with self.assertRaisesRegex(mvn.BootstrapError, "checksum mismatch"):
            mvn.bootstrap(self.home)
        self.assertFalse(any(self.home.iterdir()))

    def test_existing_executable_is_never_trusted_or_overwritten(self):
        self.tree.mkdir(parents=True)
        sentinel = self.tree / "bin"
        sentinel.write_text("unexpected")
        with self.assertRaisesRegex(mvn.BootstrapError, "must be empty"):
            mvn.bootstrap(self.home)
        self.curl.assert_not_called()
        self.assertEqual("unexpected", sentinel.read_text())

    def test_interrupted_extraction_never_publishes_a_home(self):
        self.outcomes = [(0, "200", self.data)]
        with patch.object(zipfile.ZipFile, "extractall", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                mvn.bootstrap(self.home)
        self.assertFalse(any(self.home.iterdir()))

    def test_repository_override_rejected_before_network(self):
        with patch.dict(os.environ, MVNW_REPOURL="https://mirror.invalid"):
            with self.assertRaisesRegex(mvn.BootstrapError, "MVNW_REPOURL"):
                mvn.bootstrap(self.home)
        self.curl.assert_not_called()

    def test_429_with_long_retry_after_uses_verified_archive(self):
        self.jitter.return_value = 1.5
        self.outcomes = [(22, "429", b"", b"Retry-After: 3600\r\n"), (0, "200", self.data)]
        mvn.bootstrap(self.home)
        self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 3.5)], self.requests)
        self.assertEqual("test launcher", (self.tree / "bin/mvn").read_text())

    def test_delta_and_http_date_are_per_origin_minimums(self):
        for value in ("100", formatdate(1700000100, usegmt=True)):
            with self.subTest(value=value):
                self.elapsed = 0
                self.requests.clear()
                self.outcomes = [(22, "429", b"", f"retry-after: {value}\r\n".encode()),
                                 (22, "503", b"", b"Retry-After: 200\r\n"), (0, "200", self.data)]
                with tempfile.TemporaryDirectory() as separate:
                    mvn.bootstrap(Path(separate))
                self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 2), (mvn.URL, 100)], self.requests)

    def test_missing_and_malformed_retry_after_apply_conservative_cooldown(self):
        for field in (b"", b"Retry-After: later\r\n", b"Retry-After: -1\r\n"):
            with self.subTest(field=field):
                self.elapsed = 0
                self.requests.clear()
                self.outcomes = [(22, "429", b"", field), (22, "429", b""), (0, "200", self.data)]
                with tempfile.TemporaryDirectory() as separate:
                    mvn.bootstrap(Path(separate))
                self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 2), (mvn.URL, 60)], self.requests)

    def test_interrupted_archive_transfer_starts_over_at_archive(self):
        self.outcomes = [(22, "429", b""), (18, "200", b"partial"), (0, "200", self.data)]
        mvn.bootstrap(self.home)
        self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 2), (mvn.ARCHIVE_URL, 6)], self.requests)

    def test_neither_source_available_before_deadline(self):
        self.outcomes = [(22, "429", b"", b"Retry-After: 9999999999999\r\n")] * 2
        with self.assertRaisesRegex(mvn.BootstrapError, "time budget"):
            mvn.bootstrap(self.home)
        self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 2)], self.requests)
        self.assertFalse(any(self.home.iterdir()))

    def test_transfer_timeout_is_limited_by_total_budget(self):
        with patch.object(mvn, "BUDGET", 5):
            self.outcomes = [(22, "503", b""), (22, "503", b"")]
            with self.assertRaisesRegex(mvn.BootstrapError, "time budget"):
                mvn.bootstrap(self.home)
        self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 2)], self.requests)

    def test_subprocess_deadline_stops_all_downloads(self):
        self.curl.side_effect = subprocess.TimeoutExpired(["curl"], 10)
        with self.assertRaisesRegex(mvn.BootstrapError, "time budget"):
            mvn.bootstrap(self.home)
        self.curl.assert_called_once()
        self.assertFalse(any(self.home.iterdir()))

    def test_expired_budget_during_extraction_never_publishes(self):
        self.outcomes = [(0, "200", self.data)]
        extract = zipfile.ZipFile.extractall
        def slow_extract(bundle, stage):
            extract(bundle, stage)
            self.advance(mvn.BUDGET + 1)
        with patch.object(zipfile.ZipFile, "extractall", slow_extract):
            with self.assertRaisesRegex(mvn.BootstrapError, "time budget"):
                mvn.bootstrap(self.home)
        self.assertFalse(any(self.home.iterdir()))

    def test_permanent_archive_denial_is_terminal(self):
        self.outcomes = [(22, "429", b""), (22, "403", b"denied")]
        with self.assertRaisesRegex(mvn.BootstrapError, "HTTP 403.*not retryable"):
            mvn.bootstrap(self.home)
        self.assertEqual([(mvn.URL, 0), (mvn.ARCHIVE_URL, 2)], self.requests)
        self.assertFalse(any(self.home.iterdir()))

    def test_bad_bytes_at_either_origin_block_before_opening_zip(self):
        for first in ([], [(22, "429", b"")]):
            self.requests.clear()
            self.outcomes = first + [(0, "200", b"invalid")]
            with patch.object(zipfile, "ZipFile") as extract:
                with self.assertRaisesRegex(mvn.BootstrapError, "checksum mismatch"):
                    mvn.bootstrap(self.home)
                extract.assert_not_called()
            self.assertEqual(len(first) + 1, len(self.requests))
            self.assertFalse(any(self.home.iterdir()))

    def test_unapproved_wrapper_source_fails_before_curl(self):
        with tempfile.TemporaryDirectory() as checkout:
            root = Path(checkout)
            config = Path(".mvn/wrapper/maven-wrapper.properties")
            (root / config.parent).mkdir(parents=True)
            (root / config).write_text((mvn.ROOT / config).read_text().replace(mvn.URL, "https://other.invalid/maven.zip"))
            with patch.object(mvn, "ROOT", root):
                self.config.side_effect = REAL_CONFIG
                with self.assertRaisesRegex(mvn.BootstrapError, "reviewed wrapper"):
                    mvn.bootstrap(self.home)
            self.curl.assert_not_called()


if __name__ == "__main__":
    unittest.main()
