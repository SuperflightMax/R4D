#!/usr/bin/env python3
"""Build the immutable Android preload v006 payload from exact failed-v005 public bytes."""

from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import subprocess
import urllib.parse
from pathlib import Path, PurePosixPath


CANDIDATE = "014b175ad6be90e13676d351ecb5b6085067d959"
CANDIDATE_RUNTIME_SUBTREE = "e8a8566b2cf9696a9568099e4f868ee7787d394b"
QA_COMMIT = "48508e1aa4ae85d9bd6fd89aec37e0d3050d8a3d"
RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"
SOURCE_CANDIDATE = "09ddae6dd6a5a5a57dc4dd012a2042df194f8d97"
SOURCE_RUNTIME_SUBTREE = "819c3d91b60226bd3c53e7b02434514a3fa2979e"
SOURCE_PUBLIC_TREE = "a49a49c772e2a1bcc244760a6da375c766456ac6d038c2585da927541e6ff865"
SOURCE_TAR_SHA256 = "43bfca09966378175dede817989a12d3424e1729976bf6adb68dc6918eee5bd7"
SOURCE_MANIFEST_SHA256 = "387a72a33fae335a276037f89d4513241e697ceb94d4dc9b6127855577d3635c"
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v006/"
LISTEN_URL = PUBLIC_URL + "listen/"
PACKAGE_ID = "MUSIC-PERFORMANCE-01-ui-prewarm-v006"
EXPECTED_AUDIO_GIT_TREE = "646b7a9a8b9cbb05a78bc126d93652e7f2f3a6d5"


def load_helper(filename: str, name: str):
    path = Path(__file__).with_name(filename)
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load release helper: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


V3 = load_helper("prepare_public_payload_v003.py", "music_performance_v003_release")
H = V3.H


def compact(rows: list[dict[str, object]]) -> list[dict[str, object]]:
    return [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in rows]


def git_value(repo: Path, *args: str) -> str:
    return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()


def extract_runtime(repo: Path, commit: str, destination: Path, label: str) -> Path:
    archive = destination / f"{label}-runtime.tar"
    extracted = destination / f"{label}-runtime"
    extracted.mkdir()
    with archive.open("xb") as stream:
        subprocess.run(
            ["git", "archive", "--format=tar", commit, "--", RUNTIME_PREFIX],
            cwd=repo,
            stdout=stream,
            check=True,
        )
    H.extract_archive(archive, extracted)
    return extracted / RUNTIME_PREFIX


