import os
import subprocess
import sys
import tempfile
import unittest

import pii_check

# Values that must be flagged are built from pieces, so this file passes its own check.
AT = "@"
EMAIL = "pat.lee" + AT + "realmail" + ".org"
PHONE = "-".join(["919", "321", "7788"])
UUID = "-".join(["3f2a9c1e", "7b4d", "4e2a", "9c31", "5d8e0a6b2f14"])


def kinds(text):
    return [kind for kind, _ in pii_check.scan_line(text)]


class ScanLine(unittest.TestCase):
    def test_flags_email_phone_and_uuid(self):
        self.assertEqual(kinds(f"write to {EMAIL}"), ["email"])
        self.assertEqual(kinds(f"call {PHONE}"), ["phone"])
        self.assertEqual(kinds("call (919) 321" + "-7788"), ["phone"])
        self.assertEqual(kinds("call +" + " ".join(["44", "20", "7946", "0958"])), ["phone"])
        self.assertEqual(kinds(f"id {UUID}"), ["uuid"])

    def test_allows_placeholders(self):
        for text in [
            "a@example.com b@sub.example.org c@x.test d@y.invalid",
            "Co-authored-by: Claude <noreply@anthropic.com>",
            "1234+someone@users.noreply.github.com",
            "call 919-555-0134 or (555) 123-4567 or +1 555 010 9999",
            "11111111-1111-1111-1111-111111111111 00000000-0000-0000-0000-000000000001",
            "Claude-Session: " + UUID,
        ]:
            self.assertEqual(kinds(text), [], text)

    def test_ignores_dates_versions_and_package_specs(self):
        for text in ["2026-11-28", "v1.2.3", "react@18.3.1", "actions/checkout@v6", "@types/node", "port 8000, ids 1234567890"]:
            self.assertEqual(kinds(text), [], text)

    def test_mask_hides_the_value(self):
        for value in [EMAIL, PHONE, UUID]:
            shown = pii_check.mask(value)
            self.assertNotIn(value[2:], shown)
            self.assertLess(len(shown), 20)


class Git(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.email", "t@example.com")
        self.git("config", "user.name", "T")
        self.write("a.txt", "clean\n")
        self.commit("base")
        self.base = self.git("rev-parse", "HEAD").strip()

    def git(self, *args):
        return subprocess.run(["git", "-C", self.dir, *args], check=True, capture_output=True, text=True).stdout

    def write(self, name, text):
        with open(os.path.join(self.dir, name), "w") as f:
            f.write(text)

    def commit(self, message):
        self.git("add", "-A")
        self.git("commit", "-q", "--no-verify", "-m", message)

    def run_check(self, *args):
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pii_check.py")
        return subprocess.run([sys.executable, script, *args], cwd=self.dir, capture_output=True, text=True)

    def test_staged_lines(self):
        self.write("a.txt", f"clean\n{PHONE}\n")
        self.git("add", "-A")
        result = self.run_check("--staged")
        self.assertEqual(result.returncode, 1)
        self.assertIn("a.txt:2: phone", result.stdout)
        self.assertNotIn(PHONE, result.stdout + result.stderr)

    def test_range_finds_a_value_added_then_removed_and_one_in_a_message(self):
        self.write("a.txt", f"{EMAIL}\n")
        self.commit("add")
        self.write("a.txt", "clean\n")
        self.commit(f"remove {PHONE}")
        result = self.run_check("--range", f"{self.base}..HEAD")
        self.assertEqual(result.returncode, 1)
        self.assertIn("email", result.stdout)
        self.assertIn("commit message", result.stdout)
        self.assertNotIn(EMAIL, result.stdout)

    def test_removing_a_value_is_clean(self):
        self.write("a.txt", f"{EMAIL}\n")
        self.commit("add")
        start = self.git("rev-parse", "HEAD").strip()
        self.write("a.txt", "clean\n")
        self.commit("remove it")
        self.assertEqual(self.run_check("--range", f"{start}..HEAD").returncode, 0)

    def test_commit_message_file(self):
        self.write("msg", f"fix\n\nask {EMAIL}\n# comment {PHONE}\n")
        result = self.run_check("--message", "msg")
        self.assertEqual(result.returncode, 1)
        self.assertIn("email", result.stdout)
        self.assertNotIn("phone", result.stdout)

    def test_bad_range_fails(self):
        self.assertNotEqual(self.run_check("--range", "nope..HEAD").returncode, 0)


if __name__ == "__main__":
    unittest.main()
