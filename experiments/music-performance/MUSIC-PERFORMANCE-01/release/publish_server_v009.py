#!/usr/bin/env python3
"""Publish exact MUSIC-PERFORMANCE-01 v009 through the serialized Review root switch."""

from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import tarfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePosixPath

import publish_server_v002 as H


PRODUCT_COMMIT = "2cfdf335889b07c7814dffc3e98f1f91025d9929"
PRODUCT_TREE = "014619ce3353929250df914a137492b34c146a5f"
RUNTIME_SUBTREE = "51db4716924e9acd316dc2eea348d7037d729a85"
AUDIO_COMMIT = "73d7a322b0453e677caae08586ccd33995e912b0"
AUDIO_ALLOWLIST = "19859654bee6fdc29034d8d3869a3577b0105c73a1911bc2842d7ba1d3857504"
QA_COMMIT = "9d3a3cff0f5503f292a5e1fcc7244cbd294d0de4"
QA_VERDICT = "STAGED_V009_R9_PASS_WITH_LIMITATIONS"
RIGHTS_SENTINEL = "Sentinel_1eca83e9bd7c8191a633985dab7412d1"
PUBLIC_GO = "Sentinel_ae4c1dfbe8e0819195b0c6fc030e28e0"

PAYLOAD_MANIFEST_SHA256 = "738720e573d03712c8acf08be3d0800660eb67a1cc371baba56b45ca99dd2684"
PAYLOAD_TAR_SHA256 = "c5a2ec264bd22d9b26b1a4d9142545fc4bcb2462ff34af24ae71276974df5a63"
PUBLIC_PAYLOAD_TREE = "64a3ef01aca22c2eefb10d939de74ad26de5221c557fe3e99afd50665f68149a"
BUILD_IDENTITY_SHA256 = "79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a"
PAYLOAD_FILES = 861
PAYLOAD_BYTES = 89_982_311

NEW_ROOT = Path("/srv/superflight-review/releases/music-performance-01-v009")
LEAF = PurePosixPath("review/r4d/music-performance-01/v009")
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v009/"
BACKUP = Path("/opt/superflight-studio/backups/review-music-performance-01-v009")
LIVE_SNIPPET = Path("/etc/nginx/snippets/review.locations.conf")
LOCK_PATH = Path("/run/lock/superflight-domain-split.lock")
CATALOGS = {
    PurePosixPath("review/index.html"): 2,
    PurePosixPath("review/r4d/index.html"): 1,
}
V008_LEAF = PurePosixPath("review/r4d/music-performance-01/v008")
V008_IDENTITY_SHA256 = "ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4"
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3", ".png"}
FORBIDDEN_PARTS = {
    "qa", "test", "tests", "source", "sources", "render", "renders", "validation",
    "output", "node_modules", "private", "stems", "banks",
}
FORBIDDEN_SUFFIXES = {".wav", ".ogg", ".flac", ".zip", ".sf2", ".sfz", ".mid", ".midi"}
CARD_RE = re.compile(
    r'<article class="[^"]*catalog-entry[^"]*" data-result="music-performance-01"[^>]*>.*?</article>',
    re.DOTALL,
)
PRIVATE_PATTERNS = {
    "server_path": re.compile(rb"(?<![A-Za-z0-9_])/srv/"),
    "private_route": re.compile(rb"__private-astra__|privateAstraOverlay|PRIVATE LOCAL CANDIDATE|\bK:\\", re.I),
    "local_url": re.compile(rb"localhost|127\.0\.0\.1|file:", re.I),
    "stale_qa": re.compile(
        rb"ba514c7029f0a9af9a552d7d23de0be7e4934916|"
        rb"ANDROID_NOSTORE_CANDIDATE_PASS_WITH_LIMITATIONS|unchanged v002 control",
        re.I,
    ),
    "secret": re.compile(rb"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[0-9A-Z]{16}", re.I),
}


def read_live_root(snippet: bytes) -> Path:
    matches = list(H.ROOT_PATTERN.finditer(snippet))
    if len(matches) != 1:
        raise ValueError(f"Expected one Review root directive, found {len(matches)}")
    return Path(matches[0].group(2).decode("utf-8").strip())


