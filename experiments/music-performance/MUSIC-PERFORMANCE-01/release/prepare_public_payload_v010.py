#!/usr/bin/env python3
"""Package exact rev6 candidate bytes for immutable Review v010."""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
import shutil
from pathlib import Path, PurePosixPath


PRODUCT_COMMIT = "85df24186a757120337520798ba2a65723ce6de4"
PRODUCT_TREE = "a07f286fba47284fb7cc1f043736a4305cf34918"
RUNTIME_SUBTREE = "f909a7bd5dfd8699ee1a05f913482b58e84917d2"
QA_COMMIT = "78207725b7377416518af53e7e551bde8c619d35"
SOURCE_COLLECTION = "17bf2fdcd01b6e039629fec66a9ece60143cbf7ff1b572808de1b6d45f14f60c"
VALIDATION = "76d9b0b552911c63705431153cc1d108f819efa397449ba8acf22762f8769773"
RISK_SLICE = "f73634e4ca270da25145111a82eea31ce03f69e1b5da448c994022a552e8c8b2"
ALLOWLIST = "a3991219464f22dccbc8693c812e044b866f0980984cdd0642289fd1247b7428"
QA_EXPORT = "2d2dac7fd14e0ff54f2cc2e03a3019712bb77150fcd8fbabc90fe80d18053517"
SOURCE_MANIFEST = "2b8030fdc8f4c3e3b88ebe14b8f22c25015415c5c6ad74252e403a437fba0e77"
SOURCE_TREE = "11177889f3652fcae6c4473341f317e8dc65b86e105f77370f6e28b11795f456"
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v010/"
EXCLUDED_QA_PATH = "rev6-qa-export.json"
MIME = {
    ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
    ".json": "application/json", ".mp3": "audio/mpeg", ".png": "image/png",
    ".wav": "audio/wav",
}
FORBIDDEN_PARTS = {
    "qa", "test", "tests", "source", "sources", "render", "renders",
    "validation", "output", "node_modules", "private", "stems", "banks",
}
TEXT_SUFFIXES = {".html", ".css", ".js", ".json"}
LEAKS = {
    "local": re.compile(r"localhost|127\.0\.0\.1|file://", re.I),
    "workspace": re.compile(r"(?<![A-Za-z])[KE]:[\\/]", re.I),
    "server": re.compile(r"(?<![A-Za-z0-9_])/srv/", re.I),
    "private": re.compile(
        r"__private-astra__|privateAstraOverlay|private local candidate|"
        r"private local overlay|private risk slice",
        re.I,
    ),
    "secret": re.compile(r"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[0-9A-Z]{16}", re.I),
}


