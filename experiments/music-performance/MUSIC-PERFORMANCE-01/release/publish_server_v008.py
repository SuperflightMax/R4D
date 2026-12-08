#!/usr/bin/env python3
"""Publish no-store-safe MUSIC-PERFORMANCE-01 v008."""

from __future__ import annotations

import argparse
import fcntl
import json
import os
import re
import shutil
import subprocess
import tempfile
import urllib.error
import urllib.parse
from pathlib import Path, PurePosixPath

import publish_server_v002 as H


CANDIDATE = "ac9f079a3feabc39a09d5b5bdb02b54d55a32aab"
RUNTIME_SUBTREE = "6aab085a3ac31b04beeb60297d5c8d07e8af232f"
AUDIO_COMMIT = "a77090630eabaac52ff322906911543e8b0ed8f1"
AUDIO_PACKAGE_ID = "r4d-music-mountain-king-rev3-comparison-01"
PUBLIC_PAYLOAD_TREE = "b3481df87a399feada65b583c4ba97006943b6c969a3549a6f4ca1b3f189070f"
BUILD_IDENTITY_SHA256 = "ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4"
PAYLOAD_TAR_SHA256 = "9fb0ca90cd45d4a8fd315bcaffa11ea94ab012f743a7aa513e497200bfda16d5"
PAYLOAD_FILES = 305
PAYLOAD_BYTES = 35_543_417

EXPECTED_OLD_SNIPPET_SHA256 = "698c3264d6d7398f224bb94cab30db7d3da562b6037c0f7dd3924a917e7bda4d"
OLD_ROOT = Path("/srv/superflight-review/releases/music-performance-01-v007")
OLD_MANIFEST_SHA256 = "60a1676a30d4a57a795e753bb186681573c44e15a0013a29abca4120cfe26450"
OLD_TREE_SHA256 = "8b5700d9b1ae0ce0c04772d87387852df2d704141038d245e0f92eaa8c284a15"
NEW_ROOT = Path("/srv/superflight-review/releases/music-performance-01-v008")
LEAF = PurePosixPath("review/r4d/music-performance-01/v008")
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v008/"
LISTEN_URL = PUBLIC_URL + "listen/"
BACKUP = Path("/opt/superflight-studio/backups/review-music-performance-01-v008")
LIVE_SNIPPET = Path("/etc/nginx/snippets/review.locations.conf")
LOCK_PATH = Path("/run/lock/superflight-domain-split.lock")
SERVICE_DOC = Path("/home/sf/assistant-context/vps/services/superflight-studio.md")
CHANGELOG = Path("/home/sf/assistant-context/vps/CHANGELOG.md")

