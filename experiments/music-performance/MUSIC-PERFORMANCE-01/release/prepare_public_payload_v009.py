#!/usr/bin/env python3
"""Build a deterministic public v009 candidate from v008 and exact Astra derivatives."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import shutil
import subprocess
import urllib.parse
from pathlib import Path, PurePosixPath


RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"
SOURCE_CANDIDATE = "ac9f079a3feabc39a09d5b5bdb02b54d55a32aab"
SOURCE_RUNTIME_SUBTREE = "6aab085a3ac31b04beeb60297d5c8d07e8af232f"
SOURCE_PUBLIC_TREE = "b3481df87a399feada65b583c4ba97006943b6c969a3549a6f4ca1b3f189070f"
SOURCE_TAR_SHA256 = "9fb0ca90cd45d4a8fd315bcaffa11ea94ab012f743a7aa513e497200bfda16d5"
SOURCE_MANIFEST_SHA256 = "d85263b6ab468aa666e19346ed9af40533d212009f787f19572acf1336d59a23"
BASE_PRODUCT_CANDIDATE = "2095f8fbbab9189228c7ec774fa4946abf0a027f"
COLLECTION_ID = "r4d-music-astra-v009-audio-01"
AUDIO_HANDOFF_COMMIT = "73d7a322b0453e677caae08586ccd33995e912b0"
AUDIO_NOTICES_SHA256 = "914a6f6c882ad0373c02a45bcab21d682254d08ada18ceb6dd780b67f7314c3e"
PUBLIC_RIGHTS_CONFIRMATION = "Sentinel_1eca83e9bd7c8191a633985dab7412d1"
PUBLIC_GO = "Sentinel_ae4c1dfbe8e0819195b0c6fc030e28e0"
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v009/"
LISTEN_URL = PUBLIC_URL + "listen/"
PACKAGE_ID = "MUSIC-PERFORMANCE-01-astra-public-nine-v009"
REVIEW_ROOT = Path(r"K:\Agents\R4D\Music-Performance-01\Review\v009")
TEXT_SUFFIXES = {".json", ".html", ".js", ".css", ".md", ".txt"}
PUBLIC_TEXT_LEAKAGE = {
    "loopback": re.compile(r"\blocalhost\b|\b127\.0\.0\.1\b", re.I),
    "file_url": re.compile(r"\bfile://", re.I),
    "windows_path": re.compile(r"(?<![A-Za-z])[A-Za-z]:[\\/]"),
    "server_path": re.compile(r"(?<![A-Za-z0-9_])/srv/", re.I),
    "private_route": re.compile(
        r"__private-astra__|privateAstraOverlay|PRIVATE LOCAL CANDIDATE|private local candidate|"
        r"private local overlay|private risk slice",
        re.I,
    ),
    "stale_candidate": re.compile(
        r"rolled_back_v003_root|independent_qa_commit|independent_qa_verdict|"
        r"ANDROID_NOSTORE_CANDIDATE|unchanged v002 control",
        re.I,
    ),
}


def load_helper(filename: str, name: str):
    path = Path(__file__).with_name(filename)
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load release helper: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


V3 = load_helper("prepare_public_payload_v003.py", "music_performance_v009_v003")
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


def assert_under(path: Path, parent: Path, label: str) -> None:
    try:
        path.relative_to(parent)
    except ValueError as error:
        raise ValueError(f"{label} must stay under {parent}: {path}") from error


def assert_public_text_inventory(root: Path) -> None:
    hits: list[str] = []
    for file in sorted(item for item in root.rglob("*") if item.is_file() and item.suffix.lower() in TEXT_SUFFIXES):
        relative = file.relative_to(root).as_posix()
        text = file.read_text(encoding="utf-8", errors="replace")
        for line_number, line in enumerate(text.splitlines(), start=1):
            for kind, pattern in PUBLIC_TEXT_LEAKAGE.items():
                if pattern.search(line):
                    hits.append(f"{relative}:{line_number}:{kind}")
    if hits:
        raise ValueError(f"Public text leakage: {hits}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--v008-build", required=True, type=Path)
    parser.add_argument("--audio-derivative", required=True, type=Path)
    parser.add_argument("--audio-allowlist-sha256", required=True)
    parser.add_argument("--audio-catalog-sha256", required=True)
    parser.add_argument("--audio-validation-sha256", required=True)
    parser.add_argument("--audio-notices-sha256", required=True)
    parser.add_argument("--candidate-commit", required=True)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    repo = args.repo.resolve(strict=True)
    source = args.v008_build.resolve(strict=True)
    audio = args.audio_derivative.resolve(strict=True)
    review_root = REVIEW_ROOT.resolve(strict=True)
    out = args.out.resolve()
    assert_under(audio, review_root, "Audio derivative")
    assert_under(out, review_root, "v009 output")
    if out.exists():
        raise FileExistsError(f"Refusing existing output directory: {out}")

    candidate = git_value(repo, "rev-parse", args.candidate_commit)
    if candidate != args.candidate_commit.lower():
        raise ValueError("Candidate commit must be an exact full Git SHA")
    subprocess.run(["git", "merge-base", "--is-ancestor", BASE_PRODUCT_CANDIDATE, candidate], cwd=repo, check=True)
    subprocess.run(["git", "merge-base", "--is-ancestor", AUDIO_HANDOFF_COMMIT, candidate], cwd=repo, check=True)
    subprocess.run(["git", "merge-base", "--is-ancestor", candidate, "HEAD"], cwd=repo, check=True)
    subprocess.run(["git", "merge-base", "--is-ancestor", candidate, "origin/codex/r4d-music-performance-01"], cwd=repo, check=True)
    candidate_runtime_subtree = git_value(repo, "rev-parse", f"{candidate}:{RUNTIME_PREFIX}")
    candidate_tree = git_value(repo, "rev-parse", f"{candidate}^{{tree}}")
    if args.audio_notices_sha256 != AUDIO_NOTICES_SHA256:
        raise ValueError("public Audio NOTICES identity mismatch")
    if git_value(repo, "rev-parse", f"{SOURCE_CANDIDATE}:{RUNTIME_PREFIX}") != SOURCE_RUNTIME_SUBTREE:
        raise ValueError("v008 source runtime Git subtree mismatch")
    subprocess.run(["git", "diff", "--quiet", candidate, "--", RUNTIME_PREFIX], cwd=repo, check=True)
    runtime_status = subprocess.check_output(
        ["git", "status", "--porcelain", "--untracked-files=all", "--", RUNTIME_PREFIX],
        cwd=repo,
        text=True,
    )
    if runtime_status:
        raise ValueError(f"Candidate runtime checkout is not clean:\n{runtime_status}")

    source_public = source / "public"
    source_manifest_path = source / "public-payload-manifest.json"
    source_tar = source / "public-payload.tar"
    if H.sha256_file(source_manifest_path) != SOURCE_MANIFEST_SHA256:
        raise ValueError("v008 source manifest identity mismatch")
    if H.sha256_file(source_tar) != SOURCE_TAR_SHA256:
        raise ValueError("v008 deterministic tar identity mismatch")
    source_manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    source_rows = H.file_rows(source_public)
    if H.tree_sha256(source_rows) != SOURCE_PUBLIC_TREE or compact(source_rows) != compact(source_manifest["files"]):
        raise ValueError("v008 source public tree identity mismatch")
    if source_manifest.get("runtime_candidate_commit") != SOURCE_CANDIDATE:
        raise ValueError("v008 source runtime candidate mismatch")

    out.mkdir(parents=True)
    work = out / "work"
    work.mkdir()
    old_runtime = extract_runtime(repo, SOURCE_CANDIDATE, work, "source")
    new_runtime = extract_runtime(repo, candidate, work, "candidate")
    old_selected = H.collect_reachable(old_runtime)
    new_selected = H.collect_reachable(new_runtime)
    if H.collect_reachable(repo / RUNTIME_PREFIX) != new_selected:
        raise ValueError("Candidate checkout/archive reachability mismatch")
    for relative in old_selected:
        if not (source_public / Path(*relative.parts)).is_file():
            raise ValueError(f"v008 public runtime path is absent: {relative}")

    public = out / "public"
    shutil.copytree(source_public, public, copy_function=shutil.copy2)
    for relative in old_selected:
        (public / Path(*relative.parts)).unlink()
    copy_selected(new_runtime, public, new_selected)

    stage_command = [
        "node",
        str(new_runtime / "scripts/stage-public-astra.mjs"),
        "--source", str(audio),
        "--public-root", str(public),
        "--allowlist-sha256", args.audio_allowlist_sha256,
        "--catalog-sha256", args.audio_catalog_sha256,
        "--validation-sha256", args.audio_validation_sha256,
        "--notices-sha256", args.audio_notices_sha256,
    ]
    stage_result = subprocess.run(stage_command, cwd=repo, text=True, capture_output=True)
    if stage_result.returncode != 0:
        raise RuntimeError(f"Public Astra staging failed:\n{stage_result.stderr}")
    stage_summary = json.loads(stage_result.stdout)
    if stage_summary.get("collectionId") != COLLECTION_ID or stage_summary.get("runtimeManifestCount") != 6:
        raise ValueError("Public Astra staging summary is incomplete")
    if stage_summary.get("noticesSha256") != args.audio_notices_sha256:
        raise ValueError("Public Astra staging summary omitted the exact NOTICES identity")

    identity_path = public / "build-identity.json"
    identity_path.unlink()
    checkout_tree = H.tree_sha256(H.file_rows(repo / RUNTIME_PREFIX))
    archive_tree = H.tree_sha256(H.file_rows(new_runtime))
    checkout_matches_archive = checkout_tree == archive_tree
    pre_identity_rows = [V3.with_mime(row) for row in H.file_rows(public)]
    content_without_identity_tar = work / "public-content-without-build-identity.tar"
    H.create_deterministic_tar(public, content_without_identity_tar)
    identity = {
        "schema": "r4d.music-performance.public-build-identity.v009",
        "package_id": PACKAGE_ID,
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "default_package_id": stage_summary["defaultPackageId"],
        "public_package_count": 9,
        "product": {
            "commit": candidate,
            "git_tree": candidate_tree,
            "runtime_git_subtree": candidate_runtime_subtree,
            "runtime_git_archive_tree_sha256": archive_tree,
            "runtime_checkout_tree_sha256": checkout_tree,
            "runtime_checkout_matches_archive": checkout_matches_archive,
        },
        "audio": {
            "handoff_commit": AUDIO_HANDOFF_COMMIT,
            "collection_id": COLLECTION_ID,
            "allowlist_sha256": args.audio_allowlist_sha256,
            "catalog_sha256": args.audio_catalog_sha256,
            "validation_sha256": args.audio_validation_sha256,
            "notices_sha256": args.audio_notices_sha256,
            "file_count": stage_summary["sourceAudioFileCount"],
            "runtime_manifest_count": stage_summary["runtimeManifestCount"],
            "bytes_reencoded": False,
        },
        "source_v008": {
            "runtime_commit": SOURCE_CANDIDATE,
            "runtime_subtree": SOURCE_RUNTIME_SUBTREE,
            "public_tree_sha256": SOURCE_PUBLIC_TREE,
            "payload_manifest_sha256": SOURCE_MANIFEST_SHA256,
            "payload_tar_sha256": SOURCE_TAR_SHA256,
        },
        "content_without_build_identity": {
            "self_referential": False,
            "file_count": len(pre_identity_rows),
            "total_bytes": sum(int(row["bytes"]) for row in pre_identity_rows),
            "tree_sha256": H.tree_sha256(pre_identity_rows),
            "deterministic_tar_sha256": H.sha256_file(content_without_identity_tar),
        },
        "declared_public_runtime_transforms": stage_summary["publicRuntimeTransforms"],
        "release_boundary": {
            "delivery": "public candidate",
            "public_go": PUBLIC_GO,
            "public_rights_confirmation": PUBLIC_RIGHTS_CONFIRMATION,
            "independent_qa": "pending for this exact candidate",
            "listening_acceptance": "not claimed",
            "physical_phone_and_headphones": "not tested",
            "publication": "not performed",
        },
        "resources_without_build_identity": [
            dict(row, url=urllib.parse.quote(str(row["path"]), safe="/")) for row in pre_identity_rows
        ],
    }
    H.write_json(identity_path, identity)
    assert_public_text_inventory(public)

    public_rows = [V3.with_mime(row) for row in H.file_rows(public)]
    forbidden_paths: list[str] = []
    for file in sorted(item for item in public.rglob("*") if item.is_file()):
        relative = PurePosixPath(file.relative_to(public).as_posix())
        if relative.suffix.lower() in V3.FORBIDDEN_SUFFIXES or any(part.lower() in V3.FORBIDDEN_PARTS for part in relative.parts):
            forbidden_paths.append(str(relative))
    if forbidden_paths:
        raise ValueError(f"Invalid public payload paths: {forbidden_paths}")
    if b'r4d-astra-public-catalog' not in (public / "index.html").read_bytes():
        raise ValueError("Public Astra catalog marker is absent from staged index")

    public_tree = H.tree_sha256(public_rows)
    new_runtime_paths = {PurePosixPath(str(row["path"])) for row in H.file_rows(new_runtime)}
    manifest = {
        "schema": "r4d.music-performance.public-payload-manifest.v009",
        "package_id": PACKAGE_ID,
        "runtime_candidate_commit": candidate,
        "runtime_candidate_tree": candidate_tree,
        "runtime_git_subtree": candidate_runtime_subtree,
        "runtime_checkout_tree_sha256": checkout_tree,
        "runtime_git_archive_tree_sha256": archive_tree,
        "runtime_checkout_matches_archive": checkout_matches_archive,
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "public_file_count": len(public_rows),
        "public_total_bytes": sum(int(row["bytes"]) for row in public_rows),
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": H.sha256_file(identity_path),
        "allowlist_policy": "exact v009 runtime reachability plus exact public Audio derivative allowlist and byte-preserved v008 listener",
        "excluded_runtime_paths": sorted(str(path) for path in new_runtime_paths - new_selected),
        "declared_public_runtime_transforms": stage_summary["publicRuntimeTransforms"],
        "source_v008_manifest_sha256": SOURCE_MANIFEST_SHA256,
        "source_v008_tar_sha256": SOURCE_TAR_SHA256,
        "source_v008_public_tree_sha256": SOURCE_PUBLIC_TREE,
        "default_package_id": stage_summary["defaultPackageId"],
        "public_package_count": 9,
        "astra_audio_collection_id": COLLECTION_ID,
        "astra_audio_allowlist_sha256": args.audio_allowlist_sha256,
        "astra_audio_catalog_sha256": args.audio_catalog_sha256,
        "astra_audio_validation_sha256": args.audio_validation_sha256,
        "astra_audio_notices_sha256": args.audio_notices_sha256,
        "astra_audio_handoff_commit": AUDIO_HANDOFF_COMMIT,
        "astra_audio_file_count": stage_summary["sourceAudioFileCount"],
        "astra_runtime_manifest_count": stage_summary["runtimeManifestCount"],
        "public_rights_confirmation": PUBLIC_RIGHTS_CONFIRMATION,
        "public_go": PUBLIC_GO,
        "independent_qa": "pending for this exact candidate",
        "listening_acceptance": "not claimed",
        "physical_phone_and_headphones": "not tested",
        "publication": "not performed",
        "files": public_rows,
    }
    payload_tar = out / "public-payload.tar"
    H.create_deterministic_tar(public, payload_tar)
    manifest["public_payload_tar_sha256"] = H.sha256_file(payload_tar)
    H.write_json(out / "public-payload-manifest.json", manifest)
    shutil.rmtree(work)
    print(json.dumps({
        "status": "V009_COMPOSITE_READY_FOR_LOCAL_QA",
        "output": str(out),
        "runtime_candidate_commit": candidate,
        "runtime_git_subtree": candidate_runtime_subtree,
        "public_file_count": len(public_rows),
        "public_total_bytes": manifest["public_total_bytes"],
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": manifest["build_identity_sha256"],
        "payload_manifest_sha256": H.sha256_file(out / "public-payload-manifest.json"),
        "payload_tar_sha256": H.sha256_file(out / "public-payload.tar"),
        "astra_audio": stage_summary,
    }, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
