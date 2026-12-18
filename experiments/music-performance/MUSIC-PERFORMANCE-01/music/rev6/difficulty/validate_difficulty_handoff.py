#!/usr/bin/env python3
"""Validate an exact rev6 difficulty calibration collection on private storage."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import soundfile as sf


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("collection_manifest", type=Path)
    parser.add_argument("risk_manifest", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    collection_root = args.collection_manifest.parent
    collection = load(args.collection_manifest)
    risk = load(args.risk_manifest)
    if collection["levelCount"] != 9 or len(collection["levels"]) != 9:
        raise ValueError("Expected exactly nine calibration levels")
    risk_keys = ("shchedrykTheme", "jingleSwingAttackAlignment", "polkaPickup", "instrumentRoleTransition")
    if not all(risk[key]["pass"] for key in risk_keys):
        raise ValueError("A required risk assertion failed")
    if risk["jingleSwingAttackAlignment"]["shiftedSourceGroupCountAtLeast100ms"] != 24:
        raise ValueError("Jingle Swing shifted phrase count changed")

    audio_records: dict[str, dict] = {}
    level_results = []
    global_ids = set()
    max_peak = 0.0
    min_pair_side_rms = None
    max_pair_residual = 0.0
    min_partition_snr = None
    max_partition_residual = 0.0

    for descriptor in collection["levels"]:
        manifest_path = collection_root / descriptor["manifestRelativePath"]
        if sha256(manifest_path) != descriptor["manifestSha256"]:
            raise ValueError(f"Level manifest identity mismatch: {descriptor['calibrationId']}")
        manifest = load(manifest_path)
        counts = [item["actionMomentCount"] for item in manifest["frequencyLevels"]]
        if len(counts) != 10 or any(right <= left for left, right in zip(counts, counts[1:])):
            raise ValueError(f"Frequency levels are not ten strict steps: {descriptor['calibrationId']}")
        if len(manifest["coordinationLevels"]) != 10 or len(manifest["tempoLevels"]) != 10:
            raise ValueError(f"Missing ten coordination/tempo levels: {descriptor['calibrationId']}")

        events = {}
        for moment in manifest["moments"]:
            if moment["id"] in global_ids:
                raise ValueError(f"Duplicate stable moment identity: {moment['id']}")
            global_ids.add(moment["id"])
            for event in moment.get("events", []):
                events[event["id"]] = event
            audio = moment.get("audio", {})
            if "relativePath" in audio:
                audio_records[audio["relativePath"]] = audio

        for pair in manifest["pairCandidates"]:
            left_classes = {events[event_id]["midi"] % 12 for event_id in pair["left"]["eventIds"]}
            right_classes = {events[event_id]["midi"] % 12 for event_id in pair["right"]["eventIds"]}
            if not left_classes or not right_classes or left_classes & right_classes:
                raise ValueError(f"Fake/overlapping pair candidate: {pair['id']}")
            for side in ("left", "right"):
                audio = pair[side]["audio"]
                audio_records[audio["relativePath"]] = audio
                side_rms = audio["stats"]["rms"]
                if side_rms <= 1.0e-6:
                    raise ValueError(f"Silent pair side: {pair['id']} {side}")
                min_pair_side_rms = side_rms if min_pair_side_rms is None else min(min_pair_side_rms, side_rms)
            max_pair_residual = max(max_pair_residual, pair["sumResidualPeak"])

        validation = manifest["validation"]
        if validation.get("minPartitionSnrDb") is not None:
            min_partition_snr = validation["minPartitionSnrDb"] if min_partition_snr is None else min(min_partition_snr, validation["minPartitionSnrDb"])
        max_partition_residual = max(max_partition_residual, validation.get("maxPartitionResidualPeak", 0.0))
        level_results.append(
            {
                "calibrationId": descriptor["calibrationId"],
                "manifestSha256": descriptor["manifestSha256"],
                "frequencyCounts": counts,
                "playableMomentCount": descriptor["playableMomentCount"],
                "pairCandidateCount": descriptor["pairCandidateCount"],
                "holdCandidateCount": descriptor["holdCandidateCount"],
            }
        )

    actual_audio = {path.relative_to(collection_root).as_posix(): path for path in collection_root.rglob("*.wav")}
    if set(actual_audio) != set(audio_records):
        missing = sorted(set(audio_records) - set(actual_audio))
        extra = sorted(set(actual_audio) - set(audio_records))
        raise ValueError(f"Audio inventory mismatch; missing={missing[:3]} extra={extra[:3]}")
    if len(actual_audio) != collection["newAudioFileCount"]:
        raise ValueError("Aggregate audio count mismatch")

    decoded_frames = 0
    decoded_seconds = 0.0
    for relative, path in actual_audio.items():
        record = audio_records[relative]
        if path.stat().st_size != record["bytes"] or sha256(path) != record["sha256"]:
            raise ValueError(f"Audio identity mismatch: {relative}")
        info = sf.info(path)
        if info.samplerate != 44_100 or info.channels != 2 or info.subtype != "PCM_24":
            raise ValueError(f"Unexpected audio format: {relative}")
        samples, rate = sf.read(path, dtype="float32", always_2d=True)
        if rate != 44_100 or not np.all(np.isfinite(samples)):
            raise ValueError(f"Audio decode failed: {relative}")
        peak = float(np.max(np.abs(samples))) if samples.size else 0.0
        if peak > 1.0:
            raise ValueError(f"Clipping sample value: {relative}")
        max_peak = max(max_peak, peak)
        decoded_frames += info.frames
        decoded_seconds += info.duration

    output = {
        "schema": "r4d.music-performance.rev6-difficulty-validation.v1",
        "collectionId": collection["collectionId"],
        "collectionManifestSha256": sha256(args.collection_manifest),
        "riskManifestSha256": sha256(args.risk_manifest),
        "status": "PASS",
        "levelCount": len(level_results),
        "audioFileCount": len(actual_audio),
        "audioBytes": sum(path.stat().st_size for path in actual_audio.values()),
        "decodedFrames": decoded_frames,
        "decodedSeconds": round(decoded_seconds, 6),
        "maxDecodedPeak": max_peak,
        "minPairSideRms": min_pair_side_rms,
        "maxPairSumResidualPeak": max_pair_residual,
        "minPhrasePartitionSnrDb": min_partition_snr,
        "maxPhrasePartitionResidualPeak": max_partition_residual,
        "jingleSwingShiftedGroupCount": risk["jingleSwingAttackAlignment"]["shiftedSourceGroupCountAtLeast100ms"],
        "polkaFirstAttackOffsetMilliseconds": risk["polkaPickup"]["sourceGroup"]["firstAttackOffsetFromWindowMilliseconds"],
        "levels": level_results,
        "listeningPass": "NOT_CLAIMED",
        "phonePass": "NOT_CLAIMED",
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({**output, "validationSha256": sha256(args.output)}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
