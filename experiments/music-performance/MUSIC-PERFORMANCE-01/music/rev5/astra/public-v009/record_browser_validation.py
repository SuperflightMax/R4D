#!/usr/bin/env python3
"""Bind an observed Chromium decode gate to an already-built v009 collection.

This post-build step first verifies the existing public allowlist, then records
the measured browser result in validation.json and regenerates the catalog and
allowlist identities. It never reads or publishes the private Astra sources.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


MIME_BY_SUFFIX = {".mp3": "audio/mpeg", ".json": "application/json"}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: dict) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def verify_allowlist(root: Path, allowlist: dict) -> None:
    listed = {record["path"]: record for record in allowlist["files"]}
    actual = {
        path.relative_to(root).as_posix(): path
        for path in root.rglob("*")
        if path.is_file() and path.name != "PUBLIC-ASSET-ALLOWLIST.json"
    }
    if set(listed) != set(actual):
        raise ValueError("Existing allowlist does not exactly cover the staging tree")
    for relative, path in actual.items():
        record = listed[relative]
        if record["bytes"] != path.stat().st_size or record["sha256"] != sha256(path):
            raise ValueError(f"Existing allowlist identity mismatch: {relative}")


def file_record(root: Path, relative: str) -> dict:
    path = root / relative
    return {
        "path": relative,
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
        "mime": MIME_BY_SUFFIX[path.suffix.lower()],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("collection_root", type=Path)
    parser.add_argument("--engine", required=True)
    parser.add_argument("--expected", type=int, required=True)
    parser.add_argument("--decoded", type=int, required=True)
    parser.add_argument("--errors", type=int, required=True)
    parser.add_argument("--audio-context-sample-rate", type=int, required=True)
    parser.add_argument("--source-encoding-sample-rate", type=int, required=True)
    parser.add_argument("--channels", type=int, required=True)
    parser.add_argument("--max-duration-delta-ms", type=float, required=True)
    parser.add_argument("--total-decoded-seconds", type=float, required=True)
    args = parser.parse_args()

    root = args.collection_root.resolve()
    allowlist_path = root / "PUBLIC-ASSET-ALLOWLIST.json"
    validation_path = root / "validation.json"
    catalog_path = root / "catalog.json"
    allowlist = load_json(allowlist_path)
    verify_allowlist(root, allowlist)

    if args.expected != args.decoded or args.errors != 0:
        raise ValueError("Refusing to bind a failing browser decode gate")
    if args.expected != sum(1 for path in root.rglob("*.mp3")):
        raise ValueError("Browser result count does not match staged MP3 count")
    if args.channels != 2 or args.source_encoding_sample_rate != 44_100:
        raise ValueError("Unexpected public asset format")
    if args.max_duration_delta_ms > 0.05:
        raise ValueError("Browser decoded duration drift exceeds 0.05 ms")

    validation = load_json(validation_path)
    validation["browserDecode"] = {
        "status": "PASS",
        "engine": args.engine,
        "inputMime": "audio/mpeg",
        "expectedAssets": args.expected,
        "decodedAssets": args.decoded,
        "errorCount": args.errors,
        "sourceEncodingSampleRate": args.source_encoding_sample_rate,
        "audioContextSampleRate": args.audio_context_sample_rate,
        "channelCount": args.channels,
        "maxDurationDeltaMilliseconds": args.max_duration_delta_ms,
        "maxDurationDeltaMillisecondsAllowed": 0.05,
        "totalDecodedSeconds": args.total_decoded_seconds,
        "note": "Web Audio decodes at the AudioContext hardware rate; 48 kHz here is expected resampling, not a source encoding change.",
    }
    write_json(validation_path, validation)

    catalog = load_json(catalog_path)
    catalog["validation"] = file_record(root, "validation.json")
    write_json(catalog_path, catalog)

    files = []
    for path in sorted(item for item in root.rglob("*") if item.is_file() and item != allowlist_path):
        relative = path.relative_to(root).as_posix()
        if path.suffix.lower() not in MIME_BY_SUFFIX:
            raise ValueError(f"Unexpected public staging extension: {relative}")
        files.append(file_record(root, relative))
    allowlist["fileCountExcludingThisManifest"] = len(files)
    allowlist["files"] = files
    write_json(allowlist_path, allowlist)

    print(
        json.dumps(
            {
                "collectionId": allowlist["collectionId"],
                "allowlistSha256": sha256(allowlist_path),
                "catalogSha256": sha256(catalog_path),
                "validationSha256": sha256(validation_path),
                "noticesSha256": sha256(root / "NOTICES.json"),
                "browserDecode": validation["browserDecode"],
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
