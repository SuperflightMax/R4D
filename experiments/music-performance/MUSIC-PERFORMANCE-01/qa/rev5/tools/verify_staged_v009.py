#!/usr/bin/env python3
"""Independently verify an immutable staged MUSIC-PERFORMANCE-01 v009 tree."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from typing import Any


MIME_BY_SUFFIX = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "application/javascript",
    ".json": "application/json",
    ".mp3": "audio/mpeg",
    ".png": "image/png",
}
FORBIDDEN_SUFFIXES = {
    ".7z", ".aif", ".aiff", ".flac", ".mid", ".midi", ".nam", ".ogg",
    ".rar", ".sf2", ".sfz", ".stem", ".wav", ".zip",
}
PRIVATE_REFERENCE_PATTERNS = {
    "localhost": re.compile(r"\blocalhost\b|\b127\.0\.0\.1\b", re.I),
    "file_url": re.compile(r"\bfile://", re.I),
    "windows_path": re.compile(r"(?<![A-Za-z])[A-Za-z]:[\\/]"),
    "server_path": re.compile(r"(?<![A-Za-z0-9_])/srv/"),
    "private_route": re.compile(r"__private-astra__|privateAstraOverlay|PRIVATE LOCAL CANDIDATE|\bK:\b", re.I),
}
SECRET_PATTERNS = {
    "private_key": re.compile(r"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY", re.I),
    "credential": re.compile(r"(?:api[_-]?key|password|secret)\s*[:=]\s*[\"']?[A-Za-z0-9._-]{12,}", re.I),
    "bearer": re.compile(r"bearer\s+[A-Za-z0-9._-]{16,}", re.I),
}
TEXT_SUFFIXES = {".css", ".html", ".js", ".json"}
RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def file_rows(root: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for path in sorted((item for item in root.rglob("*") if item.is_file()), key=lambda item: item.relative_to(root).as_posix()):
        rows.append({
            "path": path.relative_to(root).as_posix(),
            "bytes": path.stat().st_size,
            "sha256": sha256_file(path),
        })
    return rows


def tree_sha256(rows: list[dict[str, Any]]) -> str:
    digest = hashlib.sha256()
    for row in sorted(rows, key=lambda item: str(item["path"])):
        digest.update(f"{row['sha256']}  {row['bytes']}  {row['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def json_file(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def compact(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in rows]


def scan_text(root: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    private_hits: list[dict[str, Any]] = []
    secret_hits: list[dict[str, Any]] = []
    for path in sorted(item for item in root.rglob("*") if item.is_file() and item.suffix.lower() in TEXT_SUFFIXES):
        relative = path.relative_to(root).as_posix()
        text = path.read_text(encoding="utf-8", errors="replace")
        for line_no, line in enumerate(text.splitlines(), start=1):
            for kind, pattern in PRIVATE_REFERENCE_PATTERNS.items():
                if pattern.search(line):
                    private_hits.append({"path": relative, "line": line_no, "kind": kind, "text": line.strip()[:240]})
            for kind, pattern in SECRET_PATTERNS.items():
                if pattern.search(line):
                    secret_hits.append({"path": relative, "line": line_no, "kind": kind})
    return private_hits, secret_hits


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", required=True, type=Path)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--candidate", required=True)
    parser.add_argument("--candidate-tree", required=True)
    parser.add_argument("--runtime-tree", required=True)
    parser.add_argument("--manifest-sha256", required=True)
    parser.add_argument("--tar-sha256", required=True)
    parser.add_argument("--public-tree-sha256", required=True)
    parser.add_argument("--build-identity-sha256", required=True)
    parser.add_argument("--audio-allowlist-sha256", required=True)
    parser.add_argument("--audio-catalog-sha256", required=True)
    parser.add_argument("--audio-validation-sha256", required=True)
    parser.add_argument("--notices-sha256", required=True)
    parser.add_argument("--rights-sentinel", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    stage = args.stage.resolve(strict=True)
    repo = args.repo.resolve(strict=True)
    public = (stage / "public").resolve(strict=True)
    manifest_path = stage / "public-payload-manifest.json"
    tar_path = stage / "public-payload.tar"
    manifest = json_file(manifest_path)
    actual_rows = file_rows(public)
    declared_rows = manifest.get("files", [])
    actual_map = {row["path"]: row for row in actual_rows}
    declared_map = {row["path"]: row for row in declared_rows}

    symlinks = [path.relative_to(public).as_posix() for path in public.rglob("*") if path.is_symlink()]
    mime_mismatches = []
    for row in declared_rows:
        suffix = Path(row["path"]).suffix.lower()
        expected = MIME_BY_SUFFIX.get(suffix)
        if expected != row.get("mime"):
            mime_mismatches.append({"path": row["path"], "declared": row.get("mime"), "expected": expected})
    forbidden_files = [row["path"] for row in actual_rows if Path(row["path"]).suffix.lower() in FORBIDDEN_SUFFIXES]
    forbidden_path_tokens = [
        row["path"] for row in actual_rows
        if re.search(r"(?:^|/)(?:qa|tests?|output|node_modules|sources?|stems?|banks?|private)(?:/|$)", row["path"], re.I)
        or re.search(r"source[-_]?lock", row["path"], re.I)
    ]
    private_refs, secret_hits = scan_text(public)

    allowlist_path = public / "PUBLIC-ASSET-ALLOWLIST.json"
    catalog_path = public / "catalog.json"
    validation_path = public / "validation.json"
    notices_path = public / "NOTICES.json"
    identity_path = public / "build-identity.json"
    allowlist = json_file(allowlist_path)
    catalog = json_file(catalog_path)
    validation = json_file(validation_path)
    notices = json_file(notices_path)
    identity = json_file(identity_path)
    control_catalog = json_file(public / "package-catalog.json")
    astra_catalog = json_file(public / "assets/audio/astra-rev5/catalog.json")

    allowlist_rows = allowlist.get("files", [])
    allowlist_mismatches = []
    for row in allowlist_rows:
        actual = actual_map.get(row["path"])
        if actual is None or compact([actual])[0] != compact([row])[0] or row.get("mime") != MIME_BY_SUFFIX.get(Path(row["path"]).suffix.lower()):
            allowlist_mismatches.append(row["path"])
    astra_mp3 = [row for row in allowlist_rows if row.get("mime") == "audio/mpeg"]
    astra_manifests = [row for row in allowlist_rows if row["path"].startswith("assets/audio/r4d-music-") and row["path"].endswith("/manifest.json")]

    control_ids = [row.get("id") for row in control_catalog.get("packages", [])]
    astra_ids = [row.get("id") for row in astra_catalog.get("packages", [])]
    combined_ids = astra_ids + control_ids
    delivery_manifests = []
    for entry in astra_catalog.get("packages", []):
        relative = entry.get("manifestUrl") or entry.get("manifest") or entry.get("url")
        delivery_manifests.append({"id": entry.get("id"), "path": relative, "exists": bool(relative and (public / relative).is_file())})

    candidate_tree = subprocess.check_output(["git", "rev-parse", f"{args.candidate}^{{tree}}"], cwd=repo, text=True).strip()
    runtime_tree = subprocess.check_output(["git", "rev-parse", f"{args.candidate}:{RUNTIME_PREFIX}"], cwd=repo, text=True).strip()
    tracked = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", f"{args.candidate}:{RUNTIME_PREFIX}"], cwd=repo, text=True).splitlines()
    git_matches = 0
    git_crlf_only = []
    git_expected_public_transforms = []
    git_mismatches = []
    for relative in sorted(set(tracked) & set(actual_map)):
        if relative == "build-identity.json":
            continue
        body = subprocess.check_output(["git", "show", f"{args.candidate}:{RUNTIME_PREFIX}/{relative}"], cwd=repo)
        if hashlib.sha256(body).hexdigest() == actual_map[relative]["sha256"] and len(body) == actual_map[relative]["bytes"]:
            git_matches += 1
        elif body.replace(b"\r\n", b"\n") == (public / relative).read_bytes().replace(b"\r\n", b"\n"):
            git_crlf_only.append(relative)
        elif relative == "index.html":
            public_body = (public / relative).read_bytes().replace(b"\r\n", b"\n")
            injected = b'    <meta name="r4d-astra-public-catalog" content="./assets/audio/astra-rev5/catalog.json">\n'
            if public_body.count(injected) == 1 and public_body.replace(injected, b"") == body.replace(b"\r\n", b"\n"):
                git_expected_public_transforms.append(relative)
            else:
                git_mismatches.append(relative)
        else:
            git_mismatches.append(relative)

    checks = {
        "manifest_sha256": sha256_file(manifest_path) == args.manifest_sha256,
        "tar_sha256": sha256_file(tar_path) == args.tar_sha256,
        "public_tree_sha256": tree_sha256(actual_rows) == args.public_tree_sha256 == manifest.get("public_payload_tree_sha256"),
        "build_identity_sha256": sha256_file(identity_path) == args.build_identity_sha256 == manifest.get("build_identity_sha256"),
        "file_inventory_exact": compact(actual_rows) == compact(declared_rows),
        "file_count": len(actual_rows) == len(declared_rows) == manifest.get("public_file_count") == 861,
        "byte_count": sum(row["bytes"] for row in actual_rows) == manifest.get("public_total_bytes") == 89990369,
        "mime_contract": not mime_mismatches,
        "no_symlinks": not symlinks,
        "no_forbidden_files": not forbidden_files and not forbidden_path_tokens,
        "no_private_references": not private_refs,
        "no_secret_patterns": not secret_hits,
        "candidate_tree": candidate_tree == args.candidate_tree,
        "runtime_tree": runtime_tree == args.runtime_tree == manifest.get("runtime_git_subtree"),
        "runtime_public_transform_exact": not git_mismatches and git_matches > 0 and git_expected_public_transforms == ["index.html"],
        "audio_allowlist_sha256": sha256_file(allowlist_path) == args.audio_allowlist_sha256 == manifest.get("astra_audio_allowlist_sha256"),
        "audio_catalog_sha256": sha256_file(catalog_path) == args.audio_catalog_sha256 == manifest.get("astra_audio_catalog_sha256"),
        "audio_validation_sha256": sha256_file(validation_path) == args.audio_validation_sha256 == manifest.get("astra_audio_validation_sha256"),
        "notices_sha256": sha256_file(notices_path) == args.notices_sha256,
        "rights_sentinel": notices.get("permission", {}).get("confirmationSentinel") == args.rights_sentinel,
        "allowlist_inventory": len(allowlist_rows) == allowlist.get("fileCountExcludingThisManifest") == 543 and not allowlist_mismatches,
        "astra_mp3_count": len(astra_mp3) == manifest.get("astra_audio_file_count") == catalog.get("audioFileCount") == validation.get("audioFileCount") == 534,
        "six_audio_manifests": len(astra_manifests) == manifest.get("astra_runtime_manifest_count") == catalog.get("packageCount") == validation.get("packageCount") == 6,
        "nine_packages_default_shchedryk": len(combined_ids) == 9 and len(set(combined_ids)) == 9 and astra_ids[0] == manifest.get("default_package_id") == "r4d-music-shchedryk-industrial-rev5-01",
        "delivery_manifests_exist": len(delivery_manifests) == 6 and all(row["exists"] for row in delivery_manifests),
        "listening_not_claimed": validation.get("listeningPass") == "NOT_CLAIMED" and all(row.get("listeningPass") == "NOT_CLAIMED" for row in validation.get("packages", [])),
        "audio_decode_validation": validation.get("allAssetsDecode") is True and validation.get("browserDecode", {}).get("decodedAssets") == 534,
    }

    result = {
        "schema": "r4d.music-performance.rev5.staged-v009-static-qa.v1",
        "candidate_commit": args.candidate,
        "candidate_tree": candidate_tree,
        "runtime_tree": runtime_tree,
        "stage_leaf": stage.name,
        "manifest_sha256": sha256_file(manifest_path),
        "tar_sha256": sha256_file(tar_path),
        "public_tree_sha256": tree_sha256(actual_rows),
        "build_identity_sha256": sha256_file(identity_path),
        "inventory": {
            "files": len(actual_rows),
            "bytes": sum(row["bytes"] for row in actual_rows),
            "mime_counts": {mime: sum(1 for row in declared_rows if row.get("mime") == mime) for mime in sorted(set(row.get("mime") for row in declared_rows))},
            "astra_mp3": len(astra_mp3),
            "allowlist_entries": len(allowlist_rows),
            "runtime_git_byte_matches": git_matches,
        },
        "checks": checks,
        "failures": [name for name, passed in checks.items() if not passed],
        "private_reference_hits": private_refs,
        "secret_hits": secret_hits,
        "forbidden_files": forbidden_files,
        "forbidden_path_tokens": forbidden_path_tokens,
        "mime_mismatches": mime_mismatches,
        "allowlist_mismatches": allowlist_mismatches,
        "runtime_git_mismatches": git_mismatches,
        "runtime_git_crlf_only_mismatches": git_crlf_only,
        "runtime_git_expected_public_transforms": git_expected_public_transforms,
        "delivery_manifests": delivery_manifests,
        "identity_observations": {
            "runtime_checkout_matches_archive": identity.get("runtime_checkout_matches_archive"),
            "independent_qa_commit": identity.get("independent_qa_commit"),
            "independent_qa_verdict": identity.get("independent_qa_verdict"),
            "game_sound": identity.get("game_sound"),
            "audio_commit": identity.get("audio_commit"),
            "default_package_id": identity.get("default_package_id"),
        },
        "status": "PASS" if all(checks.values()) else "FAIL",
        "limitations": [
            "Static byte verification does not prove browser playback, physical audio output or musical acceptance.",
            "The runtime checkout/archive boolean includes non-reachable checkout files; runtime_public_git_bytes compares public runtime bytes directly to the exact Git candidate.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"status": result["status"], "failures": result["failures"], "output": str(args.output)}, ensure_ascii=False, indent=2))
    return 0 if result["status"] == "PASS" else 2


if __name__ == "__main__":
    raise SystemExit(main())
