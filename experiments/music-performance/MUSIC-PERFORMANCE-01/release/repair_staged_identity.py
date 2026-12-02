#!/usr/bin/env python3
"""Repair only URL encoding in the unpublished v001 build identity and reseal its stage."""

from __future__ import annotations

import argparse
import fcntl
import json
import os
import shutil
import tempfile
import urllib.parse
from pathlib import Path

import publish_server as release


OLD_PUBLIC_PAYLOAD_TREE = "d0167da1b086a1dd4c0620e8debd7e72cfa61787dd12165635d33d88810a73ab"
OLD_BUILD_IDENTITY_SHA256 = "21480954510d8084782a4820df4f8a56d3159000227d67ce1ce1f795f1525528"
OLD_PAYLOAD_TAR_SHA256 = "5864ccea4aedd350d9024349d50c2dd55b61ee0140d386da0aa16c3c13e75f36"
OLD_RELEASE_TREE = "5dafdc6ab1d1a2297698f0c2b6fb83823d0aedf99907fe2b290716d726474752"
OLD_RELEASE_MANIFEST = "5f2fd1cdf755a5a6bf9e9adcd67bfaa8ec676ab2886ef1a73303d104aa17f2f7"


def write_json_atomic(path: Path, value: object) -> None:
    stat = path.stat()
    payload = (json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n").encode("utf-8")
    release.write_atomic(path, payload, stat.st_mode & 0o7777, stat.st_uid, stat.st_gid)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload-tar", required=True, type=Path)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise PermissionError("Run through sudo")
    payload_tar = args.payload_tar.resolve(strict=True)
    payload_manifest_path = args.payload_manifest.resolve(strict=True)
    payload_manifest = json.loads(payload_manifest_path.read_text(encoding="utf-8"))
    release.verify_payload_manifest(payload_manifest, payload_tar)

    lock_stream = release.LOCK_PATH.open("a+")
    fcntl.flock(lock_stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    if not release.NEW_ROOT.is_dir() or not release.BACKUP.is_dir():
        raise FileNotFoundError("Existing unpublished v001 stage is incomplete")
    if (release.BACKUP / "PUBLISHED.json").exists():
        raise FileExistsError("v001 is already published; refusing staged repair")
    live = release.LIVE_SNIPPET.read_bytes()
    if release.sha256_bytes(live) != release.EXPECTED_OLD_SNIPPET_SHA256 or release.read_live_root(live) != str(release.OLD_ROOT):
        raise ValueError("Review is not rolled back to the exact previous root")

    state_path = release.BACKUP / "STATE.json"
    state = json.loads(state_path.read_text(encoding="utf-8"))
    old_expected = {
        "status": "STAGED",
        "candidate_commit": release.CANDIDATE,
        "candidate_runtime_tree_sha256": release.CANDIDATE_RUNTIME_TREE,
        "public_payload_tree_sha256": OLD_PUBLIC_PAYLOAD_TREE,
        "build_identity_sha256": OLD_BUILD_IDENTITY_SHA256,
        "payload_tar_sha256": OLD_PAYLOAD_TAR_SHA256,
        "release_tree_sha256": OLD_RELEASE_TREE,
        "manifest_sha256": OLD_RELEASE_MANIFEST,
        "files": 1222,
        "bytes": 207228920,
        "changed_existing": 0,
    }
    for key, expected in old_expected.items():
        if state.get(key) != expected:
            raise ValueError(f"Old staged state mismatch: {key}")

    target_rows_before = release.file_rows(release.NEW_ROOT)
    target_dirs_before = release.directory_rows(release.NEW_ROOT)
    old_manifest = release.assert_current_manifest(release.NEW_ROOT, target_rows_before, target_dirs_before)
    if release.tree_sha256(target_rows_before) != OLD_RELEASE_TREE:
        raise ValueError("Old staged root tree mismatch")
    if release.sha256_file(release.NEW_ROOT / "RELEASE_MANIFEST.json") != OLD_RELEASE_MANIFEST:
        raise ValueError("Old staged release manifest mismatch")
    old_identity_path = release.NEW_ROOT / Path(*release.LEAF.parts) / "build-identity.json"
    if release.sha256_file(old_identity_path) != OLD_BUILD_IDENTITY_SHA256:
        raise ValueError("Old staged build identity mismatch")

    temporary = Path(tempfile.mkdtemp(prefix="r4d-music-v001-identity-repair-", dir="/tmp"))
    try:
        release.extract_payload(payload_tar, temporary)
        release.verify_leaf(temporary, payload_manifest["files"])
        new_identity_path = temporary / "build-identity.json"
        old_identity = json.loads(old_identity_path.read_text(encoding="utf-8"))
        new_identity = json.loads(new_identity_path.read_text(encoding="utf-8"))
        if old_identity.keys() != new_identity.keys() or len(old_identity["resources"]) != len(new_identity["resources"]):
            raise ValueError("Build identity structure changed beyond URL encoding")
        changed_urls = 0
        for old_row, new_row in zip(old_identity["resources"], new_identity["resources"], strict=True):
            if old_row["path"] != new_row["path"]:
                raise ValueError("Build identity resource order/path changed")
            old_without_url = {key: value for key, value in old_row.items() if key != "url"}
            new_without_url = {key: value for key, value in new_row.items() if key != "url"}
            if old_without_url != new_without_url or urllib.parse.unquote(new_row["url"]) != old_row["url"]:
                raise ValueError(f"Build identity changed beyond URL encoding: {old_row['path']}")
            if old_row["url"] != new_row["url"]:
                changed_urls += 1
        old_top = {key: value for key, value in old_identity.items() if key != "resources"}
        new_top = {key: value for key, value in new_identity.items() if key != "resources"}
        if old_top != new_top or changed_urls != 24:
            raise ValueError(f"Expected exactly 24 URL-encoding corrections, got {changed_urls}")

        old_leaf_rows = release.file_rows(old_identity_path.parent)
        new_leaf_rows = release.file_rows(temporary)
        old_map = {str(row["path"]): row for row in old_leaf_rows}
        new_map = {str(row["path"]): row for row in new_leaf_rows}
        for path, row in old_map.items():
            if path != "build-identity.json" and new_map.get(path) != row:
                raise ValueError(f"Runtime/credits byte changed during identity repair: {path}")

        evidence = release.BACKUP / "attempt-before-url-encoding"
        evidence.mkdir(mode=0o700)
        shutil.copy2(state_path, evidence / "STATE.json")
        shutil.copy2(release.NEW_ROOT / "RELEASE_MANIFEST.json", evidence / "RELEASE_MANIFEST.json")
        shutil.copy2(old_identity_path, evidence / "build-identity.json")
        shutil.copy2(release.BACKUP / "public-payload-manifest.json", evidence / "public-payload-manifest.json")
        shutil.copy2(release.BACKUP / "public-payload.tar", evidence / "public-payload.tar")

        identity_stat = old_identity_path.stat()
        release.write_atomic(
            old_identity_path,
            new_identity_path.read_bytes(),
            identity_stat.st_mode & 0o7777,
            identity_stat.st_uid,
            identity_stat.st_gid,
        )
        target_rows_after = release.file_rows(release.NEW_ROOT)
        target_map_before = {str(row["path"]): row for row in target_rows_before}
        target_map_after = {str(row["path"]): row for row in target_rows_after}
        identity_release_path = f"{release.LEAF}/build-identity.json"
        for path, row in target_map_before.items():
            if path != identity_release_path and target_map_after.get(path) != row:
                raise ValueError(f"Non-identity staged release byte changed: {path}")

        repaired_manifest = dict(old_manifest)
        repaired_package = dict(repaired_manifest["package"])
        repaired_package.update(
            {
                "public_payload_tree_sha256": release.PUBLIC_PAYLOAD_TREE,
                "build_identity_sha256": release.BUILD_IDENTITY_SHA256,
                "files": payload_manifest["files"],
            }
        )
        repaired_manifest["package"] = repaired_package
        repaired_manifest["published_files"] = target_rows_after
        repaired_manifest["published_dirs"] = release.directory_rows(release.NEW_ROOT)
        write_json_atomic(release.NEW_ROOT / "RELEASE_MANIFEST.json", repaired_manifest)
        new_manifest_sha = release.sha256_file(release.NEW_ROOT / "RELEASE_MANIFEST.json")
        new_release_tree = release.tree_sha256(target_rows_after)

        shutil.copy2(payload_tar, release.BACKUP / "public-payload.tar.next")
        shutil.copy2(payload_manifest_path, release.BACKUP / "public-payload-manifest.json.next")
        os.replace(release.BACKUP / "public-payload.tar.next", release.BACKUP / "public-payload.tar")
        os.replace(release.BACKUP / "public-payload-manifest.json.next", release.BACKUP / "public-payload-manifest.json")
        state.update(
            {
                "public_payload_tree_sha256": release.PUBLIC_PAYLOAD_TREE,
                "build_identity_sha256": release.BUILD_IDENTITY_SHA256,
                "payload_tar_sha256": release.PAYLOAD_TAR_SHA256,
                "manifest_sha256": new_manifest_sha,
                "release_tree_sha256": new_release_tree,
                "bytes": sum(int(row["bytes"]) for row in target_rows_after),
                "repaired_at": release.utc_now(),
                "repair": "24 build-identity resource URLs percent-encoded; candidate runtime/credits bytes unchanged",
            }
        )
        write_json_atomic(state_path, state)
        release.write_rollback(state)
        release.verify_leaf(old_identity_path.parent, payload_manifest["files"])
        if release.tree_sha256(release.file_rows(release.NEW_ROOT)) != new_release_tree:
            raise ValueError("Resealed staged release tree mismatch")
        print(json.dumps(state, ensure_ascii=False, sort_keys=True))
        return 0
    finally:
        if temporary.parent == Path("/tmp") and temporary.name.startswith("r4d-music-v001-identity-repair-"):
            shutil.rmtree(temporary)


if __name__ == "__main__":
    raise SystemExit(main())