def candidate_snippet(before: bytes, old_root: Path) -> bytes:
    if read_live_root(before) != old_root:
        raise ValueError("Live Review root changed before candidate snippet construction")
    after, count = H.ROOT_PATTERN.subn(
        lambda match: match.group(1) + str(NEW_ROOT).encode("utf-8") + match.group(3), before
    )
    if count != 1 or read_live_root(after) != NEW_ROOT:
        raise ValueError("Could not create root-only Review snippet")
    if after.replace(str(NEW_ROOT).encode(), str(old_root).encode(), 1) != before:
        raise ValueError("Candidate snippet changes bytes other than the Review root literal")
    return after


def replace_one(value: str, pattern: str, replacement: str, label: str) -> str:
    result, count = re.subn(pattern, replacement, value, count=1, flags=re.DOTALL)
    if count != 1:
        raise ValueError(f"Catalog field mismatch: {label}")
    return result


def patch_card(block: str) -> str:
    block = replace_one(block, r'data-version="v008"', 'data-version="v009"', "data-version")
    block = replace_one(
        block,
        r'(<span class="stage-meta" data-field="version">).*?(</span>)',
        r'\1v009 · опубликовано 18.12.2026\2',
        "version text",
    )
    block = replace_one(
        block,
        r'(<p data-field="description">).*?(</p>)',
        r'\1Music Performance-01 · шесть полных Astra-уровней и три контрольных произведения.\2',
        "description",
    )
    block = replace_one(
        block,
        r'(<p data-field="work">).*?(</p>)',
        r'\1Работа: public runtime derivatives; default — Shchedryk Industrial; слуховая приёмка не заявлена.\2',
        "work",
    )
    block = replace_one(
        block,
        r'(<p data-field="publication">).*?(</p>)',
        r'\1Публикация: отдельная immutable v009 после independent staged PASS. Физический телефон, проводные наушники и аппаратная latency не проверены.\2',
        "publication",
    )
    block = replace_one(
        block,
        r'(<p class="catalog-checked" data-field="checked">).*?(</p>)',
        r'\1Сверено: <time datetime="2026-12-18">18.12.2026</time>.\2',
        "checked",
    )
    block = replace_one(
        block,
        r'href="/review/r4d/music-performance-01/v008/"',
        'href="/review/r4d/music-performance-01/v009/"',
        "current URL",
    )
    return block


def patch_catalog(relative: PurePosixPath, payload: bytes, expected_cards: int) -> bytes:
    text = payload.decode("utf-8")
    text, count = CARD_RE.subn(lambda match: patch_card(match.group(0)), text)
    if count != expected_cards:
        raise ValueError(f"Unexpected Music current-card count in {relative}: {count}")
    if relative == PurePosixPath("review/r4d/index.html"):
        old_summary = "<summary>История Music Performance · v007, v006, v005, v004, v002 и ранний прототип v001</summary>"
        new_summary = "<summary>История Music Performance · v008, v007, v006, v005, v004, v002 и ранний прототип v001</summary>"
        if text.count(old_summary) != 1:
            raise ValueError("Music history summary mismatch")
        text = text.replace(old_summary, new_summary, 1)
        marker = '<div class="artifact-grid" id="music-performance-history-items">\n      <article class="artifact-card" data-history="music-performance-01">'
        if text.count(marker) != 1:
            raise ValueError("Music history insertion marker mismatch")
        v008_history = """<div class="artifact-grid" id="music-performance-history-items">
      <article class="artifact-card" data-history="music-performance-01">
        <div class="artifact-top"><span class="stage-meta"><time datetime="2026-12-08">08.12.2026</time> · v008 · ac9f079</span><span class="status">Public QA PASS_WITH_LIMITATIONS</span></div>
        <h3>Dream Piano · v008</h3>
        <p>No-store-safe current-music версия: подготовленные UI bytes, zero post-input requests и три контрольных произведения. Физический Android и проводные наушники не проверялись.</p>
        <div class="artifact-actions"><a href="./music-performance-01/v008/">Открыть сохранённую v008 →</a></div>
      </article>
      <article class="artifact-card" data-history="music-performance-01">"""
        text = text.replace(marker, v008_history, 1)
    return text.encode("utf-8")