def load_helpers():
    path = Path(__file__).with_name("prepare_public_payload_v002.py")
    spec = importlib.util.spec_from_file_location("music_performance_v010_helpers", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load release helper: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


H = load_helpers()


def digest(path: Path) -> str:
    value = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def public_tree(rows: list[dict[str, object]]) -> str:
    return H.tree_sha256([{"path": r["path"], "bytes": r["bytes"], "sha256": r["sha256"]} for r in rows])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    source = args.source.resolve(strict=True)
    out = args.out.resolve()
    if out.exists():
        raise FileExistsError(f"Refusing existing output: {out}")

    identity_path = source / "build-identity.json"
    source_manifest_path = source / "rev6-payload-manifest.json"
    allowlist_path = source / "REV6-ASSET-ALLOWLIST.json"
    qa_export_path = source / EXCLUDED_QA_PATH
    identity = json.loads(identity_path.read_text(encoding="utf-8"))
    source_manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    expected_identity = {
        "productCommit": PRODUCT_COMMIT, "runtimeSubtree": RUNTIME_SUBTREE,
        "sourceCollectionSha256": SOURCE_COLLECTION, "validationSha256": VALIDATION,
        "riskSliceSha256": RISK_SLICE, "rev6AllowlistSha256": ALLOWLIST,
        "qaExportSha256": QA_EXPORT, "payloadManifestSha256": SOURCE_MANIFEST,
        "treeHash": SOURCE_TREE,
    }
    for key, value in expected_identity.items():
        if identity.get(key) != value:
            raise ValueError(f"Staged identity mismatch: {key}")
    if digest(source_manifest_path) != SOURCE_MANIFEST or digest(allowlist_path) != ALLOWLIST:
        raise ValueError("Staged manifest/allowlist identity mismatch")
    if digest(qa_export_path) != QA_EXPORT:
        raise ValueError("QA export identity mismatch")
    if source_manifest.get("productCommit") != PRODUCT_COMMIT or source_manifest.get("runtimeSubtree") != RUNTIME_SUBTREE:
        raise ValueError("Staged Product/runtime identity mismatch")
    if source_manifest.get("treeHash") != SOURCE_TREE or source_manifest.get("fileCount") != 2221:
        raise ValueError("Staged tree/count mismatch")

    source_rows = source_manifest.get("files")
    if not isinstance(source_rows, list) or len(source_rows) != 2221:
        raise ValueError("Staged manifest file inventory is incomplete")
    if [row.get("path") for row in source_rows] != sorted(row.get("path") for row in source_rows):
        raise ValueError("Staged manifest rows are not sorted")
    selected_source_rows = [row for row in source_rows if row.get("path") != EXCLUDED_QA_PATH]
    if len(selected_source_rows) != 2220 or len(source_rows) - len(selected_source_rows) != 1:
        raise ValueError("QA evidence exclusion is not exact")
    public_rows = [
        dict(row, mime=MIME[PurePosixPath(str(row["path"])).suffix.lower()])
        for row in selected_source_rows
    ]

    required = {
        "index.html", "styles.css", "catalog.json", "package-catalog.json",
        "credits.json", "NOTICES.json", "REV6-ASSET-ALLOWLIST.json",
    }
    seen: set[str] = set()
    for row in public_rows:
        relative = PurePosixPath(str(row.get("path", "")))
        if relative.is_absolute() or ".." in relative.parts or not relative.parts or str(relative) in seen:
            raise ValueError(f"Unsafe or duplicate public path: {relative}")
        seen.add(str(relative))
        if relative.suffix.lower() not in MIME or any(part.lower() in FORBIDDEN_PARTS for part in relative.parts):
            raise ValueError(f"Forbidden public path: {relative}")
        path = source.joinpath(*relative.parts)
        if not path.is_file() or path.is_symlink():
            raise ValueError(f"Missing/symlink public file: {relative}")
        observed = {"bytes": path.stat().st_size, "sha256": digest(path)}
        if any(observed[key] != row.get(key) for key in observed):
            raise ValueError(f"Public row identity mismatch: {relative}")
        if relative.suffix.lower() in TEXT_SUFFIXES:
            text = path.read_text(encoding="utf-8", errors="replace")
            for label, pattern in LEAKS.items():
                if pattern.search(text):
                    raise ValueError(f"{label} leak in public text: {relative}")
    if not required.issubset(seen):
        raise ValueError(f"Required public files missing: {sorted(required - seen)}")
    if EXCLUDED_QA_PATH in seen or any("qa" in PurePosixPath(path).parts for path in seen):
        raise ValueError("QA evidence remains in public payload")
    level_manifests = [path for path in seen if path.startswith("assets/audio/rev6-difficulty/levels/") and path.endswith("/manifest.json")]
    if len(level_manifests) != 9:
        raise ValueError(f"Expected nine rev6 level manifests, got {len(level_manifests)}")

    public = out / "public"
    public.mkdir(parents=True)
    for row in public_rows:
        relative = PurePosixPath(str(row["path"]))
        target = public.joinpath(*relative.parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source.joinpath(*relative.parts), target)
    actual_rows = H.file_rows(public)
    expected_compact = [{"path": r["path"], "bytes": r["bytes"], "sha256": r["sha256"]} for r in public_rows]
    if actual_rows != expected_compact:
        raise ValueError("Copied public payload differs from exact staged bytes")

    payload_tar = out / "public-payload.tar"
    H.create_deterministic_tar(public, payload_tar)
    manifest = {
        "schema": "r4d.music-performance.public-payload-manifest.v010",
        "package_id": "MUSIC-PERFORMANCE-01-rev6-difficulty-v010",
        "public_url": PUBLIC_URL,
        "product_commit": PRODUCT_COMMIT,
        "product_tree": PRODUCT_TREE,
        "runtime_subtree": RUNTIME_SUBTREE,
        "candidate_qa_commit": QA_COMMIT,
        "candidate_qa_verdict": "PASS",
        "source_collection_sha256": SOURCE_COLLECTION,
        "validation_sha256": VALIDATION,
        "risk_slice_sha256": RISK_SLICE,
        "rev6_allowlist_sha256": ALLOWLIST,
        "source_staged_manifest_sha256": SOURCE_MANIFEST,
        "source_staged_tree_sha256": SOURCE_TREE,
        "excluded_qa_evidence": {"path": EXCLUDED_QA_PATH, "sha256": QA_EXPORT, "bytes": qa_export_path.stat().st_size},
        "public_file_count": len(public_rows),
        "public_total_bytes": sum(int(row["bytes"]) for row in public_rows),
        "public_payload_tree_sha256": public_tree(public_rows),
        "public_payload_tar_sha256": digest(payload_tar),
        "level_manifest_count": len(level_manifests),
        "files": public_rows,
    }
    manifest_path = out / "public-payload-manifest.json"
    H.write_json(manifest_path, manifest)
    print(json.dumps({
        "status": "V010_PUBLIC_PAYLOAD_READY",
        "output": str(out),
        "manifest_sha256": digest(manifest_path),
        "tar_sha256": manifest["public_payload_tar_sha256"],
        "public_tree_sha256": manifest["public_payload_tree_sha256"],
        "files": manifest["public_file_count"],
        "bytes": manifest["public_total_bytes"],
        "excluded_qa_evidence": manifest["excluded_qa_evidence"],
    }, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