def copy_selected(source: Path, destination: Path, selected: set[PurePosixPath]) -> None:
    for relative in sorted(selected, key=str):
        target = destination / Path(*relative.parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source / Path(*relative.parts), target)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--v005-build", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    repo = args.repo.resolve(strict=True)
    source = args.v005_build.resolve(strict=True)
    out = args.out.resolve()
    if out.exists():
        raise FileExistsError(f"Refusing existing output directory: {out}")

    source_public = source / "public"
    source_manifest_path = source / "public-payload-manifest.json"
    source_tar = source / "public-payload.tar"
    if H.sha256_file(source_manifest_path) != SOURCE_MANIFEST_SHA256:
        raise ValueError("v005 source manifest identity mismatch")
    if H.sha256_file(source_tar) != SOURCE_TAR_SHA256:
        raise ValueError("v004 deterministic tar identity mismatch")
    source_manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    source_rows = H.file_rows(source_public)
    if H.tree_sha256(source_rows) != SOURCE_PUBLIC_TREE or compact(source_rows) != compact(source_manifest["files"]):
        raise ValueError("v005 source public tree identity mismatch")
    if source_manifest.get("runtime_candidate_commit") != SOURCE_CANDIDATE:
        raise ValueError("v005 source runtime candidate mismatch")

    if git_value(repo, "rev-parse", f"{CANDIDATE}:{RUNTIME_PREFIX}") != CANDIDATE_RUNTIME_SUBTREE:
        raise ValueError("Candidate runtime Git subtree mismatch")
    if git_value(repo, "rev-parse", f"{SOURCE_CANDIDATE}:{RUNTIME_PREFIX}") != SOURCE_RUNTIME_SUBTREE:
        raise ValueError("Source runtime Git subtree mismatch")
    if git_value(repo, "rev-parse", f"{CANDIDATE}:{RUNTIME_PREFIX}/assets/audio") != EXPECTED_AUDIO_GIT_TREE:
        raise ValueError("Current-music audio tree changed")
    subprocess.run(["git", "merge-base", "--is-ancestor", CANDIDATE, "HEAD"], cwd=repo, check=True)
    subprocess.run(["git", "merge-base", "--is-ancestor", CANDIDATE, "origin/codex/r4d-music-performance-01"], cwd=repo, check=True)
    subprocess.run(["git", "diff", "--quiet", CANDIDATE, "--", RUNTIME_PREFIX], cwd=repo, check=True)
    runtime_status = subprocess.check_output(
        ["git", "status", "--porcelain", "--untracked-files=all", "--", RUNTIME_PREFIX],
        cwd=repo,
        text=True,
    )
    if runtime_status:
        raise ValueError(f"Candidate runtime checkout is not clean:\n{runtime_status}")

    out.mkdir(parents=True)
    work = out / "work"
    work.mkdir()
    old_runtime = extract_runtime(repo, SOURCE_CANDIDATE, work, "source")
    new_runtime = extract_runtime(repo, CANDIDATE, work, "candidate")
    old_selected = H.collect_reachable(old_runtime)
    new_selected = H.collect_reachable(new_runtime)
    checkout_runtime = repo / RUNTIME_PREFIX
    checkout_selected = H.collect_reachable(checkout_runtime)
    if checkout_selected != new_selected:
        raise ValueError("Candidate checkout/archive reachability mismatch")
    for relative in old_selected:
        source_path = source_public / Path(*relative.parts)
        if not source_path.is_file():
            raise ValueError(f"v005 public runtime path is absent: {relative}")

    public = out / "public"
    shutil.copytree(source_public, public, copy_function=shutil.copy2)
    for relative in old_selected:
        (public / Path(*relative.parts)).unlink()
    copy_selected(checkout_runtime, public, new_selected)

    rights_path = public / "listen/rights.json"
    rights = json.loads(rights_path.read_text(encoding="utf-8"))
    rights["musical_acceptance"] = "Current selected by Max; A/B retained as historical comparison only"
    H.write_json(rights_path, rights)
    listener_manifest_path = public / "listen/package-manifest.json"
    listener_manifest = json.loads(listener_manifest_path.read_text(encoding="utf-8"))
    listener_manifest["musical_selection"] = "CURRENT_SELECTED_BY_MAX"
    listener_manifest["historical_comparison_only"] = True
    H.write_json(listener_manifest_path, listener_manifest)

    identity_path = public / "build-identity.json"
    identity = json.loads(identity_path.read_text(encoding="utf-8"))
    identity_path.unlink()
    checkout_tree = H.tree_sha256(H.file_rows(checkout_runtime))
    archive_tree = H.tree_sha256(H.file_rows(new_runtime))
    pre_identity_rows = [V3.with_mime(row) for row in H.file_rows(public)]
    identity.update({
        "package_id": PACKAGE_ID,
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": CANDIDATE_RUNTIME_SUBTREE,
        "runtime_checkout_tree_sha256": checkout_tree,
        "runtime_git_archive_tree_sha256": archive_tree,
        "independent_qa_commit": QA_COMMIT,
        "independent_qa_verdict": "ANDROID_PRELOAD_CANDIDATE_PASS_WITH_LIMITATIONS",
        "ui_implementation_verdict": "UI_IMPLEMENTATION_PASS",
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "game_sound": "current selected by Max; unchanged v002 control",
        "musical_selection": "CURRENT_SELECTED_BY_MAX",
        "historical_comparison_only": True,
        "a_b_integrated_into_game": False,
        "source_v005_public_tree_sha256": SOURCE_PUBLIC_TREE,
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
        relative = PurePosixPath(path.relative_to(public).as_posix())
        if relative.suffix.lower() in V3.FORBIDDEN_SUFFIXES or any(part.lower() in V3.FORBIDDEN_PARTS for part in relative.parts):
            forbidden_paths.append(str(relative))
        if relative.suffix.lower() != ".mp3" and any(pattern.lower() in path.read_bytes().lower() for pattern in private_patterns):
            private_hits.append(str(relative))
    if private_hits or forbidden_paths:
        raise ValueError(f"Invalid public payload: private={private_hits}, forbidden={forbidden_paths}")

    new_runtime_paths = {PurePosixPath(str(row["path"])) for row in H.file_rows(new_runtime)}
    manifest = dict(source_manifest)
    manifest.update({
        "package_id": PACKAGE_ID,
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": CANDIDATE_RUNTIME_SUBTREE,
        "runtime_checkout_tree_sha256": checkout_tree,
        "runtime_git_archive_tree_sha256": archive_tree,
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "public_file_count": len(public_rows),
        "public_total_bytes": sum(int(row["bytes"]) for row in public_rows),
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": H.sha256_file(identity_path),
        "allowlist_policy": "exact candidate runtime reachability plus byte-preserved failed-v005 historical listener; generated identity only",
        "excluded_runtime_paths": sorted(str(path) for path in new_runtime_paths - new_selected),
        "source_v005_public_tree_sha256": SOURCE_PUBLIC_TREE,
        "musical_selection": "CURRENT_SELECTED_BY_MAX",
        "a_b_integrated_into_game": False,
        "files": public_rows,
    })
    H.write_json(out / "public-payload-manifest.json", manifest)
    H.create_deterministic_tar(public, out / "public-payload.tar")
    shutil.rmtree(work)
    print(json.dumps({
        "status": "V006_COMPOSITE_READY_FOR_LOCAL_QA",
        "output": str(out),
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": CANDIDATE_RUNTIME_SUBTREE,
        "public_file_count": len(public_rows),
        "public_total_bytes": manifest["public_total_bytes"],
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": manifest["build_identity_sha256"],
        "payload_tar_sha256": H.sha256_file(out / "public-payload.tar"),
    }, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
