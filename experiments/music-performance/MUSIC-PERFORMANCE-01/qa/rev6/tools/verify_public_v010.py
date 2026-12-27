#!/usr/bin/env python3
"""Independent read-only HTTPS byte/MIME gate for MUSIC-PERFORMANCE-01 v010."""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import http.client
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path, PurePosixPath


PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v010/"
EXPECTED_MANIFEST = "187b29e007de77860cf2f9db1f61ea41125cc4463e983920f512401cbeaa1a3e"
EXPECTED_TREE = "175b0e345b04bce693a762d7c1406edf56f05957a17a226ea78999652ff021be"
EXPECTED_FILES = 2220
EXPECTED_BYTES = 337_922_372
EXPECTED_PRODUCT = "85df24186a757120337520798ba2a65723ce6de4"
EXPECTED_RUNTIME = "f909a7bd5dfd8699ee1a05f913482b58e84917d2"
EXPECTED_QA = "78207725b7377416518af53e7e551bde8c619d35"
EXPECTED_V009_IDENTITY = "79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a"
EXPECTED_V008_IDENTITY = "ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4"
EXPECTED_CATALOGS = {
    "review/index.html": "05f82a57f6b0452a1d5beb53b3a57c7973bb6d130c0de0ce938308e2c0a8707b",
    "review/r4d/index.html": "1bc38970a43c94ad50a221528c956570e1289a6485d2d4a8381087a0fda00ed2",
}
EXPECTED_REPRESENTATIVE_WAV = {
    "path": "assets/audio/rev6-difficulty/levels/rev6-dog-polka-difficulty-v003/subdivisions/phrase-002-moment-01.wav",
    "bytes": 144764,
    "sha256": "8328843a2b9b01724831d4b8e374ba2fb09cbde8405dfe6ea376e70dd95f08ab",
    "mime": "audio/wav",
}
ALLOWED_SUFFIXES = {".html", ".css", ".js", ".json", ".mp3", ".png", ".wav"}
FORBIDDEN_PARTS = {
    "qa", "test", "tests", "source", "sources", "render", "renders",
    "validation", "output", "node_modules", "private", "stems", "banks",
}
FORBIDDEN_TEXT = {
    "server_path": re.compile(rb"(?<![A-Za-z0-9_])/srv/"),
    "local_path": re.compile(rb"(?<![A-Za-z])[KE]:[\\/]", re.I),
    "local_url": re.compile(rb"localhost|127\.0\.0\.1|file://", re.I),
    "private_overlay": re.compile(
        rb"__private-astra__|privateAstraOverlay|private local candidate|"
        rb"private local overlay|private risk slice",
        re.I,
    ),
    "secret": re.compile(rb"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[0-9A-Z]{16}", re.I),
}
TEXT_SUFFIXES = {".html", ".css", ".js", ".json"}


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def tree_sha256(rows: list[dict[str, object]]) -> str:
    digest = hashlib.sha256()
    for row in sorted(rows, key=lambda item: str(item["path"])):
        digest.update(f"{row['sha256']}  {row['bytes']}  {row['path']}\n".encode("utf-8"))
    return digest.hexdigest()


def fetch(url: str, attempts: int = 4, timeout: int = 180) -> tuple[bytes, str, int, dict[str, str], float]:
    last: Exception | None = None
    for attempt in range(attempts):
        started = time.perf_counter()
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": "MUSIC-PERFORMANCE-01-independent-public-qa-v010/1",
                "Accept-Encoding": "identity",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                payload = response.read()
                headers = {key.lower(): value for key, value in response.headers.items()}
                return payload, response.geturl(), response.status, headers, time.perf_counter() - started
        except (TimeoutError, OSError, http.client.RemoteDisconnected, urllib.error.URLError, urllib.error.HTTPError) as error:
            last = error
            if isinstance(error, urllib.error.HTTPError) and error.code not in (429, 502, 503, 504):
                raise
            if attempt + 1 < attempts:
                time.sleep(1.5 * (2**attempt))
    raise RuntimeError(f"failed after {attempts} attempts: {url}: {last}")