V001 = {
    "leaf": PurePosixPath("review/r4d/music-performance-01/v001"),
    "tree": "7919abe68897b93c4fd561f54315663132c0a5d61b8f82d5095dbfe82f5db662",
    "identity": "b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e",
}
V002 = {
    "leaf": PurePosixPath("review/r4d/music-performance-01/v002"),
    "tree": "79190ab2b4ba95cc7805b1a6e4b8c9d8a4fefe71715789bc42039dd994392096",
    "identity": "12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02",
}
V004 = {
    "leaf": PurePosixPath("review/r4d/music-performance-01/v004"),
    "tree": "f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6",
    "identity": "6379b958ce601b099aa0f0837c479c9e62bf0bcbaf47840b77a5e924504443f7",
}
V005 = {
    "leaf": PurePosixPath("review/r4d/music-performance-01/v005"),
    "tree": "a49a49c772e2a1bcc244760a6da375c766456ac6d038c2585da927541e6ff865",
    "identity": "38d9c9e852a9c60e8f55ce5de5e1d55232d0942b5c6c093e77aafdb2f63f1426",
}
V006 = {
    "leaf": PurePosixPath("review/r4d/music-performance-01/v006"),
    "tree": "0a114b5d0c17ae73c4fc7c1c8d37f60c4ad0f10103e28c7f21b8edf9eb664e86",
    "identity": "d7abac067c33e513c336f1d1be2765351741c6b46a8c2cad7e3dcac296061112",
}
V007 = {
    "leaf": PurePosixPath("review/r4d/music-performance-01/v007"),
    "tree": "05aeee55612578f5af6361c6537f5b39c4966d0f92515fba9eb7daf826597e7f",
    "identity": "57eb9750a4e1bf5735282e25a675588d2f4d0e7fefd3cee4d0edea707cd14a2a",
}
CATALOGS = {
    PurePosixPath("review/index.html"): (2, "50c05e4b3ea3f30b24f3c548697a9a1d07d23daf1ba3f9cc97742a2958f7be64"),
    PurePosixPath("review/r4d/index.html"): (1, "3bef73bf808de14d592f7c59307f467827122f76ddfd73b3ecc53c1be1dc0712"),
}
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3", ".png"}
FORBIDDEN_PARTS = {"qa", "test", "tests", "source", "sources", "render", "renders", "validation", "output", "node_modules"}
EXPECTED_PRELOAD_PATHS = {
    "assets/ui/rev2/observatory-screen-master.png",
    "assets/ui/rev2/sprites/short-normal.png",
    "assets/ui/rev2/sprites/short-down.png",
    "assets/ui/rev2/sprites/hold-normal.png",
    "assets/ui/rev2/sprites/hold-active.png",
    "assets/ui/rev2/sprites/hold-release.png",
    "assets/ui/rev2/sprites/success-consumed.png",
    "assets/ui/rev2/sprites/short-miss.png",
    "assets/ui/rev2/sprites/empty-tap.png",
    "assets/ui/rev2/sprites/contact-left.png",
    "assets/ui/rev2/sprites/contact-right.png",
    "assets/ui/rev2/sprites/contact-two-finger.png",
    "assets/ui/rev2/sprites/interrupted-sigil.png",
}
CARD_RE = re.compile(
    r'<article class="[^"]*catalog-entry[^"]*" data-result="music-performance-01"[^>]*>.*?</article>',
    re.DOTALL,
)


def read_live_root(snippet: bytes) -> str:
    matches = list(H.ROOT_PATTERN.finditer(snippet))
    if len(matches) != 1:
        raise ValueError(f"Expected one Review root directive, found {len(matches)}")
    return matches[0].group(2).decode("utf-8").strip()


def candidate_snippet(before: bytes) -> bytes:
    if read_live_root(before) != str(OLD_ROOT):
        raise ValueError("Live Review root is not the pinned previous immutable release")
    after, count = H.ROOT_PATTERN.subn(
        lambda match: match.group(1) + str(NEW_ROOT).encode() + match.group(3), before
    )
    if count != 1 or read_live_root(after) != str(NEW_ROOT):
        raise ValueError("Could not create a root-only Review snippet")
    if after.replace(str(NEW_ROOT).encode(), str(OLD_ROOT).encode(), 1) != before:
        raise ValueError("Candidate Review snippet changes bytes other than the root literal")
    return after


def replace_one(value: str, pattern: str, replacement: str, label: str) -> str:
    result, count = re.subn(pattern, replacement, value, count=1, flags=re.DOTALL)
    if count != 1:
        raise ValueError(f"Catalog field mismatch: {label}")
    return result


def patch_card(block: str) -> str:
    block = replace_one(block, r'data-version="v007"', 'data-version="v008"', "data-version")
    block = replace_one(
        block,
        r'(<span class="stage-meta" data-field="version">).*?(</span>)',
        r'\1v008 · опубликовано 08.12.2026\2',
        "version text",
    )
    block = replace_one(
        block,
        r'(<p data-field="description">).*?(</p>)',
        r'\1Music Performance-01 · no-store-safe prepared UI state bytes.\2',
        "description",
    )
    block = replace_one(
        block,
        r'(<p data-field="work">).*?(</p>)',
        r'\1Работа: current выбран Максом; 13 UI PNG декодируются до transport, игровые состояния используют подготовленные data/blob bytes.\2',
        "work",
    )
    block = replace_one(
        block,
        r'(<p data-field="publication">).*?(</p>)',
        r'\1Публикация: отдельная immutable v008 после no-store candidate gate. Failed v007/v006/v005 сохранены в истории; физический Android и проводные наушники не проверены.\2',
        "publication",
    )
    block = replace_one(
        block,
        r'href="/review/r4d/music-performance-01/v007/"',
        'href="/review/r4d/music-performance-01/v008/"',
        "current URL",
    )
    return block


