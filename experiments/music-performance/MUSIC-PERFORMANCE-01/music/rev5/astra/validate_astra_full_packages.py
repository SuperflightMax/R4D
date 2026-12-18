#!/usr/bin/env python3
"""Validate private Astra full-six manifests, hashes, decode, and complements."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import soundfile as sf


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_audio(path: Path, expected: dict) -> tuple[int, int]:
    if sha256(path) != expected["sha256"]:
        raise ValueError(f"SHA-256 mismatch: {path}")
    info = sf.info(path)
    if info.samplerate != 44_100 or info.channels != 2 or info.format != "WAV" or info.subtype != "PCM_24":
        raise ValueError(f"Unexpected browser derivative format: {path}: {info}")
    if info.frames != expected["frames"]:
        raise ValueError(f"Frame mismatch: {path}")
    return 1, path.stat().st_size


def complement_metrics(full_path: Path, player_path: Path, backing_path: Path) -> tuple[float, float]:
    peak = 0.0
    square_sum = 0.0
    sample_count = 0
    with sf.SoundFile(full_path) as full, sf.SoundFile(player_path) as player, sf.SoundFile(backing_path) as backing:
        while True:
            full_chunk = full.read(262_144, dtype="float32", always_2d=True)
            if not len(full_chunk):
                break
            player_chunk = player.read(len(full_chunk), dtype="float32", always_2d=True)
            backing_chunk = backing.read(len(full_chunk), dtype="float32", always_2d=True)
            residual = full_chunk - player_chunk - backing_chunk
            peak = max(peak, float(np.max(np.abs(residual))))
            square_sum += float(np.sum(residual.astype(np.float64) ** 2))
            sample_count += residual.size
    return peak, math.sqrt(square_sum / sample_count)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("aggregate_manifest", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    aggregate = json.loads(args.aggregate_manifest.read_text(encoding="utf-8"))
    if aggregate["collectionId"] != "music-rev5-astra-full-six-v001" or aggregate["packageCount"] != 6:
        raise ValueError("Expected exact full-six collection")
    results = []
    total_audio = 0
    total_bytes = 0
    for aggregate_record in aggregate["packages"]:
        package_path = Path(aggregate_record["packagePath"])
        if sha256(package_path) != aggregate_record["packageSha256"]:
            raise ValueError(f"Package manifest mismatch: {package_path}")
        package = json.loads(package_path.read_text(encoding="utf-8"))
        if package["publicationRights"] != "BLOCKED_PENDING_WRITTEN_PERMISSION":
            raise ValueError(f"Publication gate missing: {package['packageId']}")
        if not package["validation"]["allAnchorsStructuralPass"]:
            raise ValueError(f"Anchor structural failure: {package['packageId']}")
        package_root = package_path.parent
        output_paths = {}
        for key, record in package["browserDelivery"]["outputs"].items():
            path = package_root / record["relativePath"]
            count, size = validate_audio(path, record)
            total_audio += count
            total_bytes += size
            output_paths[key] = path
        phrase_event_count = 0
        max_phrase_attack_span = 0.0
        for phrase in package["tapRelativeGroups"]["groups"]:
            path = package_root / phrase["audio"]["relativePath"]
            count, size = validate_audio(path, phrase["audio"])
            total_audio += count
            total_bytes += size
            phrase_event_count += phrase["eventCount"]
            max_phrase_attack_span = max(
                max_phrase_attack_span,
                max((event["relativeAttackSeconds"] for event in phrase["events"]), default=0.0),
            )
        if phrase_event_count != package["role"]["eventCount"]:
            raise ValueError(f"Role events are not covered exactly once: {package['packageId']}")
        peak, rms = complement_metrics(output_paths["fullReference"], output_paths["playerRole"], output_paths["backing"])
        # Three independently quantized PCM24 streams can differ by two LSBs.
        if peak > 3.0e-7:
            raise ValueError(f"PCM24 complement residual too large: {package['packageId']}: {peak}")
        duration = package["source"]["durationSeconds"]
        core_durations = [record["durationSeconds"] for record in package["browserDelivery"]["outputs"].values()]
        if any(abs(item - duration) > 1.0e-6 for item in core_durations):
            raise ValueError(f"Core derivative duration mismatch: {package['packageId']}")
        results.append(
            {
                "packageId": package["packageId"],
                "durationSeconds": duration,
                "tempoPointCount": len(package["tempoMap"]),
                "roleEventCount": package["role"]["eventCount"],
                "phraseCount": package["tapRelativeGroups"]["count"],
                "phraseEventCount": phrase_event_count,
                "maxPhraseInternalAttackSpanSeconds": round(max_phrase_attack_span, 6),
                "longNoteCount": package["role"]["longNoteCount"],
                "lastRoleAttackSeconds": package["role"]["lastAttackSeconds"],
                "tailAfterLastRoleAttackSeconds": package["role"]["tailAfterLastAttackSeconds"],
                "anchorIds": [anchor["id"] for anchor in package["anchors"]],
                "allAnchorsStructuralPass": True,
                "listeningPass": "NOT_CLAIMED",
                "fullPeakDbfs": package["validation"]["fullStats"]["peakDbfs"],
                "playerPeakDbfs": package["validation"]["playerStats"]["peakDbfs"],
                "backingPeakDbfs": package["validation"]["backingStats"]["peakDbfs"],
                "roleActivePlayerToFullRmsDb": package["validation"]["roleActivePlayerToFullRmsDb"],
                "writtenComplementResidualPeak": peak,
                "writtenComplementResidualRms": rms,
            }
        )
    report = {
        "schemaVersion": 1,
        "collectionId": aggregate["collectionId"],
        "aggregateManifestSha256": sha256(args.aggregate_manifest),
        "packageCount": len(results),
        "decodedAudioFileCount": total_audio,
        "decodedAudioBytes": total_bytes,
        "allHashesMatch": True,
        "allAudioDecodes": True,
        "allPhraseEventsCoveredExactlyOnce": True,
        "allAnchorsStructuralPass": True,
        "listeningPass": "NOT_CLAIMED",
        "publicationRights": "BLOCKED_PENDING_WRITTEN_PERMISSION",
        "packages": results,
    }
    if args.output:
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        report["validationReportPath"] = str(args.output)
        report["validationReportSha256"] = sha256(args.output)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
