"""Exercise the real bootstrap and ZIP handling, substituting only the network and sleep."""
import contextlib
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
        self.log = io.StringIO()
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(contextlib.redirect_stderr(self.log))
        stack.enter_context(contextlib.redirect_stdout(self.log))
        stack.enter_context(patch.dict(os.environ, MVNW_REPOURL=""))
        stack.enter_context(patch.object(mvn, "SHA512", hashlib.sha512(self.data).hexdigest()))
        self.config = stack.enter_context(patch.object(mvn, "wrapper_config", return_value=self.pin))
        self.sleep = stack.enter_context(patch.object(mvn.time, "sleep"))
        self.curl = stack.enter_context(patch.object(subprocess, "run", side_effect=self.fetch))

    def fetch(self, args, **options):
        self.assertEqual(["curl", "-q"], args[:2])
        self.assertEqual(mvn.URL, args[-1])
        self.assertEqual("10", args[args.index("--connect-timeout") + 1])
        self.assertEqual("90", args[args.index("--max-time") + 1])
        self.assertNotIn("--insecure", args)
        self.assertNotIn("--location", args)
        target = Path(args[args.index("--output") + 1])
        self.assertFalse(target.exists(), "partial download reused")
        code, status, payload = self.outcomes.pop(0)
        target.write_bytes(payload)
        return subprocess.CompletedProcess(args, code, status, "private diagnostic")

    def test_first_download(self):
        self.outcomes = [(0, "200", self.data)]
        mvn.bootstrap(self.home)
        self.assertEqual("test launcher", (self.tree / "bin/mvn").read_text())
        self.assertEqual([self.home / "wrapper"], list(self.home.iterdir()))
        self.sleep.assert_not_called()
        self.curl.assert_called_once()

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


if __name__ == "__main__":
    unittest.main()