def compact(rows: list[dict[str, object]]) -> list[dict[str, object]]:
    return [
        {"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"], "mime": row.get("mime")}
        for row in rows
    ]


def verify_payload_manifest(manifest: dict[str, object], manifest_path: Path, payload_tar: Path) -> list[dict[str, object]]:
    if H.sha256_file(manifest_path) != PAYLOAD_MANIFEST_SHA256:
        raise ValueError("Incoming payload manifest SHA-256 mismatch")
    if H.sha256_file(payload_tar) != PAYLOAD_TAR_SHA256:
        raise ValueError("Incoming payload tar SHA-256 mismatch")
    expected = {
        "schema": "r4d.music-performance.public-payload-manifest.v009",
        "package_id": "MUSIC-PERFORMANCE-01-astra-public-nine-v009",
        "runtime_candidate_commit": PRODUCT_COMMIT,
        "runtime_git_subtree": RUNTIME_SUBTREE,
        "astra_audio_allowlist_sha256": AUDIO_ALLOWLIST,
        "public_file_count": PAYLOAD_FILES,
        "public_total_bytes": PAYLOAD_BYTES,
        "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
        "build_identity_sha256": BUILD_IDENTITY_SHA256,
        "public_url": PUBLIC_URL,
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise ValueError(f"Payload manifest {key} mismatch")
    rows = manifest.get("files")
    if not isinstance(rows, list) or len(rows) != PAYLOAD_FILES:
        raise ValueError("Payload manifest file inventory is incomplete")
    if sum(int(row["bytes"]) for row in rows) != PAYLOAD_BYTES:
        raise ValueError("Payload manifest total byte count mismatch")
    seen: set[str] = set()
    for row in rows:
        path = PurePosixPath(str(row.get("path", "")))
        if path.is_absolute() or ".." in path.parts or not path.parts or str(path) in seen:
            raise ValueError(f"Unsafe or duplicate payload path: {path}")
        seen.add(str(path))
        if path.suffix.lower() not in ALLOWED_SUFFIXES or path.suffix.lower() in FORBIDDEN_SUFFIXES:
            raise ValueError(f"Forbidden public suffix: {path}")
        if any(part.lower() in FORBIDDEN_PARTS for part in path.parts):
            raise ValueError(f"Forbidden public path: {path}")
    required = {
        "build-identity.json", "catalog.json", "package-catalog.json", "NOTICES.json",
        "PUBLIC-ASSET-ALLOWLIST.json",
        *{f"assets/audio/astra-rev5/manifests/{name}.json" for name in (
            "r4d-music-shchedryk-industrial-rev5-01",
            "r4d-music-jingle-western-rev5-01",
            "r4d-music-mozart-power-rev5-01",
            "r4d-music-mozart-orchestra-rev5-01",
            "r4d-music-jingle-swing-rev5-01",
            "r4d-music-dog-waltz-polka-rev5-01",
        )},
    }
    if not required.issubset(seen):
        raise ValueError(f"Required v009 resources are missing: {sorted(required - seen)}")
    return rows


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
                    raise ValueError(f"Payload member has no bytes: {member.name}")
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
    actual = H.file_rows(leaf)
    actual_compact = [
        {"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"], "mime": next(item["mime"] for item in payload_rows if item["path"] == row["path"])}
        for row in actual
    ]
    if actual_compact != payload_rows:
        raise ValueError("Extracted v009 leaf does not match the exact manifest")
    tree_rows = [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in actual]
    if H.tree_sha256(tree_rows) != PUBLIC_PAYLOAD_TREE:
        raise ValueError("Extracted v009 public tree mismatch")
    for row in actual:
        if row["uid"] != 0 or row["gid"] != 0 or row["mode"] != 0o644:
            raise ValueError(f"Invalid public file ownership/mode: {row['path']}")
    for path in leaf.rglob("*"):
        if path.is_dir():
            stat = path.stat()
            if stat.st_uid != 0 or stat.st_gid != 0 or stat.st_mode & 0o7777 != 0o755:
                raise ValueError(f"Invalid public directory ownership/mode: {path}")
        elif path.suffix.lower() in {".html", ".css", ".js", ".json"}:
            data = path.read_bytes()
            for label, pattern in PRIVATE_PATTERNS.items():
                if pattern.search(data):
                    raise ValueError(f"{label} reference in public v009 leaf: {path}")
    identity = json.loads((leaf / "build-identity.json").read_text(encoding="utf-8"))
    if H.sha256_file(leaf / "build-identity.json") != BUILD_IDENTITY_SHA256:
        raise ValueError("Build identity SHA-256 mismatch")
    if identity.get("product", {}).get("commit") != PRODUCT_COMMIT:
        raise ValueError("Build identity Product commit mismatch")
    if identity.get("product", {}).get("git_tree") != PRODUCT_TREE:
        raise ValueError("Build identity Product tree mismatch")
    if identity.get("product", {}).get("runtime_git_subtree") != RUNTIME_SUBTREE:
        raise ValueError("Build identity runtime subtree mismatch")
    if identity.get("audio", {}).get("handoff_commit") != AUDIO_COMMIT:
        raise ValueError("Build identity Audio commit mismatch")
    if identity.get("audio", {}).get("allowlist_sha256") != AUDIO_ALLOWLIST:
        raise ValueError("Build identity Audio allowlist mismatch")
    boundary = identity.get("release_boundary", {})
    if boundary.get("independent_qa") != "pending for this exact candidate" or boundary.get("publication") != "not performed":
        raise ValueError("Staged build identity overstates release state")
    if boundary.get("public_rights_confirmation") != RIGHTS_SENTINEL or boundary.get("public_go") != PUBLIC_GO:
        raise ValueError("Build identity rights/GO mismatch")


