#!/usr/bin/env python3
"""Publish the exact MUSIC-PERFORMANCE-01 v001 payload through the existing Review root switch."""

from __future__ import annotations

import argparse
import fcntl
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


CANDIDATE = "1c56e05157f1c743a2282fe5a3afe6effc6542ae"
CANDIDATE_RUNTIME_TREE = "53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803"
PUBLIC_PAYLOAD_TREE = "7919abe68897b93c4fd561f54315663132c0a5d61b8f82d5095dbfe82f5db662"
BUILD_IDENTITY_SHA256 = "b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e"
PAYLOAD_TAR_SHA256 = "f14607c780b0eae1559d5e5597b2504d9391f8fc5e7d5010a23155ece1846095"
EXPECTED_OLD_SNIPPET_SHA256 = "7387c1512001ca748db89a273e06dba2097868efe97666627e7643f8322fae2b"
OLD_ROOT = Path("/srv/superflight-review/releases/tail-evolution-rev2-b2a4da0")
NEW_ROOT = Path("/srv/superflight-review/releases/music-performance-01-v001")
LEAF = PurePosixPath("review/r4d/music-performance-01/v001")
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v001/"
LIVE_SNIPPET = Path("/etc/nginx/snippets/review.locations.conf")
LOCK_PATH = Path("/run/lock/superflight-domain-split.lock")
BACKUP = Path("/opt/superflight-studio/backups/review-music-performance-01-v001")
SERVICE_DOC = Path("/home/sf/assistant-context/vps/services/superflight-studio.md")
CHANGELOG = Path("/home/sf/assistant-context/vps/CHANGELOG.md")
ROOT_PATTERN = re.compile(rb"(?m)^(\s*root\s+)([^;\r\n]+)(;\s*)$")
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3"}
FORBIDDEN_PARTS = {"qa", "test", "scripts", "music", "design", "coordination", "source", "sources"}
FORBIDDEN_NAMES = {"README.md", "package.json"}
PROTECTED_PATHS = (
    Path("/etc/nginx/conf.d/superflight-studio-http.conf"),
    Path("/etc/nginx/conf.d/superflight-studio.conf"),
    Path("/etc/nginx/sites-available/webdock"),
    Path("/etc/nginx/snippets/imagen.locations.conf"),
    Path("/etc/nginx/snippets/superflight-legacy-builder-redirect.conf"),
    Path("/etc/nginx/snippets/superflight-public-runtime-guard.conf"),
    Path("/etc/nginx/snippets/superflight-public-static.locations.conf"),
    Path("/opt/superflight-studio/portal/app.py"),
    Path("/opt/superflight-studio/portal/compose.yml"),
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def write_json(path: Path, value: object, exclusive: bool = False) -> None:
    mode = "x" if exclusive else "w"
    with path.open(mode, encoding="utf-8", newline="\n") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")


def write_atomic(path: Path, payload: bytes, mode: int, uid: int, gid: int) -> None:
    fd, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temporary, mode)
        os.chown(temporary, uid, gid)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def command(*argv: str) -> None:
    subprocess.run(list(argv), check=True)


def ensure_no_symlinks(root: Path) -> None:
    for path in root.rglob("*"):
        if path.is_symlink():
            raise ValueError(f"Symlink is forbidden in Review tree: {path}")


def file_rows(root: Path) -> list[dict[str, object]]:
    ensure_no_symlinks(root)
    rows: list[dict[str, object]] = []
    for path in sorted((item for item in root.rglob("*") if item.is_file()), key=lambda item: item.as_posix()):
        relative = path.relative_to(root).as_posix()
        if relative == "RELEASE_MANIFEST.json":
            continue
        stat = path.stat()
        rows.append(
            {
                "path": relative,
                "bytes": stat.st_size,
                "sha256": sha256_file(path),
                "uid": stat.st_uid,
                "gid": stat.st_gid,
                "mode": stat.st_mode & 0o7777,
            }
        )
    return rows


