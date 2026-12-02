#!/usr/bin/env python3
"""Create a deterministic SHA-256 manifest for an exact candidate package."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path


COMMIT_RE = re.compile(r"^[0-9a-fA-F]{40}$")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def build_manifest(root: Path, candidate_commit: str, package_id: str) -> dict:
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError(f"Package root is not a directory: {root}")
    if not COMMIT_RE.fullmatch(candidate_commit):
        raise ValueError("candidate_commit must be the full 40-character Git commit")
    if not package_id.strip():
        raise ValueError("package_id must not be empty")

    files = []
    for path in sorted((p for p in root.rglob("*") if p.is_file()), key=lambda p: p.as_posix()):
        relative = path.relative_to(root).as_posix()
        files.append(
            {
                "path": relative,
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
            }
        )

    tree = hashlib.sha256()
    for item in files:
        tree.update(f"{item['sha256']}  {item['bytes']}  {item['path']}\n".encode("utf-8"))

    return {
        "schema": "mpqa.package-manifest.v1",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "candidate_commit": candidate_commit.lower(),
        "package_id": package_id,
        "root": str(root),
        "file_count": len(files),
        "total_bytes": sum(item["bytes"] for item in files),
        "package_tree_sha256": tree.hexdigest(),
        "files": files,
    }


def write_json_exclusive(path: Path, value: dict) -> None:
    path = path.resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--candidate-commit", required=True)
    parser.add_argument("--package-id", required=True)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    manifest = build_manifest(args.root, args.candidate_commit, args.package_id)
    write_json_exclusive(args.out, manifest)
    print(json.dumps({
        "status": "MANIFEST_CREATED",
        "file_count": manifest["file_count"],
        "package_tree_sha256": manifest["package_tree_sha256"],
        "out": str(args.out.resolve()),
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
