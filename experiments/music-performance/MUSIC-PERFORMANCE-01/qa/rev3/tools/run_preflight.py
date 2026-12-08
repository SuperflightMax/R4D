#!/usr/bin/env python3
"""Run and record the rev3 harness-only preflight."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import rev3_contract_check as check


ROOT = Path(__file__).resolve().parents[1]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    bundle = ROOT / "fixtures" / "golden" / "evidence-bundle.json"
    schemas = sorted((ROOT / "schema").glob("*.json"))
    for path in schemas:
        json.loads(path.read_text(encoding="utf-8"))
    result = check.run_selftest(bundle)
    fixture_files = sorted((ROOT / "fixtures" / "golden").glob("*.json"))
    evidence = {
        "schema": "r4d.music-performance.rev3.qa-preflight.v1",
        "status": "PREFLIGHT_READY",
        "verdict": "PREFLIGHT_ONLY",
        "candidate": None,
        "cardCommit": check.CARD_COMMIT,
        "schemasParsed": [path.name for path in schemas],
        "fixtureFiles": [
            {"path": path.relative_to(ROOT).as_posix(), "bytes": path.stat().st_size, "sha256": sha256(path)}
            for path in fixture_files
        ],
        "selftest": result,
        "pending": [
            "exact Product candidate and complete full-song evidence exports",
            "actual headed-browser pause/persistence/layout/manual-step runs",
            "actual browser PCM, BPM/pitch/pause observations and post-input fetch/decode audit",
            "three real Mountain King comparison variants with rights, hashes and mobile links",
            "public immutable rev3 Review postcheck",
            "optional physical phone/headphones/human playability observation when available",
            "Max musical preference and acceptance",
        ],
        "limitations": [
            "Synthetic fixtures validate the checker only.",
            "No Product or music candidate existed for this preflight.",
            "No technical or musical PASS is assigned.",
        ],
    }
    out = ROOT / "evidence" / "selftest.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(evidence, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"status": evidence["status"], "verdict": evidence["verdict"], "evidence": str(out.resolve())}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
