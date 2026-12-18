#!/usr/bin/env python3
"""Build rev5 synthetic fixtures, execute checker self-test and save its result."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "tools"
EVIDENCE = ROOT / "evidence" / "selftest.json"


def run(script: str, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(TOOLS / script), *args],
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


def main() -> int:
    build = run("build_golden_fixture.py")
    if build.returncode:
        print(build.stdout, end="")
        print(build.stderr, end="", file=sys.stderr)
        return build.returncode
    check = run("rev5_contract_check.py", "--selftest")
    if check.returncode:
        print(check.stdout, end="")
        print(check.stderr, end="", file=sys.stderr)
        return check.returncode
    payload = json.loads(check.stdout)
    payload["scope"] = "HARNESS_ONLY"
    payload["candidateTested"] = False
    payload["publicTested"] = False
    payload["physicalPhoneTested"] = False
    EVIDENCE.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE.write_text(json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"status": "PREFLIGHT_READY", "evidence": str(EVIDENCE), "checker": payload}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
