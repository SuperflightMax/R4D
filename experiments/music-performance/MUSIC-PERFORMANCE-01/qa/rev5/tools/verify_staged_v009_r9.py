#!/usr/bin/env python3
"""Independent immutable staged-v009 r9 identity and public-boundary verifier."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from typing import Any


RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"
MIME_BY_SUFFIX = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "application/javascript",
    ".json": "application/json",
    ".mp3": "audio/mpeg",
    ".png": "image/png",
}
TEXT_SUFFIXES = {".css", ".html", ".js", ".json", ".md", ".txt"}
FORBIDDEN_SUFFIXES = {
    ".7z", ".aif", ".aiff", ".flac", ".mid", ".midi", ".nam", ".ogg",
    ".rar", ".sf2", ".sfz", ".stem", ".wav", ".zip",
}
FORBIDDEN_TEXT = {
    "loopback": re.compile(r"\blocalhost\b|\b127\.0\.0\.1\b", re.I),
    "file_url": re.compile(r"\bfile://", re.I),
    "windows_path": re.compile(r"(?<![A-Za-z])[A-Za-z]:[\\/]"),
    "k_drive_label": re.compile(r"(?<![A-Za-z])K:", re.I),
    "server_path": re.compile(r"(?<![A-Za-z0-9_])/srv/", re.I),
    "private_route": re.compile(r"__private-astra__|privateAstraOverlay", re.I),
    "private_candidate_overlay_risk": re.compile(
        r"\bprivate(?:[\s_-]+local)?[\s_-]+(?:candidate|overlay|risk)\b|"
        r"\b(?:candidate|overlay|risk)[\s_-]+private\b",
        re.I,
    ),
    "stale_qa": re.compile(
        r"ba514c7029f0a9af9a552d7d23de0be7e4934916|ANDROID_NOSTORE_CANDIDATE|"
        r"independent_qa_commit|independent_qa_verdict|unchanged v002 control|rolled_back_v003_root",
        re.I,
    ),
}
SECRET_PATTERNS = {
    "private_key": re.compile(r"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY", re.I),
    "credential": re.compile(r"(?:api[_-]?key|password|secret)\s*[:=]\s*[\"']?[A-Za-z0-9._-]{12,}", re.I),
    "bearer": re.compile(r"bearer\s+[A-Za-z0-9._-]{16,}", re.I),
}
EXPECTED_TRANSFORMS = [
    "src/app.js",
    "src/audio/web-audio-engine.js",
    "src/core/astra-catalog-delivery.js",
    "src/core/astra-package.js",
]
TRANSFORM_REPLACEMENTS = [
    (
        "src/core/astra-catalog-delivery.js",
        '''export function resolveAstraCatalogDelivery({ search = "", publicCatalogUrl = "" } = {}) {
  const privateRequested = new URLSearchParams(search).get("privateAstraOverlay") === "1";
  if (privateRequested) {
    return Object.freeze({ mode: "private", catalogUrl: "./__private-astra__/catalog.json" });
  }
  if (!publicCatalogUrl) return Object.freeze({ mode: "control", catalogUrl: null });''',
        '''export function resolveAstraCatalogDelivery({ publicCatalogUrl = "" } = {}) {
  if (!publicCatalogUrl) return Object.freeze({ mode: "control", catalogUrl: null });''',
    ),
    (
        "src/app.js",
        '''      : ASTRA_CATALOG_DELIVERY.mode === "private"
        ? "PRIVATE LOCAL CANDIDATE · шесть полных уровней Astra с K:. Start проверит SHA и подготовит выбранный пакет."
        : ASTRA_CATALOG_DELIVERY.mode === "public"
          ? "PUBLIC v009 CANDIDATE · шесть уровней Astra и три контрольных произведения. Start проверит SHA и подготовит выбранный пакет."
          : "Первая команда активирует звук, проверит файлы по SHA-256 и подготовит выбранное произведение."''',
        '''      : ASTRA_CATALOG_DELIVERY.mode === "public"
        ? "PUBLIC v009 CANDIDATE · шесть уровней Astra и три контрольных произведения. Start проверит SHA и подготовит выбранный пакет."
        : "Первая команда активирует звук, проверит файлы по SHA-256 и подготовит выбранное произведение."''',
    ),
    (
        "src/app.js",
        '''  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)
    ? ASTRA_CATALOG_DELIVERY.mode === "public"
      ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"
      : "Astra authored package · private local candidate"
    : "контрольный звук v002 · выбор Max сохранён";''',
        '''  elements.controlSoundState.textContent = isAstraCatalogEntry(currentEntry)
    ? "Astra authored package · public Review derivative · слуховая приёмка не заявлена"
    : "контрольный звук v002 · выбор Max сохранён";''',
    ),
    (
        "src/app.js",
        "Private risk slice сохраняет exact authored tempo map; ручное масштабирование откроется только с pitch-preserving Music handoff.",
        "Этот authored package сохраняет exact tempo map; ручное масштабирование доступно только при pitch-preserving handoff.",
    ),
    (
        "src/audio/web-audio-engine.js",
        '''      const delivery = handoff.soundProvenance.privateLocalOverlay ? "private" : "public";
      const assetPrefix = delivery === "private" ? "./__private-astra__/" : "./";''',
        '''      const delivery = "public";
      const assetPrefix = "./";''',
    ),
    (
        "src/core/astra-package.js",
        '''      const allowedAudio = file.path.endsWith(".mp3") || (privateLocalOverlay && file.path.endsWith(".wav"));
      assert(allowedAudio, `${path} audio must be MP3, or exact WAV inside the private local overlay`);''',
        '''      const allowedAudio = file.path.endsWith(".mp3");
      assert(allowedAudio, `${path} audio must be MP3 in the public build`);''',
    ),
]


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


def compact(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in rows]


def read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def scan_text(root: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    forbidden: list[dict[str, Any]] = []
    secrets: list[dict[str, Any]] = []
    for path in sorted(item for item in root.rglob("*") if item.is_file() and item.suffix.lower() in TEXT_SUFFIXES):
        relative = path.relative_to(root).as_posix()
        text = path.read_text(encoding="utf-8", errors="replace")
        for line_number, line in enumerate(text.splitlines(), start=1):
            for kind, pattern in FORBIDDEN_TEXT.items():
                if pattern.search(line):
                    forbidden.append({"path": relative, "line": line_number, "kind": kind, "text": line.strip()[:240]})
            for kind, pattern in SECRET_PATTERNS.items():
                if pattern.search(line):
                    secrets.append({"path": relative, "line": line_number, "kind": kind})
    return forbidden, secrets


def git_bytes(repo: Path, object_path: str) -> bytes:
    return subprocess.check_output(["git", "show", object_path], cwd=repo)


def apply_expected_transform(relative: str, body: str) -> tuple[str, int]:
    count = 0
    for target, old, new in TRANSFORM_REPLACEMENTS:
        if target != relative:
            continue
        occurrences = body.count(old)
        if occurrences != 1:
            raise ValueError(f"{relative} expected one source occurrence for public transform, got {occurrences}")
        body = body.replace(old, new)
        count += 1
    return body, count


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
    parser.add_argument("--audio-commit", required=True)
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
    manifest = read_json(manifest_path)
    identity_path = public / "build-identity.json"
    identity = read_json(identity_path)
    actual_rows = file_rows(public)
    actual_map = {row["path"]: row for row in actual_rows}
    declared_rows = manifest.get("files", [])
    declared_map = {row["path"]: row for row in declared_rows}

    candidate_tree = subprocess.check_output(["git", "rev-parse", f"{args.candidate}^{{tree}}"], cwd=repo, text=True).strip()
    runtime_tree = subprocess.check_output(["git", "rev-parse", f"{args.candidate}:{RUNTIME_PREFIX}"], cwd=repo, text=True).strip()
    symlinks = [item.relative_to(public).as_posix() for item in public.rglob("*") if item.is_symlink()]
    forbidden_paths = [
        row["path"] for row in actual_rows
        if Path(row["path"]).suffix.lower() in FORBIDDEN_SUFFIXES
        or re.search(r"(?:^|/)(?:qa|tests?|output|node_modules|sources?|stems?|banks?|private)(?:/|$)", row["path"], re.I)
        or re.search(r"source[-_]?lock", row["path"], re.I)
    ]
    forbidden_text, secrets = scan_text(public)
    mime_mismatches = []
    for row in declared_rows:
        expected = MIME_BY_SUFFIX.get(Path(row["path"]).suffix.lower())
        if row.get("mime") != expected:
            mime_mismatches.append({"path": row["path"], "declared": row.get("mime"), "expected": expected})

    allowlist_path = public / "PUBLIC-ASSET-ALLOWLIST.json"
    catalog_path = public / "catalog.json"
    validation_path = public / "validation.json"
    notices_path = public / "NOTICES.json"
    allowlist = read_json(allowlist_path)
    catalog = read_json(catalog_path)
    validation = read_json(validation_path)
    notices = read_json(notices_path)
    control_catalog = read_json(public / "package-catalog.json")
    runtime_catalog = read_json(public / "assets/audio/astra-rev5/catalog.json")
    allowlist_rows = allowlist.get("files", [])
    allowlist_mismatches = []
    for row in allowlist_rows:
        actual = actual_map.get(row["path"])
        if actual is None or compact([actual])[0] != compact([row])[0] or row.get("mime") != MIME_BY_SUFFIX.get(Path(row["path"]).suffix.lower()):
            allowlist_mismatches.append(row["path"])
    astra_mp3 = [row for row in allowlist_rows if row.get("mime") == "audio/mpeg"]
    astra_manifests = [row for row in allowlist_rows if row["path"].startswith("assets/audio/r4d-music-") and row["path"].endswith("/manifest.json")]
    control_ids = [item.get("id") for item in control_catalog.get("packages", [])]
    astra_ids = [item.get("id") for item in runtime_catalog.get("packages", [])]
    delivery_manifests = []
    for item in runtime_catalog.get("packages", []):
        relative = item.get("manifest")
        delivery_manifests.append({
            "id": item.get("id"),
            "path": relative,
            "exists": bool(relative and (public / relative).is_file()),
        })

    tracked = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", f"{args.candidate}:{RUNTIME_PREFIX}"], cwd=repo, text=True).splitlines()
    runtime_matches = []
    crlf_only = []
    transformed = []
    transform_failures = []
    for relative in sorted(set(tracked) & set(actual_map)):
        if relative == "build-identity.json":
            continue
        source = git_bytes(repo, f"{args.candidate}:{RUNTIME_PREFIX}/{relative}")
        public_bytes = (public / relative).read_bytes()
        source_lf = source.replace(b"\r\n", b"\n")
        public_lf = public_bytes.replace(b"\r\n", b"\n")
        if relative in EXPECTED_TRANSFORMS:
            try:
                expected, replacement_count = apply_expected_transform(relative, source_lf.decode("utf-8"))
                if replacement_count > 0 and expected.encode("utf-8") == public_lf:
                    transformed.append({"path": relative, "replacements": replacement_count})
                else:
                    transform_failures.append(relative)
            except (UnicodeDecodeError, ValueError) as error:
                transform_failures.append(f"{relative}: {error}")
        elif relative == "index.html":
            injected = b'    <meta name="r4d-astra-public-catalog" content="./assets/audio/astra-rev5/catalog.json">\n'
            if public_lf.count(injected) == 1 and public_lf.replace(injected, b"") == source_lf:
                transformed.append({"path": relative, "replacements": 1, "kind": "catalog_meta"})
            else:
                transform_failures.append(relative)
        elif source == public_bytes:
            runtime_matches.append(relative)
        elif source_lf == public_lf:
            crlf_only.append(relative)
        else:
            transform_failures.append(relative)

    identity_resources = identity.get("resources_without_build_identity", [])
    rows_without_identity = [row for row in actual_rows if row["path"] != "build-identity.json"]
    identity_product = identity.get("product", {})
    identity_audio = identity.get("audio", {})
    identity_boundary = identity.get("release_boundary", {})
    identity_content = identity.get("content_without_build_identity", {})
    expected_boundary = {
        "independent_qa": "pending for this exact candidate",
        "listening_acceptance": "not claimed",
        "physical_phone_and_headphones": "not tested",
        "publication": "not performed",
    }

    checks = {
        "manifest_sha256": sha256_file(manifest_path) == args.manifest_sha256,
        "tar_sha256": sha256_file(tar_path) == args.tar_sha256 == manifest.get("public_payload_tar_sha256"),
        "public_tree_sha256": tree_sha256(actual_rows) == args.public_tree_sha256 == manifest.get("public_payload_tree_sha256"),
        "build_identity_sha256": sha256_file(identity_path) == args.build_identity_sha256 == manifest.get("build_identity_sha256"),
        "file_inventory_exact": compact(actual_rows) == compact(declared_rows),
        "file_count": len(actual_rows) == len(declared_rows) == manifest.get("public_file_count") == 861,
        "byte_count": sum(row["bytes"] for row in actual_rows) == manifest.get("public_total_bytes") == 89982311,
        "mime_contract": not mime_mismatches,
        "no_symlinks": not symlinks,
        "no_forbidden_paths": not forbidden_paths,
        "no_forbidden_public_text": not forbidden_text,
        "no_secret_patterns": not secrets,
        "candidate_tree": candidate_tree == args.candidate_tree == manifest.get("runtime_candidate_tree"),
        "runtime_tree": runtime_tree == args.runtime_tree == manifest.get("runtime_git_subtree"),
        "declared_transform_list": manifest.get("declared_public_runtime_transforms") == EXPECTED_TRANSFORMS and identity.get("declared_public_runtime_transforms") == EXPECTED_TRANSFORMS,
        "declared_transforms_exact": not transform_failures and sorted(item["path"] for item in transformed if item["path"] != "index.html") == sorted(EXPECTED_TRANSFORMS),
        "catalog_meta_transform_exact": any(item["path"] == "index.html" for item in transformed),
        "audio_allowlist_sha256": sha256_file(allowlist_path) == args.audio_allowlist_sha256 == manifest.get("astra_audio_allowlist_sha256"),
        "audio_catalog_sha256": sha256_file(catalog_path) == args.audio_catalog_sha256 == manifest.get("astra_audio_catalog_sha256"),
        "audio_validation_sha256": sha256_file(validation_path) == args.audio_validation_sha256 == manifest.get("astra_audio_validation_sha256"),
        "notices_sha256": sha256_file(notices_path) == args.notices_sha256 == manifest.get("astra_audio_notices_sha256"),
        "rights_sentinel": notices.get("permission", {}).get("confirmationSentinel") == args.rights_sentinel == manifest.get("public_rights_confirmation"),
        "allowlist_inventory": len(allowlist_rows) == allowlist.get("fileCountExcludingThisManifest") == 543 and not allowlist_mismatches,
        "astra_mp3_count": len(astra_mp3) == manifest.get("astra_audio_file_count") == catalog.get("audioFileCount") == validation.get("audioFileCount") == 534,
        "six_audio_manifests": len(astra_manifests) == manifest.get("astra_runtime_manifest_count") == catalog.get("packageCount") == validation.get("packageCount") == 6,
        "nine_packages_default_shchedryk": len(astra_ids + control_ids) == 9 and len(set(astra_ids + control_ids)) == 9 and astra_ids[0] == manifest.get("default_package_id") == "r4d-music-shchedryk-industrial-rev5-01",
        "delivery_manifests_exist": len(delivery_manifests) == 6 and all(item["exists"] for item in delivery_manifests),
        "listening_not_claimed": validation.get("listeningPass") == "NOT_CLAIMED" and all(item.get("listeningPass") == "NOT_CLAIMED" for item in validation.get("packages", [])),
        "audio_decode_validation": validation.get("allAssetsDecode") is True and validation.get("browserDecode", {}).get("decodedAssets") == 534,
        "build_identity_product": identity_product.get("commit") == args.candidate and identity_product.get("git_tree") == args.candidate_tree and identity_product.get("runtime_git_subtree") == args.runtime_tree,
        "build_identity_audio": identity_audio.get("handoff_commit") == args.audio_commit and identity_audio.get("allowlist_sha256") == args.audio_allowlist_sha256 and identity_audio.get("catalog_sha256") == args.audio_catalog_sha256 and identity_audio.get("validation_sha256") == args.audio_validation_sha256 and identity_audio.get("notices_sha256") == args.notices_sha256,
        "build_identity_boundary": all(identity_boundary.get(key) == value and manifest.get(key if key != "physical_phone_and_headphones" else key) == value for key, value in expected_boundary.items()),
        "build_identity_non_self_referential": identity_content.get("self_referential") is False and identity_content.get("file_count") == len(rows_without_identity) and identity_content.get("total_bytes") == sum(row["bytes"] for row in rows_without_identity) and identity_content.get("tree_sha256") == tree_sha256(rows_without_identity) and compact(identity_resources) == compact(rows_without_identity) and not any(row["path"] == "build-identity.json" for row in identity_resources),
    }

    result = {
        "schema": "r4d.music-performance.rev5.staged-v009-r9-static-qa.v1",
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
            "allowlist_entries": len(allowlist_rows),
            "astra_mp3": len(astra_mp3),
            "runtime_exact_byte_matches": len(runtime_matches),
            "runtime_crlf_only_matches": len(crlf_only),
        },
        "checks": checks,
        "failures": [name for name, passed in checks.items() if not passed],
        "declared_transforms": transformed,
        "transform_failures": transform_failures,
        "forbidden_paths": forbidden_paths,
        "forbidden_text_hits": forbidden_text,
        "secret_hits": secrets,
        "mime_mismatches": mime_mismatches,
        "allowlist_mismatches": allowlist_mismatches,
        "delivery_manifests": delivery_manifests,
        "build_identity": {
            "product": identity_product,
            "audio": identity_audio,
            "release_boundary": identity_boundary,
            "content_without_build_identity": identity_content,
        },
        "status": "PASS" if all(checks.values()) else "FAIL",
        "limitations": [
            "Static byte verification does not prove browser playback, physical audio output or musical acceptance.",
            "Runtime checkout/archive mismatch is reported by the candidate because non-reachable checkout files are excluded; reachable public runtime transforms are verified byte-for-byte here.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"status": result["status"], "failures": result["failures"], "output": str(args.output)}, ensure_ascii=False, indent=2))
    return 0 if result["status"] == "PASS" else 2


if __name__ == "__main__":
    raise SystemExit(main())
