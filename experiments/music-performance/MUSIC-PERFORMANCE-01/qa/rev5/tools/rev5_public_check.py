#!/usr/bin/env python3
"""Verify an exact future rev5 immutable HTTPS payload manifest.

This tool is intentionally not run without a supplied public URL/manifest. It
checks bytes, SHA-256, MIME, tree identity, forbidden references and expected
404 exclusions. Browser interaction/audio remains a separate headed gate.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


FORBIDDEN_TEXT = re.compile(
    r"localhost|127\.0\.0\.1|file://|[A-Za-z]:[\\/]|(?:^|[^0-9])(?:10\.(?:\d{1,3}\.){2}\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})",
    re.IGNORECASE | re.MULTILINE,
)


def fetch(url: str) -> tuple[int, bytes, str]:
    request = urllib.request.Request(url, headers={"Cache-Control": "no-store", "User-Agent": "R4D-Rev5-Technical-QA/1"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.read(), response.headers.get_content_type()
    except urllib.error.HTTPError as error:
        return error.code, error.read(), error.headers.get_content_type()


def cache_busted(base: str, path: str, suffix: str) -> str:
    target = urllib.parse.urljoin(base, path)
    separator = "&" if "?" in target else "?"
    return f"{target}{separator}_qa_cb=rev5-{suffix}-{time.time_ns()}"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--manifest", required=True, type=Path)
    args = parser.parse_args()
    if not args.base_url.startswith("https://"):
        print(json.dumps({"status": "FAIL", "error": "public base URL must be HTTPS"}, indent=2))
        return 2
    manifest: dict[str, Any] = json.loads(args.manifest.read_text(encoding="utf-8"))
    if manifest.get("schema") != "r4d.music-performance.rev5.public-manifest.v1":
        print(json.dumps({"status": "FAIL", "error": "manifest schema mismatch"}, indent=2))
        return 2
    checked = []
    forbidden_refs = []
    for index, row in enumerate(manifest.get("files", [])):
        status, body, content_type = fetch(cache_busted(args.base_url, row["path"], str(index)))
        sha = hashlib.sha256(body).hexdigest()
        passed = status == 200 and len(body) == row["bytes"] and sha == row["sha256"] and content_type == row["mime"]
        text_like = content_type.startswith("text/") or content_type in {"application/json", "application/javascript"}
        if text_like:
            text = body.decode("utf-8", errors="replace")
            for match in sorted(set(FORBIDDEN_TEXT.findall(text))):
                forbidden_refs.append({"path": row["path"], "match": match})
        checked.append({"path": row["path"], "status": status, "bytes": len(body), "sha256": sha, "mime": content_type, "pass": passed})
    tree_rows = sorted(({"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in checked), key=lambda row: row["path"])
    tree_text = "".join(f"{row['sha256']}  {row['bytes']}  {row['path']}\n" for row in tree_rows).encode()
    tree_sha = hashlib.sha256(tree_text).hexdigest()
    excluded = []
    for index, path in enumerate(manifest.get("forbiddenPaths", [])):
        status, _, _ = fetch(cache_busted(args.base_url, path, f"forbidden-{index}"))
        excluded.append({"path": path, "status": status, "pass": status == 404})
    failures = [row for row in checked if not row["pass"]]
    exclusion_failures = [row for row in excluded if not row["pass"]]
    passed = not failures and not exclusion_failures and not forbidden_refs and tree_sha == manifest.get("publicTreeSha256")
    result = {
        "status": "PUBLIC_PAYLOAD_EXACT" if passed else "FAIL",
        "baseUrl": args.base_url,
        "checked": len(checked),
        "passed": len(checked) - len(failures),
        "failures": failures,
        "forbiddenReferences": forbidden_refs,
        "forbiddenPaths": excluded,
        "treeSha256": tree_sha,
        "treeMatch": tree_sha == manifest.get("publicTreeSha256"),
        "note": "Payload identity only; this does not prove browser PCM, touch flow, physical phone output or musical acceptance.",
    }
    print(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True))
    return 0 if passed else 2


if __name__ == "__main__":
    raise SystemExit(main())
