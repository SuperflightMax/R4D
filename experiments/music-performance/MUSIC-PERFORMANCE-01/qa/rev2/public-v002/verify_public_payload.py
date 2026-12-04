#!/usr/bin/env python3
"""Independently verify the immutable MUSIC-PERFORMANCE-01 v002 public payload."""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePosixPath


EXPECTED_CANDIDATE = "1dd0681a3ce406f97a57c838b6e34da85917ffc2"
EXPECTED_RUNTIME_TREE = "ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27"
EXPECTED_PAYLOAD_TREE = "79190ab2b4ba95cc7805b1a6e4b8c9d8a4fefe71715789bc42039dd994392096"
EXPECTED_BUILD_IDENTITY = "12aebad867e555708384624c5dd2f71defa71c713547bccdf5375daf61cf5f02"
EXPECTED_MANIFEST_SHA = "f65fd1f773129b6a4d58837882de92d4f7b968beec40fafa4a9998bacad07ad1"
EXPECTED_FILE_COUNT = 245
EXPECTED_TOTAL_BYTES = 24_744_277

MIME = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".mp3": "audio/mpeg",
    ".png": "image/png",
}

FORBIDDEN_PATHS = (
    "README.md",
    "package.json",
    "package-lock.json",
    "test/layout.test.js",
    "tests/index.html",
    "output/playwright/trace.zip",
    "scripts/integrate-rev2-three-packages.mjs",
    "qa/rev2/REPORT.md",
    ".git/config",
    "source.wav",
    "source.ogg",
    "render.wav",
    "assets/audio/r4d-music-mountain-king-rev1/manifest.json",
    "assets/ui/rev2/observatory-state-atlas.png",
)

PRIVATE_REF = re.compile(
    rb"(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|file://|https?://10\.\d+\.\d+\.\d+|"
    rb"https?://192\.168\.\d+\.\d+|https?://172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)",
    re.IGNORECASE,
)


def sha256(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def cache_busted(base: str, relative: str, nonce: str) -> str:
    url = urllib.parse.urljoin(base, relative)
    parts = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
    query.append(("qa_cache_bust", nonce))
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(query), ""))


def fetch(url: str) -> tuple[bytes, int, str, dict[str, str]]:
    request = urllib.request.Request(url, headers={"User-Agent": "MUSIC-PERFORMANCE-01-independent-public-qa/2"})
    with urllib.request.urlopen(request, timeout=90) as response:
        return (
            response.read(),
            response.status,
            response.geturl(),
            {key.lower(): value for key, value in response.headers.items()},
        )


