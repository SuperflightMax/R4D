#!/usr/bin/env python3
"""Publish exact MUSIC-PERFORMANCE-01 rev6 payload as immutable Review v010."""

from __future__ import annotations

import argparse
import concurrent.futures
import fcntl
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import urllib.error
import urllib.parse
from pathlib import Path, PurePosixPath

import publish_server_v009 as V9


H = V9.H
PRODUCT_COMMIT = "85df24186a757120337520798ba2a65723ce6de4"
PRODUCT_TREE = "a07f286fba47284fb7cc1f043736a4305cf34918"
RUNTIME_SUBTREE = "f909a7bd5dfd8699ee1a05f913482b58e84917d2"
QA_COMMIT = "78207725b7377416518af53e7e551bde8c619d35"
QA_VERDICT = "PASS"
SOURCE_COLLECTION = "17bf2fdcd01b6e039629fec66a9ece60143cbf7ff1b572808de1b6d45f14f60c"
VALIDATION = "76d9b0b552911c63705431153cc1d108f819efa397449ba8acf22762f8769773"
RISK_SLICE = "f73634e4ca270da25145111a82eea31ce03f69e1b5da448c994022a552e8c8b2"
ALLOWLIST = "a3991219464f22dccbc8693c812e044b866f0980984cdd0642289fd1247b7428"
QA_EXPORT = "2d2dac7fd14e0ff54f2cc2e03a3019712bb77150fcd8fbabc90fe80d18053517"
SOURCE_MANIFEST = "2b8030fdc8f4c3e3b88ebe14b8f22c25015415c5c6ad74252e403a437fba0e77"
SOURCE_TREE = "11177889f3652fcae6c4473341f317e8dc65b86e105f77370f6e28b11795f456"
PAYLOAD_MANIFEST_SHA256 = "187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e"
PAYLOAD_TAR_SHA256 = "57c4e047d84b3711e2a6425f57cb6b3ba00f561f98bd3c1d199eb115e957c1c7"
PUBLIC_PAYLOAD_TREE = "175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be"
PAYLOAD_FILES = 2220
PAYLOAD_BYTES = 337_922_372

NEW_ROOT = Path("/srv/superflight-review/releases/music-performance-01-v010")
LEAF = PurePosixPath("review/r4d/music-performance-01/v010")
PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v010/"
BACKUP = Path("/opt/superflight-studio/backups/review-music-performance-01-v010")
LIVE_SNIPPET = Path("/etc/nginx/snippets/review.locations.conf")
LOCK_PATH = Path("/run/lock/superflight-domain-split.lock")
V009_LEAF = PurePosixPath("review/r4d/music-performance-01/v009")
V009_IDENTITY_SHA256 = "79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a"
CATALOGS = {
    PurePosixPath("review/index.html"): 2,
    PurePosixPath("review/r4d/index.html"): 1,
}
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3", ".png", ".wav"}
FORBIDDEN_PARTS = {
    "qa", "test", "tests", "source", "sources", "render", "renders",
    "validation", "output", "node_modules", "private", "stems", "banks",
}
TEXT_SUFFIXES = {".html", ".css", ".js", ".json"}
PRIVATE_PATTERNS = {
    "server_path": re.compile(rb"(?<![A-Za-z0-9_])/srv/"),
    "local_path": re.compile(rb"(?<![A-Za-z])[KE]:[\\/]", re.I),
    "local_url": re.compile(rb"localhost|127\.0\.0\.1|file://", re.I),
    "private": re.compile(
        rb"__private-astra__|privateAstraOverlay|private local candidate|"
        rb"private local overlay|private risk slice",
        re.I,
    ),
    "secret": re.compile(rb"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[0-9A-Z]{16}", re.I),
}
CARD_RE = re.compile(
    r'<article class="[^"]*catalog-entry[^"]*" data-result="music-performance-01"[^>]*>.*?</article>',
    re.DOTALL,
)

# Reuse the audited v009 generic root, extraction and failure-rollback helpers
# with v010 paths. Release-specific validation and manifests remain below.
V9.NEW_ROOT = NEW_ROOT
V9.BACKUP = BACKUP
V9.LIVE_SNIPPET = LIVE_SNIPPET
V9.LOCK_PATH = LOCK_PATH

