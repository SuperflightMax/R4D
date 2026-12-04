#!/usr/bin/env python3
"""Build the immutable MUSIC-PERFORMANCE-01 v002 reachable public payload."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import posixpath
import re
import shutil
import subprocess
import tarfile
import urllib.parse
from pathlib import Path, PurePosixPath


CANDIDATE = "1dd0681a3ce406f97a57c838b6e34da85917ffc2"
EXPECTED_RUNTIME_TREE = "ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27"
EXPECTED_GIT_ARCHIVE_RUNTIME_TREE = "d7d997920d90622832a30dbdaed4b3d298ad94336b2c241b97a7a742c7adbbd0"
RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"
PACKAGE_ID = "MUSIC-PERFORMANCE-01-runtime-v002"
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v002/"
PACKAGE_IDS = (
    "r4d-music-mountain-king-rev2-slice-01",
    "r4d-music-rondo-alla-turca-rev2-01",
    "r4d-music-wellerman-rev2-01",
)
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3", ".png"}
FORBIDDEN_SUFFIXES = {".wav", ".ogg", ".md", ".py", ".mjs", ".map"}
IMPORT_PATTERN = re.compile(r"(?:from\s+|import\s*)[\"'](\.[^\"']+)[\"']")
CSS_URL_PATTERN = re.compile(r"url\(\s*[\"']?([^\"')]+)[\"']?\s*\)")


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def file_rows(root: Path) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for path in sorted((item for item in root.rglob("*") if item.is_file()), key=lambda item: item.as_posix()):
        rows.append(
            {
                "path": path.relative_to(root).as_posix(),
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
            }
        )
    return rows


def tree_sha256(rows: list[dict[str, object]]) -> str:
    digest = hashlib.sha256()
    for row in rows:
        digest.update(f"{row['sha256']}  {row['bytes']}  {row['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def write_json(path: Path, value: object) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")


def extract_archive(archive: Path, destination: Path) -> None:
    with tarfile.open(archive, "r") as bundle:
        for member in bundle.getmembers():
            relative = PurePosixPath(member.name)
            if relative.is_absolute() or ".." in relative.parts or member.issym() or member.islnk():
                raise ValueError(f"Unsafe archive member: {member.name}")
            target = destination.joinpath(*relative.parts)
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            elif member.isfile():
                target.parent.mkdir(parents=True, exist_ok=True)
                source = bundle.extractfile(member)
                if source is None:
                    raise ValueError(f"Archive member has no data: {member.name}")
                with source, target.open("xb") as stream:
                    shutil.copyfileobj(source, stream)
            else:
                raise ValueError(f"Unsupported archive member type: {member.name}")


def create_deterministic_tar(source: Path, output: Path) -> None:
    with tarfile.open(output, "w", format=tarfile.PAX_FORMAT) as bundle:
        directories = sorted((item for item in source.rglob("*") if item.is_dir()), key=lambda item: item.as_posix())
        files = sorted((item for item in source.rglob("*") if item.is_file()), key=lambda item: item.as_posix())
        for path in directories:
            info = tarfile.TarInfo(path.relative_to(source).as_posix() + "/")
            info.type = tarfile.DIRTYPE
            info.mode = 0o755
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            info.mtime = 0
            bundle.addfile(info)
        for path in files:
            payload = path.read_bytes()
            info = tarfile.TarInfo(path.relative_to(source).as_posix())
            info.size = len(payload)
            info.mode = 0o644
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            info.mtime = 0
            bundle.addfile(info, io.BytesIO(payload))


def normalize_relative(base: PurePosixPath, reference: str) -> PurePosixPath:
    parsed = urllib.parse.urlsplit(reference)
    if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
        raise ValueError(f"Only plain relative runtime references are allowed: {reference}")
    normalized = PurePosixPath(posixpath.normpath(str(base / parsed.path)))
    if normalized.is_absolute() or ".." in normalized.parts or not normalized.parts:
        raise ValueError(f"Unsafe runtime reference: {reference}")
    return normalized


def verify_pinned_file(runtime: Path, relative: PurePosixPath, row: dict[str, object]) -> None:
    path = runtime / Path(*relative.parts)
    if not path.is_file():
        raise FileNotFoundError(f"Pinned runtime file is absent: {relative}")
    if path.stat().st_size != int(row["bytes"]) or sha256_file(path) != row["sha256"]:
        raise ValueError(f"Pinned runtime file identity mismatch: {relative}")


def collect_reachable(runtime: Path) -> set[PurePosixPath]:
    selected = {PurePosixPath("index.html"), PurePosixPath("styles.css"), PurePosixPath("package-catalog.json")}

    modules = [PurePosixPath("src/app.js")]
    while modules:
        relative = modules.pop()
        if relative in selected:
            continue
        path = runtime / Path(*relative.parts)
        if not path.is_file():
            raise FileNotFoundError(f"Reachable JavaScript module is absent: {relative}")
        selected.add(relative)
        for reference in IMPORT_PATTERN.findall(path.read_text(encoding="utf-8")):
            imported = normalize_relative(relative.parent, reference)
            if imported.suffix == "":
                imported = imported.with_suffix(".js")
            if imported.suffix != ".js":
                raise ValueError(f"Unexpected module suffix: {imported}")
            if imported not in selected:
                modules.append(imported)

    stylesheet = (runtime / "styles.css").read_text(encoding="utf-8")
    for reference in CSS_URL_PATTERN.findall(stylesheet):
        relative = normalize_relative(PurePosixPath("."), reference)
        if relative.suffix.lower() != ".png" or relative.parts[:3] != ("assets", "ui", "rev2"):
            raise ValueError(f"Unexpected stylesheet asset: {relative}")
        selected.add(relative)

    catalog_path = runtime / "package-catalog.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    packages = catalog.get("packages")
    if not isinstance(packages, list) or tuple(entry.get("id") for entry in packages) != PACKAGE_IDS:
        raise ValueError("Public catalog must expose exactly the three ordered rev2 packages")
    for entry in packages:
        manifest_relative = normalize_relative(PurePosixPath("."), str(entry["manifest"]))
        expected_prefix = PurePosixPath("assets") / "audio" / str(entry["id"])
        if manifest_relative != expected_prefix / "manifest.json":
            raise ValueError(f"Catalog manifest escaped its rev2 package: {manifest_relative}")
        manifest_path = runtime / Path(*manifest_relative.parts)
        if sha256_file(manifest_path) != entry["manifestSha256"]:
            raise ValueError(f"Catalog manifest SHA-256 mismatch: {manifest_relative}")
        selected.add(manifest_relative)
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("id") != entry["id"]:
            raise ValueError(f"Catalog/package id mismatch: {manifest_relative}")
        rows = manifest.get("runtimeFiles")
        if not isinstance(rows, list) or not rows:
            raise ValueError(f"Package runtimeFiles is empty: {manifest_relative}")
        for row in rows:
            relative = normalize_relative(manifest_relative.parent, str(row["path"]))
            if relative.parts[:3] != expected_prefix.parts:
                raise ValueError(f"Package runtime file escaped selected rev2 package: {relative}")
            if relative.suffix.lower() not in {".json", ".mp3"}:
                raise ValueError(f"Unexpected rev2 package suffix: {relative}")
            verify_pinned_file(runtime, relative, row)
            selected.add(relative)

    for relative in selected:
        path = runtime / Path(*relative.parts)
        if not path.is_file():
            raise FileNotFoundError(f"Reachable public file is absent: {relative}")
        if relative.suffix.lower() not in ALLOWED_SUFFIXES or relative.suffix.lower() in FORBIDDEN_SUFFIXES:
            raise ValueError(f"Forbidden reachable public file: {relative}")
        lowered = str(relative).lower()
        if "rev1" in lowered or any(part in {"qa", "test", "tests", "scripts", "source", "render", "output"} for part in relative.parts):
            raise ValueError(f"Legacy/dev path reached public payload: {relative}")
    return selected


def credits() -> dict[str, object]:
    return {
        "schema": "r4d.music-performance.public-credits.v1",
        "required_attribution": [],
        "audio_samples": {
            "source": "Versilian Community Sample Library / Sam Gossner",
            "license": "CC0-1.0",
            "pinned_mirror_commit": "62296c0b7916f273b623513c74b140aa7b9696ee",
        },
        "ui": {
            "source": "Project-authored generated pixel art for MUSIC-PERFORMANCE-01 rev2",
            "design_commit": "dea5d05e363b13ef4100fd7cd021c72ae19454e8",
            "runtime_sampling": "nearest-neighbor",
            "external_attribution_required": False,
        },
        "works": [
            {
                "id": "r4d-music-mountain-king-rev2-slice-01",
                "title": "In the Hall of the Mountain King",
                "composer": "Edvard Grieg",
                "notation_license": "Public Domain",
                "notation_source": "Mutopia / Coyau, Mutopia-2013/12/07-1888",
                "source_url": "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
                "source_sha256": "5ce52c65f3a019062baa72d8c85313274d2542dbf68a759d8712df4bea827b95",
                "arrangement": "Builder-owned accompaniment; no solo melody in accompaniment",
            },
            {
                "id": "r4d-music-rondo-alla-turca-rev2-01",
                "title": "Rondo alla turca",
                "composer": "Wolfgang Amadeus Mozart",
                "notation_license": "CC0-1.0",
                "notation_source": "Traume / Pianomi",
                "source_url": "https://pianomi.app/sheet-music/rondo-alla-turca/",
                "page_sha256": "868f147e0cfdd43354711a4595968c4201bf8d3b8e35c5cdcd68263049257555",
                "midi_url": "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.mid",
                "midi_sha256": "8517ef07ca7364908e1f3c61e9ded2172c62c9a01839d9111b23ce72b217da85",
                "accompaniment": "Separated CC0 left-hand track; right-hand solo melody excluded",
            },
            {
                "id": "r4d-music-wellerman-rev2-01",
                "title": "Wellerman",
                "composer": "New Zealand traditional, 19th century",
                "notation_license": "Public Domain",
                "notation_source": "Artform / James Carter",
                "source_url": "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl",
                "source_sha256": "3c24fc41abe6560b75f52d885d090cbaad838432998313fb08584c47cbd9b234",
                "rights_page_url": "https://jamescarterpiano.com/sheet-music/traditional/wellerman/",
                "rights_page_sha256": "73b68cde3fd9cb5aa6669ee05b765a9b6beb3c0566e8c69eea325ed34e228784",
                "lyrics_in_runtime": False,
            },
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    repo = args.repo.resolve(strict=True)
    out = args.out.resolve()
    if out.exists():
        raise FileExistsError(f"Refusing existing output directory: {out}")
    out.mkdir(parents=True)
    archive = out / "candidate-runtime.tar"
    extracted = out / "extracted"
    public = out / "public"
    extracted.mkdir()
    public.mkdir()

    with archive.open("xb") as stream:
        subprocess.run(
            ["git", "archive", "--format=tar", CANDIDATE, "--", RUNTIME_PREFIX],
            cwd=repo,
            stdout=stream,
            check=True,
        )
    extract_archive(archive, extracted)
    archive_runtime = extracted / RUNTIME_PREFIX
    archive_runtime_rows = file_rows(archive_runtime)
    archive_runtime_tree = tree_sha256(archive_runtime_rows)
    if archive_runtime_tree != EXPECTED_GIT_ARCHIVE_RUNTIME_TREE:
        raise ValueError(f"Exact candidate Git-archive runtime tree mismatch: {archive_runtime_tree}")

    subprocess.run(["git", "diff", "--quiet", CANDIDATE, "--", RUNTIME_PREFIX], cwd=repo, check=True)
    status = subprocess.run(
        ["git", "status", "--porcelain", "--untracked-files=all", "--", RUNTIME_PREFIX],
        cwd=repo,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    if status:
        raise ValueError(f"Candidate runtime checkout is not clean:\n{status}")
    runtime = repo / RUNTIME_PREFIX
    runtime_rows = file_rows(runtime)
    runtime_tree = tree_sha256(runtime_rows)
    if runtime_tree != EXPECTED_RUNTIME_TREE:
        raise ValueError(f"Exact clean-checkout candidate runtime tree mismatch: {runtime_tree}")

    selected = collect_reachable(runtime)
    runtime_paths = {PurePosixPath(str(row["path"])) for row in runtime_rows}
    if not selected <= runtime_paths:
        raise ValueError("Reachable payload contains a path outside the candidate runtime inventory")
    excluded = sorted(str(path) for path in runtime_paths - selected)
    for relative in sorted(selected, key=str):
        source = runtime / Path(*relative.parts)
        destination = public / Path(*relative.parts)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)

    write_json(public / "credits.json", credits())
    resource_rows = file_rows(public)
    identity = {
        "schema": "mpqa.build-identity.v1",
        "candidate_commit": CANDIDATE,
        "package_id": PACKAGE_ID,
        "package_tree_sha256": runtime_tree,
        "public_url": PUBLIC_URL,
        "release_status": "REVIEW_PUBLIC_QA_PENDING",
        "canonical_commit": "7e7b9d3b8938c6b55084053cefe2e44fe543ade8",
        "qa_evidence_commit": "1831ff2ad36e566652f5c4aa0907716df52678ca",
        "resources": [dict(row, url=urllib.parse.quote(str(row["path"]), safe="/")) for row in resource_rows],
    }
    write_json(public / "build-identity.json", identity)
    public_rows = file_rows(public)
    public_tree = tree_sha256(public_rows)

    private_patterns = (b"localhost", b"127.0.0.1", b"file://", b"E:\\\\", b"K:\\\\")
    private_hits: list[str] = []
    for path in sorted(item for item in public.rglob("*") if item.is_file() and item.suffix.lower() != ".mp3"):
        lowered = path.read_bytes().lower()
        if any(pattern.lower() in lowered for pattern in private_patterns):
            private_hits.append(path.relative_to(public).as_posix())
    if private_hits:
        raise ValueError(f"Private/local references in public payload: {private_hits}")

    payload_manifest = {
        "schema": "r4d.music-performance.public-payload-manifest.v1",
        "candidate_commit": CANDIDATE,
        "candidate_runtime_tree_sha256": runtime_tree,
        "candidate_git_archive_runtime_tree_sha256": archive_runtime_tree,
        "byte_source": "clean Windows checkout of exact candidate; core.autocrlf=true; matches independent-QA tree identity",
        "package_id": PACKAGE_ID,
        "public_url": PUBLIC_URL,
        "public_file_count": len(public_rows),
        "public_total_bytes": sum(int(row["bytes"]) for row in public_rows),
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": sha256_file(public / "build-identity.json"),
        "allowlist_policy": "entry/module/CSS/package-runtime reachability; exact three rev2 packages only",
        "excluded_candidate_paths": excluded,
        "files": public_rows,
    }
    write_json(out / "public-payload-manifest.json", payload_manifest)
    create_deterministic_tar(public, out / "public-payload.tar")
    result = {
        "status": "PUBLIC_PAYLOAD_READY",
        "output": str(out),
        "candidate_commit": CANDIDATE,
        "candidate_runtime_tree_sha256": runtime_tree,
        "public_file_count": len(public_rows),
        "public_total_bytes": payload_manifest["public_total_bytes"],
        "public_payload_tree_sha256": public_tree,
        "build_identity_sha256": payload_manifest["build_identity_sha256"],
        "payload_tar_sha256": sha256_file(out / "public-payload.tar"),
    }
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
