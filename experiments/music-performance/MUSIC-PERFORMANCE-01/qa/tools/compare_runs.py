#!/usr/bin/env python3
"""Compare canonical layout and summary snapshots from two exact-input runs."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def load(path: Path) -> list[dict]:
    with path.open("r", encoding="utf-8-sig") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def one(events: list[dict], name: str) -> dict:
    matches = [event for event in events if event.get("event") == name]
    if len(matches) != 1:
        raise ValueError(f"Expected one {name}, found {len(matches)}")
    return matches[0]


def canonical(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--left", required=True, type=Path)
    parser.add_argument("--right", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    left = load(args.left)
    right = load(args.right)
    left_meta = one(left, "session_meta").get("data", {})
    right_meta = one(right, "session_meta").get("data", {})
    identity_keys = ("candidate_commit", "package_id", "package_tree_sha256", "song_id", "song_data_sha256", "layout_version", "settings")
    identity_diff = {
        key: {"left": left_meta.get(key), "right": right_meta.get(key)}
        for key in identity_keys if canonical(left_meta.get(key)) != canonical(right_meta.get(key))
    }

    left_layout = one(left, "layout_snapshot").get("data", {}).get("snapshot")
    right_layout = one(right, "layout_snapshot").get("data", {}).get("snapshot")
    left_summary = one(left, "summary_snapshot").get("data", {}).get("snapshot")
    right_summary = one(right, "summary_snapshot").get("data", {}).get("snapshot")
    layout_equal = canonical(left_layout) == canonical(right_layout)
    summary_equal = canonical(left_summary) == canonical(right_summary)
    equal = not identity_diff and layout_equal and summary_equal

    report = {
        "schema": "mpqa.run-compare.v1",
        "status": "EQUAL" if equal else "DIFFERENT",
        "product_verdict": None,
        "left": str(args.left.resolve()),
        "right": str(args.right.resolve()),
        "identity_differences": identity_diff,
        "layout_equal": layout_equal,
        "summary_equal": summary_equal,
        "left_run_id": one(left, "session_meta").get("run_id"),
        "right_run_id": one(right, "session_meta").get("run_id"),
        "limitation": "Equality is meaningful only when the recorded input events were themselves identical and independently evidenced.",
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
    print(json.dumps(report, ensure_ascii=False))
    return 0 if equal else 2


if __name__ == "__main__":
    raise SystemExit(main())