GENERAL_REVIEW_MARKER = b"location ^~ /review/ {\n"
V010_LOCATION = f'''# MUSIC-PERFORMANCE-01 v010 only: preserve Review guards and add exact WAV MIME.
location ^~ /review/r4d/music-performance-01/v010/ {{
    if ($http_origin !~ "^$|^https://superflight\\.space$") {{ return 403; }}
    if ($uri ~ "(^|/)\\.") {{ return 404; }}

    root {NEW_ROOT};
    include /etc/nginx/mime.types;
    types {{ application/javascript mjs; audio/wav wav; }}
    index index.html;
    try_files $uri $uri/ =404;
    autoindex off;
    disable_symlinks on;
    limit_except GET {{ deny all; }}

    add_header Cache-Control "no-store" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Robots-Tag "noindex, nofollow, noarchive" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "same-origin" always;
    add_header X-Frame-Options "DENY" always;
}}

'''.encode("utf-8")


def review_roots(payload: bytes) -> list[Path]:
    return [Path(match.group(2).decode("utf-8").strip()) for match in H.ROOT_PATTERN.finditer(payload)]


def candidate_snippet(before: bytes, old_root: Path) -> bytes:
    if review_roots(before) != [old_root]:
        raise ValueError("Live Review snippet does not have one expected root")
    if b"location ^~ /review/r4d/music-performance-01/v010/" in before:
        raise ValueError("v010 MIME location already exists")
    replaced, count = H.ROOT_PATTERN.subn(
        lambda match: match.group(1) + str(NEW_ROOT).encode("utf-8") + match.group(3), before, count=1
    )
    if count != 1 or replaced.count(GENERAL_REVIEW_MARKER) != 1:
        raise ValueError("Could not construct root-only Review candidate")
    after = replaced.replace(GENERAL_REVIEW_MARKER, V010_LOCATION + GENERAL_REVIEW_MARKER, 1)
    if review_roots(after) != [NEW_ROOT, NEW_ROOT]:
        raise ValueError("Candidate snippet roots are not v010-only plus general Review")
    normalized = after.replace(V010_LOCATION, b"", 1)
    normalized = normalized.replace(str(NEW_ROOT).encode("utf-8"), str(old_root).encode("utf-8"), 1)
    if normalized != before:
        raise ValueError("Candidate snippet changes bytes beyond root and v010 MIME location")
    return after


def replace_one(value: str, pattern: str, replacement: str, label: str) -> str:
    result, count = re.subn(pattern, replacement, value, count=1, flags=re.DOTALL)
    if count != 1:
        raise ValueError(f"Catalog field mismatch: {label}")
    return result


def patch_card(block: str) -> str:
    block = replace_one(block, r'data-version="v009"', 'data-version="v010"', "data-version")
    block = replace_one(
        block, r'(<span class="stage-meta" data-field="version">).*?(</span>)',
        r'\1v010 · опубликовано 19.12.2026\2', "version text",
    )
    block = replace_one(
        block, r'(<p data-field="description">).*?(</p>)',
        r'\1Music Performance-01 · девять уровней и три независимые шкалы сложности 1–10.\2',
        "description",
    )
    block = replace_one(
        block, r'(<p data-field="work">).*?(</p>)',
        r'\1Работа: частота плашек, работа пальцев и темп; 90 связанных конфигураций, точная ручная настройка сохранена.\2',
        "work",
    )
    block = replace_one(
        block, r'(<p data-field="publication">).*?(</p>)',
        r'\1Публикация: отдельная immutable v010 после independent candidate PASS. Физический телефон и human two-thumb 10/10/10 остаются OPEN.\2',
        "publication",
    )
    block = replace_one(
        block, r'(<p class="catalog-checked" data-field="checked">).*?(</p>)',
        r'\1Сверено: <time datetime="2026-12-19">19.12.2026</time>.\2', "checked",
    )
    block = replace_one(
        block, r'href="/review/r4d/music-performance-01/v009/"',
        'href="/review/r4d/music-performance-01/v010/"', "current URL",
    )
    return block


def patch_catalog(relative: PurePosixPath, payload: bytes, expected_cards: int) -> bytes:
    text = payload.decode("utf-8")
    text, count = CARD_RE.subn(lambda match: patch_card(match.group(0)), text)
    if count != expected_cards:
        raise ValueError(f"Unexpected Music current-card count in {relative}: {count}")
    if relative == PurePosixPath("review/r4d/index.html"):
        old_summary = "<summary>История Music Performance · v008, v007, v006, v005, v004, v002 и ранний прототип v001</summary>"
        new_summary = "<summary>История Music Performance · v009, v008, v007, v006, v005, v004, v002 и ранний прототип v001</summary>"
        if text.count(old_summary) != 1:
            raise ValueError("Music history summary mismatch")
        text = text.replace(old_summary, new_summary, 1)
        marker = '<div class="artifact-grid" id="music-performance-history-items">\n      <article class="artifact-card" data-history="music-performance-01">'
        if text.count(marker) != 1:
            raise ValueError("Music history insertion marker mismatch")
        v009_history = """<div class="artifact-grid" id="music-performance-history-items">
      <article class="artifact-card" data-history="music-performance-01">
        <div class="artifact-top"><span class="stage-meta"><time datetime="2026-12-18">18.12.2026</time> · v009 · 2cfdf33</span><span class="status">Public QA PASS_WITH_LIMITATIONS</span></div>
        <h3>Dream Piano · v009</h3>
        <p>Шесть полных Astra-уровней и три контрольных произведения; exact public runtime derivatives. Физический телефон, проводные наушники и вкус не принимались.</p>
        <div class="artifact-actions"><a href="./music-performance-01/v009/">Открыть сохранённую v009 →</a></div>
      </article>
      <article class="artifact-card" data-history="music-performance-01">"""
        text = text.replace(marker, v009_history, 1)
    return text.encode("utf-8")


