#!/usr/bin/env python3
"""Build immutable no-store-safe v008 from exact failed-v007 public bytes."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
from pathlib import Path


def load_v007():
    path = Path(__file__).with_name("prepare_public_payload_v007.py")
    spec = importlib.util.spec_from_file_location("music_performance_prepare_v007", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load release helper: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--v007-build", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    base = load_v007()
    base.CANDIDATE = "ac9f079a3feabc39a09d5b5bdb02b54d55a32aab"
    base.CANDIDATE_RUNTIME_SUBTREE = "6aab085a3ac31b04beeb60297d5c8d07e8af232f"
    base.QA_COMMIT = "ba514c7029f0a9af9a552d7d23de0be7e4934916"
    base.SOURCE_PUBLIC_TREE = "05aeee55612578f5af6361c6537f5b39c4966d0f92515fba9eb7daf826597e7f"
    base.SOURCE_TAR_SHA256 = "11d9a60c7e802d06095f5095d09c8e2b693d6a1ba0137cfcd583777332fa743d"
    base.SOURCE_MANIFEST_SHA256 = "648cd868ec2e21c822d6a657a3627445c1ccb79c4bba8ddf60f404c8c5f8a9b8"
    base.PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v008/"
    base.LISTEN_URL = base.PUBLIC_URL + "listen/"
    base.PACKAGE_ID = "MUSIC-PERFORMANCE-01-no-store-inline-ui-v008"

    class CandidateRegex:
        DOTALL = re.DOTALL

        @staticmethod
        def search(_pattern, text, flags=0):
            return re.search(
                r"const UI_IMAGE_ASSETS = Object\.freeze\(\[(.*?)\]\);",
                text,
                flags=flags,
            )

        @staticmethod
        def findall(pattern, text):
            return re.findall(pattern, text)

    base.re = CandidateRegex

    saved_argv = sys.argv
    try:
        sys.argv = [
            str(Path(__file__)),
            "--repo", str(args.repo),
            "--v006-build", str(args.v007_build),
            "--out", str(args.out),
        ]
        base.main()
    finally:
        sys.argv = saved_argv

    out = args.out.resolve(strict=True)
    public = out / "public"
    identity_path = public / "build-identity.json"
    identity = json.loads(identity_path.read_text(encoding="utf-8"))
    identity["independent_qa_verdict"] = "ANDROID_NOSTORE_CANDIDATE_PASS_WITH_LIMITATIONS"
    identity["source_v007_public_tree_sha256"] = identity.pop("source_v006_public_tree_sha256")
    base.H.write_json(identity_path, identity)

    manifest_path = out / "public-payload-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["source_v007_public_tree_sha256"] = manifest.pop("source_v006_public_tree_sha256")
    manifest["allowlist_policy"] = (
        "exact candidate runtime reachability plus byte-preserved failed-v007 listener "
        "and exact 13-path UI preload contract"
    )
    rows = [base.V3.with_mime(row) for row in base.H.file_rows(public)]
    manifest["public_file_count"] = len(rows)
    manifest["public_total_bytes"] = sum(int(row["bytes"]) for row in rows)
    manifest["public_payload_tree_sha256"] = base.H.tree_sha256(rows)
    manifest["build_identity_sha256"] = base.H.sha256_file(identity_path)
    manifest["files"] = rows
    base.H.write_json(manifest_path, manifest)

    tar_path = out / "public-payload.tar"
    tar_path.unlink()
    base.H.create_deterministic_tar(public, tar_path)
    print(json.dumps({
        "status": "V008_COMPOSITE_READY_FOR_LOCAL_QA",
        "output": str(out),
        "runtime_candidate_commit": base.CANDIDATE,
        "runtime_git_subtree": base.CANDIDATE_RUNTIME_SUBTREE,
        "public_file_count": manifest["public_file_count"],
        "public_total_bytes": manifest["public_total_bytes"],
        "public_payload_tree_sha256": manifest["public_payload_tree_sha256"],
        "build_identity_sha256": manifest["build_identity_sha256"],
        "payload_tar_sha256": base.H.sha256_file(tar_path),
    }, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