def directory_rows(root: Path) -> dict[str, dict[str, int]]:
    rows: dict[str, dict[str, int]] = {}
    for path in sorted((item for item in root.rglob("*") if item.is_dir()), key=lambda item: item.as_posix()):
        if path.is_symlink():
            raise ValueError(f"Symlink is forbidden in Review tree: {path}")
        stat = path.stat()
        rows[path.relative_to(root).as_posix()] = {
            "uid": stat.st_uid,
            "gid": stat.st_gid,
            "mode": stat.st_mode & 0o7777,
        }
    return rows


def tree_sha256(rows: list[dict[str, object]]) -> str:
    digest = hashlib.sha256()
    for row in sorted(rows, key=lambda item: str(item["path"])):
        digest.update(f"{row['sha256']}  {row['bytes']}  {row['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def protected_hashes() -> dict[str, str]:
    return {str(path): sha256_file(path) for path in PROTECTED_PATHS}


def assert_current_manifest(root: Path, rows: list[dict[str, object]], dirs: dict[str, dict[str, int]]) -> dict:
    manifest_path = root / "RELEASE_MANIFEST.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    declared_files = manifest.get("published_files")
    if not isinstance(declared_files, list):
        raise ValueError("Current live-root RELEASE_MANIFEST.json has no file inventory")
    actual_by_path = {str(row["path"]): row for row in rows}
    declared_by_path = {str(row["path"]): row for row in declared_files}
    if len(actual_by_path) != len(rows) or len(declared_by_path) != len(declared_files) or declared_by_path != actual_by_path:
        raise ValueError("Current live-root file inventory does not match its RELEASE_MANIFEST.json")
    if manifest.get("published_dirs") != dirs:
        raise ValueError("Current live-root directory inventory does not match its RELEASE_MANIFEST.json")
    expected_protected = manifest.get("protected")
    actual_protected = protected_hashes()
    if expected_protected != actual_protected:
        raise ValueError("Protected component hash mismatch")
    return manifest


def read_live_root(snippet: bytes) -> str:
    matches = list(ROOT_PATTERN.finditer(snippet))
    if len(matches) != 1:
        raise ValueError(f"Expected one Review root directive, found {len(matches)}")
    return matches[0].group(2).decode("utf-8").strip()


def candidate_snippet(before: bytes) -> bytes:
    if read_live_root(before) != str(OLD_ROOT):
        raise ValueError("Live Review root is not the expected previous immutable release")
    after, count = ROOT_PATTERN.subn(lambda match: match.group(1) + str(NEW_ROOT).encode() + match.group(3), before)
    if count != 1 or read_live_root(after) != str(NEW_ROOT):
        raise ValueError("Could not create a root-only Review snippet")
    normalized = after.replace(str(NEW_ROOT).encode(), str(OLD_ROOT).encode(), 1)
    if normalized != before:
        raise ValueError("Candidate Review snippet changes bytes other than the root literal")
    return after


def verify_payload_manifest(manifest: dict, payload_tar: Path) -> None:
    expected = {
        "candidate_commit": CANDIDATE,
        "candidate_runtime_tree_sha256": CANDIDATE_RUNTIME_TREE,
        "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
        "build_identity_sha256": BUILD_IDENTITY_SHA256,
        "public_file_count": 162,
        "public_total_bytes": 12979069,
        "public_url": PUBLIC_URL,
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise ValueError(f"Payload manifest {key} mismatch")
    if sha256_file(payload_tar) != PAYLOAD_TAR_SHA256:
        raise ValueError("Incoming payload tar SHA-256 mismatch")
    files = manifest.get("files")
    if not isinstance(files, list) or len(files) != 162:
        raise ValueError("Payload manifest file inventory is incomplete")
    seen: set[str] = set()
    for row in files:
        path = PurePosixPath(str(row.get("path", "")))
        if path.is_absolute() or ".." in path.parts or not path.parts or str(path) in seen:
            raise ValueError(f"Unsafe or duplicate payload path: {path}")
        seen.add(str(path))
        if path.suffix.lower() not in ALLOWED_SUFFIXES:
            raise ValueError(f"Forbidden public suffix: {path}")
        if path.name in FORBIDDEN_NAMES or any(part.lower() in FORBIDDEN_PARTS for part in path.parts):
            raise ValueError(f"Forbidden public path: {path}")


def extract_payload(payload_tar: Path, destination: Path) -> None:
    with tarfile.open(payload_tar, "r") as bundle:
        for member in bundle.getmembers():
            relative = PurePosixPath(member.name)
            if relative.is_absolute() or ".." in relative.parts or member.issym() or member.islnk():
                raise ValueError(f"Unsafe payload archive member: {member.name}")
            target = destination.joinpath(*relative.parts)
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
                os.chmod(target, 0o755)
                os.chown(target, 0, 0)
            elif member.isfile():
                target.parent.mkdir(parents=True, exist_ok=True)
                source = bundle.extractfile(member)
                if source is None:
                    raise ValueError(f"Payload archive member has no bytes: {member.name}")
                with source, target.open("xb") as stream:
                    shutil.copyfileobj(source, stream)
                os.chmod(target, 0o644)
                os.chown(target, 0, 0)
            else:
                raise ValueError(f"Unsupported payload archive member: {member.name}")
    for path in destination.rglob("*"):
        if path.is_dir():
            os.chmod(path, 0o755)
            os.chown(path, 0, 0)


def verify_leaf(leaf: Path, payload_rows: list[dict[str, object]]) -> None:
    actual = file_rows(leaf)
    compact = [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in actual]
    if compact != payload_rows:
        raise ValueError("Extracted public leaf does not match the exact payload manifest")
    if tree_sha256(compact) != PUBLIC_PAYLOAD_TREE:
        raise ValueError("Extracted public leaf tree SHA-256 mismatch")
    for row in actual:
        if row["uid"] != 0 or row["gid"] != 0 or row["mode"] != 0o644:
            raise ValueError(f"Invalid public file ownership/mode: {row['path']}")
    for path in leaf.rglob("*"):
        if path.is_dir():
            stat = path.stat()
            if stat.st_uid != 0 or stat.st_gid != 0 or stat.st_mode & 0o7777 != 0o755:
                raise ValueError(f"Invalid public directory ownership/mode: {path}")
    needles = (b"localhost", b"127.0.0.1", b"file://", b"e:\\\\", b"k:\\\\")
    for path in leaf.rglob("*"):
        if path.is_file() and path.suffix.lower() != ".mp3":
            lowered = path.read_bytes().lower()
            if any(needle in lowered for needle in needles):
                raise ValueError(f"Private/local reference in public leaf: {path}")


def fetch(url: str, retry_http_statuses: tuple[int, ...] = ()) -> tuple[bytes, str, int, dict[str, str]]:
    error: Exception | None = None
    for attempt in range(10):
        request = urllib.request.Request(url, headers={"User-Agent": "MUSIC-PERFORMANCE-01-release-smoke/1"})
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read(), response.geturl(), response.status, {key.lower(): value for key, value in response.headers.items()}
        except urllib.error.HTTPError as current:
            error = current
            if current.code not in retry_http_statuses or attempt == 9:
                raise
            time.sleep(1)
        except Exception as current:
            error = current
            if attempt < 9:
                time.sleep(1)
    assert error is not None
    raise error


def verify_public_delivery() -> dict[str, object]:
    nonce = hashlib.sha256(utc_now().encode()).hexdigest()[:20]
    identity_url = urllib.parse.urljoin(PUBLIC_URL, f"build-identity.json?release_smoke={nonce}")
    transition_statuses = (404, 502, 503, 504)
    identity_bytes, final_url, status, headers = fetch(identity_url, transition_statuses)
    if status != 200 or sha256_bytes(identity_bytes) != BUILD_IDENTITY_SHA256:
        raise ValueError("Public build identity is not the staged exact bytes")
    parsed_final = urllib.parse.urlsplit(final_url)
    if parsed_final.scheme != "https" or parsed_final.hostname != "superflight.space":
        raise ValueError("Public build identity resolved outside the intended HTTPS host")
    identity = json.loads(identity_bytes)
    if identity.get("candidate_commit") != CANDIDATE or identity.get("package_tree_sha256") != CANDIDATE_RUNTIME_TREE:
        raise ValueError("Public build identity does not identify the exact candidate")
    if headers.get("cache-control") != "no-store":
        raise ValueError("Review response lost the expected no-store header")

    mime = {
        ".html": "text/html",
        ".css": "text/css",
        ".js": "application/javascript",
        ".json": "application/json",
        ".mp3": "audio/mpeg",
    }
    verified = []
    for row in identity["resources"]:
        relative = str(row["url"])
        url = urllib.parse.urljoin(PUBLIC_URL, relative)
        separator = "&" if "?" in url else "?"
        payload, resolved, resource_status, resource_headers = fetch(f"{url}{separator}release_smoke={nonce}", transition_statuses)
        parsed = urllib.parse.urlsplit(resolved)
        suffix = PurePosixPath(str(row["path"])).suffix.lower()
        content_type = resource_headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if resource_status != 200 or parsed.scheme != "https" or parsed.hostname != "superflight.space":
            raise ValueError(f"Unsafe or failed public resource delivery: {row['path']}")
        if len(payload) != row["bytes"] or sha256_bytes(payload) != row["sha256"]:
            raise ValueError(f"Public resource bytes mismatch: {row['path']}")
        if content_type != mime[suffix]:
            raise ValueError(f"Public resource MIME mismatch for {row['path']}: {content_type}")
        verified.append(str(row["path"]))

    for relative in ("README.md", "package.json", "test/layout.test.js", "scripts/integrate-rev1-packages.mjs", "qa/report.json", ".git/config", "source.wav", "source.ogg"):
        url = urllib.parse.urljoin(PUBLIC_URL, relative) + f"?release_smoke={nonce}"
        try:
            fetch(url)
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise ValueError(f"Excluded path returned {error.code}: {relative}") from error
        else:
            raise ValueError(f"Excluded public path is reachable: {relative}")
    return {
        "status": "EXACT_PUBLIC_BYTES_VERIFIED",
        "checked_at": utc_now(),
        "base_url": PUBLIC_URL,
        "identity_sha256": BUILD_IDENTITY_SHA256,
        "resource_count": len(verified),
        "excluded_paths_404": 8,
        "https_host": "superflight.space",
        "localhost_references": 0,
    }


def rollback_snippet(before: bytes, original_stat: os.stat_result) -> None:
    write_atomic(LIVE_SNIPPET, before, original_stat.st_mode & 0o7777, original_stat.st_uid, original_stat.st_gid)
    command("nginx", "-t")
    command("systemctl", "reload", "nginx")
    command("systemctl", "is-active", "--quiet", "nginx")


def append_ops_docs(published: dict[str, object]) -> dict[str, str]:
    BACKUP.joinpath("superflight-studio.md.before-music-performance-v001").write_bytes(SERVICE_DOC.read_bytes())
    BACKUP.joinpath("CHANGELOG.md.before-music-performance-v001").write_bytes(CHANGELOG.read_bytes())
    timestamp = str(published["switched_at"])
    service_entry = f"""

## MUSIC-PERFORMANCE-01 v001 early demo Review release — 2026-12-03

Direct Max GO `Sentinel_43ab88bfe0088191a83dce4cf022eecb`; physical phone/wired gate explicitly does not block this early Review demo. Exact runtime candidate `{CANDIDATE}`; candidate checkout tree SHA-256 `{CANDIDATE_RUNTIME_TREE}`. URL `{PUBLIC_URL}`. Switch `{timestamp}` UTC. Immutable root `{NEW_ROOT}`; previous root `{OLD_ROOT}` retained. Public leaf: 162 allowlisted HTML/CSS/JS/JSON/MP3/manifest/credits files, payload tree SHA-256 `{PUBLIC_PAYLOAD_TREE}`; source/QA/test/package tooling, WAV/OGG and private workspace materials excluded. No catalog edits.

Only the existing Review snippet root literal changed atomically. Nonblocking Review lock, full immutable inventory preservation, protected hashes, nginx tests/graceful reload/active state and anonymous HTTPS exact-resource/MIME checks passed. Fresh guarded rollback `{BACKUP}/rollback.py`; it restores only the previous snippet after a live-hash guard. Production containers, DNS, rights, sessions/DB and foreign Review routes were not changed. Public independent QA, physical phone/wired observation and Max taste remain separate; this is not full rev1 acceptance.
""".encode("utf-8")
    changelog_entry = f"""

## {timestamp} — MUSIC-PERFORMANCE-01 v001 early Review demo

- Published exact candidate `{CANDIDATE}` at `{PUBLIC_URL}` through the existing immutable Review root switch.
- 162 allowlisted public files; tree `{PUBLIC_PAYLOAD_TREE}`; exact anonymous HTTPS byte/MIME smoke passed.
- Previous root retained; guarded rollback `{BACKUP}`. No production container, DNS, permission, catalog or foreign-route changes.
""".encode("utf-8")
    for path, addition in ((SERVICE_DOC, service_entry), (CHANGELOG, changelog_entry)):
        stat = path.stat()
        write_atomic(path, path.read_bytes() + addition, stat.st_mode & 0o7777, stat.st_uid, stat.st_gid)
    return {str(SERVICE_DOC): sha256_file(SERVICE_DOC), str(CHANGELOG): sha256_file(CHANGELOG)}


def write_rollback(state: dict[str, object]) -> None:
    script = f'''#!/usr/bin/env python3
import fcntl, hashlib, json, os, pathlib, subprocess, tempfile
b = pathlib.Path(__file__).resolve().parent
s = json.loads((b / "STATE.json").read_text(encoding="utf-8"))
p = pathlib.Path("{LIVE_SNIPPET}")
lock = pathlib.Path("{LOCK_PATH}").open("a+")
fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
sha = lambda data: hashlib.sha256(data).hexdigest()
before = (b / "review.locations.conf.before").read_bytes()
assert sha(before) == s["previous_snippet_sha256"], "Corrupt rollback snippet"
assert sha(p.read_bytes()) == s["published_snippet_sha256"], "Later Review change; refusing rollback"
subprocess.run(["nginx", "-t"], check=True)
assert sha(p.read_bytes()) == s["published_snippet_sha256"], "Later Review change; refusing rollback"
stat = p.stat()
fd, temporary = tempfile.mkstemp(prefix=".review-music-v001-rollback-", dir=p.parent)
with os.fdopen(fd, "wb") as stream:
    stream.write(before); stream.flush(); os.fsync(stream.fileno())
os.chmod(temporary, stat.st_mode & 0o7777); os.chown(temporary, stat.st_uid, stat.st_gid); os.replace(temporary, p)
subprocess.run(["nginx", "-t"], check=True)
subprocess.run(["systemctl", "reload", "nginx"], check=True)
subprocess.run(["systemctl", "is-active", "--quiet", "nginx"], check=True)
(b / "ROLLED_BACK.json").write_text(json.dumps({{"status": "ROLLED_BACK", "restored_root": s["previous_root"]}}, indent=2) + "\\n", encoding="utf-8")
'''
    path = BACKUP / "rollback.py"
    path.write_text(script, encoding="utf-8", newline="\n")
    path.chmod(0o755)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload-tar", required=True, type=Path)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise PermissionError("Run through sudo; the Review root switch requires root")
    payload_tar = args.payload_tar.resolve(strict=True)
    payload_manifest_path = args.payload_manifest.resolve(strict=True)
    payload_manifest = json.loads(payload_manifest_path.read_text(encoding="utf-8"))
    verify_payload_manifest(payload_manifest, payload_tar)

    lock_stream = LOCK_PATH.open("a+")
    fcntl.flock(lock_stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    if NEW_ROOT.exists() or BACKUP.exists():
        raise FileExistsError("v001 release or rollback location already exists; refusing duplicate publication")
    if not OLD_ROOT.is_dir():
        raise FileNotFoundError(f"Expected previous Review root is absent: {OLD_ROOT}")
    before = LIVE_SNIPPET.read_bytes()
    before_stat = LIVE_SNIPPET.stat()
    if sha256_bytes(before) != EXPECTED_OLD_SNIPPET_SHA256:
        raise ValueError("Live Review snippet changed after preflight")
    after = candidate_snippet(before)
    after_sha256 = sha256_bytes(after)
    command("nginx", "-t")
    command("systemctl", "is-active", "--quiet", "nginx")

    old_rows = file_rows(OLD_ROOT)
    old_dirs = directory_rows(OLD_ROOT)
    old_manifest = assert_current_manifest(OLD_ROOT, old_rows, old_dirs)
    old_tree = tree_sha256(old_rows)
    old_bytes = sum(int(row["bytes"]) for row in old_rows)
    usage = shutil.disk_usage(NEW_ROOT.parent)
    if usage.free < old_bytes + int(payload_manifest["public_total_bytes"]) + 512 * 1024 * 1024:
        raise OSError("Insufficient free disk for an independent immutable Review root")
    if (OLD_ROOT / Path(*LEAF.parts)).exists():
        raise FileExistsError("The v001 leaf already exists in the current immutable root")

    staging = NEW_ROOT.parent / f".staging-music-performance-01-v001-{os.getpid()}"
    if staging.exists():
        raise FileExistsError(f"Refusing existing staging path: {staging}")
    switched = False
    docs_changed = False
    try:
        command("cp", "-a", "--reflink=never", str(OLD_ROOT), str(staging))
        inherited_rows = file_rows(staging)
        inherited_dirs = directory_rows(staging)
        if inherited_rows != old_rows or inherited_dirs != old_dirs:
            raise ValueError("Immutable base was not preserved byte/metadata-identically in staging")

        leaf = staging / Path(*LEAF.parts)
        leaf.mkdir(parents=True)
        for directory in (leaf.parent, leaf):
            os.chmod(directory, 0o755)
            os.chown(directory, 0, 0)
        extract_payload(payload_tar, leaf)
        verify_leaf(leaf, payload_manifest["files"])
        new_rows = file_rows(staging)
        new_dirs = directory_rows(staging)
        old_by_path = {str(row["path"]): row for row in old_rows}
        new_by_path = {str(row["path"]): row for row in new_rows}
        if any(new_by_path.get(path) != row for path, row in old_by_path.items()):
            raise ValueError("An inherited Review file changed in staging")
        new_paths = set(new_by_path) - set(old_by_path)
        expected_new_paths = {f"{LEAF}/{row['path']}" for row in payload_manifest["files"]}
        if new_paths != expected_new_paths:
            raise ValueError("Staged Review root contains an unexpected new path")
        if any(new_dirs.get(path) != row for path, row in old_dirs.items()):
            raise ValueError("An inherited Review directory metadata record changed in staging")

        release_manifest = {
            "release": "music-performance-01-v001",
            "previous_root": str(OLD_ROOT),
            "previous_manifest_sha256": sha256_file(OLD_ROOT / "RELEASE_MANIFEST.json"),
            "baseline_sha256": old_tree,
            "package": {
                "source": CANDIDATE,
                "leaf": str(LEAF),
                "public_url": PUBLIC_URL,
                "candidate_runtime_tree_sha256": CANDIDATE_RUNTIME_TREE,
                "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
                "build_identity_sha256": BUILD_IDENTITY_SHA256,
                "files": payload_manifest["files"],
            },
            "published_files": new_rows,
            "published_dirs": new_dirs,
            "changed_existing": [],
            "protected": protected_hashes(),
        }
        write_json(staging / "RELEASE_MANIFEST.json", release_manifest)
        os.chmod(staging / "RELEASE_MANIFEST.json", 0o644)
        os.chown(staging / "RELEASE_MANIFEST.json", 0, 0)
        manifest_sha256 = sha256_file(staging / "RELEASE_MANIFEST.json")
        new_tree = tree_sha256(new_rows)
        os.rename(staging, NEW_ROOT)
        if file_rows(NEW_ROOT) != new_rows or directory_rows(NEW_ROOT) != new_dirs:
            raise ValueError("Immutable target inventory changed after atomic staging rename")

        BACKUP.mkdir(mode=0o700)
        (BACKUP / "review.locations.conf.before").write_bytes(before)
        (BACKUP / "candidate.locations.conf").write_bytes(after)
        shutil.copy2(payload_manifest_path, BACKUP / "public-payload-manifest.json")
        shutil.copy2(payload_tar, BACKUP / "public-payload.tar")
        state = {
            "status": "STAGED",
            "go": "Sentinel_43ab88bfe0088191a83dce4cf022eecb",
            "candidate_commit": CANDIDATE,
            "candidate_runtime_tree_sha256": CANDIDATE_RUNTIME_TREE,
            "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
            "build_identity_sha256": BUILD_IDENTITY_SHA256,
            "payload_tar_sha256": PAYLOAD_TAR_SHA256,
            "previous_root": str(OLD_ROOT),
            "root": str(NEW_ROOT),
            "url": PUBLIC_URL,
            "previous_snippet_sha256": EXPECTED_OLD_SNIPPET_SHA256,
            "published_snippet_sha256": after_sha256,
            "previous_manifest_sha256": release_manifest["previous_manifest_sha256"],
            "manifest_sha256": manifest_sha256,
            "baseline_tree_sha256": old_tree,
            "release_tree_sha256": new_tree,
            "files": len(new_rows),
            "bytes": sum(int(row["bytes"]) for row in new_rows),
            "preserved": len(old_rows),
            "added": len(payload_manifest["files"]),
            "changed_existing": 0,
            "protected": release_manifest["protected"],
            "staged_at": utc_now(),
        }
        write_json(BACKUP / "STATE.json", state)
        write_rollback(state)

        if sha256_bytes(LIVE_SNIPPET.read_bytes()) != EXPECTED_OLD_SNIPPET_SHA256 or read_live_root(LIVE_SNIPPET.read_bytes()) != str(OLD_ROOT):
            raise ValueError("Live Review snippet changed immediately before switch")
        if tree_sha256(file_rows(OLD_ROOT)) != old_tree:
            raise ValueError("Previous immutable Review root changed immediately before switch")
        if file_rows(NEW_ROOT) != new_rows or sha256_file(NEW_ROOT / "RELEASE_MANIFEST.json") != manifest_sha256:
            raise ValueError("Staged immutable target changed immediately before switch")
        if protected_hashes() != release_manifest["protected"]:
            raise ValueError("Protected component changed immediately before switch")

        write_atomic(LIVE_SNIPPET, after, before_stat.st_mode & 0o7777, before_stat.st_uid, before_stat.st_gid)
        switched = True
        command("nginx", "-t")
        command("systemctl", "reload", "nginx")
        command("systemctl", "is-active", "--quiet", "nginx")
        if sha256_file(LIVE_SNIPPET) != after_sha256 or read_live_root(LIVE_SNIPPET.read_bytes()) != str(NEW_ROOT):
            raise ValueError("Live Review snippet does not match the switched immutable root")
        public_check = verify_public_delivery()
        switched_at = utc_now()
        published = dict(state)
        published.update({"status": "PUBLISHED_EARLY_DEMO_PUBLIC_QA_PENDING", "switched_at": switched_at, "public_check": public_check})
        docs_changed = True
        docs_hashes = append_ops_docs(published)
        published["ops_docs_sha256"] = docs_hashes
        if protected_hashes() != release_manifest["protected"]:
            raise ValueError("Protected component changed after publication")
        write_json(BACKUP / "PUBLISHED.json", published, exclusive=True)
        print(json.dumps(published, ensure_ascii=False, sort_keys=True))
        return 0
    except Exception:
        if docs_changed:
            write_atomic(SERVICE_DOC, (BACKUP / "superflight-studio.md.before-music-performance-v001").read_bytes(), SERVICE_DOC.stat().st_mode & 0o7777, SERVICE_DOC.stat().st_uid, SERVICE_DOC.stat().st_gid)
            write_atomic(CHANGELOG, (BACKUP / "CHANGELOG.md.before-music-performance-v001").read_bytes(), CHANGELOG.stat().st_mode & 0o7777, CHANGELOG.stat().st_uid, CHANGELOG.stat().st_gid)
        if switched:
            rollback_snippet(before, before_stat)
        raise


if __name__ == "__main__":
    raise SystemExit(main())