def fetch(url: str, retry_http_statuses: tuple[int, ...] = ()) -> tuple[bytes, str, int, dict[str, str]]:
    error: Exception | None = None
    for attempt in range(12):
        request = urllib.request.Request(url, headers={"User-Agent": "MUSIC-PERFORMANCE-01-v009-release/1"})
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                return response.read(), response.geturl(), response.status, {key.lower(): value for key, value in response.headers.items()}
        except urllib.error.HTTPError as current:
            error = current
            if current.code not in retry_http_statuses or attempt == 11:
                raise
            time.sleep(1)
        except Exception as current:
            error = current
            if attempt < 11:
                time.sleep(1)
    assert error is not None
    raise error


def verify_public_delivery(payload_rows: list[dict[str, object]], catalog_hashes: dict[str, str]) -> dict[str, object]:
    nonce = hashlib.sha256(H.utc_now().encode()).hexdigest()[:20]
    mime = {
        ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
        ".json": "application/json", ".mp3": "audio/mpeg", ".png": "image/png",
    }
    verified = []
    for row in payload_rows:
        relative = str(row["path"])
        url = urllib.parse.urljoin(PUBLIC_URL, relative)
        payload, resolved, status, headers = fetch(f"{url}?release_smoke={nonce}", (404, 502, 503, 504))
        parsed = urllib.parse.urlsplit(resolved)
        content_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if status != 200 or parsed.scheme != "https" or parsed.hostname != "superflight.space":
            raise ValueError(f"Unsafe public delivery: {relative}")
        if len(payload) != row["bytes"] or H.sha256_bytes(payload) != row["sha256"]:
            raise ValueError(f"Public bytes mismatch: {relative}")
        if content_type != mime[PurePosixPath(relative).suffix.lower()] or content_type != row["mime"]:
            raise ValueError(f"Public MIME mismatch: {relative} -> {content_type}")
        verified.append(relative)
    for relative, expected_sha in catalog_hashes.items():
        payload, resolved, status, _ = fetch(f"https://superflight.space/{relative}?release_smoke={nonce}", (404, 502, 503, 504))
        if status != 200 or urllib.parse.urlsplit(resolved).hostname != "superflight.space" or H.sha256_bytes(payload) != expected_sha:
            raise ValueError(f"Public catalog mismatch: {relative}")
    v008, resolved, status, _ = fetch(
        f"https://superflight.space/{V008_LEAF}/build-identity.json?release_smoke={nonce}", (404, 502, 503, 504)
    )
    if status != 200 or urllib.parse.urlsplit(resolved).hostname != "superflight.space" or H.sha256_bytes(v008) != V008_IDENTITY_SHA256:
        raise ValueError("Public v008 identity changed")
    for relative in ("source.wav", "source.flac", "private.zip", "qa/report.json", "__private-astra__/catalog.json"):
        try:
            fetch(urllib.parse.urljoin(PUBLIC_URL, relative) + f"?release_smoke={nonce}")
        except urllib.error.HTTPError as current:
            if current.code != 404:
                raise ValueError(f"Excluded path returned {current.code}: {relative}") from current
        else:
            raise ValueError(f"Excluded path is publicly reachable: {relative}")
    return {
        "status": "EXACT_PUBLIC_V009_BYTES_VERIFIED",
        "checked_at": H.utc_now(),
        "resource_count": len(verified),
        "catalog_count": len(catalog_hashes),
        "v008_identity_sha256": V008_IDENTITY_SHA256,
        "excluded_paths_404": 5,
        "https_host": "superflight.space",
    }