def tree_sha256(rows: list[dict[str, object]]) -> str:
    digest = hashlib.sha256()
    for row in rows:
        digest.update(f"{row['sha256']}  {row['bytes']}  {row['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    parser.add_argument("--release-manifest", required=True, type=Path)
    parser.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()

    base_parts = urllib.parse.urlsplit(args.base_url)
    if base_parts.scheme != "https" or base_parts.hostname != "superflight.space":
        raise ValueError("base URL must be the intended superflight.space HTTPS leaf")
    if args.report.exists():
        raise FileExistsError(f"refusing to overwrite {args.report}")

    payload_manifest_bytes = args.payload_manifest.read_bytes()
    payload_manifest = json.loads(payload_manifest_bytes)
    release_manifest_bytes = args.release_manifest.read_bytes()
    release_manifest = json.loads(release_manifest_bytes)
    nonce = secrets.token_hex(12)
    errors: list[str] = []

    publication_receipt_sha = sha256(release_manifest_bytes)
    if release_manifest.get("release_manifest_sha256") != EXPECTED_MANIFEST_SHA:
        errors.append("publication receipt declares an unexpected server release manifest SHA")
    for key, expected in {
        "candidate_commit": EXPECTED_CANDIDATE,
        "candidate_runtime_tree_sha256": EXPECTED_RUNTIME_TREE,
        "public_payload_tree_sha256": EXPECTED_PAYLOAD_TREE,
        "build_identity_sha256": EXPECTED_BUILD_IDENTITY,
        "public_file_count": EXPECTED_FILE_COUNT,
        "public_total_bytes": EXPECTED_TOTAL_BYTES,
    }.items():
        if release_manifest.get(key) != expected:
            errors.append(f"release manifest {key} mismatch")

    manifest_rows = payload_manifest.get("files", [])
    if len(manifest_rows) != EXPECTED_FILE_COUNT:
        errors.append(f"payload manifest count {len(manifest_rows)} != {EXPECTED_FILE_COUNT}")
    if sum(int(row["bytes"]) for row in manifest_rows) != EXPECTED_TOTAL_BYTES:
        errors.append("payload manifest total bytes mismatch")
    if tree_sha256(manifest_rows) != EXPECTED_PAYLOAD_TREE:
        errors.append("payload manifest tree mismatch")

    identity_bytes, identity_status, identity_final, identity_headers = fetch(
        cache_busted(args.base_url, "build-identity.json", nonce)
    )
    identity = json.loads(identity_bytes)
    identity_checks = {
        "http_status": identity_status,
        "final_url": identity_final,
        "sha256": sha256(identity_bytes),
        "bytes": len(identity_bytes),
        "content_type": identity_headers.get("content-type", ""),
        "cache_control": identity_headers.get("cache-control"),
        "candidate_commit": identity.get("candidate_commit"),
        "package_tree_sha256": identity.get("package_tree_sha256"),
        "resource_count": len(identity.get("resources", [])),
    }
    if identity_checks["sha256"] != EXPECTED_BUILD_IDENTITY:
        errors.append("public build identity SHA mismatch")
    if identity.get("candidate_commit") != EXPECTED_CANDIDATE:
        errors.append("public build identity candidate mismatch")
    if identity.get("package_tree_sha256") != EXPECTED_RUNTIME_TREE:
        errors.append("public build identity runtime tree mismatch")
    if identity_headers.get("cache-control") != "no-store":
        errors.append("public build identity is not no-store")

    identity_by_path = {str(row["path"]): row for row in identity.get("resources", [])}
    manifest_by_path = {str(row["path"]): row for row in manifest_rows}
    if set(identity_by_path) != set(manifest_by_path) - {"build-identity.json"}:
        errors.append("identity resource paths do not equal payload manifest minus identity")

    def verify_row(row: dict[str, object]) -> dict[str, object]:
        path = str(row["path"])
        suffix = PurePosixPath(path).suffix.lower()
        url = cache_busted(args.base_url, path, nonce)
        try:
            payload, status, final_url, headers = fetch(url)
        except Exception as error:  # recorded, not hidden by a crash
            return {"path": path, "url": url, "ok": False, "error": repr(error)}
        content_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
        final = urllib.parse.urlsplit(final_url)
        actual_sha = sha256(payload)
        private_refs = []
        if suffix in {".html", ".css", ".js", ".json"}:
            private_refs = sorted({match.group(0).decode("ascii", "replace") for match in PRIVATE_REF.finditer(payload)})
        checks = {
            "status": status == 200,
            "https_host": final.scheme == "https" and final.hostname == "superflight.space",
            "bytes": len(payload) == int(row["bytes"]),
            "sha256": actual_sha == str(row["sha256"]),
            "mime": content_type == MIME.get(suffix),
            "no_store": headers.get("cache-control") == "no-store",
            "no_private_refs": not private_refs,
        }
        return {
            "path": path,
            "request_url": url,
            "final_url": final_url,
            "http_status": status,
            "expected_bytes": int(row["bytes"]),
            "actual_bytes": len(payload),
            "expected_sha256": str(row["sha256"]),
            "actual_sha256": actual_sha,
            "expected_mime": MIME.get(suffix),
            "actual_mime": content_type,
            "cache_control": headers.get("cache-control"),
            "private_refs": private_refs,
            "checks": checks,
            "ok": all(checks.values()),
        }

    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as executor:
        resources = list(executor.map(verify_row, manifest_rows))
    for row in resources:
        if not row.get("ok"):
            errors.append(f"public resource failed: {row['path']}")

    forbidden = []
    for path in FORBIDDEN_PATHS:
        url = cache_busted(args.base_url, path, nonce)
        status = None
        error_text = None
        try:
            _, status, final_url, _ = fetch(url)
        except urllib.error.HTTPError as error:
            status = error.code
            final_url = error.geturl()
        except Exception as error:
            final_url = url
            error_text = repr(error)
        ok = status == 404
        forbidden.append({"path": path, "request_url": url, "final_url": final_url, "status": status, "ok": ok, "error": error_text})
        if not ok:
            errors.append(f"forbidden path did not return 404: {path} ({status})")

    downloaded_rows = [
        {"path": row["path"], "bytes": row.get("actual_bytes"), "sha256": row.get("actual_sha256")}
        for row in resources
        if row.get("ok")
    ]
    downloaded_tree = tree_sha256(downloaded_rows) if len(downloaded_rows) == EXPECTED_FILE_COUNT else None
    if downloaded_tree != EXPECTED_PAYLOAD_TREE:
        errors.append(f"downloaded public tree mismatch: {downloaded_tree}")

    report = {
        "schema": "music-performance.rev2.public-v002.payload-qa.v1",
        "verdict": "PASS" if not errors else "FAIL",
        "base_url": args.base_url,
        "cache_bust_nonce": nonce,
        "expected": {
            "candidate_commit": EXPECTED_CANDIDATE,
            "runtime_tree_sha256": EXPECTED_RUNTIME_TREE,
            "public_payload_tree_sha256": EXPECTED_PAYLOAD_TREE,
            "build_identity_sha256": EXPECTED_BUILD_IDENTITY,
            "release_manifest_sha256": EXPECTED_MANIFEST_SHA,
            "file_count": EXPECTED_FILE_COUNT,
            "total_bytes": EXPECTED_TOTAL_BYTES,
        },
        "release_manifest": {
            "path": str(args.release_manifest.resolve()),
            "publication_receipt_sha256": publication_receipt_sha,
            "declared_server_release_manifest_sha256": release_manifest.get("release_manifest_sha256"),
        },
        "identity": identity_checks,
        "resources": resources,
        "resource_summary": {
            "declared": len(manifest_rows),
            "verified": sum(bool(row.get("ok")) for row in resources),
            "actual_total_bytes": sum(int(row.get("actual_bytes", 0)) for row in resources),
            "downloaded_tree_sha256": downloaded_tree,
            "mime_mismatches": [row["path"] for row in resources if row.get("checks") and not row["checks"]["mime"]],
            "private_reference_files": [row["path"] for row in resources if row.get("private_refs")],
        },
        "forbidden_paths": forbidden,
        "errors": errors,
        "limitations": [
            "HTTP byte verification does not prove browser audio behavior.",
            "This check does not traverse server directories; it proves the allowlist and selected forbidden paths from the public leaf.",
        ],
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"verdict": report["verdict"], "verified": report["resource_summary"]["verified"], "forbidden_404": sum(row["ok"] for row in forbidden), "errors": errors}, ensure_ascii=False))
    return 0 if not errors else 2


if __name__ == "__main__":
    raise SystemExit(main())