def patch_catalog(relative: PurePosixPath, payload: bytes, expected_cards: int) -> bytes:
    text = payload.decode("utf-8")
    text, count = CARD_RE.subn(lambda match: patch_card(match.group(0)), text)
    if count != expected_cards:
        raise ValueError(f"Unexpected Music current-card count in {relative}: {count}")
    if relative == PurePosixPath("review/r4d/index.html"):
        old_summary = "<summary>История Music Performance · v006, v005, v004, v002 и ранний прототип v001</summary>"
        new_summary = "<summary>История Music Performance · v007, v006, v005, v004, v002 и ранний прототип v001</summary>"
        if text.count(old_summary) != 1:
            raise ValueError("Music history summary mismatch")
        text = text.replace(old_summary, new_summary, 1)
        marker = '<div class="artifact-grid" id="music-performance-history-items">\n      <article class="artifact-card" data-history="music-performance-01">'
        if text.count(marker) != 1:
            raise ValueError("Music history insertion marker mismatch")
        v007_history = """<div class="artifact-grid" id="music-performance-history-items">
      <article class="artifact-card" data-history="music-performance-01">
        <div class="artifact-top"><span class="stage-meta"><time datetime="2026-12-08">08.12.2026</time> · v007 · 014b175</span><span class="status status-partial">Public QA FAIL · no-store state GET</span></div>
        <h3>Dream Piano · v007</h3>
        <p>Packaging, Start, touch и audio прошли, но shared Cache-Control: no-store вызвал семь UI PNG GET после gameplay input. Версия сохранена immutable; cache policy не менялся.</p>
        <div class="artifact-actions"><a href="./music-performance-01/v007/">Открыть сохранённую v007 →</a></div>
      </article>
      <article class="artifact-card" data-history="music-performance-01">"""
        text = text.replace(marker, v007_history, 1)
    if "music-performance-01/v008/" not in text or "Rev3 пока недоступна" in text:
        raise ValueError(f"Catalog did not reach the v008 state: {relative}")
    return text.encode("utf-8")


