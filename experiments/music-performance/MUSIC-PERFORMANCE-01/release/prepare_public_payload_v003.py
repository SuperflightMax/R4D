#!/usr/bin/env python3
"""Build the immutable MUSIC-PERFORMANCE-01 rev3 composite Review payload."""

from __future__ import annotations

import argparse
import importlib.util
import json
import posixpath
import shutil
import subprocess
import urllib.parse
from pathlib import Path, PurePosixPath


CANDIDATE = "44e98524a6e1fb685378338b520bcc2792df0fa3"
CANDIDATE_RUNTIME_SUBTREE = "9c6e6d64709c0c0d7530361f67f855a0c47b81a4"
EXPECTED_RUNTIME_TREE = "4a16f68e7ab79d83464a00defa16a7884871e84b57f13096acae2d515d280e0a"
EXPECTED_GIT_ARCHIVE_RUNTIME_TREE = "b6632ac5184dbb4f00f847e71dbb91566b7faba93db20af858dfed9c655f010f"
RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v003/"
LISTEN_URL = PUBLIC_URL + "listen/"
PACKAGE_ID = "MUSIC-PERFORMANCE-01-rev3-composite-v003"
CARD_COMMIT = "65f313726394d621d62d92b0ef4d05d478757695"
AUDIO_COMMIT = "a77090630eabaac52ff322906911543e8b0ed8f1"
AUDIO_PACKAGE_ID = "r4d-music-mountain-king-rev3-comparison-01"
AUDIO_PACKAGE_MANIFEST_SHA256 = "fb380daa452c00fefeb2f0512baf31654bf8efa0e98c267920f56c3ef4fcdb78"
UI_IMPLEMENTATION_COMMIT = "42c2d63a004db105ff5bd1acb6768b4815954f94"

COMPARISON_FILES = (
    "comparison/app.js",
    "comparison/b-prepared-accompaniment.mp3",
    "comparison/granular-worklet.js",
    "comparison/index.html",
    "comparison/styles.css",
)
LISTENER_DATA_FILES = (
    "data/candidate-a-accompaniment.json",
    "data/candidate-responsive-solo.json",
    "data/instrument-map.json",
)
MIME_BY_SUFFIX = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".mp3": "audio/mpeg",
    ".png": "image/png",
}
FORBIDDEN_PARTS = {"qa", "test", "tests", "source", "sources", "render", "renders", "validation", "output", "node_modules"}
FORBIDDEN_SUFFIXES = {".wav", ".ogg", ".md", ".py", ".mjs", ".map"}


