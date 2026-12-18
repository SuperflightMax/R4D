#!/usr/bin/env python3
"""Focused external HTTPS byte, MIME, catalog and boundary checks for public v009."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


TEXT_MIMES = {"application/javascript", "application/json", "text/css", "text/html"}
FORBIDDEN_TEXT = {
    "loopback": re.compile(r"\blocalhost\b|\b127\.0\.0\.1\b", re.I),
    "file_url": re.compile(r"\bfile://", re.I),
    "windows_path": re.compile(r"(?<![A-Za-z])[A-Za-z]:[\\/]"),
    "server_path": re.compile(r"(?<![A-Za-z0-9_])/srv/", re.I),
    "private_route": re.compile(r"__private-astra__|privateAstraOverlay", re.I),
    "private_label": re.compile(
        r"\bprivate(?:[\s_-]+local)?[\s_-]+(?:candidate|overlay|risk)\b|"
        r"\b(?:candidate|overlay|risk)[\s_-]+private\b",
        re.I,
    ),
    "stale_qa": re.compile(
        r"ba514c7029f0a9af9a552d7d23de0be7e4934916|ANDROID_NOSTORE_CANDIDATE|"
        r"independent_qa_commit|independent_qa_verdict|unchanged v002 control|rolled_back_v003_root",
        re.I,
    ),
}


def sha256_bytes(body: bytes) -> str:
    return hashlib.sha256(body).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


def with_cache_buster(url: str, token: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    query.append(("qa_public_v009", token))
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urllib.parse.urlencode(query), parsed.fragment))


def fetch(url: str, token: str, *, retries: int = 3) -> tuple[dict[str, Any], bytes]:
    request_url = with_cache_buster(url, token)
    last_error: Exception | None = None
    for attempt in range(retries):
        request = urllib.request.Request(
            request_url,
            headers={
                "User-Agent": "technical-qa-r4d-music-performance-01/public-v009",
                "Cache-Control": "no-cache, no-store",
                "Pragma": "no-cache",
            },
        )
        try:
            started = time.perf_counter()
            with urllib.request.urlopen(request, timeout=45, context=ssl.create_default_context()) as response:
                body = response.read()
                final_url = response.geturl()
                content_type = response.headers.get_content_type()
                headers = {
                    key.lower(): value
                    for key, value in response.headers.items()
                    if key.lower() in {"cache-control", "content-length", "content-type", "etag", "last-modified", "server", "strict-transport-security"}
                }
                return ({
                    "request_url": request_url,
                    "final_url": final_url,
                    "status": response.status,
                    "bytes": len(body),
                    "sha256": sha256_bytes(body),
                    "mime": content_type,
                    "elapsed_ms": round((time.perf_counter() - started) * 1000, 3),
                    "headers": headers,
                }, body)
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
            if attempt + 1 < retries:
                time.sleep(0.4 * (attempt + 1))
    raise RuntimeError(f"GET failed after {retries} attempts: {request_url}: {last_error}")


def check_expected(row: dict[str, Any], observed: dict[str, Any]) -> list[str]:
    failures = []
    for key in ("bytes", "sha256", "mime"):
        if observed.get(key) != row.get(key):
            failures.append(f"{row['path']} {key}: expected {row.get(key)!r}, got {observed.get(key)!r}")
    if observed.get("status") != 200:
        failures.append(f"{row['path']} status: expected 200, got {observed.get('status')}")
    final = urllib.parse.urlsplit(observed.get("final_url", ""))
    if final.scheme != "https" or final.netloc != "superflight.space":
        failures.append(f"{row['path']} escaped expected HTTPS origin: {observed.get('final_url')}")
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--payload-manifest", required=True, type=Path)
    parser.add_argument("--payload-manifest-sha256", required=True)
    parser.add_argument("--review-catalog-sha256", required=True)
    parser.add_argument("--r4d-catalog-sha256", required=True)
    parser.add_argument("--representative-mp3-sha256", required=True)
    parser.add_argument("--v008-identity-sha256", required=True)
    parser.add_argument("--candidate", required=True)
    parser.add_argument("--runtime-tree", required=True)
    parser.add_argument("--release-commit", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    manifest_path = args.payload_manifest.resolve(strict=True)
    payload = json.loads(manifest_path.read_text(encoding="utf-8"))
    rows = payload.get("files", [])
    by_path = {row["path"]: row for row in rows}
    base_url = args.base_url.rstrip("/") + "/"
    token_root = f"{int(time.time() * 1000)}-{args.candidate[:8]}"
    selected_paths = [row["path"] for row in rows if row.get("mime") in TEXT_MIMES]
    representative = next((row for row in rows if row.get("sha256") == args.representative_mp3_sha256), None)
    if representative is None:
        raise ValueError("representative MP3 SHA is absent from payload manifest")
    selected_paths.append(representative["path"])

    observations: list[dict[str, Any]] = []
    failures: list[str] = []
    text_hits: list[dict[str, Any]] = []
    text_bodies: dict[str, str] = {}
    for index, relative in enumerate(selected_paths):
        expected = by_path[relative]
        observed, body = fetch(urllib.parse.urljoin(base_url, relative), f"{token_root}-{index}")
        observed["path"] = relative
        observations.append(observed)
        failures.extend(check_expected(expected, observed))
        if expected.get("mime") in TEXT_MIMES:
            text = body.decode("utf-8", errors="replace")
            text_bodies[relative] = text
            for line_number, line in enumerate(text.splitlines(), start=1):
                for kind, pattern in FORBIDDEN_TEXT.items():
                    if pattern.search(line):
                        text_hits.append({"path": relative, "line": line_number, "kind": kind, "text": line.strip()[:240]})

    auxiliary_specs = [
        ("review_catalog", "https://superflight.space/review/", args.review_catalog_sha256, "text/html"),
        ("r4d_catalog", "https://superflight.space/review/r4d/", args.r4d_catalog_sha256, "text/html"),
        ("v008_identity", "https://superflight.space/review/r4d/music-performance-01/v008/build-identity.json", args.v008_identity_sha256, "application/json"),
    ]
    auxiliaries: dict[str, Any] = {}
    auxiliary_bodies: dict[str, str] = {}
    for index, (name, url, expected_sha, expected_mime) in enumerate(auxiliary_specs):
        observed, body = fetch(url, f"{token_root}-aux-{index}")
        auxiliaries[name] = observed
        auxiliary_bodies[name] = body.decode("utf-8", errors="replace")
        if observed["status"] != 200 or observed["sha256"] != expected_sha or observed["mime"] != expected_mime:
            failures.append(f"{name} identity mismatch: {observed}")
        final = urllib.parse.urlsplit(observed["final_url"])
        if final.scheme != "https" or final.netloc != "superflight.space":
            failures.append(f"{name} escaped expected HTTPS origin")

    build_identity = json.loads(text_bodies["build-identity.json"])
    runtime_catalog = json.loads(text_bodies["assets/audio/astra-rev5/catalog.json"])
    manifest_paths = [str(item.get("manifest", "")).removeprefix("./") for item in runtime_catalog.get("packages", [])]
    expected_manifest_paths = sorted(
        row["path"] for row in rows
        if row["path"].startswith("assets/audio/astra-rev5/manifests/") and row["path"].endswith(".json")
    )
    catalog_review = auxiliary_bodies["review_catalog"]
    catalog_r4d = auxiliary_bodies["r4d_catalog"]
    v008_identity = json.loads(auxiliary_bodies["v008_identity"])
    review_v009 = "/review/r4d/music-performance-01/v009/"
    r4d_v009 = "./music-performance-01/v009/"
    r4d_v008 = "./music-performance-01/v008/"
    catalog_links = {
        "review_has_current_v009": review_v009 in catalog_review,
        "review_links_r4d_history": "/review/r4d/#music-performance-history-items" in catalog_review,
        "r4d_has_current_v009": review_v009 in catalog_r4d or r4d_v009 in catalog_r4d,
        "r4d_has_history_v008": "/review/r4d/music-performance-01/v008/" in catalog_r4d or r4d_v008 in catalog_r4d,
        "r4d_v009_before_v008": min(
            value for value in (catalog_r4d.find(review_v009), catalog_r4d.find(r4d_v009)) if value >= 0
        ) < min(
            value for value in (catalog_r4d.find("/review/r4d/music-performance-01/v008/"), catalog_r4d.find(r4d_v008)) if value >= 0
        ),
    }
    checks = {
        "payload_manifest_sha256": sha256_file(manifest_path) == args.payload_manifest_sha256,
        "payload_identity": payload.get("runtime_candidate_commit") == args.candidate and payload.get("runtime_git_subtree") == args.runtime_tree,
        "selected_public_bytes_exact": not failures,
        "all_public_text_exact": len([row for row in observations if row["path"] in text_bodies]) == len(selected_paths) - 1,
        "no_forbidden_public_text": not text_hits,
        "six_public_manifests_reachable_exact": sorted(manifest_paths) == expected_manifest_paths and len(manifest_paths) == 6,
        "nine_packages_default_shchedryk": build_identity.get("public_package_count") == 9 and build_identity.get("default_package_id") == "r4d-music-shchedryk-industrial-rev5-01",
        "build_identity_product": build_identity.get("product", {}).get("commit") == args.candidate and build_identity.get("product", {}).get("runtime_git_subtree") == args.runtime_tree,
        "build_identity_release_boundary": build_identity.get("release_boundary", {}).get("publication") == "not performed" and build_identity.get("release_boundary", {}).get("listening_acceptance") == "not claimed",
        "representative_mp3": representative["mime"] == "audio/mpeg" and representative["sha256"] == args.representative_mp3_sha256,
        "catalog_links_current_and_history": all(catalog_links.values()),
        "v008_identity_preserved": auxiliaries["v008_identity"]["sha256"] == args.v008_identity_sha256,
    }
    result = {
        "schema": "r4d.music-performance.rev5.public-v009-https-static.v1",
        "base_url": base_url,
        "candidate_commit": args.candidate,
        "runtime_tree": args.runtime_tree,
        "release_commit": args.release_commit,
        "cache_buster_root": token_root,
        "payload_manifest_sha256": sha256_file(manifest_path),
        "selected_resources": observations,
        "selected_resource_count": len(observations),
        "text_resource_count": len(text_bodies),
        "representative_mp3": representative,
        "auxiliaries": auxiliaries,
        "catalog_links": catalog_links,
        "v008_identity": {
            "schema": v008_identity.get("schema"),
            "sha256": auxiliaries["v008_identity"]["sha256"],
        },
        "text_leakage_hits": text_hits,
        "checks": checks,
        "failures": failures + [name for name, passed in checks.items() if not passed],
        "status": "PASS" if all(checks.values()) and not failures else "FAIL",
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"status": result["status"], "failures": result["failures"], "resource_count": len(observations), "output": str(args.output)}, ensure_ascii=False, indent=2))
    return 0 if result["status"] == "PASS" else 2


if __name__ == "__main__":
    raise SystemExit(main())
