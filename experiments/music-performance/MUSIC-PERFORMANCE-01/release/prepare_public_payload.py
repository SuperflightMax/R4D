#!/usr/bin/env python3
"""Build the immutable MUSIC-PERFORMANCE-01 v001 public allowlist payload."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import shutil
import subprocess
import tarfile
import urllib.parse
from pathlib import Path, PurePosixPath


CANDIDATE = "1c56e05157f1c743a2282fe5a3afe6effc6542ae"
EXPECTED_RUNTIME_TREE = "53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803"
EXPECTED_GIT_ARCHIVE_RUNTIME_TREE = "79f799b942db932f5afa552860096b41fb386f30a00cd4b870a30913754ca042"
RUNTIME_PREFIX = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime"
PACKAGE_ID = "MUSIC-PERFORMANCE-01-runtime-v001"
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v001/"
ROOT_FILES = {
    "index.html",
    "styles.css",
    "package-catalog.json",
    "music-package.contract.json",
}
PUBLIC_TOP_LEVEL = {"assets", "src"}
EXPECTED_EXCLUDED_TOP_LEVEL = {"README.md", "package.json", "scripts", "test"}
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3"}
FORBIDDEN_SUFFIXES = {".wav", ".ogg", ".md", ".py", ".mjs", ".map"}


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


def credits() -> dict[str, object]:
    return {
        "schema": "r4d.music-performance.public-credits.v1",
        "required_attribution": [],
        "audio_samples": {
            "source": "Versilian Community Sample Library / Sam Gossner",
            "license": "CC0-1.0",
            "pinned_mirror_commit": "62296c0b7916f273b623513c74b140aa7b9696ee",
        },
        "works": [
            {
                "id": "r4d-music-mountain-king-rev1",
                "title": "In the Hall of the Mountain King",
                "composer": "Edvard Grieg",
                "notation_license": "Public Domain",
                "notation_source": "Mutopia / Coyau, Mutopia-2013/12/07-1888",
                "source_url": "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
                "source_sha256": "5ce52c65f3a019062baa72d8c85313274d2542dbf68a759d8712df4bea827b95",
                "arrangement": "Builder-owned accompaniment; no solo melody in accompaniment",
            },
            {
                "id": "r4d-music-rondo-alla-turca-rev1",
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
                "id": "r4d-music-wellerman-rev1",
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

    excluded: list[str] = []
    for row in runtime_rows:
        relative = PurePosixPath(str(row["path"]))
        allowed = str(relative) in ROOT_FILES or relative.parts[0] in PUBLIC_TOP_LEVEL
        if not allowed:
            if relative.parts[0] not in EXPECTED_EXCLUDED_TOP_LEVEL:
                raise ValueError(f"Unexpected excluded candidate path: {relative}")
            excluded.append(str(relative))
            continue
        if relative.suffix.lower() not in ALLOWED_SUFFIXES or relative.suffix.lower() in FORBIDDEN_SUFFIXES:
            raise ValueError(f"Forbidden public suffix: {relative}")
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
        "release_status": "EARLY_DEMO_PUBLIC_QA_PENDING",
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
