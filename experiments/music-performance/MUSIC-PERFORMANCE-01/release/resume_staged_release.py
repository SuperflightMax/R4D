#!/usr/bin/env python3
"""Resume the already verified MUSIC-PERFORMANCE-01 v001 stage after a guarded rollback."""

from __future__ import annotations

import argparse
import fcntl
import json
import os
from pathlib import Path

import publish_server as release


def rows_by_path(rows: list[dict[str, object]]) -> dict[str, dict[str, object]]:
    return {str(row["path"]): row for row in rows}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    if os.geteuid() != 0:
        raise PermissionError("Run through sudo")

    lock_stream = release.LOCK_PATH.open("a+")
    fcntl.flock(lock_stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    if not release.NEW_ROOT.is_dir() or not release.BACKUP.is_dir():
        raise FileNotFoundError("The exact staged v001 root/backup is incomplete")
    if (release.BACKUP / "PUBLISHED.json").exists():
        raise FileExistsError("v001 already has a publication receipt; refusing a second switch")

    state = json.loads((release.BACKUP / "STATE.json").read_text(encoding="utf-8"))
    required_state = {
        "status": "STAGED",
        "go": "Sentinel_43ab88bfe0088191a83dce4cf022eecb",
        "candidate_commit": release.CANDIDATE,
        "candidate_runtime_tree_sha256": release.CANDIDATE_RUNTIME_TREE,
        "public_payload_tree_sha256": release.PUBLIC_PAYLOAD_TREE,
        "build_identity_sha256": release.BUILD_IDENTITY_SHA256,
        "payload_tar_sha256": release.PAYLOAD_TAR_SHA256,
        "previous_root": str(release.OLD_ROOT),
        "root": str(release.NEW_ROOT),
        "url": release.PUBLIC_URL,
        "previous_snippet_sha256": release.EXPECTED_OLD_SNIPPET_SHA256,
    }
    for key, expected in required_state.items():
        if state.get(key) != expected:
            raise ValueError(f"Staged state mismatch: {key}")

    before = release.LIVE_SNIPPET.read_bytes()
    before_stat = release.LIVE_SNIPPET.stat()
    if release.sha256_bytes(before) != state["previous_snippet_sha256"] or release.read_live_root(before) != str(release.OLD_ROOT):
        raise ValueError("Live Review route is not the exact rolled-back base")
    after = (release.BACKUP / "candidate.locations.conf").read_bytes()
    if release.sha256_bytes(after) != state["published_snippet_sha256"] or release.candidate_snippet(before) != after:
        raise ValueError("Staged root-only Review snippet is not exact")

    payload_tar = release.BACKUP / "public-payload.tar"
    payload_manifest_path = release.BACKUP / "public-payload-manifest.json"
    payload_manifest = json.loads(payload_manifest_path.read_text(encoding="utf-8"))
    release.verify_payload_manifest(payload_manifest, payload_tar)
    release.verify_leaf(release.NEW_ROOT / Path(*release.LEAF.parts), payload_manifest["files"])

    old_rows = release.file_rows(release.OLD_ROOT)
    old_dirs = release.directory_rows(release.OLD_ROOT)
    release.assert_current_manifest(release.OLD_ROOT, old_rows, old_dirs)
    if release.tree_sha256(old_rows) != state["baseline_tree_sha256"]:
        raise ValueError("Previous immutable Review root changed after rollback")

    target_rows = release.file_rows(release.NEW_ROOT)
    target_dirs = release.directory_rows(release.NEW_ROOT)
    target_manifest = release.assert_current_manifest(release.NEW_ROOT, target_rows, target_dirs)
    if release.tree_sha256(target_rows) != state["release_tree_sha256"]:
        raise ValueError("Staged immutable Review root tree changed after rollback")
    if release.sha256_file(release.NEW_ROOT / "RELEASE_MANIFEST.json") != state["manifest_sha256"]:
        raise ValueError("Staged immutable release manifest changed after rollback")
    if len(target_rows) != state["files"] or sum(int(row["bytes"]) for row in target_rows) != state["bytes"]:
        raise ValueError("Staged immutable root count/bytes mismatch")
    old_map = rows_by_path(old_rows)
    target_map = rows_by_path(target_rows)
    if any(target_map.get(path) != row for path, row in old_map.items()):
        raise ValueError("An inherited Review file changed in the staged root")
    if target_manifest.get("changed_existing") != [] or target_manifest.get("protected") != state["protected"]:
        raise ValueError("Staged manifest scope/protected record mismatch")
    if release.protected_hashes() != state["protected"]:
        raise ValueError("Protected component changed after rollback")

    release.command("nginx", "-t")
    release.command("systemctl", "is-active", "--quiet", "nginx")
    switched = False
    docs_changed = False
    try:
        if release.sha256_file(release.LIVE_SNIPPET) != state["previous_snippet_sha256"]:
            raise ValueError("Live Review snippet changed immediately before resumed switch")
        release.write_atomic(
            release.LIVE_SNIPPET,
            after,
            before_stat.st_mode & 0o7777,
            before_stat.st_uid,
            before_stat.st_gid,
        )
        switched = True
        release.command("nginx", "-t")
        release.command("systemctl", "reload", "nginx")
        release.command("systemctl", "is-active", "--quiet", "nginx")
        if release.sha256_file(release.LIVE_SNIPPET) != state["published_snippet_sha256"]:
            raise ValueError("Resumed live Review snippet hash mismatch")
        public_check = release.verify_public_delivery()
        published = dict(state)
        published.update(
            {
                "status": "PUBLISHED_EARLY_DEMO_PUBLIC_QA_PENDING",
                "switched_at": release.utc_now(),
                "resumed_from_guarded_rollback": True,
                "public_check": public_check,
            }
        )
        docs_changed = True
        published["ops_docs_sha256"] = release.append_ops_docs(published)
        if release.protected_hashes() != state["protected"]:
            raise ValueError("Protected component changed after resumed publication")
        release.write_json(release.BACKUP / "PUBLISHED.json", published, exclusive=True)
        print(json.dumps(published, ensure_ascii=False, sort_keys=True))
        return 0
    except Exception:
        if docs_changed:
            release.write_atomic(
                release.SERVICE_DOC,
                (release.BACKUP / "superflight-studio.md.before-music-performance-v001").read_bytes(),
                release.SERVICE_DOC.stat().st_mode & 0o7777,
                release.SERVICE_DOC.stat().st_uid,
                release.SERVICE_DOC.stat().st_gid,
            )
            release.write_atomic(
                release.CHANGELOG,
                (release.BACKUP / "CHANGELOG.md.before-music-performance-v001").read_bytes(),
                release.CHANGELOG.stat().st_mode & 0o7777,
                release.CHANGELOG.stat().st_uid,
                release.CHANGELOG.stat().st_gid,
            )
        if switched:
            release.rollback_snippet(before, before_stat)
        raise


if __name__ == "__main__":
    raise SystemExit(main())
