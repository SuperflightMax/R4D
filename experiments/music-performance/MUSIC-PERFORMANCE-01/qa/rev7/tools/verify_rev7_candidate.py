#!/usr/bin/env python3
"""Independent exact-byte/static verifier for the immutable rev7 staging."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any


EXPECTED = {
    "productCommit": "b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df",
    "runtimeSubtree": "d83ddeb7eebaace6bb0c24e8527a54224cccd680",
    "payloadManifestSha256": "519509e5a949d98944be1f94b8b0aead46d3c736bde9feff6a381513f1951385",
    "qaExportSha256": "d9d3f60353b2ca52e79b6a3d10fd181ba7d93c52f1e686a27a1509372487ae13",
    "allowlistSha256": "a3991219464f22dccbc8693c812e044b866f0980984cdd0642289fd1247b7428",
    "treeHash": "8895d259cd5e11fcefe51c3e88706792c0713b93e2d1415f4a507a06511fc8f1",
    "payloadFiles": 2222,
    "allowlistFiles": 1359,
    "allowlistAudioFiles": 1349,
    "allowlistAudioBytes": 243665572,
}
TEXT_SUFFIXES = {".html", ".css", ".js", ".json", ".md"}
FORBIDDEN_TEXT = (
    "localhost", "127.0.0.1", "file://", "k:\\", "e:\\", "/srv/",
    "__private-astra__", "privateastraoverlay", "private local candidate",
    "private local overlay", "private risk slice", ".zip",
)
FORBIDDEN_PATH_PARTS = ("__private-astra__", "source-lock", "source_locks", "private-overlay")
FORBIDDEN_SUFFIXES = (".zip", ".flac")
MIME_BY_SUFFIX = {
    ".wav": "audio/wav", ".mp3": "audio/mpeg", ".json": "application/json",
    ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
}


def load(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def digest(path: Path) -> str:
    result = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            result.update(chunk)
    return result.hexdigest()


def inventory(root: Path) -> list[str]:
    return sorted(path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file())


def check(condition: bool, message: str, failures: list[str]) -> None:
    if not condition:
        failures.append(message)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--v010-manifest", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    failures: list[str] = []
    build_path = root / "build-identity.json"
    payload_path = root / "rev6-payload-manifest.json"
    allowlist_path = root / "REV6-ASSET-ALLOWLIST.json"
    export_path = root / "rev6-qa-export.json"
    for path in (build_path, payload_path, allowlist_path, export_path, root / "index.html"):
        check(path.is_file(), f"missing required file: {path.name}", failures)
    if failures:
        raise SystemExit("\n".join(failures))

    build = load(build_path)
    payload = load(payload_path)
    allowlist = load(allowlist_path)
    export = load(export_path)
    v010 = load(args.v010_manifest)
    check(build.get("productCommit") == EXPECTED["productCommit"], "build Product mismatch", failures)
    check(build.get("runtimeSubtree") == EXPECTED["runtimeSubtree"], "build runtime mismatch", failures)
    check(build.get("treeHash") == EXPECTED["treeHash"], "build tree mismatch", failures)
    check(payload.get("productCommit") == EXPECTED["productCommit"], "payload Product mismatch", failures)
    check(payload.get("runtimeSubtree") == EXPECTED["runtimeSubtree"], "payload runtime mismatch", failures)
    check(export.get("identity", {}).get("productCommit") == EXPECTED["productCommit"], "export Product mismatch", failures)
    check(digest(payload_path) == EXPECTED["payloadManifestSha256"], "payload manifest SHA mismatch", failures)
    check(digest(export_path) == EXPECTED["qaExportSha256"], "QA export SHA mismatch", failures)
    check(digest(allowlist_path) == EXPECTED["allowlistSha256"], "allowlist SHA mismatch", failures)

    actual = inventory(root)
    payload_actual = [item for item in actual if item not in {"build-identity.json", "rev6-payload-manifest.json"}]
    rows = payload.get("files", [])
    row_paths = [row.get("path") for row in rows]
    check(payload.get("fileCount") == len(rows) == EXPECTED["payloadFiles"], "payload row count mismatch", failures)
    check(row_paths == sorted(row_paths), "payload rows are not sorted", failures)
    check(row_paths == payload_actual, "payload rows differ from staged inventory", failures)

    bad_rows = []
    for row in rows:
        relative = row["path"]
        path = root.joinpath(*relative.split("/"))
        observed = {
            "path": relative,
            "bytes": path.stat().st_size,
            "sha256": digest(path),
            "mime": MIME_BY_SUFFIX.get(path.suffix.lower(), "application/octet-stream"),
        }
        if any(observed[key] != row.get(key) for key in ("bytes", "sha256", "mime")):
            bad_rows.append({"declared": row, "observed": observed})
    check(not bad_rows, f"{len(bad_rows)} payload rows fail size/SHA/MIME", failures)
    tree_material = "".join(f"{row['sha256']} {row['bytes']} {row['path']}\n" for row in rows).encode()
    computed_tree = hashlib.sha256(tree_material).hexdigest()
    check(computed_tree == payload.get("treeHash") == EXPECTED["treeHash"], "payload tree mismatch", failures)

    allow_rows = allowlist.get("files", [])
    check(allowlist.get("fileCount") == len(allow_rows) == EXPECTED["allowlistFiles"], "allowlist count mismatch", failures)
    check(allowlist.get("audioFileCount") == EXPECTED["allowlistAudioFiles"], "allowlist audio count mismatch", failures)
    check(allowlist.get("audioBytes") == EXPECTED["allowlistAudioBytes"], "allowlist audio bytes mismatch", failures)
    payload_by_path = {row["path"]: row for row in rows}
    allow_mismatches = [row for row in allow_rows if payload_by_path.get(row["path"]) != row]
    check(not allow_mismatches, f"{len(allow_mismatches)} allowlist rows differ from payload", failures)

    v010_by_path = {row["path"]: row for row in v010.get("files", [])}
    immutable_rows = [row for row in rows if row["path"].startswith("assets/")]
    immutable_drift = []
    public_mime_transforms = []
    for row in immutable_rows:
        previous = v010_by_path.get(row["path"])
        if not previous or any(previous.get(key) != row.get(key) for key in ("bytes", "sha256")):
            immutable_drift.append(row["path"])
        elif previous.get("mime") != row.get("mime"):
            public_mime_transforms.append({"path": row["path"], "staging": row.get("mime"), "public": previous.get("mime")})
    check(not immutable_drift, f"candidate assets differ from v010: {immutable_drift[:10]}", failures)

    forbidden_paths: list[str] = []
    forbidden_text_hits: list[dict[str, str]] = []
    symlinks: list[str] = []
    for relative in actual:
        lower = relative.lower()
        path = root.joinpath(*relative.split("/"))
        if lower.endswith(FORBIDDEN_SUFFIXES) or any(part in lower for part in FORBIDDEN_PATH_PARTS):
            forbidden_paths.append(relative)
        if path.is_symlink():
            symlinks.append(relative)
        if path.suffix.lower() in TEXT_SUFFIXES:
            text = path.read_text(encoding="utf-8").lower()
            for pattern in FORBIDDEN_TEXT:
                if pattern in text:
                    forbidden_text_hits.append({"path": relative, "pattern": pattern})
    check(not forbidden_paths, f"forbidden paths: {forbidden_paths[:10]}", failures)
    check(not forbidden_text_hits, f"forbidden text: {forbidden_text_hits[:10]}", failures)
    check(not symlinks, f"symlinks present: {symlinks[:10]}", failures)

    result = {
        "schema": "r4d.music-performance.qa.rev7.static.v1",
        "verdict": "STATIC_PASS" if not failures else "STATIC_FAIL",
        "identity": {key: build.get(key) for key in ("productCommit", "runtimeSubtree", "treeHash")},
        "counts": {
            "actualFiles": len(actual), "payloadFiles": len(rows), "allowlistFiles": len(allow_rows),
            "immutableAssetRows": len(immutable_rows), "immutableAssetDrift": len(immutable_drift),
            "publicMimeTransforms": len(public_mime_transforms),
            "badPayloadRows": len(bad_rows), "allowlistMismatches": len(allow_mismatches),
            "forbiddenPaths": len(forbidden_paths), "forbiddenTextHits": len(forbidden_text_hits),
        },
        "computed": {
            "payloadManifestSha256": digest(payload_path), "qaExportSha256": digest(export_path),
            "allowlistSha256": digest(allowlist_path), "treeHash": computed_tree,
        },
        "publicMimeTransforms": public_mime_transforms,
        "failures": failures,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
