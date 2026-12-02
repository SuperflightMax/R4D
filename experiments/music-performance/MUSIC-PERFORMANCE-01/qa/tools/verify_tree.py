#!/usr/bin/env python3
"""Verify candidate package bytes against an existing mpqa manifest."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from hash_tree import build_manifest, write_json_exclusive


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    expected = json.loads(args.manifest.read_text(encoding="utf-8-sig"))
    if expected.get("schema") != "mpqa.package-manifest.v1":
        raise ValueError("Unsupported manifest schema")

    actual = build_manifest(
        args.root,
        expected["candidate_commit"],
        expected["package_id"],
    )
    expected_files = {item["path"]: item for item in expected["files"]}
    actual_files = {item["path"]: item for item in actual["files"]}
    missing = sorted(set(expected_files) - set(actual_files))
    added = sorted(set(actual_files) - set(expected_files))
    changed = sorted(
        path
        for path in set(expected_files) & set(actual_files)
        if expected_files[path]["sha256"] != actual_files[path]["sha256"]
        or expected_files[path]["bytes"] != actual_files[path]["bytes"]
    )
    matched = not missing and not added and not changed and (
        expected["package_tree_sha256"] == actual["package_tree_sha256"]
    )
    report = {
        "schema": "mpqa.package-verify.v1",
        "status": "MATCH" if matched else "MISMATCH",
        "manifest": str(args.manifest.resolve()),
        "root": str(args.root.resolve()),
        "candidate_commit": expected["candidate_commit"],
        "package_id": expected["package_id"],
        "expected_tree_sha256": expected["package_tree_sha256"],
        "actual_tree_sha256": actual["package_tree_sha256"],
        "missing": missing,
        "added": added,
        "changed": changed,
    }
    write_json_exclusive(args.out, report)
    print(json.dumps(report, ensure_ascii=False))
    return 0 if matched else 2


if __name__ == "__main__":
    raise SystemExit(main())