def write_rollback(state: dict[str, object]) -> None:
    script = f'''#!/usr/bin/env python3
import fcntl, hashlib, json, os, pathlib, re, subprocess, tempfile
b = pathlib.Path(__file__).resolve().parent
s = json.loads((b / "STATE.json").read_text(encoding="utf-8"))
p = pathlib.Path("{LIVE_SNIPPET}")
lock = pathlib.Path("{LOCK_PATH}").open("a+")
fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
sha = lambda data: hashlib.sha256(data).hexdigest()
root_pattern = re.compile(rb"(?m)^(\\s*root\\s+)([^;\\r\\n]+)(;\\s*)$")
def root(data):
    matches = list(root_pattern.finditer(data)); assert len(matches) == 1
    return matches[0].group(2).decode().strip()
before = (b / "review.locations.conf.before").read_bytes()
live = p.read_bytes()
assert sha(before) == s["previous_snippet_sha256"], "Corrupt rollback snippet"
assert sha(live) == s["published_snippet_sha256"], "Later Review switch; refusing rollback"
assert root(live) == s["root"], "Later Review root; refusing rollback"
assert hashlib.sha256(pathlib.Path(s["root"], "RELEASE_MANIFEST.json").read_bytes()).hexdigest() == s["manifest_sha256"]
subprocess.run(["nginx", "-t"], check=True)
assert sha(p.read_bytes()) == s["published_snippet_sha256"], "Later Review switch; refusing rollback"
stat = p.stat(); fd, temporary = tempfile.mkstemp(prefix=".review-music-v009-rollback-", dir=p.parent)
with os.fdopen(fd, "wb") as stream:
    stream.write(before); stream.flush(); os.fsync(stream.fileno())
os.chmod(temporary, stat.st_mode & 0o7777); os.chown(temporary, stat.st_uid, stat.st_gid); os.replace(temporary, p)
subprocess.run(["nginx", "-t"], check=True)
subprocess.run(["systemctl", "reload", "nginx"], check=True)
subprocess.run(["systemctl", "is-active", "--quiet", "nginx"], check=True)
(b / "ROLLED_BACK.json").write_text(json.dumps({{"status":"ROLLED_BACK","restored_root":s["previous_root"]}}, indent=2) + "\\n", encoding="utf-8")
'''
    path = BACKUP / "rollback.py"
    path.write_text(script, encoding="utf-8", newline="\n")
    path.chmod(0o755)


