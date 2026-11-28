#!/usr/bin/env python3
"""Flag emails, phone numbers and non-synthetic uuids in added lines and commit messages.

This repo is public. gitleaks looks for credentials; this looks for personal data.
It cannot recognise names or addresses, so review the diff as well.

  pii_check.py --staged           lines staged for commit (pre-commit)
  pii_check.py --message FILE     a commit message (commit-msg)
  pii_check.py --range A..B       added lines and messages of each commit (CI)

Matched values are masked in the output.
"""
import argparse
import re
import subprocess
import sys

SKIP_FILES = ("package-lock.json",)

# A top-level domain of letters only, so react@18.3.1 and actions/checkout@v6 don't match.
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}")
SAFE_DOMAINS = re.compile(r"(^|\.)(example\.(com|org|net)|example|test|invalid|localhost|users\.noreply\.github\.com)$", re.I)
SAFE_EMAILS = {"noreply@anthropic.com", "noreply@github.com"}

# North American numbers written with separators, or any +country number. Bare digit runs are left alone.
PHONE = re.compile(
    r"(?<![\w.+-])(?:(?:\+?1[ .-]?)?(?:\(\d{3}\)[ .-]?|\d{3}[ .-])\d{3}[ .-]\d{4}|\+\d{1,3}(?:[ .-]?\d{2,5}){2,4})(?![\w-]|\.\d)"
)

UUID = re.compile(r"(?<![0-9A-Fa-f-])[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![0-9A-Fa-f-])", re.I)


def safe_email(value):
    return value.lower() in SAFE_EMAILS or bool(SAFE_DOMAINS.search(value.split("@", 1)[1]))


def safe_phone(value):
    digits = re.sub(r"\D", "", value)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    # 555 as the area code or the exchange marks a made-up number.
    return len(digits) == 10 and "555" in (digits[:3], digits[3:6])


def safe_uuid(value):
    # Obviously made up: each of the first four groups repeats one character.
    return all(len(set(group)) == 1 for group in value.split("-")[:4])


def scan_line(text):
    """Return (kind, value) for each personal-data match in one line."""
    found = [("email", m.group()) for m in EMAIL.finditer(text) if not safe_email(m.group())]
    # The Claude-Session trailer carries a session id, not a person.
    if not text.startswith("Claude-Session:"):
        found += [("uuid", m.group()) for m in UUID.finditer(text) if not safe_uuid(m.group())]
    rest = UUID.sub(" ", text)
    found += [("phone", m.group()) for m in PHONE.finditer(rest) if not safe_phone(m.group())]
    return found


def mask(value):
    return f"{value[:1]}*** ({len(value)} chars)"


def git(*args):
    return subprocess.run(
        ["git", "-c", "core.quotepath=off", *args], check=True, capture_output=True, encoding="utf-8", errors="replace"
    ).stdout


def added_lines(diff):
    """Yield (file, line number, text) for each line a unified diff adds."""
    path, number, in_hunk = None, 0, False
    for line in diff.split("\n"):
        if line.startswith("diff --git "):
            path, in_hunk = None, False
        elif not in_hunk and line.startswith("+++ "):
            path = None if line == "+++ /dev/null" else line[6:].rstrip("\t")
        elif line.startswith("@@"):
            match = re.search(r"\+(\d+)", line)
            number, in_hunk = int(match.group(1)), True
        elif in_hunk and line.startswith("+"):
            if path and not path.endswith(SKIP_FILES):
                yield path, number, line[1:]
            number += 1


DIFF_OPTIONS = ("--unified=0", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/")


def check_diff(diff, prefix=""):
    return [f"{prefix}{path}:{number}: {kind} {mask(value)}"
            for path, number, text in added_lines(diff) for kind, value in scan_line(text)]


def check_message(message, where):
    return [f"{where} line {number}: {kind} {mask(value)}"
            for number, text in enumerate(message.split("\n"), 1) for kind, value in scan_line(text)]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--staged", action="store_true")
    source.add_argument("--message", metavar="FILE")
    source.add_argument("--range", metavar="A..B")
    args = parser.parse_args(argv)

    if args.staged:
        problems = check_diff(git("diff", "--cached", *DIFF_OPTIONS))
    elif args.message:
        with open(args.message, encoding="utf-8", errors="replace") as handle:
            text = handle.read()
        # Drop git's comment lines and the diff shown by `commit -v`.
        text = text.split("# ------------------------ >8")[0]
        message = "\n".join("" if line.startswith("#") else line for line in text.split("\n"))
        problems = check_message(message, "commit message")
    else:
        problems = []
        for sha in git("rev-list", "--reverse", args.range).split():
            short = sha[:8]
            problems += check_message(git("log", "-1", "--format=%B", sha), f"{short} commit message")
            # -m --first-parent: also check what a merge commit itself brings in.
            problems += check_diff(git("show", "--format=", "-m", "--first-parent", *DIFF_OPTIONS, sha), f"{short} ")

    for problem in problems:
        print(problem)
    if problems:
        print(f"{len(problems)} possible personal data value(s). Use a placeholder (example.com, a 555 number, "
              "a repeated-digit uuid). This repo is public.", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
