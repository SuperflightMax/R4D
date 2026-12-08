#!/usr/bin/env python3
"""Read-only identity snapshot for the shared Superflight Review root."""

from __future__ import annotations

import hashlib
import json
import re
import shutil
from pathlib import Path


SNIPPET = Path("/etc/nginx/snippets/review.locations.conf")
ROOT_PATTERN = re.compile(rb"(?m)^(\s*root\s+)([^;\r\n]+)(;\s*)$")
CATALOGS = (Path("review/index.html"), Path("review/r4d/index.html"))
VERSIONS = ("v001", "v002", "v004", "v005", "v006", "v007")


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def file_rows(root: Path) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for path in sorted((item for item in root.rglob("*") if item.is_file()), key=lambda item: item.as_posix()):
        if path.is_symlink():
            raise ValueError(f"Symlink is forbidden in Review tree: {path}")
        relative = path.relative_to(root).as_posix()
        if relative == "RELEASE_MANIFEST.json":
            continue
        stat = path.stat()
        rows.append({
            "path": relative,
            "bytes": stat.st_size,
            "sha256": sha256_file(path),
            "uid": stat.st_uid,
            "gid": stat.st_gid,
            "mode": stat.st_mode & 0o7777,
        })
    return rows


def tree_sha256(rows: list[dict[str, object]]) -> str:
    digest = hashlib.sha256()
    for row in sorted(rows, key=lambda item: str(item["path"])):
        digest.update(f"{row['sha256']}  {row['bytes']}  {row['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def main() -> int:
    snippet = SNIPPET.read_bytes()
    matches = list(ROOT_PATTERN.finditer(snippet))
    if len(matches) != 1:
        raise ValueError(f"Expected one Review root directive, found {len(matches)}")
    root = Path(matches[0].group(2).decode("utf-8").strip())
    rows = file_rows(root)
    manifest_path = root / "RELEASE_MANIFEST.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    declared = manifest.get("published_files")
    if not isinstance(declared, list) or declared != rows:
        raise ValueError("Current manifest/file inventory mismatch")
    versions = {}
    for version in VERSIONS:
        leaf = root / "review/r4d/music-performance-01" / version
        identity = leaf / "build-identity.json"
        leaf_rows = file_rows(leaf) if leaf.is_dir() else []
        versions[version] = {
            "exists": leaf.is_dir(),
            "tree_sha256": tree_sha256(leaf_rows) if leaf_rows else None,
            "identity_sha256": sha256_file(identity) if identity.is_file() else None,
        }
    catalogs = {}
    for relative in CATALOGS:
        path = root / relative
        payload = path.read_bytes()
        catalogs[relative.as_posix()] = {
            "sha256": sha256_bytes(payload),
            "bytes": len(payload),
            "music_cards": len(re.findall(rb'data-result="music-performance-01"', payload)),
        }
    usage = shutil.disk_usage(root.parent)
    print(json.dumps({
        "status": "READ_ONLY_REVIEW_ROOT_SNAPSHOT",
        "snippet_sha256": sha256_bytes(snippet),
        "root": str(root),
        "release": manifest.get("release"),
        "manifest_sha256": sha256_file(manifest_path),
        "tree_sha256": tree_sha256(rows),
        "files": len(rows),
        "bytes": sum(int(row["bytes"]) for row in rows),
        "catalogs": catalogs,
        "music_versions": versions,
        "v008_root_exists": Path("/srv/superflight-review/releases/music-performance-01-v008").exists(),
        "v008_backup_exists": Path("/opt/superflight-studio/backups/review-music-performance-01-v008").exists(),
        "free_bytes": usage.free,
    }, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