def load_v002_helpers():
    path = Path(__file__).with_name("prepare_public_payload_v002.py")
    spec = importlib.util.spec_from_file_location("music_performance_v002_release_helpers", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load release helpers: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


H = load_v002_helpers()


def normalize_runtime_reference(base: PurePosixPath, reference: str) -> PurePosixPath:
    """Resolve a relative runtime URL while discarding its cache-busting query."""
    parsed = urllib.parse.urlsplit(reference)
    if parsed.scheme or parsed.netloc or parsed.fragment:
        raise ValueError(f"Only same-tree relative runtime references are allowed: {reference}")
    normalized = PurePosixPath(posixpath.normpath(str(base / parsed.path)))
    if normalized.is_absolute() or ".." in normalized.parts or not normalized.parts:
        raise ValueError(f"Unsafe runtime reference: {reference}")
    return normalized


# The rev3 runtime uses relative ES-module cache-busting queries. The v002
# reachability walker remains otherwise authoritative and unchanged.
H.normalize_relative = normalize_runtime_reference


def write_text(path: Path, value: str) -> None:
    path.write_text(value, encoding="utf-8", newline="\n")


def with_mime(row: dict[str, object]) -> dict[str, object]:
    suffix = PurePosixPath(str(row["path"])).suffix.lower()
    try:
        mime = MIME_BY_SUFFIX[suffix]
    except KeyError as exc:
        raise ValueError(f"No public MIME contract for {row['path']}") from exc
    return dict(row, mime=mime)


def verify_source_row(audio_root: Path, row: dict[str, object]) -> None:
    relative = PurePosixPath(str(row["path"]))
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError(f"Unsafe audio artifact path: {relative}")
    path = audio_root / Path(*relative.parts)
    if not path.is_file():
        raise FileNotFoundError(f"Audio artifact is absent: {relative}")
    if path.stat().st_size != int(row["bytes"]) or H.sha256_file(path) != row["sha256"]:
        raise ValueError(f"Audio artifact identity mismatch: {relative}")


def listener_source_paths(audio_root: Path, artifacts: dict[str, dict[str, object]]) -> tuple[list[str], list[str]]:
    reference_mp3 = sorted(
        path for path in artifacts if path.startswith("audio/") and path.endswith(".mp3")
    )
    if len(reference_mp3) != 9:
        raise ValueError(f"Expected exactly nine current/A/B reference MP3 files, got {len(reference_mp3)}")

    instruments = json.loads((audio_root / "data/instrument-map.json").read_text(encoding="utf-8"))
    accompaniment = json.loads((audio_root / "data/candidate-a-accompaniment.json").read_text(encoding="utf-8"))
    roles = {"soloShort", "soloHold"}
    roles.update(config["role"] for config in accompaniment["playback"].values())
    asset_paths: set[str] = set()
    for role in roles:
        zones = instruments["roles"].get(role)
        if not isinstance(zones, list) or not zones:
            raise ValueError(f"Listener role has no instrument zones: {role}")
        for zone in zones:
            relative = "assets/current-v002/" + str(zone["assetPath"]).removeprefix("assets/")
            if not relative.endswith(".mp3"):
                raise ValueError(f"Listener reached a non-MP3 sample: {relative}")
            asset_paths.add(relative)

    selected = sorted(set(COMPARISON_FILES) | set(LISTENER_DATA_FILES) | set(reference_mp3) | asset_paths)
    for path in selected:
        if path not in artifacts:
            raise ValueError(f"Selected listener artifact is absent from exact source manifest: {path}")
        verify_source_row(audio_root, artifacts[path])
    if len(asset_paths) != 36:
        raise ValueError(f"Expected 36 reachable listener sample assets, got {len(asset_paths)}")
    return selected, reference_mp3


def wrapper_html() -> str:
    return """<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <link rel="icon" href="data:,">
  <title>Dream Piano · current / A / B</title>
  <style>
    *{box-sizing:border-box}html,body{height:100%;margin:0;background:#07101f;color:#f8f1db;font-family:system-ui,sans-serif}body{display:grid;grid-template-rows:auto 1fr;min-width:0}.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:max(8px,env(safe-area-inset-top)) 10px 8px;background:#101b31;border-bottom:1px solid #445a7b}.bar a{min-height:44px;display:inline-flex;align-items:center;border:1px solid #d8ad58;border-radius:9px;padding:8px 11px;color:#fff0bd;background:#4c3619;font-weight:800;text-decoration:none}.bar span{font-size:12px;color:#b9c8dc;text-align:right}.frame{width:100%;height:100%;border:0;background:#07101f}
  </style>
</head>
<body>
  <nav class="bar" aria-label="Навигация сравнения">
    <a href="../">← Вернуться к игре</a>
    <span>Mountain King · current / A / B<br>выбор ещё не сделан</span>
  </nav>
  <iframe class="frame" src="./comparison/" title="Сравнение current, A и B" allow="autoplay"></iframe>
</body>
</html>
"""


def listener_rights() -> dict[str, object]:
    return {
        "schema": "r4d.music-performance.rev3-public-rights.v1",
        "audio_commit": AUDIO_COMMIT,
        "audio_package_id": AUDIO_PACKAGE_ID,
        "exact_private_source_lock_sha256": "b388176cf487f3e4cef73f63c8580f6714205c6945fc0726213da2288560eaa8",
        "private_local_paths_published": False,
        "paid_services_or_new_licenses": False,
        "work": {
            "title": "In the Hall of the Mountain King",
            "composer": "Edvard Grieg",
            "notation_status": "Public Domain",
            "notation_source": "Mutopia / Coyau, Mutopia-2013/12/07-1888",
            "source_url": "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
            "source_sha256": "5ce52c65f3a019062baa72d8c85313274d2542dbf68a759d8712df4bea827b95",
        },
        "samples": [
            {"collection": "VSCO 2 Community Edition", "license": "CC0-1.0"},
            {"collection": "Versilian Community Sample Library", "license": "CC0-1.0", "pinned_commit": "62296c0b7916f273b623513c74b140aa7b9696ee"},
        ],
        "arrangements": {
            "current": "Exact v002 control data/assets render",
            "A": "Builder-authored event-scheduled arrangement",
            "B": "Builder-authored prepared accompaniment with responsive sampled solo",
        },
        "musical_acceptance": "Not decided; taste and selection remain with Max",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--audio-root", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    repo = args.repo.resolve(strict=True)
    audio_root = args.audio_root.resolve(strict=True)
    out = args.out.resolve()
    if out.exists():
        raise FileExistsError(f"Refusing existing output directory: {out}")
    out.mkdir(parents=True)
    archive = out / "candidate-runtime.tar"
    extracted = out / "extracted"
    public = out / "public"
    extracted.mkdir()
    public.mkdir()

    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    remote = subprocess.check_output(["git", "rev-parse", "origin/codex/r4d-music-performance-01"], cwd=repo, text=True).strip()
    subtree = subprocess.check_output(["git", "rev-parse", f"{CANDIDATE}:{RUNTIME_PREFIX}"], cwd=repo, text=True).strip()
    if head != CANDIDATE or remote != CANDIDATE or subtree != CANDIDATE_RUNTIME_SUBTREE:
        raise ValueError(f"Candidate identity mismatch: head={head} remote={remote} subtree={subtree}")

    with archive.open("xb") as stream:
        subprocess.run(["git", "archive", "--format=tar", CANDIDATE, "--", RUNTIME_PREFIX], cwd=repo, stdout=stream, check=True)
    H.extract_archive(archive, extracted)
    archive_runtime = extracted / RUNTIME_PREFIX
    archive_tree = H.tree_sha256(H.file_rows(archive_runtime))
    if archive_tree != EXPECTED_GIT_ARCHIVE_RUNTIME_TREE:
        raise ValueError(f"Exact candidate Git-archive runtime tree mismatch: {archive_tree}")

    subprocess.run(["git", "diff", "--quiet", CANDIDATE, "--", RUNTIME_PREFIX], cwd=repo, check=True)
    status = subprocess.run(
        ["git", "status", "--porcelain", "--untracked-files=all", "--", RUNTIME_PREFIX],
        cwd=repo, check=True, capture_output=True, text=True,
    ).stdout
    if status:
        raise ValueError(f"Candidate runtime checkout is not clean:\n{status}")
    runtime = repo / RUNTIME_PREFIX
    runtime_rows = H.file_rows(runtime)
    runtime_tree = H.tree_sha256(runtime_rows)
    if runtime_tree != EXPECTED_RUNTIME_TREE:
        raise ValueError(f"Exact clean-checkout candidate runtime tree mismatch: {runtime_tree}")

    selected_runtime = H.collect_reachable(runtime)
    runtime_paths = {PurePosixPath(str(row["path"])) for row in runtime_rows}
    excluded_runtime = sorted(str(path) for path in runtime_paths - selected_runtime)
    for relative in sorted(selected_runtime, key=str):
        source = runtime / Path(*relative.parts)
        destination = public / Path(*relative.parts)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
    H.write_json(public / "credits.json", H.credits())

    source_manifest_path = audio_root / "package-manifest.json"
    if H.sha256_file(source_manifest_path) != AUDIO_PACKAGE_MANIFEST_SHA256:
        raise ValueError("Exact audio package manifest SHA-256 mismatch")
    source_manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    if source_manifest.get("packageId") != AUDIO_PACKAGE_ID or source_manifest.get("cardCommit") != CARD_COMMIT:
        raise ValueError("Exact audio package identity mismatch")
    artifact_rows = source_manifest.get("artifacts")
    if not isinstance(artifact_rows, list):
        raise ValueError("Audio package artifacts are absent")
    artifacts = {str(row["path"]): row for row in artifact_rows}
    if len(artifacts) != len(artifact_rows):
        raise ValueError("Audio source manifest contains duplicate artifact paths")
    selected_audio, reference_mp3 = listener_source_paths(audio_root, artifacts)

    listen = public / "listen"
    listen.mkdir(parents=True)
    write_text(listen / "index.html", wrapper_html())
    for source_relative in selected_audio:
        source = audio_root / Path(*PurePosixPath(source_relative).parts)
        destination = listen / Path(*PurePosixPath(source_relative).parts)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
    H.write_json(listen / "rights.json", listener_rights())

    published_audio_rows = []
    for source_relative in selected_audio:
        source_row = artifacts[source_relative]
        public_relative = (PurePosixPath("listen") / PurePosixPath(source_relative)).as_posix()
        published_audio_rows.append(dict(source_row, publicPath=public_relative, mime=MIME_BY_SUFFIX[PurePosixPath(source_relative).suffix.lower()]))
    listener_manifest = {
        "schema": "r4d.music-performance.rev3-public-listener-manifest.v1",
        "audio_commit": AUDIO_COMMIT,
        "audio_package_id": AUDIO_PACKAGE_ID,
        "source_package_manifest_sha256": AUDIO_PACKAGE_MANIFEST_SHA256,
        "public_entry_point": "./index.html",
        "byte_exact_comparison_entry_point": "./comparison/index.html",
        "game_back_target": "../",
        "reference_mp3_count": len(reference_mp3),
        "reference_mp3": [dict(artifacts[path], publicPath=(PurePosixPath("audio") / PurePosixPath(path).name).as_posix(), mime="audio/mpeg") for path in reference_mp3],
        "selected_source_artifacts": published_audio_rows,
        "excluded": ["WAV/OGG", "render-control", "validation", "source materials", "private local paths"],
        "musical_selection": "PENDING_MAX",
    }
    H.write_json(listen / "package-manifest.json", listener_manifest)

    pre_identity_rows = [with_mime(row) for row in H.file_rows(public)]
    identity = {
        "schema": "mpqa.build-identity.v2",
        "package_id": PACKAGE_ID,
        "canonical_card_commit": CARD_COMMIT,
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": CANDIDATE_RUNTIME_SUBTREE,
        "runtime_checkout_tree_sha256": runtime_tree,
        "runtime_git_archive_tree_sha256": archive_tree,
        "audio_commit": AUDIO_COMMIT,
        "audio_package_id": AUDIO_PACKAGE_ID,
        "audio_source_manifest_sha256": AUDIO_PACKAGE_MANIFEST_SHA256,
        "ui_implementation_review_commit": UI_IMPLEMENTATION_COMMIT,
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "runtime_listen_contract": "./listen/",
        "game_sound": "unchanged v002 control",
        "musical_selection": "PENDING_MAX",
        "reference_mp3": [dict(artifacts[path], publicPath=(PurePosixPath("listen/audio") / PurePosixPath(path).name).as_posix()) for path in reference_mp3],
        "byte_exact_comparison_files": [dict(artifacts[path], publicPath=(PurePosixPath("listen") / PurePosixPath(path)).as_posix()) for path in COMPARISON_FILES],
        "resources_before_identity": [dict(row, url=urllib.parse.quote(str(row["path"]), safe="/")) for row in pre_identity_rows],
    }
    H.write_json(public / "build-identity.json", identity)

    public_rows = [with_mime(row) for row in H.file_rows(public)]
    public_tree = H.tree_sha256(public_rows)
    private_patterns = (b"localhost", b"127.0.0.1", b"file://", b"E:\\\\", b"K:\\\\")
    private_hits: list[str] = []
    forbidden_paths: list[str] = []
    for path in sorted(item for item in public.rglob("*") if item.is_file()):
        relative = PurePosixPath(path.relative_to(public).as_posix())
        suffix = relative.suffix.lower()
        if suffix in FORBIDDEN_SUFFIXES or any(part.lower() in FORBIDDEN_PARTS for part in relative.parts):
            forbidden_paths.append(str(relative))
        if suffix != ".mp3":
            lowered = path.read_bytes().lower()
            if any(pattern.lower() in lowered for pattern in private_patterns):
                private_hits.append(str(relative))
    if private_hits:
        raise ValueError(f"Private/local references in public payload: {private_hits}")
    if forbidden_paths:
        raise ValueError(f"Forbidden dev/source/render paths in public payload: {forbidden_paths}")

    manifest = {
        "schema": "r4d.music-performance.public-payload-manifest.v2",
        "package_id": PACKAGE_ID,
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": CANDIDATE_RUNTIME_SUBTREE,
        "runtime_checkout_tree_sha256": runtime_tree,
        "runtime_git_archive_tree_sha256": archive_tree,
        "audio_commit": AUDIO_COMMIT,
        "audio_package_id": AUDIO_PACKAGE_ID,
        "audio_source_manifest_sha256": AUDIO_PACKAGE_MANIFEST_SHA256,
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "public_file_count": len(public_rows),
        "public_total_bytes": sum(int(row["bytes"]) for row in public_rows),
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": H.sha256_file(public / "build-identity.json"),
        "allowlist_policy": "runtime reachability plus exact listener dependency graph; generated navigation/identity/rights only",
        "excluded_runtime_paths": excluded_runtime,
        "files": public_rows,
    }
    H.write_json(out / "public-payload-manifest.json", manifest)
    H.create_deterministic_tar(public, out / "public-payload.tar")
    result = {
        "status": "V003_COMPOSITE_READY_FOR_LOCAL_QA",
        "output": str(out),
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": CANDIDATE_RUNTIME_SUBTREE,
        "audio_commit": AUDIO_COMMIT,
        "audio_package_id": AUDIO_PACKAGE_ID,
        "public_file_count": len(public_rows),
        "public_total_bytes": manifest["public_total_bytes"],
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": manifest["build_identity_sha256"],
        "payload_tar_sha256": H.sha256_file(out / "public-payload.tar"),
        "reference_mp3_count": len(reference_mp3),
    }
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
