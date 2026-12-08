#!/usr/bin/env python3
"""Independently verify the exact rev3 Mountain King comparison package."""

from __future__ import annotations

import argparse
import hashlib
import json
import wave
from pathlib import Path, PurePosixPath


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--repo-handoff", required=True, type=Path)
    parser.add_argument("--runtime-control", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    root = args.root.resolve(strict=True)
    handoff = json.loads(args.repo_handoff.read_text(encoding="utf-8-sig"))
    manifest_path = root / "package-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
    checks: list[dict] = []

    declared = {item["path"]: item for item in manifest["artifacts"]}
    disk = {
        path.relative_to(root).as_posix(): path
        for path in root.rglob("*")
        if path.is_file()
    }
    mismatches = []
    for relative, item in declared.items():
        path = root / PurePosixPath(relative)
        if not path.is_file():
            mismatches.append({"path": relative, "problem": "missing"})
            continue
        actual_bytes = path.stat().st_size
        actual_sha = sha256(path)
        if actual_bytes != item["bytes"] or actual_sha != item["sha256"]:
            mismatches.append({
                "path": relative,
                "problem": "identity",
                "expected_bytes": item["bytes"],
                "actual_bytes": actual_bytes,
                "expected_sha256": item["sha256"],
                "actual_sha256": actual_sha,
            })
    checks.append({
        "name": "package_artifact_allowlist",
        "declared_files": len(declared),
        "disk_files": len(disk),
        "manifest_sha256": sha256(manifest_path),
        "expected_manifest_sha256": handoff["largePackage"]["manifestSha256"],
        "missing_added_or_changed": mismatches,
        "extras": sorted(set(disk) - set(declared) - {"package-manifest.json"}),
    })

    handoff_mp3 = {(item["variant"], item["stem"]): item for item in handoff["mp3"]}
    validation_path = root / "validation/validation-report.json"
    validation = json.loads(validation_path.read_text(encoding="utf-8-sig"))
    audio_rows = []
    for variant, items in validation["audio"].items():
        for item in items:
            wav_path = root / PurePosixPath(item["wav"])
            mp3_path = root / PurePosixPath(item["mp3"])
            with wave.open(str(wav_path), "rb") as stream:
                wav_facts = {
                    "sample_rate": stream.getframerate(),
                    "channels": stream.getnchannels(),
                    "frames": stream.getnframes(),
                    "duration_seconds": stream.getnframes() / stream.getframerate(),
                }
            expected_mp3 = handoff_mp3[(variant, item["stem"])]
            audio_rows.append({
                "variant": variant,
                "stem": item["stem"],
                "wav_sha_match": sha256(wav_path) == item["wavSha256"],
                "wav_bytes_match": wav_path.stat().st_size == item["wavBytes"],
                "mp3_sha_match": sha256(mp3_path) == item["mp3Sha256"] == expected_mp3["sha256"],
                "mp3_bytes_match": mp3_path.stat().st_size == item["mp3Bytes"] == expected_mp3["bytes"],
                "wav_facts": wav_facts,
                "reported_lufs": item["metrics"]["integratedLufs"],
                "reported_peak_dbfs": item["metrics"]["samplePeakDbfs"],
                "reported_clipped_samples": item["metrics"]["clippedSamples"],
            })
    full_lufs = [row["reported_lufs"] for row in audio_rows if row["stem"] == "full"]
    checks.append({
        "name": "nine_full_accompaniment_solo_pairs",
        "rows": audio_rows,
        "full_lufs": full_lufs,
        "full_lufs_spread": max(full_lufs) - min(full_lufs),
    })

    control = validation["controlIdentity"]
    runtime_control = args.runtime_control.resolve(strict=True)
    control_files = {
        "motifs": runtime_control / "data/motif-events.json",
        "accompaniment": runtime_control / "data/accompaniment-events.json",
        "instruments": runtime_control / "data/instrument-map.json",
    }
    checks.append({
        "name": "exact_v002_control_identity",
        "candidate_commit": control["candidateCommit"],
        "manifest_sha256": control["manifestSha256"],
        "runtime_hashes": {name: sha256(path) for name, path in control_files.items()},
        "expected_hashes": {
            "motifs": control["motifsSha256"],
            "accompaniment": control["accompanimentSha256"],
            "instruments": control["instrumentsSha256"],
        },
        "settings": control["settings"],
        "public_control_url": control["publicUrl"],
    })

    source_lock_path = root / "rights/source-lock.json"
    source_lock = json.loads(source_lock_path.read_text(encoding="utf-8-sig"))
    source_rows = []
    for item in [source_lock["notation"], *source_lock["samples"]]:
        local = Path(item["localPath"])
        source_rows.append({
            "role": item.get("role", "notation"),
            "license": item["license"],
            "url": item["url"],
            "exists": local.is_file(),
            "bytes_match": local.is_file() and local.stat().st_size == item["bytes"],
            "sha256_match": local.is_file() and sha256(local) == item["sha256"],
        })
    checks.append({
        "name": "rights_and_source_lock",
        "source_lock_sha256": sha256(source_lock_path),
        "expected_source_lock_sha256": handoff["largePackage"]["sourceLockSha256"],
        "sources": source_rows,
    })

    manual_path = root / "validation/manual-bpm-feasibility.json"
    manual = json.loads(manual_path.read_text(encoding="utf-8-sig"))
    checks.append({
        "name": "manual_bpm_static_evidence",
        "algorithm": manual["algorithm"],
        "realtime_contract": manual["realtimeContract"],
        "points": manual["points"],
        "known_limit": manual["knownLimit"],
    })

    failures = []
    allowlist = checks[0]
    if allowlist["missing_added_or_changed"] or allowlist["extras"]:
        failures.append("package allowlist mismatch")
    if allowlist["manifest_sha256"] != allowlist["expected_manifest_sha256"]:
        failures.append("manifest hash mismatch")
    if len(audio_rows) != 9 or any(not row[flag] for row in audio_rows for flag in ["wav_sha_match", "wav_bytes_match", "mp3_sha_match", "mp3_bytes_match"]):
        failures.append("audio identity mismatch")
    if any(abs(row["wav_facts"]["duration_seconds"] - 32.8) > 0.001 or row["wav_facts"]["sample_rate"] != 44100 or row["wav_facts"]["channels"] != 2 for row in audio_rows):
        failures.append("audio format mismatch")
    if max(full_lufs) - min(full_lufs) > 0.01:
        failures.append("full loudness mismatch")
    if any(row["reported_clipped_samples"] for row in audio_rows):
        failures.append("reported clipped samples")
    exact = checks[2]
    if exact["runtime_hashes"] != exact["expected_hashes"]:
        failures.append("v002 control data mismatch")
    rights = checks[3]
    if rights["source_lock_sha256"] != rights["expected_source_lock_sha256"] or any(not row[flag] for row in rights["sources"] for flag in ["exists", "bytes_match", "sha256_match"]):
        failures.append("rights/source-lock mismatch")

    report = {
        "schema": "r4d.music-performance.rev3.music-package-independent-verify.v1",
        "package_id": manifest["packageId"],
        "card_commit": manifest["cardCommit"],
        "root": str(root),
        "status": "PASS" if not failures else "FAIL",
        "failures": failures,
        "checks": checks,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"status": report["status"], "failures": failures, "out": str(args.out), "files": len(disk), "audio_rows": len(audio_rows), "sources": len(source_rows)}))
    return 0 if not failures else 2


if __name__ == "__main__":
    raise SystemExit(main())