def compact_rows(root: Path) -> list[dict[str, object]]:
    return [
        {"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]}
        for row in H.file_rows(root)
    ]


def verify_payload_manifest(manifest: dict, payload_tar: Path) -> None:
    expected = {
        "runtime_candidate_commit": CANDIDATE,
        "runtime_git_subtree": RUNTIME_SUBTREE,
        "audio_commit": AUDIO_COMMIT,
        "audio_package_id": AUDIO_PACKAGE_ID,
        "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
        "build_identity_sha256": BUILD_IDENTITY_SHA256,
        "public_file_count": PAYLOAD_FILES,
        "public_total_bytes": PAYLOAD_BYTES,
        "public_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise ValueError(f"Payload manifest {key} mismatch")
    if H.sha256_file(payload_tar) != PAYLOAD_TAR_SHA256:
        raise ValueError("Incoming payload tar SHA-256 mismatch")
    files = manifest.get("files")
    if not isinstance(files, list) or len(files) != PAYLOAD_FILES:
        raise ValueError("Payload manifest file inventory is incomplete")
    preload_contract = set(manifest.get("runtime_ui_preload_contract", []))
    if manifest.get("runtime_ui_preload_contract_complete") is not True or preload_contract != EXPECTED_PRELOAD_PATHS:
        raise ValueError("Payload manifest does not pin the exact complete runtime UI preload contract")
    declared_paths = {str(row.get("path", "")) for row in files}
    missing_preload = sorted(EXPECTED_PRELOAD_PATHS - declared_paths)
    if missing_preload:
        raise ValueError(f"Public allowlist omits runtime UI preload dependencies: {missing_preload}")
    if H.tree_sha256(files) != PUBLIC_PAYLOAD_TREE:
        raise ValueError("Payload manifest tree mismatch")
    seen: set[str] = set()
    for row in files:
        path = PurePosixPath(str(row.get("path", "")))
        if path.is_absolute() or ".." in path.parts or not path.parts or str(path) in seen:
            raise ValueError(f"Unsafe or duplicate payload path: {path}")
        seen.add(str(path))
        if path.suffix.lower() not in ALLOWED_SUFFIXES:
            raise ValueError(f"Forbidden public suffix: {path}")
        if any(part.lower() in FORBIDDEN_PARTS for part in path.parts):
            raise ValueError(f"Forbidden public path: {path}")


def verify_leaf(leaf: Path, payload_rows: list[dict[str, object]]) -> None:
    expected = [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in payload_rows]
    actual = compact_rows(leaf)
    if actual != expected or H.tree_sha256(actual) != PUBLIC_PAYLOAD_TREE:
        raise ValueError("Extracted public leaf does not match exact payload bytes")
    for row in H.file_rows(leaf):
        if row["uid"] != 0 or row["gid"] != 0 or row["mode"] != 0o644:
            raise ValueError(f"Invalid public file ownership/mode: {row['path']}")
    for path in leaf.rglob("*"):
        if path.is_dir():
            stat = path.stat()
            if stat.st_uid != 0 or stat.st_gid != 0 or stat.st_mode & 0o7777 != 0o755:
                raise ValueError(f"Invalid public directory ownership/mode: {path}")
    needles = (b"localhost", b"127.0.0.1", b"file://", b"e:\\\\", b"k:\\\\")
    for path in leaf.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".html", ".css", ".js", ".json"}:
            lowered = path.read_bytes().lower()
            if any(needle in lowered for needle in needles):
                raise ValueError(f"Private/local reference in public leaf: {path}")


def verify_preserved_leaf(root: Path, contract: dict[str, object]) -> None:
    leaf = root / Path(*PurePosixPath(str(contract["leaf"])).parts)
    if H.tree_sha256(H.file_rows(leaf)) != contract["tree"]:
        raise ValueError(f"Preserved leaf tree mismatch: {contract['leaf']}")
    if H.sha256_file(leaf / "build-identity.json") != contract["identity"]:
        raise ValueError(f"Preserved leaf identity mismatch: {contract['leaf']}")


def verify_public_delivery(manifest: dict) -> dict[str, object]:
    nonce = H.sha256_bytes(H.utc_now().encode())[:20]
    transition = (404, 502, 503, 504)
    verified = []
    for row in manifest["files"]:
        relative = urllib.parse.quote(str(row["path"]), safe="/")
        url = urllib.parse.urljoin(PUBLIC_URL, relative) + f"?release_smoke={nonce}"
        payload, resolved, status, headers = H.fetch(url, transition)
        parsed = urllib.parse.urlsplit(resolved)
        content_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if status != 200 or parsed.scheme != "https" or parsed.hostname != "superflight.space":
            raise ValueError(f"Unsafe or failed public resource: {row['path']}")
        if len(payload) != row["bytes"] or H.sha256_bytes(payload) != row["sha256"]:
            raise ValueError(f"Public resource bytes mismatch: {row['path']}")
        if content_type != row["mime"]:
            raise ValueError(f"Public MIME mismatch for {row['path']}: {content_type}")
        if row["path"] == "build-identity.json" and headers.get("cache-control") != "no-store":
            raise ValueError("Review build identity lost the no-store header")
        verified.append(str(row["path"]))

    for version, contract in (("v001", V001), ("v002", V002), ("v004", V004), ("v005", V005), ("v006", V006), ("v007", V007)):
        url = f"https://superflight.space/review/r4d/music-performance-01/{version}/build-identity.json?release_smoke={nonce}"
        payload, resolved, status, _ = H.fetch(url, transition)
        if status != 200 or H.sha256_bytes(payload) != contract["identity"] or urllib.parse.urlsplit(resolved).hostname != "superflight.space":
            raise ValueError(f"Preserved public {version} identity mismatch")

    for url in ("https://superflight.space/review/", "https://superflight.space/review/r4d/"):
        payload, resolved, status, _ = H.fetch(url + f"?release_smoke={nonce}", transition)
        if status != 200 or urllib.parse.urlsplit(resolved).hostname != "superflight.space":
            raise ValueError(f"Catalog request failed: {url}")
        text = payload.decode("utf-8")
        if "/review/r4d/music-performance-01/v008/" not in text or "Rev3 пока недоступна" in text:
            raise ValueError(f"Catalog did not publish v008: {url}")
    excluded = (
        "qa/rev3/REPORT.md", "test/rev3-product.test.js", "source.wav", "source.ogg",
        "listen/comparison/render-control.html", "listen/comparison/render-control.js",
        "listen/validation/validation-report.json", ".git/config", "package.json",
    )
    for relative in excluded:
        try:
            H.fetch(urllib.parse.urljoin(PUBLIC_URL, relative) + f"?release_smoke={nonce}")
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise ValueError(f"Excluded path returned {error.code}: {relative}") from error
        else:
            raise ValueError(f"Excluded public path is reachable: {relative}")
    return {
        "status": "EXACT_PUBLIC_BYTES_AND_CATALOG_VERIFIED",
        "checked_at": H.utc_now(),
        "base_url": PUBLIC_URL,
        "listen_url": LISTEN_URL,
        "resource_count": len(verified),
        "excluded_paths_404": len(excluded),
        "preserved_versions": ["v001", "v002", "v004", "v005", "v006", "v007"],
    }


def append_ops_docs(published: dict[str, object]) -> dict[str, str]:
    before_service = BACKUP / "superflight-studio.md.before-music-performance-v008"
    before_change = BACKUP / "CHANGELOG.md.before-music-performance-v008"
    before_service.write_bytes(SERVICE_DOC.read_bytes())
    before_change.write_bytes(CHANGELOG.read_bytes())
    timestamp = str(published["switched_at"])
    service_entry = f"""

## MUSIC-PERFORMANCE-01 v008 no-store-safe Review release — 2026-12-08

Direct order `DREAM-PIANO-V004-ANDROID-START-ONCE`. Exact runtime `{CANDIDATE}` / subtree `{RUNTIME_SUBTREE}`; current music remains Max-selected and unchanged. The exact 13-path UI contract is complete and the runtime installs prepared data/blob-backed state bytes before transport, avoiding shared no-store state fetches after input. Game at `{PUBLIC_URL}`; historical listener at `{LISTEN_URL}`, with A/B not integrated into the game. Immutable root `{NEW_ROOT}`; failed v007 root `{OLD_ROOT}` retained. Public leaf: {PAYLOAD_FILES} allowlisted files, {PAYLOAD_BYTES} bytes, tree `{PUBLIC_PAYLOAD_TREE}`. Canonical catalogs were updated while v001/v002/v004/v005/v006/v007 and foreign catalog content remain preserved.

Only the Review snippet root literal changed atomically after full-root clone, guarded catalog patch, manifest/protected checks, nginx validation and exact anonymous HTTPS byte/MIME checks. Fresh guarded rollback `{BACKUP}/rollback.py`. Production containers, DNS, permissions, sessions/DB, host keys and foreign Review routes/releases were not changed. Physical Android, wired headphones and hardware DAC latency remain unverified.
""".encode("utf-8")
    change_entry = f"""

## {timestamp} — MUSIC-PERFORMANCE-01 v008 no-store-safe Review release

- Published exact runtime `{CANDIDATE}` and complete 13-path prepared UI state contract at `{PUBLIC_URL}`; current music unchanged.
- {PAYLOAD_FILES} allowlisted files; tree `{PUBLIC_PAYLOAD_TREE}`; catalog and anonymous HTTPS byte/MIME checks passed.
- Failed v007/v006/v005 and immutable v001/v002/v004 retained; guarded rollback `{BACKUP}`. No shared cache-policy, production container, DNS, permission, host-key or foreign-route changes.
""".encode("utf-8")
    for path, addition in ((SERVICE_DOC, service_entry), (CHANGELOG, change_entry)):
        stat = path.stat()
        H.write_atomic(path, path.read_bytes() + addition, stat.st_mode & 0o7777, stat.st_uid, stat.st_gid)
    return {str(SERVICE_DOC): H.sha256_file(SERVICE_DOC), str(CHANGELOG): H.sha256_file(CHANGELOG)}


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
fd, temporary = tempfile.mkstemp(prefix=".review-music-v008-rollback-", dir=p.parent)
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


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload-tar", required=True, type=Path)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    parser.add_argument("--preflight-only", action="store_true")
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise PermissionError("Run through sudo; Review root switch requires root")
    payload_tar = args.payload_tar.resolve(strict=True)
    payload_manifest_path = args.payload_manifest.resolve(strict=True)
    payload_manifest = json.loads(payload_manifest_path.read_text(encoding="utf-8"))
    verify_payload_manifest(payload_manifest, payload_tar)

    lock_stream = LOCK_PATH.open("a+")
    fcntl.flock(lock_stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    if NEW_ROOT.exists() or BACKUP.exists():
        raise FileExistsError("v008 release or rollback location already exists; refusing duplicate publication")
    before = LIVE_SNIPPET.read_bytes()
    before_stat = LIVE_SNIPPET.stat()
    if H.sha256_bytes(before) != EXPECTED_OLD_SNIPPET_SHA256 or read_live_root(before) != str(OLD_ROOT):
        raise ValueError("Live Review root/snippet changed after read-only preflight")
    if not OLD_ROOT.is_dir() or H.sha256_file(OLD_ROOT / "RELEASE_MANIFEST.json") != OLD_MANIFEST_SHA256:
        raise ValueError("Pinned previous Review root identity mismatch")
    after = candidate_snippet(before)
    after_sha256 = H.sha256_bytes(after)
    H.command("nginx", "-t")
    H.command("systemctl", "is-active", "--quiet", "nginx")

    old_rows = H.file_rows(OLD_ROOT)
    old_dirs = H.directory_rows(OLD_ROOT)
    old_manifest = H.assert_current_manifest(OLD_ROOT, old_rows, old_dirs)
    old_tree = H.tree_sha256(old_rows)
    if old_tree != OLD_TREE_SHA256:
        raise ValueError("Pinned previous Review tree mismatch")
    for contract in (V001, V002, V004, V005, V006, V007):
        verify_preserved_leaf(OLD_ROOT, contract)
    for relative, (_, expected_sha) in CATALOGS.items():
        if H.sha256_file(OLD_ROOT / Path(*relative.parts)) != expected_sha:
            raise ValueError(f"Pinned catalog identity mismatch: {relative}")
    catalog_projection = {}
    for relative, (expected_cards, expected_sha) in CATALOGS.items():
        source = (OLD_ROOT / Path(*relative.parts)).read_bytes()
        projected = patch_catalog(relative, source, expected_cards)
        catalog_projection[str(relative)] = {
            "before_sha256": expected_sha,
            "after_sha256": H.sha256_bytes(projected),
            "after_bytes": len(projected),
        }
    old_bytes = sum(int(row["bytes"]) for row in old_rows)
    usage = shutil.disk_usage(NEW_ROOT.parent)
    required = old_bytes + PAYLOAD_BYTES + 512 * 1024 * 1024
    if usage.free < required:
        raise OSError("Insufficient free disk for independent immutable Review root")
    if (OLD_ROOT / Path(*LEAF.parts)).exists():
        raise FileExistsError("The v008 leaf already exists in current immutable root")
    if args.preflight_only:
        print(json.dumps({
            "status": "PREFLIGHT_PASS",
            "runtime_candidate": CANDIDATE,
            "runtime_subtree": RUNTIME_SUBTREE,
            "audio_commit": AUDIO_COMMIT,
            "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
            "payload_tar_sha256": PAYLOAD_TAR_SHA256,
            "previous_root": str(OLD_ROOT),
            "previous_release": old_manifest.get("release"),
            "previous_manifest_sha256": OLD_MANIFEST_SHA256,
            "previous_tree_sha256": old_tree,
            "previous_files": len(old_rows),
            "previous_bytes": old_bytes,
            "snippet_sha256": EXPECTED_OLD_SNIPPET_SHA256,
            "catalogs": catalog_projection,
            "new_root": str(NEW_ROOT),
            "backup": str(BACKUP),
            "public_url": PUBLIC_URL,
            "listen_url": LISTEN_URL,
            "free_bytes": usage.free,
            "required_bytes": required,
            "protected": H.protected_hashes(),
        }, ensure_ascii=False, sort_keys=True))
        return 0

    staging = NEW_ROOT.parent / f".staging-music-performance-01-v008-{os.getpid()}"
    if staging.exists():
        raise FileExistsError(f"Refusing existing staging path: {staging}")
    switched = False
    docs_changed = False
    try:
        H.command("cp", "-a", "--reflink=never", str(OLD_ROOT), str(staging))
        if H.file_rows(staging) != old_rows or H.directory_rows(staging) != old_dirs:
            raise ValueError("Immutable base was not preserved byte/metadata-identically")

        leaf = staging / Path(*LEAF.parts)
        leaf.mkdir(parents=True)
        for directory in (leaf.parent, leaf):
            os.chmod(directory, 0o755)
            os.chown(directory, 0, 0)
        H.extract_payload(payload_tar, leaf)
        verify_leaf(leaf, payload_manifest["files"])

        changed_existing = []
        for relative, (expected_cards, expected_sha) in CATALOGS.items():
            path = staging / Path(*relative.parts)
            before_catalog = path.read_bytes()
            if H.sha256_bytes(before_catalog) != expected_sha:
                raise ValueError(f"Catalog changed in staging: {relative}")
            after_catalog = patch_catalog(relative, before_catalog, expected_cards)
            stat = path.stat()
            H.write_atomic(path, after_catalog, stat.st_mode & 0o7777, stat.st_uid, stat.st_gid)
            changed_existing.append({
                "path": str(relative),
                "before_sha256": expected_sha,
                "before_bytes": len(before_catalog),
                "after_sha256": H.sha256_bytes(after_catalog),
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
        changed_paths = {path for path in catalog_paths if new_by_path.get(path) != old_by_path.get(path)}
        if changed_paths != catalog_paths:
            raise ValueError("Expected catalog files were not the only changed inherited files")
        expected_new = {f"{LEAF}/{row['path']}" for row in payload_manifest["files"]}
        if set(new_by_path) - set(old_by_path) != expected_new:
            raise ValueError("Staged Review root contains unexpected new paths")
        if any(new_dirs.get(path) != row for path, row in old_dirs.items()):
            raise ValueError("Inherited Review directory metadata changed")

        release_manifest = {
            "release": "music-performance-01-v008",
            "previous_root": str(OLD_ROOT),
            "previous_manifest_sha256": OLD_MANIFEST_SHA256,
            "baseline_sha256": old_tree,
            "package": {
                "runtime_candidate": CANDIDATE,
                "runtime_subtree": RUNTIME_SUBTREE,
                "audio_commit": AUDIO_COMMIT,
                "audio_package_id": AUDIO_PACKAGE_ID,
                "leaf": str(LEAF),
                "public_url": PUBLIC_URL,
                "listen_url": LISTEN_URL,
                "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
                "build_identity_sha256": BUILD_IDENTITY_SHA256,
                "files": payload_manifest["files"],
            },
            "published_files": new_rows,
            "published_dirs": new_dirs,
            "changed_existing": changed_existing,
            "protected": H.protected_hashes(),
        }
        H.write_json(staging / "RELEASE_MANIFEST.json", release_manifest)
        os.chmod(staging / "RELEASE_MANIFEST.json", 0o644)
        os.chown(staging / "RELEASE_MANIFEST.json", 0, 0)
        manifest_sha256 = H.sha256_file(staging / "RELEASE_MANIFEST.json")
        new_tree = H.tree_sha256(new_rows)
        os.rename(staging, NEW_ROOT)
        if H.file_rows(NEW_ROOT) != new_rows or H.directory_rows(NEW_ROOT) != new_dirs:
            raise ValueError("Immutable target inventory changed after staging rename")

        BACKUP.mkdir(mode=0o700)
        (BACKUP / "review.locations.conf.before").write_bytes(before)
        (BACKUP / "candidate.locations.conf").write_bytes(after)
        shutil.copy2(payload_manifest_path, BACKUP / "public-payload-manifest.json")
        shutil.copy2(payload_tar, BACKUP / "public-payload.tar")
        for relative in CATALOGS:
            safe = str(relative).replace("/", "__")
            (BACKUP / f"{safe}.before").write_bytes((OLD_ROOT / Path(*relative.parts)).read_bytes())
            (BACKUP / f"{safe}.after").write_bytes((NEW_ROOT / Path(*relative.parts)).read_bytes())
        state = {
            "status": "STAGED",
            "go": "DREAM-PIANO-V004-ANDROID-START-ONCE / V008 NO-STORE PREPARED UI",
            "runtime_candidate": CANDIDATE,
            "runtime_subtree": RUNTIME_SUBTREE,
            "audio_commit": AUDIO_COMMIT,
            "audio_package_id": AUDIO_PACKAGE_ID,
            "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
            "build_identity_sha256": BUILD_IDENTITY_SHA256,
            "payload_tar_sha256": PAYLOAD_TAR_SHA256,
            "previous_root": str(OLD_ROOT),
            "root": str(NEW_ROOT),
            "url": PUBLIC_URL,
            "listen_url": LISTEN_URL,
            "previous_snippet_sha256": EXPECTED_OLD_SNIPPET_SHA256,
            "published_snippet_sha256": after_sha256,
            "previous_manifest_sha256": OLD_MANIFEST_SHA256,
            "manifest_sha256": manifest_sha256,
            "baseline_tree_sha256": old_tree,
            "release_tree_sha256": new_tree,
            "files": len(new_rows),
            "bytes": sum(int(row["bytes"]) for row in new_rows),
            "preserved": len(old_rows) - len(CATALOGS),
            "added": len(payload_manifest["files"]),
            "changed_existing": changed_existing,
            "protected": release_manifest["protected"],
            "staged_at": H.utc_now(),
        }
        H.write_json(BACKUP / "STATE.json", state)
        write_rollback(state)

        if H.sha256_bytes(LIVE_SNIPPET.read_bytes()) != EXPECTED_OLD_SNIPPET_SHA256 or read_live_root(LIVE_SNIPPET.read_bytes()) != str(OLD_ROOT):
            raise ValueError("Live Review snippet changed immediately before switch")
        if H.tree_sha256(H.file_rows(OLD_ROOT)) != old_tree:
            raise ValueError("Previous immutable Review root changed immediately before switch")
        if H.file_rows(NEW_ROOT) != new_rows or H.sha256_file(NEW_ROOT / "RELEASE_MANIFEST.json") != manifest_sha256:
            raise ValueError("Staged immutable target changed immediately before switch")
        if H.protected_hashes() != release_manifest["protected"]:
            raise ValueError("Protected component changed immediately before switch")

        H.write_atomic(LIVE_SNIPPET, after, before_stat.st_mode & 0o7777, before_stat.st_uid, before_stat.st_gid)
        switched = True
        H.command("nginx", "-t")
        H.command("systemctl", "reload", "nginx")
        H.command("systemctl", "is-active", "--quiet", "nginx")
        if H.sha256_file(LIVE_SNIPPET) != after_sha256 or read_live_root(LIVE_SNIPPET.read_bytes()) != str(NEW_ROOT):
            raise ValueError("Live Review snippet does not match switched immutable root")
        public_check = verify_public_delivery(payload_manifest)
        published = dict(state)
        published.update({"status": "PUBLISHED_REVIEW_PUBLIC_QA_PENDING", "switched_at": H.utc_now(), "public_check": public_check})
        docs_changed = True
        published["ops_docs_sha256"] = append_ops_docs(published)
        if H.protected_hashes() != release_manifest["protected"]:
            raise ValueError("Protected component changed after publication")
        H.write_json(BACKUP / "PUBLISHED.json", published, exclusive=True)
        print(json.dumps(published, ensure_ascii=False, sort_keys=True))
        return 0
    except Exception:
        if docs_changed:
            H.write_atomic(SERVICE_DOC, (BACKUP / "superflight-studio.md.before-music-performance-v008").read_bytes(), SERVICE_DOC.stat().st_mode & 0o7777, SERVICE_DOC.stat().st_uid, SERVICE_DOC.stat().st_gid)
            H.write_atomic(CHANGELOG, (BACKUP / "CHANGELOG.md.before-music-performance-v008").read_bytes(), CHANGELOG.stat().st_mode & 0o7777, CHANGELOG.stat().st_uid, CHANGELOG.stat().st_gid)
        if switched:
            H.rollback_snippet(before, before_stat)
        elif staging.exists() and not NEW_ROOT.exists():
            shutil.rmtree(staging)
        raise


if __name__ == "__main__":
    raise SystemExit(main())