def compact(rows: list[dict[str, object]]) -> list[dict[str, object]]:
    return [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in rows]


def verify_payload_manifest(manifest: dict[str, object], manifest_path: Path, payload_tar: Path) -> list[dict[str, object]]:
    if H.sha256_file(manifest_path) != PAYLOAD_MANIFEST_SHA256:
        raise ValueError("Incoming payload manifest SHA-256 mismatch")
    if H.sha256_file(payload_tar) != PAYLOAD_TAR_SHA256:
        raise ValueError("Incoming payload tar SHA-256 mismatch")
    expected = {
        "schema": "r4d.music-performance.public-payload-manifest.v010",
        "package_id": "MUSIC-PERFORMANCE-01-rev6-difficulty-v010",
        "public_url": PUBLIC_URL,
        "product_commit": PRODUCT_COMMIT,
        "product_tree": PRODUCT_TREE,
        "runtime_subtree": RUNTIME_SUBTREE,
        "candidate_qa_commit": QA_COMMIT,
        "candidate_qa_verdict": QA_VERDICT,
        "source_collection_sha256": SOURCE_COLLECTION,
        "validation_sha256": VALIDATION,
        "risk_slice_sha256": RISK_SLICE,
        "rev6_allowlist_sha256": ALLOWLIST,
        "source_staged_manifest_sha256": SOURCE_MANIFEST,
        "source_staged_tree_sha256": SOURCE_TREE,
        "public_file_count": PAYLOAD_FILES,
        "public_total_bytes": PAYLOAD_BYTES,
        "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE,
        "public_payload_tar_sha256": PAYLOAD_TAR_SHA256,
        "level_manifest_count": 9,
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise ValueError(f"Payload manifest {key} mismatch")
    excluded = manifest.get("excluded_qa_evidence")
    if excluded != {"path": "rev6-qa-export.json", "sha256": QA_EXPORT, "bytes": 28_681_427}:
        raise ValueError("QA evidence exclusion identity mismatch")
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
        if path.suffix.lower() not in ALLOWED_SUFFIXES or any(part.lower() in FORBIDDEN_PARTS for part in path.parts):
            raise ValueError(f"Forbidden public path: {path}")
    if "rev6-qa-export.json" in seen or any("qa" in PurePosixPath(path).parts for path in seen):
        raise ValueError("QA evidence remains in public payload")
    required = {"index.html", "catalog.json", "package-catalog.json", "credits.json", "NOTICES.json", "REV6-ASSET-ALLOWLIST.json"}
    if not required.issubset(seen):
        raise ValueError(f"Required public resources missing: {sorted(required - seen)}")
    level_manifests = [path for path in seen if path.startswith("assets/audio/rev6-difficulty/levels/") and path.endswith("/manifest.json")]
    if len(level_manifests) != 9:
        raise ValueError("Nine rev6 level manifests are not present")
    return rows


def verify_leaf(leaf: Path, payload_rows: list[dict[str, object]]) -> None:
    actual = H.file_rows(leaf)
    if compact(actual) != compact(payload_rows):
        raise ValueError("Extracted v010 leaf does not match the exact manifest")
    if H.tree_sha256(compact(actual)) != PUBLIC_PAYLOAD_TREE:
        raise ValueError("Extracted v010 public tree mismatch")
    for row in actual:
        if row["uid"] != 0 or row["gid"] != 0 or row["mode"] != 0o644:
            raise ValueError(f"Invalid public file ownership/mode: {row['path']}")
    for path in leaf.rglob("*"):
        if path.is_dir():
            stat = path.stat()
            if stat.st_uid != 0 or stat.st_gid != 0 or stat.st_mode & 0o7777 != 0o755:
                raise ValueError(f"Invalid public directory ownership/mode: {path}")
        elif path.suffix.lower() in TEXT_SUFFIXES:
            data = path.read_bytes()
            for label, pattern in PRIVATE_PATTERNS.items():
                if pattern.search(data):
                    raise ValueError(f"{label} reference in public v010 leaf: {path}")
    astra_catalog = json.loads((leaf / "catalog.json").read_text(encoding="utf-8"))
    control_catalog = json.loads((leaf / "package-catalog.json").read_text(encoding="utf-8"))
    astra_packages = astra_catalog.get("packages")
    control_packages = control_catalog.get("packages")
    if not isinstance(astra_packages, list) or len(astra_packages) != 6:
        raise ValueError("Public Astra catalog does not expose six levels")
    if not isinstance(control_packages, list) or len(control_packages) != 3:
        raise ValueError("Public control catalog does not expose three levels")
    package_ids = {
        str(item.get("id") or item.get("packageId") or item.get("package_id"))
        for item in [*astra_packages, *control_packages]
    }
    if "None" in package_ids:
        raise ValueError("Public catalog package identity is absent")
    if len(package_ids) != 9:
        raise ValueError("Combined public catalogs do not expose nine unique levels")


def fetch(url: str, retry_http_statuses: tuple[int, ...] = ()) -> tuple[bytes, str, int, dict[str, str]]:
    return V9.fetch(url, retry_http_statuses)


def representative_review_snapshot(root: Path) -> dict[str, dict[str, object]]:
    leaf = root / Path(*V009_LEAF.parts)
    if not leaf.is_dir():
        raise ValueError("Immutable v009 leaf is absent for representative route snapshot")
    selected = [PurePosixPath("review/index.html"), PurePosixPath("review/r4d/index.html")]
    for suffix in (".html", ".css", ".js", ".json", ".mp3", ".png"):
        matches = sorted(path for path in leaf.rglob(f"*{suffix}") if path.is_file())
        if not matches:
            raise ValueError(f"v009 representative {suffix} resource is absent")
        selected.append(PurePosixPath(matches[0].relative_to(root).as_posix()))
    nonce = hashlib.sha256((H.utc_now() + "-representative").encode()).hexdigest()[:20]
    result: dict[str, dict[str, object]] = {}
    for relative in selected:
        payload, resolved, status, headers = fetch(
            f"https://superflight.space/{relative}?release_snapshot={nonce}", (404, 502, 503, 504)
        )
        parsed = urllib.parse.urlsplit(resolved)
        if status != 200 or parsed.scheme != "https" or parsed.hostname != "superflight.space":
            raise ValueError(f"Representative Review route is unavailable: {relative}")
        result[str(relative)] = {
            "bytes": len(payload),
            "sha256": H.sha256_bytes(payload),
            "content_type": headers.get("content-type", "").split(";", 1)[0].strip().lower(),
        }
    return result


def verify_public_delivery(
    payload_rows: list[dict[str, object]],
    catalog_hashes: dict[str, str],
    representative_before: dict[str, dict[str, object]],
) -> dict[str, object]:
    nonce = hashlib.sha256(H.utc_now().encode()).hexdigest()[:20]

    def check_row(row: dict[str, object]) -> str:
        relative = str(row["path"])
        url = urllib.parse.urljoin(PUBLIC_URL, relative) + f"?release_smoke={nonce}"
        payload, resolved, status, headers = fetch(url, (404, 502, 503, 504))
        parsed = urllib.parse.urlsplit(resolved)
        content_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if status != 200 or parsed.scheme != "https" or parsed.hostname != "superflight.space":
            raise ValueError(f"Unsafe public delivery: {relative}")
        if len(payload) != row["bytes"] or H.sha256_bytes(payload) != row["sha256"]:
            raise ValueError(f"Public bytes mismatch: {relative}")
        if content_type != str(row["mime"]).lower():
            raise ValueError(f"Public MIME mismatch: {relative} -> {content_type}")
        return relative

    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        verified = list(pool.map(check_row, payload_rows))
    for relative, expected_sha in catalog_hashes.items():
        payload, resolved, status, _ = fetch(f"https://superflight.space/{relative}?release_smoke={nonce}", (404, 502, 503, 504))
        if status != 200 or urllib.parse.urlsplit(resolved).hostname != "superflight.space" or H.sha256_bytes(payload) != expected_sha:
            raise ValueError(f"Public catalog mismatch: {relative}")
    v009, resolved, status, _ = fetch(
        f"https://superflight.space/{V009_LEAF}/build-identity.json?release_smoke={nonce}", (404, 502, 503, 504)
    )
    if status != 200 or urllib.parse.urlsplit(resolved).hostname != "superflight.space" or H.sha256_bytes(v009) != V009_IDENTITY_SHA256:
        raise ValueError("Public v009 identity changed")
    representative_after = representative_review_snapshot(NEW_ROOT)
    catalog_paths = {str(path) for path in CATALOGS}
    unchanged_before = {path: row for path, row in representative_before.items() if path not in catalog_paths}
    unchanged_after = {path: row for path, row in representative_after.items() if path not in catalog_paths}
    if unchanged_after != unchanged_before:
        raise ValueError("Representative v009/Review routes or MIME changed")
    for relative, expected_sha in catalog_hashes.items():
        observed = representative_after.get(relative)
        if not observed or observed["sha256"] != expected_sha or observed["content_type"] != "text/html":
            raise ValueError(f"Representative public catalog mismatch: {relative}")
    excluded_paths = ("rev6-qa-export.json", "rev6-payload-manifest.json", "build-identity.json", "private.zip", "source.flac")
    for relative in excluded_paths:
        try:
            fetch(urllib.parse.urljoin(PUBLIC_URL, relative) + f"?release_smoke={nonce}")
        except urllib.error.HTTPError as current:
            if current.code != 404:
                raise ValueError(f"Excluded path returned {current.code}: {relative}") from current
        else:
            raise ValueError(f"Excluded path is publicly reachable: {relative}")
    return {
        "status": "EXACT_PUBLIC_V010_BYTES_VERIFIED",
        "checked_at": H.utc_now(),
        "resource_count": len(verified),
        "catalog_count": len(catalog_hashes),
        "v009_identity_sha256": V009_IDENTITY_SHA256,
        "excluded_paths_404": len(excluded_paths),
        "https_host": "superflight.space",
        "representative_review_routes": representative_after,
    }


def write_rollback() -> None:
    script = f'''#!/usr/bin/env python3
import fcntl, hashlib, json, os, pathlib, re, subprocess, tempfile
b = pathlib.Path(__file__).resolve().parent
s = json.loads((b / "STATE.json").read_text(encoding="utf-8"))
p = pathlib.Path("{LIVE_SNIPPET}")
lock = pathlib.Path("{LOCK_PATH}").open("a+")
fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
sha = lambda data: hashlib.sha256(data).hexdigest()
root_pattern = re.compile(rb"(?m)^(\\s*root\\s+)([^;\\r\\n]+)(;\\s*)$")
def roots(data):
    return [match.group(2).decode().strip() for match in root_pattern.finditer(data)]
before = (b / "review.locations.conf.before").read_bytes()
live = p.read_bytes()
assert sha(before) == s["previous_snippet_sha256"], "Corrupt rollback snippet"
assert sha(live) == s["published_snippet_sha256"], "Later Review switch; refusing rollback"
assert roots(live) == [s["root"], s["root"]], "Later Review root/config; refusing rollback"
assert hashlib.sha256(pathlib.Path(s["root"], "RELEASE_MANIFEST.json").read_bytes()).hexdigest() == s["manifest_sha256"]
subprocess.run(["nginx", "-t"], check=True)
stat = p.stat(); fd, temporary = tempfile.mkstemp(prefix=".review-music-v010-rollback-", dir=p.parent)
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


def resume_staged_release(
    before: bytes,
    before_stat: os.stat_result,
    old_root: Path,
    payload_rows: list[dict[str, object]],
    preflight_only: bool,
) -> int:
    state_path = BACKUP / "STATE.json"
    published_path = BACKUP / "PUBLISHED.json"
    if not NEW_ROOT.is_dir() or not BACKUP.is_dir() or not state_path.is_file():
        raise FileNotFoundError("Exact staged v010 root/backup is incomplete")
    if published_path.exists():
        raise FileExistsError("v010 is already published; refusing duplicate release")
    state = json.loads(state_path.read_text(encoding="utf-8"))
    if state.get("status") != "STAGED" or state.get("root") != str(NEW_ROOT):
        raise ValueError("Saved v010 state is not an exact resumable staging record")
    if state.get("previous_root") != str(old_root):
        raise ValueError("Active Review root is not the staged v010 predecessor")
    if H.sha256_bytes(before) != state.get("previous_snippet_sha256"):
        raise ValueError("Live Review snippet changed after staged rollback")
    if H.tree_sha256(H.file_rows(old_root)) != state.get("previous_tree_sha256"):
        raise ValueError("Previous Review root changed after staged rollback")
    if H.sha256_file(old_root / "RELEASE_MANIFEST.json") != state.get("previous_manifest_sha256"):
        raise ValueError("Previous Review manifest changed after staged rollback")
    if H.protected_hashes() != state.get("protected"):
        raise ValueError("Protected server component changed after staged rollback")

    leaf = NEW_ROOT / Path(*LEAF.parts)
    verify_leaf(leaf, payload_rows)
    new_rows = H.file_rows(NEW_ROOT)
    new_dirs = H.directory_rows(NEW_ROOT)
    H.assert_current_manifest(NEW_ROOT, new_rows, new_dirs)
    if H.sha256_file(NEW_ROOT / "RELEASE_MANIFEST.json") != state.get("manifest_sha256"):
        raise ValueError("Staged v010 release manifest changed")
    if H.tree_sha256(new_rows) != state.get("release_tree_sha256"):
        raise ValueError("Staged v010 release tree changed")
    for name, expected in (
        ("public-payload-manifest.json", PAYLOAD_MANIFEST_SHA256),
        ("public-payload.tar", PAYLOAD_TAR_SHA256),
    ):
        path = BACKUP / name
        if not path.is_file() or H.sha256_file(path) != expected:
            raise ValueError(f"Saved v010 release input changed: {name}")

    after = (BACKUP / "candidate.locations.conf").read_bytes()
    if H.sha256_bytes(after) != state.get("published_snippet_sha256"):
        raise ValueError("Saved v010 candidate snippet changed")
    if candidate_snippet(before, old_root) != after or review_roots(after) != [NEW_ROOT, NEW_ROOT]:
        raise ValueError("Saved v010 candidate snippet is not the exact route-scoped configuration")
    catalog_hashes = {str(path): str(value) for path, value in state.get("catalogs", {}).items()}
    if set(catalog_hashes) != {str(path) for path in CATALOGS}:
        raise ValueError("Saved v010 catalog identities are incomplete")
    for relative, expected_sha in catalog_hashes.items():
        if H.sha256_file(NEW_ROOT / Path(*PurePosixPath(relative).parts)) != expected_sha:
            raise ValueError(f"Staged v010 catalog changed: {relative}")
    representative_before = representative_review_snapshot(old_root)
    if preflight_only:
        print(json.dumps({
            "status": "RESUME_PREFLIGHT_PASS",
            "previous_root": str(old_root),
            "previous_snippet_sha256": state["previous_snippet_sha256"],
            "root": str(NEW_ROOT),
            "manifest_sha256": state["manifest_sha256"],
            "release_tree_sha256": state["release_tree_sha256"],
            "published_snippet_sha256": state["published_snippet_sha256"],
            "payload_manifest_sha256": PAYLOAD_MANIFEST_SHA256,
            "payload_tar_sha256": PAYLOAD_TAR_SHA256,
            "public_url": PUBLIC_URL,
            "catalogs": catalog_hashes,
        }, ensure_ascii=False, sort_keys=True))
        return 0

    switched = False
    try:
        H.write_atomic(LIVE_SNIPPET, after, before_stat.st_mode & 0o7777, before_stat.st_uid, before_stat.st_gid)
        switched = True
        H.command("nginx", "-t")
        H.command("systemctl", "reload", "nginx")
        H.command("systemctl", "is-active", "--quiet", "nginx")
        if H.sha256_file(LIVE_SNIPPET) != state.get("published_snippet_sha256") or review_roots(LIVE_SNIPPET.read_bytes()) != [NEW_ROOT, NEW_ROOT]:
            raise ValueError("Live Review snippet does not match resumed v010 root")
        public_check = verify_public_delivery(payload_rows, catalog_hashes, representative_before)
        if H.protected_hashes() != state.get("protected"):
            raise ValueError("Protected server component changed after resumed publication")
        published = dict(state)
        published.update({"status": "PUBLISHED_REVIEW_PUBLIC_QA_PENDING", "switched_at": H.utc_now(), "public_check": public_check})
        H.write_json(published_path, published, exclusive=True)
        print(json.dumps(published, ensure_ascii=False, sort_keys=True))
        return 0
    except Exception:
        if switched:
            V9.rollback_snippet(before, before_stat)
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    parser.add_argument("--payload-tar", required=True, type=Path)
    parser.add_argument("--preflight-only", action="store_true")
    parser.add_argument("--resume-staged", action="store_true")
    args = parser.parse_args()
    manifest_path = args.payload_manifest.resolve(strict=True)
    payload_tar = args.payload_tar.resolve(strict=True)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    payload_rows = verify_payload_manifest(manifest, manifest_path, payload_tar)

    lock = LOCK_PATH.open("a+")
    fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    before = LIVE_SNIPPET.read_bytes()
    before_stat = LIVE_SNIPPET.stat()
    old_root = V9.read_live_root(before)
    if not old_root.is_dir() or old_root == NEW_ROOT:
        raise ValueError(f"Invalid current Review root: {old_root}")
    if args.resume_staged:
        return resume_staged_release(before, before_stat, old_root, payload_rows, args.preflight_only)
    if NEW_ROOT.exists() or BACKUP.exists() or (old_root / Path(*LEAF.parts)).exists():
        raise FileExistsError("v010 root/backup/leaf already exists; refusing duplicate release")
    after = candidate_snippet(before, old_root)
    before_sha256 = H.sha256_bytes(before)
    after_sha256 = H.sha256_bytes(after)
    H.command("nginx", "-t")
    H.command("systemctl", "is-active", "--quiet", "nginx")

    old_rows = H.file_rows(old_root)
    old_dirs = H.directory_rows(old_root)
    old_manifest = H.assert_current_manifest(old_root, old_rows, old_dirs)
    old_manifest_sha256 = H.sha256_file(old_root / "RELEASE_MANIFEST.json")
    old_tree = H.tree_sha256(old_rows)
    v009_identity = old_root / Path(*V009_LEAF.parts) / "build-identity.json"
    if not v009_identity.is_file() or H.sha256_file(v009_identity) != V009_IDENTITY_SHA256:
        raise ValueError("Immutable v009 identity is absent or changed")
    protected = H.protected_hashes()
    representative_before = representative_review_snapshot(old_root)
    catalog_projection: dict[str, dict[str, object]] = {}
    for relative, expected_cards in CATALOGS.items():
        source = (old_root / Path(*relative.parts)).read_bytes()
        projected = patch_catalog(relative, source, expected_cards)
        catalog_projection[str(relative)] = {
            "before_sha256": H.sha256_bytes(source), "before_bytes": len(source),
            "after_sha256": H.sha256_bytes(projected), "after_bytes": len(projected),
        }
    old_bytes = sum(int(row["bytes"]) for row in old_rows)
    usage = shutil.disk_usage(NEW_ROOT.parent)
    required = old_bytes + PAYLOAD_BYTES + 512 * 1024 * 1024
    if usage.free < required:
        raise OSError("Insufficient free space for independent immutable Review root")
    preflight = {
        "status": "PREFLIGHT_PASS", "product_commit": PRODUCT_COMMIT,
        "runtime_subtree": RUNTIME_SUBTREE, "qa_commit": QA_COMMIT, "qa_verdict": QA_VERDICT,
        "payload_manifest_sha256": PAYLOAD_MANIFEST_SHA256, "payload_tar_sha256": PAYLOAD_TAR_SHA256,
        "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE, "previous_root": str(old_root),
        "previous_release": old_manifest.get("release"), "previous_snippet_sha256": before_sha256,
        "previous_manifest_sha256": old_manifest_sha256, "previous_tree_sha256": old_tree,
        "previous_files": len(old_rows), "previous_bytes": old_bytes, "catalogs": catalog_projection,
        "new_root": str(NEW_ROOT), "backup": str(BACKUP), "public_url": PUBLIC_URL,
        "free_bytes": usage.free, "required_bytes": required, "protected": protected,
        "v010_location_sha256": H.sha256_bytes(V010_LOCATION),
        "representative_review_routes": representative_before,
    }
    if args.preflight_only:
        print(json.dumps(preflight, ensure_ascii=False, sort_keys=True))
        return 0

    staging = NEW_ROOT.parent / f".staging-music-performance-01-v010-{os.getpid()}"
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
            os.chmod(directory, 0o755); os.chown(directory, 0, 0)
        V9.extract_payload(payload_tar, leaf)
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
                "path": str(relative), "before_sha256": expected_before,
                "before_bytes": len(before_catalog), "after_sha256": after_catalog_sha,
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
            "release": "music-performance-01-v010",
            "previous_root": str(old_root), "previous_release": old_manifest.get("release"),
            "previous_manifest_sha256": old_manifest_sha256, "baseline_sha256": old_tree,
            "package": {
                "product_commit": PRODUCT_COMMIT, "product_tree": PRODUCT_TREE,
                "runtime_subtree": RUNTIME_SUBTREE, "qa_commit": QA_COMMIT,
                "qa_verdict": QA_VERDICT, "source_collection_sha256": SOURCE_COLLECTION,
                "validation_sha256": VALIDATION, "risk_slice_sha256": RISK_SLICE,
                "allowlist_sha256": ALLOWLIST, "source_manifest_sha256": SOURCE_MANIFEST,
                "source_tree_sha256": SOURCE_TREE, "excluded_qa_export_sha256": QA_EXPORT,
                "leaf": str(LEAF), "public_url": PUBLIC_URL,
                "payload_manifest_sha256": PAYLOAD_MANIFEST_SHA256,
                "payload_tar_sha256": PAYLOAD_TAR_SHA256,
                "public_payload_tree_sha256": PUBLIC_PAYLOAD_TREE, "files": payload_rows,
            },
            "published_files": new_rows, "published_dirs": new_dirs,
            "changed_existing": changed_existing, "protected": protected,
        }
        H.write_json(staging / "RELEASE_MANIFEST.json", release_manifest)
        os.chmod(staging / "RELEASE_MANIFEST.json", 0o644); os.chown(staging / "RELEASE_MANIFEST.json", 0, 0)
        manifest_sha256 = H.sha256_file(staging / "RELEASE_MANIFEST.json")
        new_tree = H.tree_sha256(new_rows)
        os.rename(staging, NEW_ROOT)
        if H.file_rows(NEW_ROOT) != new_rows or H.directory_rows(NEW_ROOT) != new_dirs:
            raise ValueError("Immutable v010 root changed after staging rename")

        BACKUP.mkdir(mode=0o700)
        (BACKUP / "review.locations.conf.before").write_bytes(before)
        (BACKUP / "candidate.locations.conf").write_bytes(after)
        shutil.copy2(manifest_path, BACKUP / "public-payload-manifest.json")
        shutil.copy2(payload_tar, BACKUP / "public-payload.tar")
        for relative in CATALOGS:
            safe = str(relative).replace("/", "__")
            (BACKUP / f"{safe}.before").write_bytes((old_root / Path(*relative.parts)).read_bytes())
            (BACKUP / f"{safe}.after").write_bytes((NEW_ROOT / Path(*relative.parts)).read_bytes())
        state = dict(preflight)
        state.update({
            "status": "STAGED", "go": "PIANO-REV6-REVIEW-RELEASE-85DF2418-ONCE",
            "root": str(NEW_ROOT), "url": PUBLIC_URL, "published_snippet_sha256": after_sha256,
            "manifest_sha256": manifest_sha256, "release_tree_sha256": new_tree,
            "files": len(new_rows), "bytes": sum(int(row["bytes"]) for row in new_rows),
            "added": len(payload_rows), "preserved": len(old_rows) - len(CATALOGS),
            "changed_existing": changed_existing, "catalogs": catalog_hashes,
            "staged_at": H.utc_now(),
        })
        H.write_json(BACKUP / "STATE.json", state)
        write_rollback()

        if H.sha256_bytes(LIVE_SNIPPET.read_bytes()) != before_sha256 or review_roots(LIVE_SNIPPET.read_bytes()) != [old_root]:
            raise ValueError("Live Review snippet changed immediately before switch")
        if H.tree_sha256(H.file_rows(old_root)) != old_tree or H.protected_hashes() != protected:
            raise ValueError("Previous Review root/protected components changed before switch")
        if H.file_rows(NEW_ROOT) != new_rows or H.sha256_file(NEW_ROOT / "RELEASE_MANIFEST.json") != manifest_sha256:
            raise ValueError("Immutable v010 root changed immediately before switch")

        H.write_atomic(LIVE_SNIPPET, after, before_stat.st_mode & 0o7777, before_stat.st_uid, before_stat.st_gid)
        switched = True
        H.command("nginx", "-t")
        H.command("systemctl", "reload", "nginx")
        H.command("systemctl", "is-active", "--quiet", "nginx")
        if H.sha256_file(LIVE_SNIPPET) != after_sha256 or review_roots(LIVE_SNIPPET.read_bytes()) != [NEW_ROOT, NEW_ROOT]:
            raise ValueError("Live Review snippet does not match v010 root")
        public_check = verify_public_delivery(payload_rows, catalog_hashes, representative_before)
        if H.protected_hashes() != protected:
            raise ValueError("Protected server component changed after publication")
        published = dict(state)
        published.update({"status": "PUBLISHED_REVIEW_PUBLIC_QA_PENDING", "switched_at": H.utc_now(), "public_check": public_check})
        H.write_json(BACKUP / "PUBLISHED.json", published, exclusive=True)
        print(json.dumps(published, ensure_ascii=False, sort_keys=True))
        return 0
    except Exception:
        if switched:
            V9.rollback_snippet(before, before_stat)
        elif staging.exists() and not NEW_ROOT.exists():
            shutil.rmtree(staging)
        raise


if __name__ == "__main__":
    raise SystemExit(main())
