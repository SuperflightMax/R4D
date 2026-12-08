#!/usr/bin/env python3
"""Read-only independent verifier for the local rev3 composite v003 payload."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path, PurePosixPath


EXPECTED = {
    "candidate": "44e98524a6e1fb685378338b520bcc2792df0fa3",
    "runtime_subtree": "9c6e6d64709c0c0d7530361f67f855a0c47b81a4",
    "audio_commit": "a77090630eabaac52ff322906911543e8b0ed8f1",
    "source_manifest": "fb380daa452c00fefeb2f0512baf31654bf8efa0e98c267920f56c3ef4fcdb78",
    "tree": "293f75f02d8aa7405df058a2ad6208675fb7d0968e784f6d4a1e9490cf1f520f",
    "tar": "c8adb3ce6dd02070b211fb910b9a2d7fe1bad2ba7eb7c3d2d2bca9f3657068cb",
    "files": 303,
    "bytes": 35411563,
}

MIME_BY_SUFFIX = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "application/javascript",
    ".json": "application/json",
    ".mp3": "audio/mpeg",
    ".png": "image/png",
}

PRIVATE_REFERENCE = re.compile(
    r"(?i)(?:localhost|127\.0\.0\.1|0\.0\.0\.0|file://|(?<![A-Za-z])[A-Z]:[\\/]|"
    r"(?:10|192\.168)\.\d{1,3}\.\d{1,3}(?:\.\d{1,3})?|"
    r"172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})"
)
FORBIDDEN_SEGMENTS = {"qa", "test", "tests", "output", "dev", "source", "sources", "render", "renders"}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def rows(root: Path) -> list[dict[str, object]]:
    result: list[dict[str, object]] = []
    files = sorted((item for item in root.rglob("*") if item.is_file()), key=lambda item: item.as_posix())
    for path in files:
        result.append({
            "path": path.relative_to(root).as_posix(),
            "bytes": path.stat().st_size,
            "sha256": sha256(path),
        })
    return result


def tree_sha256(items: list[dict[str, object]]) -> str:
    digest = hashlib.sha256()
    for item in items:
        digest.update(f"{item['sha256']}  {item['bytes']}  {item['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def source_copy_checks(source_root: Path, public_root: Path, mappings: list[dict]) -> list[dict]:
    result = []
    for item in mappings:
        source = source_root / PurePosixPath(item["path"])
        public = public_root / PurePosixPath(item["publicPath"])
        source_hash = sha256(source) if source.is_file() else None
        public_hash = sha256(public) if public.is_file() else None
        result.append({
            "source": item["path"],
            "public": item["publicPath"],
            "source_exists": source.is_file(),
            "public_exists": public.is_file(),
            "bytes_match": source.is_file() and public.is_file() and source.stat().st_size == public.stat().st_size == item["bytes"],
            "source_sha_match": source_hash == item["sha256"],
            "public_sha_match": public_hash == item["sha256"],
        })
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--tar", required=True, type=Path)
    parser.add_argument("--source-root", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    root = args.root.resolve(strict=True)
    source_root = args.source_root.resolve(strict=True)
    manifest = json.loads(args.manifest.read_text(encoding="utf-8-sig"))
    actual_rows = rows(root)
    actual_by_path = {item["path"]: item for item in actual_rows}
    declared_by_path = {item["path"]: item for item in manifest["files"]}

    identity_mismatches = []
    for path, declared in declared_by_path.items():
        actual = actual_by_path.get(path)
        if actual is None or actual["bytes"] != declared["bytes"] or actual["sha256"] != declared["sha256"]:
            identity_mismatches.append({"path": path, "declared": declared, "actual": actual})

    mime_mismatches = [
        {"path": item["path"], "declared": item["mime"], "expected": MIME_BY_SUFFIX.get(PurePosixPath(item["path"]).suffix.lower())}
        for item in manifest["files"]
        if item["mime"] != MIME_BY_SUFFIX.get(PurePosixPath(item["path"]).suffix.lower())
    ]

    forbidden_paths = []
    for item in actual_rows:
        relative = PurePosixPath(item["path"])
        lower_parts = {part.lower() for part in relative.parts}
        basename = relative.name.lower()
        if (
            relative.suffix.lower() in {".wav", ".ogg"}
            or lower_parts & FORBIDDEN_SEGMENTS
            or basename.startswith("render-")
            or basename.startswith("source-")
        ):
            forbidden_paths.append(item["path"])

    private_references = []
    for item in actual_rows:
        path = root / PurePosixPath(item["path"])
        if path.suffix.lower() not in {".html", ".js", ".css", ".json"}:
            continue
        text = path.read_text(encoding="utf-8-sig")
        matches = sorted({match.group(0) for match in PRIVATE_REFERENCE.finditer(text)})
        if matches:
            private_references.append({"path": item["path"], "matches": matches})

    listener_manifest = json.loads((root / "listen/package-manifest.json").read_text(encoding="utf-8-sig"))
    build_identity = json.loads((root / "build-identity.json").read_text(encoding="utf-8-sig"))
    source_manifest = source_root / "package-manifest.json"
    source_checks = source_copy_checks(source_root, root, listener_manifest["selected_source_artifacts"])
    comparison_checks = source_copy_checks(source_root, root, build_identity["byte_exact_comparison_files"])
    reference_mappings = [dict(item, publicPath=f"listen/{item['publicPath']}") for item in listener_manifest["reference_mp3"]]
    reference_checks = source_copy_checks(source_root, root, reference_mappings)

    sample_mp3 = [item for item in listener_manifest["selected_source_artifacts"] if item["publicPath"].startswith("listen/assets/current-v002/") and item["publicPath"].endswith(".mp3")]
    data_json = [item for item in listener_manifest["selected_source_artifacts"] if item["publicPath"].startswith("listen/data/") and item["publicPath"].endswith(".json")]
    tree = tree_sha256(actual_rows)
    tar_hash = sha256(args.tar)
    total_bytes = sum(int(item["bytes"]) for item in actual_rows)

    checks = {
        "manifest_identity": {
            "candidate": manifest["runtime_candidate_commit"],
            "runtime_subtree": manifest["runtime_git_subtree"],
            "audio_commit": manifest["audio_commit"],
            "source_manifest": manifest["audio_source_manifest_sha256"],
        },
        "actual_file_count": len(actual_rows),
        "actual_total_bytes": total_bytes,
        "actual_tree_sha256": tree,
        "tar_sha256": tar_hash,
        "missing": sorted(set(declared_by_path) - set(actual_by_path)),
        "extra": sorted(set(actual_by_path) - set(declared_by_path)),
        "identity_mismatches": identity_mismatches,
        "mime_mismatches": mime_mismatches,
        "forbidden_paths": forbidden_paths,
        "private_references": private_references,
        "source_manifest_actual_sha256": sha256(source_manifest),
        "selected_source_artifact_count": len(source_checks),
        "selected_source_artifacts_match": all(item["bytes_match"] and item["source_sha_match"] and item["public_sha_match"] for item in source_checks),
        "byte_exact_comparison_file_count": len(comparison_checks),
        "byte_exact_comparison_files_match": all(item["bytes_match"] and item["source_sha_match"] and item["public_sha_match"] for item in comparison_checks),
        "reference_mp3_count": len(reference_checks),
        "reference_mp3_match": all(item["bytes_match"] and item["source_sha_match"] and item["public_sha_match"] for item in reference_checks),
        "reachable_sample_mp3_count": len(sample_mp3),
        "reachable_data_json_count": len(data_json),
        "game_sound": build_identity["game_sound"],
        "musical_selection": build_identity["musical_selection"],
        "runtime_listen_contract": build_identity["runtime_listen_contract"],
    }

    passed = (
        checks["manifest_identity"] == {
            "candidate": EXPECTED["candidate"],
            "runtime_subtree": EXPECTED["runtime_subtree"],
            "audio_commit": EXPECTED["audio_commit"],
            "source_manifest": EXPECTED["source_manifest"],
        }
        and len(actual_rows) == manifest["public_file_count"] == EXPECTED["files"]
        and total_bytes == manifest["public_total_bytes"] == EXPECTED["bytes"]
        and tree == manifest["public_payload_tree_sha256"] == EXPECTED["tree"]
        and tar_hash == EXPECTED["tar"]
        and not checks["missing"]
        and not checks["extra"]
        and not identity_mismatches
        and not mime_mismatches
        and not forbidden_paths
        and not private_references
        and checks["source_manifest_actual_sha256"] == EXPECTED["source_manifest"]
        and checks["selected_source_artifacts_match"]
        and checks["byte_exact_comparison_files_match"]
        and checks["reference_mp3_match"]
        and len(reference_checks) == 9
        and len(sample_mp3) == 36
        and len(data_json) == 3
        and checks["game_sound"] == "unchanged v002 control"
        and checks["musical_selection"] == "PENDING_MAX"
        and checks["runtime_listen_contract"] == "./listen/"
    )
    report = {
        "schema": "r4d.music-performance.rev3.composite-local-independent-verify.v1",
        "status": "PASS" if passed else "FAIL",
        "root": str(root),
        "manifest": str(args.manifest.resolve()),
        "expected": EXPECTED,
        "checks": checks,
        "comparison_files": comparison_checks,
        "reference_mp3": reference_checks,
        "selected_source_artifacts": source_checks,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"status": report["status"], **checks}, ensure_ascii=False, indent=2, sort_keys=True))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
