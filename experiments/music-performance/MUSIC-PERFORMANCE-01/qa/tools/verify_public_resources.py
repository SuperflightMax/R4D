#!/usr/bin/env python3
"""Download and hash every resource declared by an mpqa public build identity."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import secrets
import urllib.parse
import urllib.request
from pathlib import Path


HEX40 = re.compile(r"^[0-9a-f]{40}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")


def with_nonce(url: str, nonce: str) -> str:
    parts = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
    query.append(("qa_cache_bust", nonce))
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(query), parts.fragment))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--identity", required=True, type=Path)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--out-dir", required=True, type=Path)
    parser.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()

    identity = json.loads(args.identity.read_text(encoding="utf-8-sig"))
    if identity.get("schema") != "mpqa.build-identity.v1":
        raise ValueError("Unsupported build identity schema")
    commit = str(identity.get("candidate_commit", "")).lower()
    tree = str(identity.get("package_tree_sha256", "")).lower()
    if not HEX40.fullmatch(commit):
        raise ValueError("build identity candidate_commit must be 40 lowercase hex")
    if not HEX64.fullmatch(tree):
        raise ValueError("build identity package_tree_sha256 must be 64 lowercase hex")
    resources = identity.get("resources")
    if not isinstance(resources, list) or not resources:
        raise ValueError("build identity resources must be a non-empty array")

    base = urllib.parse.urlsplit(args.base_url)
    if base.scheme != "https" or not base.netloc:
        raise ValueError("base-url must be an absolute HTTPS URL")
    if base.hostname in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("base-url must not point to a local machine")

    out_dir = args.out_dir.resolve()
    if out_dir.exists() and any(out_dir.iterdir()):
        raise FileExistsError(f"Refusing to overwrite non-empty evidence directory: {out_dir}")
    out_dir.mkdir(parents=True, exist_ok=True)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    if args.report.exists():
        raise FileExistsError(f"Refusing to overwrite existing report: {args.report}")

    nonce = secrets.token_hex(12)
    results = []
    errors = []
    for index, resource in enumerate(resources, start=1):
        path = str(resource.get("path", ""))
        declared_url = str(resource.get("url", path))
        expected_hash = str(resource.get("sha256", "")).lower()
        expected_bytes = resource.get("bytes")
        if not path or not HEX64.fullmatch(expected_hash) or not isinstance(expected_bytes, int) or expected_bytes < 0:
            errors.append(f"resource {index}: invalid path/hash/bytes declaration")
            continue
        url = urllib.parse.urljoin(args.base_url, declared_url)
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme != "https" or not parsed.netloc or parsed.hostname in {"localhost", "127.0.0.1", "::1"}:
            errors.append(f"resource {path}: unsafe/non-HTTPS URL {url!r}")
            continue
        request_url = with_nonce(url, nonce)
        request = urllib.request.Request(request_url, headers={"User-Agent": "MUSIC-PERFORMANCE-01-independent-qa/1"})
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                payload = response.read()
                final_url = response.geturl()
                headers = dict(response.headers.items())
                status = response.status
        except Exception as error:  # recorded as evidence; report still written
            errors.append(f"resource {path}: download failed: {error}")
            continue
        actual_hash = hashlib.sha256(payload).hexdigest()
        actual_bytes = len(payload)
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(path).name or "resource")
        output = out_dir / f"{index:04d}-{safe_name}"
        output.write_bytes(payload)
        match = actual_hash == expected_hash and actual_bytes == expected_bytes
        if not match:
            errors.append(f"resource {path}: bytes/hash mismatch")
        results.append({
            "path": path,
            "declared_url": declared_url,
            "request_url": request_url,
            "final_url": final_url,
            "http_status": status,
            "response_headers": headers,
            "expected_bytes": expected_bytes,
            "actual_bytes": actual_bytes,
            "expected_sha256": expected_hash,
            "actual_sha256": actual_hash,
            "match": match,
            "saved_as": str(output),
        })

    report = {
        "schema": "mpqa.public-resource-verify.v1",
        "status": "MATCH" if len(results) == len(resources) and not errors else "MISMATCH_OR_INCOMPLETE",
        "product_verdict": None,
        "identity": str(args.identity.resolve()),
        "candidate_commit": commit,
        "package_id": identity.get("package_id"),
        "package_tree_sha256": tree,
        "base_url": args.base_url,
        "resource_count_declared": len(resources),
        "resource_count_downloaded": len(results),
        "resources": results,
        "errors": errors,
        "limitation": "Byte identity does not replace a physical mobile-browser load or prove licensing/provenance.",
    }
    with args.report.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
    print(json.dumps({"status": report["status"], "downloaded": len(results), "errors": len(errors), "report": str(args.report.resolve())}, ensure_ascii=False))
    return 0 if report["status"] == "MATCH" else 2


if __name__ == "__main__":
    raise SystemExit(main())
