#!/usr/bin/env python3
"""Repackage the exact rev3 composite as v004 without a framed listener."""

from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import urllib.parse
from pathlib import Path


V003_PUBLIC_TREE = "293f75f02d8aa7405df058a2ad6208675fb7d0968e784f6d4a1e9490cf1f520f"
V003_TAR_SHA256 = "c8adb3ce6dd02070b211fb910b9a2d7fe1bad2ba7eb7c3d2d2bca9f3657068cb"
V003_MANIFEST_SHA256 = "92bd27b6a682da774860f651a2e3239c8ea520b695f54a17807fd8e73eb604d3"
V003_ROLLED_BACK_ROOT = "/srv/superflight-review/releases/music-performance-01-v003"
V004_PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v004/"
V004_LISTEN_URL = V004_PUBLIC_URL + "listen/"
V004_PACKAGE_ID = "MUSIC-PERFORMANCE-01-rev3-composite-v004"
EXACT_COMPARISON_INDEX_SHA256 = "b2caf340580f348a922e7c5d21328dfc0941a588e89c6a2dfc7d947708aba7d3"


def load_v003():
    path = Path(__file__).with_name("prepare_public_payload_v003.py")
    spec = importlib.util.spec_from_file_location("music_performance_v003_release", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load v003 release helpers: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


V3 = load_v003()
H = V3.H


def adapted_listener(exact_index: bytes) -> bytes:
    if H.sha256_bytes(exact_index) != EXACT_COMPARISON_INDEX_SHA256:
        raise ValueError("Exact comparison index identity mismatch")
    text = exact_index.decode("utf-8")
    head_marker = "<head>\n"
    body_marker = "<body>\n"
    if text.count(head_marker) != 1 or text.count(body_marker) != 1:
        raise ValueError("Exact comparison HTML structure changed")
    head = """<head>
  <base href="./comparison/">
  <style>
    .public-back{min-height:44px;display:inline-flex;align-items:center;margin:12px 12px 0;border:1px solid #d8ad58;border-radius:9px;padding:8px 11px;background:#4c3619;color:#fff0bd;font:800 14px/1.2 system-ui,sans-serif;text-decoration:none;touch-action:manipulation}.public-back:focus-visible{outline:2px solid #ffd88b;outline-offset:2px}
  </style>
"""
    body = """<body>
  <a class="public-back" href="../../">← Вернуться к игре</a>
"""
    return text.replace(head_marker, head, 1).replace(body_marker, body, 1).encode("utf-8")


def compact(rows: list[dict[str, object]]) -> list[dict[str, object]]:
    return [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in rows]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--v003-build", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    source = args.v003_build.resolve(strict=True)
    out = args.out.resolve()
    if out.exists():
        raise FileExistsError(f"Refusing existing output directory: {out}")
    source_public = source / "public"
    source_manifest_path = source / "public-payload-manifest.json"
    source_tar = source / "public-payload.tar"
    if H.sha256_file(source_manifest_path) != V003_MANIFEST_SHA256:
        raise ValueError("v003 source manifest identity mismatch")
    if H.sha256_file(source_tar) != V003_TAR_SHA256:
        raise ValueError("v003 deterministic tar identity mismatch")
    source_manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    source_rows = H.file_rows(source_public)
    if H.tree_sha256(source_rows) != V003_PUBLIC_TREE or compact(source_rows) != compact(source_manifest["files"]):
        raise ValueError("v003 source public tree identity mismatch")

    out.mkdir(parents=True)
    public = out / "public"
    shutil.copytree(source_public, public, copy_function=shutil.copy2)

    identity_path = public / "build-identity.json"
    identity = json.loads(identity_path.read_text(encoding="utf-8"))
    identity_path.unlink()
    exact_index = public / "listen/comparison/index.html"
    (public / "listen/index.html").write_bytes(adapted_listener(exact_index.read_bytes()))

    listener_manifest_path = public / "listen/package-manifest.json"
    listener_manifest = json.loads(listener_manifest_path.read_text(encoding="utf-8"))
    listener_manifest.update({
        "public_entry_point": "./index.html",
        "byte_exact_comparison_entry_point": "./comparison/index.html",
        "game_back_target": "../../",
        "public_shell": "adapted exact comparison markup with base URL and relative back link; no iframe",
        "supersedes_rolled_back_review_version": "v003",
    })
    H.write_json(listener_manifest_path, listener_manifest)

    pre_identity_rows = [V3.with_mime(row) for row in H.file_rows(public)]
    identity.update({
        "package_id": V004_PACKAGE_ID,
        "public_url": V004_PUBLIC_URL,
        "listen_url": V004_LISTEN_URL,
        "runtime_listen_contract": "./listen/",
        "listener_shell": "unframed adapted entry; exact comparison remains at listen/comparison/",
        "supersedes_rolled_back_review_version": "v003",
        "rolled_back_v003_root": V003_ROLLED_BACK_ROOT,
        "resources_before_identity": [
            dict(row, url=urllib.parse.quote(str(row["path"]), safe="/")) for row in pre_identity_rows
        ],
    })
    H.write_json(identity_path, identity)

    public_rows = [V3.with_mime(row) for row in H.file_rows(public)]
    public_tree = H.tree_sha256(public_rows)
    private_patterns = (b"localhost", b"127.0.0.1", b"file://", b"E:\\\\", b"K:\\\\")
    private_hits: list[str] = []
    forbidden_paths: list[str] = []
    for path in sorted(item for item in public.rglob("*") if item.is_file()):
        relative = path.relative_to(public).as_posix()
        parts = Path(relative).parts
        suffix = path.suffix.lower()
        if suffix in V3.FORBIDDEN_SUFFIXES or any(part.lower() in V3.FORBIDDEN_PARTS for part in parts):
            forbidden_paths.append(relative)
        if suffix != ".mp3":
            lowered = path.read_bytes().lower()
            if any(pattern.lower() in lowered for pattern in private_patterns):
                private_hits.append(relative)
    if private_hits or forbidden_paths:
        raise ValueError(f"Invalid v004 public paths: private={private_hits}, forbidden={forbidden_paths}")

    manifest = dict(source_manifest)
    manifest.update({
        "package_id": V004_PACKAGE_ID,
        "public_url": V004_PUBLIC_URL,
        "listen_url": V004_LISTEN_URL,
        "public_file_count": len(public_rows),
        "public_total_bytes": sum(int(row["bytes"]) for row in public_rows),
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": H.sha256_file(identity_path),
        "supersedes_rolled_back_review_version": "v003",
        "v003_source_public_tree_sha256": V003_PUBLIC_TREE,
        "listener_remediation": "removed iframe; adapted entry uses exact comparison JS/CSS/audio and preserves byte-exact source comparison",
        "files": public_rows,
    })
    H.write_json(out / "public-payload-manifest.json", manifest)
    H.create_deterministic_tar(public, out / "public-payload.tar")
    result = {
        "status": "V004_COMPOSITE_READY_FOR_LOCAL_QA",
        "output": str(out),
        "runtime_candidate_commit": manifest["runtime_candidate_commit"],
        "runtime_git_subtree": manifest["runtime_git_subtree"],
        "audio_commit": manifest["audio_commit"],
        "audio_package_id": manifest["audio_package_id"],
        "public_file_count": len(public_rows),
        "public_total_bytes": manifest["public_total_bytes"],
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": manifest["build_identity_sha256"],
        "payload_tar_sha256": H.sha256_file(out / "public-payload.tar"),
    }
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