def normalized_mime(headers: dict[str, str]) -> str:
    return headers.get("content-type", "").split(";", 1)[0].strip().lower()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--v009-manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--retry-from", type=Path)
    args = parser.parse_args()

    manifest_sha = sha256_file(args.manifest)
    if manifest_sha != EXPECTED_MANIFEST:
        raise ValueError(f"payload manifest mismatch: {manifest_sha}")
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    rows = manifest["files"]
    compact = [{"path": row["path"], "bytes": row["bytes"], "sha256": row["sha256"]} for row in rows]
    if len(rows) != EXPECTED_FILES or sum(int(row["bytes"]) for row in rows) != EXPECTED_BYTES:
        raise ValueError("payload count/size mismatch")
    if tree_sha256(compact) != EXPECTED_TREE or manifest["public_payload_tree_sha256"] != EXPECTED_TREE:
        raise ValueError("payload tree mismatch")
    for key, expected in (
        ("product_commit", EXPECTED_PRODUCT),
        ("runtime_subtree", EXPECTED_RUNTIME),
        ("candidate_qa_commit", EXPECTED_QA),
    ):
        if manifest.get(key) != expected:
            raise ValueError(f"manifest {key} mismatch")

    forbidden_paths = []
    for row in rows:
        path = PurePosixPath(str(row["path"]))
        if path.suffix.lower() not in ALLOWED_SUFFIXES or any(part.lower() in FORBIDDEN_PARTS for part in path.parts):
            forbidden_paths.append(str(path))
    if forbidden_paths:
        raise ValueError(f"forbidden public paths: {forbidden_paths[:5]}")

    prior = json.loads(args.retry_from.read_text(encoding="utf-8")) if args.retry_from else None
    retry_paths = [str(item["path"]) for item in prior.get("failures", [])] if prior else []
    if prior and not retry_paths:
        raise ValueError("retry evidence has no failed paths")
    target_rows = [row for row in rows if not prior or str(row["path"]) in retry_paths]
    if prior and len(target_rows) != len(retry_paths):
        raise ValueError("retry evidence contains paths outside the exact manifest")

    nonce = hashlib.sha256(f"v010-independent-{time.time_ns()}".encode()).hexdigest()[:20]
    forbidden_text_hits: list[dict[str, str]] = []
    durations: list[float] = []
    mime_counts: Counter[str] = Counter(prior.get("mime_counts", {})) if prior else Counter()
    failures: list[dict[str, object]] = []

    def check_row(row: dict[str, object]) -> dict[str, object]:
        relative = str(row["path"])
        url = urllib.parse.urljoin(PUBLIC_URL, urllib.parse.quote(relative, safe="/")) + f"?qa_public_v010={nonce}"
        payload, resolved, status, headers, elapsed = fetch(url)
        parsed = urllib.parse.urlsplit(resolved)
        observed_mime = normalized_mime(headers)
        problems = []
        if status != 200 or parsed.scheme != "https" or parsed.hostname != "superflight.space":
            problems.append("unsafe_status_or_redirect")
        if not parsed.path.startswith("/review/r4d/music-performance-01/v010/"):
            problems.append("escaped_route")
        if len(payload) != int(row["bytes"]):
            problems.append("size")
        if sha256_bytes(payload) != row["sha256"]:
            problems.append("sha256")
        if observed_mime != str(row["mime"]).lower():
            problems.append("mime")
        text_hits = []
        if PurePosixPath(relative).suffix.lower() in TEXT_SUFFIXES:
            for label, pattern in FORBIDDEN_TEXT.items():
                if pattern.search(payload):
                    text_hits.append(label)
        return {
            "path": relative,
            "bytes": len(payload),
            "sha256": sha256_bytes(payload),
            "mime": observed_mime,
            "elapsed_s": elapsed,
            "problems": problems,
            "text_hits": text_hits,
        }

    started = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(check_row, row): row for row in target_rows}
        for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
            row = futures[future]
            try:
                observed = future.result()
            except Exception as error:  # exact failure is retained in evidence
                failures.append({"path": row["path"], "error": repr(error)})
                continue
            durations.append(float(observed["elapsed_s"]))
            mime_counts[str(observed["mime"])] += 1
            if observed["problems"]:
                failures.append({"path": observed["path"], "problems": observed["problems"]})
            for hit in observed["text_hits"]:
                forbidden_text_hits.append({"path": str(observed["path"]), "pattern": str(hit)})
            if index % 100 == 0:
                print(f"verified {index}/{len(target_rows)}", flush=True)
    elapsed_total = time.perf_counter() - started

    catalogs = {}
    for relative, expected_sha in EXPECTED_CATALOGS.items():
        url = f"https://superflight.space/{relative}?qa_public_v010={nonce}"
        payload, resolved, status, headers, elapsed = fetch(url)
        text = payload.decode("utf-8", errors="replace")
        catalogs[relative] = {
            "status": status,
            "sha256": sha256_bytes(payload),
            "mime": normalized_mime(headers),
            "elapsed_s": elapsed,
            "contains_v010": "/review/r4d/music-performance-01/v010/" in text,
            "contains_v009": "/review/r4d/music-performance-01/v009/" in text,
            "resolved": resolved,
        }
        if status != 200 or sha256_bytes(payload) != expected_sha or normalized_mime(headers) != "text/html":
            failures.append({"path": relative, "problems": ["catalog_exactness"]})
        if "/review/r4d/music-performance-01/v010/" not in text:
            failures.append({"path": relative, "problems": ["catalog_v010_entry"]})

    preserved = {}
    for version, expected in (("v009", EXPECTED_V009_IDENTITY), ("v008", EXPECTED_V008_IDENTITY)):
        relative = f"review/r4d/music-performance-01/{version}/build-identity.json"
        payload, resolved, status, headers, elapsed = fetch(
            f"https://superflight.space/{relative}?qa_public_v010={nonce}"
        )
        preserved[version] = {
            "status": status,
            "sha256": sha256_bytes(payload),
            "mime": normalized_mime(headers),
            "elapsed_s": elapsed,
            "resolved": resolved,
        }
        if status != 200 or sha256_bytes(payload) != expected:
            failures.append({"path": relative, "problems": ["preserved_identity"]})

    v009_manifest = json.loads(args.v009_manifest.read_text(encoding="utf-8"))
    v009_rows = v009_manifest["files"]
    v009_representatives = []
    for suffix in (".html", ".css", ".js", ".json", ".mp3", ".png"):
        row = next(row for row in v009_rows if PurePosixPath(row["path"]).suffix.lower() == suffix)
        relative = str(row["path"])
        payload, resolved, status, headers, elapsed = fetch(
            urllib.parse.urljoin(
                "https://superflight.space/review/r4d/music-performance-01/v009/",
                urllib.parse.quote(relative, safe="/"),
            ) + f"?qa_public_v010={nonce}"
        )
        observed = {
            "path": relative,
            "status": status,
            "sha256": sha256_bytes(payload),
            "mime": normalized_mime(headers),
            "elapsed_s": elapsed,
            "resolved": resolved,
        }
        v009_representatives.append(observed)
        if (
            status != 200
            or len(payload) != int(row["bytes"])
            or sha256_bytes(payload) != row["sha256"]
            or normalized_mime(headers) != str(row["mime"]).lower()
        ):
            failures.append({"path": f"v009/{relative}", "problems": ["preserved_representative"]})

    excluded = {}
    for relative in ("rev6-qa-export.json", "rev6-payload-manifest.json", "build-identity.json", "private.zip", "source.flac"):
        url = urllib.parse.urljoin(PUBLIC_URL, relative) + f"?qa_public_v010={nonce}"
        request = urllib.request.Request(url, headers={"User-Agent": "MUSIC-PERFORMANCE-01-independent-public-qa-v010/1"})
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                excluded[relative] = response.status
        except urllib.error.HTTPError as error:
            excluded[relative] = error.code
        if excluded[relative] != 404:
            failures.append({"path": relative, "problems": ["excluded_not_404"]})

    representative = next(row for row in rows if row["path"] == EXPECTED_REPRESENTATIVE_WAV["path"])
    if any(representative[key] != EXPECTED_REPRESENTATIVE_WAV[key] for key in ("bytes", "sha256", "mime")):
        failures.append({"path": representative["path"], "problems": ["representative_manifest"]})

    evidence = {
        "schema": "r4d.music-performance.qa.rev6.public-v010-static.v1",
        "verdict": "PUBLIC_STATIC_PASS" if not failures and not forbidden_text_hits else "PUBLIC_STATIC_FAIL",
        "url": PUBLIC_URL,
        "manifest_sha256": manifest_sha,
        "payload_tree_sha256": tree_sha256(compact),
        "files": len(rows),
        "bytes": sum(int(row["bytes"]) for row in rows),
        "download_elapsed_s": round(elapsed_total, 3),
        "resource_rows_checked_this_run": len(target_rows),
        "retry_from": str(args.retry_from) if args.retry_from else None,
        "prior_failed_paths": retry_paths,
        "resource_elapsed_s": {
            "min": round(min(durations), 3) if durations else None,
            "median": round(sorted(durations)[len(durations) // 2], 3) if durations else None,
            "max": round(max(durations), 3) if durations else None,
        },
        "mime_counts": dict(sorted(mime_counts.items())),
        "representative_wav": EXPECTED_REPRESENTATIVE_WAV,
        "catalogs": catalogs,
        "preserved_identities": preserved,
        "v009_representatives": v009_representatives,
        "excluded_status": excluded,
        "forbidden_paths": forbidden_paths,
        "forbidden_text_hits": forbidden_text_hits,
        "failures": failures,
        "limitations": [
            "HTTPS byte/MIME verification does not establish browser audio behavior.",
            "Physical phone, headphones, DAC and acoustic output are outside this verifier.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({key: evidence[key] for key in ("verdict", "files", "bytes", "download_elapsed_s", "failures")}, indent=2))
    return 0 if evidence["verdict"] == "PUBLIC_STATIC_PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