def rollback_snippet(before: bytes, before_stat: os.stat_result) -> None:
    H.write_atomic(LIVE_SNIPPET, before, before_stat.st_mode & 0o7777, before_stat.st_uid, before_stat.st_gid)
    H.command("nginx", "-t")
    H.command("systemctl", "reload", "nginx")
    H.command("systemctl", "is-active", "--quiet", "nginx")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    parser.add_argument("--payload-tar", required=True, type=Path)
    parser.add_argument("--preflight-only", action="store_true")
    args = parser.parse_args()
    manifest_path = args.payload_manifest.resolve(strict=True)
    payload_tar = args.payload_tar.resolve(strict=True)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    payload_rows = verify_payload_manifest(manifest, manifest_path, payload_tar)

    lock = LOCK_PATH.open("a+")
    fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    before = LIVE_SNIPPET.read_bytes()
    before_stat = LIVE_SNIPPET.stat()
    old_root = read_live_root(before)
    if not old_root.is_dir() or old_root == NEW_ROOT:
        raise ValueError(f"Invalid current Review root: {old_root}")
    if NEW_ROOT.exists() or BACKUP.exists():
        raise FileExistsError("v009 root or backup already exists; refusing duplicate release")
    if (old_root / Path(*LEAF.parts)).exists():
        raise FileExistsError("v009 leaf already exists in current Review root")
    after = candidate_snippet(before, old_root)
    after_sha256 = H.sha256_bytes(after)
    before_sha256 = H.sha256_bytes(before)
    H.command("nginx", "-t")
    H.command("systemctl", "is-active", "--quiet", "nginx")

    old_rows = H.file_rows(old_root)
    old_dirs = H.directory_rows(old_root)
    old_manifest = H.assert_current_manifest(old_root, old_rows, old_dirs)
    old_manifest_sha256 = H.sha256_file(old_root / "RELEASE_MANIFEST.json")
    old_tree = H.tree_sha256(old_rows)
    v008_identity = old_root / Path(*V008_LEAF.parts) / "build-identity.json"
    if not v008_identity.is_file() or H.sha256_file(v008_identity) != V008_IDENTITY_SHA256:
        raise ValueError("Immutable v008 identity is absent or changed")
    protected = H.protected_hashes()
    catalog_projection: dict[str, dict[str, object]] = {}
    for relative, expected_cards in CATALOGS.items():
        path = old_root / Path(*relative.parts)
        source = path.read_bytes()
        projected = patch_catalog(relative, source, expected_cards)
        catalog_projection[str(relative)] = {
            "before_sha256": H.sha256_bytes(source),
            "before_bytes": len(source),
            "after_sha256": H.sha256_bytes(projected),
            "after_bytes": len(projected),
        }
    old_bytes = sum(int(row["bytes"]) for row in old_rows)
    usage = shutil.disk_usage(NEW_ROOT.parent)
    required = old_bytes + PAYLOAD_BYTES + 512 * 1024 * 1024
    if usage.free < required:
        raise OSError("Insufficient free space for independent immutable Review root")
    if args.preflight_only:
        print(json.dumps({
            "status": "PREFLIGHT_PASS",
            "product_commit": PRODUCT_COMMIT,
            "runtime_subtree": RUNTIME_SUBTREE,
            "audio_commit": AUDIO_COMMIT,
            "qa_commit": QA_COMMIT,
            "qa_verdict": QA_VERDICT,
            "payload_manifest_sha256": PAYLOAD_MANIFEST_SHA256,
            "payload_tar_sha256": PAYLOAD_TAR_SHA256,
            "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
            "build_identity_sha256": BUILD_IDENTITY_SHA256,
            "previous_root": str(old_root),
            "previous_release": old_manifest.get("release"),
            "previous_snippet_sha256": before_sha256,
            "previous_manifest_sha256": old_manifest_sha256,
            "previous_tree_sha256": old_tree,
            "previous_files": len(old_rows),
            "previous_bytes": old_bytes,
            "catalogs": catalog_projection,
            "new_root": str(NEW_ROOT),
            "backup": str(BACKUP),
            "public_url": PUBLIC_URL,
            "free_bytes": usage.free,
            "required_bytes": required,
            "protected": protected,
        }, ensure_ascii=False, sort_keys=True))
        return 0

    staging = NEW_ROOT.parent / f".staging-music-performance-01-v009-{os.getpid()}"
    if staging.exists():
        raise FileExistsError(f"Refusing existing staging path: {staging}")
    switched = False
    try:
        H.command("cp", "-a", "--reflink=never", str(old_root), str(staging))
        if H.file_rows(staging) != old_rows or H.directory_rows(staging) != old_dirs:
            raise ValueError("Active Review root was not preserved byte/metadata-identically")
        leaf = staging / Path(*LEAF.parts)
        leaf.mkdir(parents=True)
        for directory in (leaf.parent, leaf):
            os.chmod(directory, 0o755)
            os.chown(directory, 0, 0)
        extract_payload(payload_tar, leaf)
        verify_leaf(leaf, payload_rows)

        changed_existing = []
        catalog_hashes: dict[str, str] = {}
        for relative, expected_cards in CATALOGS.items():
            path = staging / Path(*relative.parts)
            before_catalog = path.read_bytes()
            expected_before = catalog_projection[str(relative)]["before_sha256"]
            if H.sha256_bytes(before_catalog) != expected_before:
                raise ValueError(f"Catalog changed during staging: {relative}")
            after_catalog = patch_catalog(relative, before_catalog, expected_cards)
            stat = path.stat()
            H.write_atomic(path, after_catalog, stat.st_mode & 0o7777, stat.st_uid, stat.st_gid)
            after_catalog_sha = H.sha256_bytes(after_catalog)
            catalog_hashes[str(relative)] = after_catalog_sha
            changed_existing.append({
                "path": str(relative),
                "before_sha256": expected_before,
                "before_bytes": len(before_catalog),
                "after_sha256": after_catalog_sha,
                "after_bytes": len(after_catalog),
            })

        new_rows = H.file_rows(staging)
        new_dirs = H.directory_rows(staging)
        old_by_path = {str(row["path"]): row for row in old_rows}
        new_by_path = {str(row["path"]): row for row in new_rows}
        catalog_paths = {str(path) for path in CATALOGS}
        for path, row in old_by_path.items():
            if path not in catalog_paths and new_by_path.get(path) != row:
                raise ValueError(f"Inherited Review file changed unexpectedly: {path}")
        if {path for path in catalog_paths if new_by_path.get(path) != old_by_path.get(path)} != catalog_paths:
            raise ValueError("Expected catalog files were not the only changed inherited files")
        expected_new = {f"{LEAF}/{row['path']}" for row in payload_rows}
        if set(new_by_path) - set(old_by_path) != expected_new:
            raise ValueError("Staged Review root contains unexpected new paths")
        if any(new_dirs.get(path) != row for path, row in old_dirs.items()):
            raise ValueError("Inherited Review directory metadata changed")

        release_manifest = {
            "release": "music-performance-01-v009",
            "previous_root": str(old_root),
            "previous_release": old_manifest.get("release"),
            "previous_manifest_sha256": old_manifest_sha256,
            "baseline_sha256": old_tree,
            "package": {
                "product_commit": PRODUCT_COMMIT,
                "product_tree": PRODUCT_TREE,
                "runtime_subtree": RUNTIME_SUBTREE,
                "audio_commit": AUDIO_COMMIT,
                "audio_allowlist_sha256": AUDIO_ALLOWLIST,
                "qa_commit": QA_COMMIT,
                "qa_verdict": QA_VERDICT,
                "rights_confirmation": RIGHTS_SENTINEL,
                "public_go": PUBLIC_GO,
                "leaf": str(LEAF),
                "public_url": PUBLIC_URL,
                "payload_manifest_sha256": PAYLOAD_MANIFEST_SHA256,
                "payload_tar_sha256": PAYLOAD_TAR_SHA256,
                "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
                "build_identity_sha256": BUILD_IDENTITY_SHA256,
                "files": payload_rows,
            },
            "published_files": new_rows,
            "published_dirs": new_dirs,
            "changed_existing": changed_existing,
            "protected": protected,
        }
        H.write_json(staging / "RELEASE_MANIFEST.json", release_manifest)
        os.chmod(staging / "RELEASE_MANIFEST.json", 0o644)
        os.chown(staging / "RELEASE_MANIFEST.json", 0, 0)
        manifest_sha256 = H.sha256_file(staging / "RELEASE_MANIFEST.json")
        new_tree = H.tree_sha256(new_rows)
        os.rename(staging, NEW_ROOT)
        if H.file_rows(NEW_ROOT) != new_rows or H.directory_rows(NEW_ROOT) != new_dirs:
            raise ValueError("Immutable v009 root changed after staging rename")

        BACKUP.mkdir(mode=0o700)
        (BACKUP / "review.locations.conf.before").write_bytes(before)
        (BACKUP / "candidate.locations.conf").write_bytes(after)
        shutil.copy2(manifest_path, BACKUP / "public-payload-manifest.json")
        shutil.copy2(payload_tar, BACKUP / "public-payload.tar")
        for relative in CATALOGS:
            safe = str(relative).replace("/", "__")
            (BACKUP / f"{safe}.before").write_bytes((old_root / Path(*relative.parts)).read_bytes())
            (BACKUP / f"{safe}.after").write_bytes((NEW_ROOT / Path(*relative.parts)).read_bytes())
        state = {
            "status": "STAGED",
            "go": "MUSIC-REV5-V009-R9-RELEASE-NOW-ONCE",
            "product_commit": PRODUCT_COMMIT,
            "runtime_subtree": RUNTIME_SUBTREE,
            "audio_commit": AUDIO_COMMIT,
            "qa_commit": QA_COMMIT,
            "qa_verdict": QA_VERDICT,
            "previous_root": str(old_root),
            "previous_release": old_manifest.get("release"),
            "root": str(NEW_ROOT),
            "url": PUBLIC_URL,
            "previous_snippet_sha256": before_sha256,
            "published_snippet_sha256": after_sha256,
            "previous_manifest_sha256": old_manifest_sha256,
            "manifest_sha256": manifest_sha256,
            "baseline_tree_sha256": old_tree,
            "release_tree_sha256": new_tree,
            "payload_manifest_sha256": PAYLOAD_MANIFEST_SHA256,
            "payload_tar_sha256": PAYLOAD_TAR_SHA256,
            "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
            "build_identity_sha256": BUILD_IDENTITY_SHA256,
            "files": len(new_rows),
            "bytes": sum(int(row["bytes"]) for row in new_rows),
            "added": len(payload_rows),
            "preserved": len(old_rows) - len(CATALOGS),
            "changed_existing": changed_existing,
            "catalogs": catalog_hashes,
            "protected": protected,
            "staged_at": H.utc_now(),
        }
        H.write_json(BACKUP / "STATE.json", state)
        write_rollback(state)

        if H.sha256_bytes(LIVE_SNIPPET.read_bytes()) != before_sha256 or read_live_root(LIVE_SNIPPET.read_bytes()) != old_root:
            raise ValueError("Live Review snippet changed immediately before switch")
        if H.tree_sha256(H.file_rows(old_root)) != old_tree:
            raise ValueError("Previous Review root changed immediately before switch")
        if H.file_rows(NEW_ROOT) != new_rows or H.sha256_file(NEW_ROOT / "RELEASE_MANIFEST.json") != manifest_sha256:
            raise ValueError("Immutable v009 root changed immediately before switch")
        if H.protected_hashes() != protected:
            raise ValueError("Protected server component changed before switch")

        H.write_atomic(LIVE_SNIPPET, after, before_stat.st_mode & 0o7777, before_stat.st_uid, before_stat.st_gid)
        switched = True
        H.command("nginx", "-t")
        H.command("systemctl", "reload", "nginx")
        H.command("systemctl", "is-active", "--quiet", "nginx")
        if H.sha256_file(LIVE_SNIPPET) != after_sha256 or read_live_root(LIVE_SNIPPET.read_bytes()) != NEW_ROOT:
            raise ValueError("Live Review snippet does not match v009 root")
        public_check = verify_public_delivery(payload_rows, catalog_hashes)
        if H.protected_hashes() != protected:
            raise ValueError("Protected server component changed after publication")
        published = dict(state)
        published.update({
            "status": "PUBLISHED_REVIEW_PUBLIC_QA_PENDING",
            "switched_at": H.utc_now(),
            "public_check": public_check,
        })
        H.write_json(BACKUP / "PUBLISHED.json", published, exclusive=True)
        print(json.dumps(published, ensure_ascii=False, sort_keys=True))
        return 0
    except Exception:
        if switched:
            rollback_snippet(before, before_stat)
        elif staging.exists() and not NEW_ROOT.exists():
            shutil.rmtree(staging)
        raise


if __name__ == "__main__":
    raise SystemExit(main())
