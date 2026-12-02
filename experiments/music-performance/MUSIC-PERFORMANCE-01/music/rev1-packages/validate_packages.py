#!/usr/bin/env python3
"""Validate the complete three-piece MUSIC-PERFORMANCE-01 rev1 handoff."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf

from common import read_json, sha256


EXPECTED_IDS = [
    "r4d-music-mountain-king-rev1",
    "r4d-music-rondo-alla-turca-rev1",
    "r4d-music-wellerman-rev1",
]


def audio_metrics(path: Path, *, web_ready: bool) -> dict:
    info = sf.info(path)
    audio, _ = sf.read(path, dtype="float32", always_2d=True)
    peak = float(np.max(np.abs(audio)))
    rms = float(np.sqrt(np.mean(np.square(audio))))
    if web_ready:
        assert info.samplerate == 44_100, (path, info.samplerate)
        assert info.channels == 2, (path, info.channels)
    else:
        assert info.samplerate > 0, (path, info.samplerate)
        assert 1 <= info.channels <= 2, (path, info.channels)
    assert 0.005 < peak < 0.9, (path, peak)
    assert rms > 0.0002, (path, rms)
    return {"seconds": round(info.duration, 6), "peak": round(peak, 8), "rms": round(rms, 8)}


def validate_package(handoff_root: Path, package_id: str) -> dict:
    package = handoff_root / package_id
    solo = read_json(package / "solo-events.json")
    accompaniment = read_json(package / "accompaniment-events.json")
    instruments = read_json(package / "instruments.json")
    playback = read_json(package / "playback-map.json")
    spatial = read_json(package / "spatial-processing.json")
    render = read_json(package / "render-report.json")
    manifest = read_json(package / "manifest.json")

    assert solo["packageId"] == package_id
    assert accompaniment["packageId"] == package_id
    assert manifest["packageId"] == package_id
    tempos = solo["tempoVariantsBpm"]
    assert len(tempos) >= 2 and len(set(tempos)) == len(tempos)
    assert accompaniment["tempoVariantsBpm"] == tempos
    assert accompaniment["arrangement"]["containsSoloMelody"] is False
    assert "solo" not in {name.lower() for name in accompaniment["tracks"]}
    assert len(instruments["timbres"]) >= 2
    assert len(instruments["releaseProfileIds"]) >= 2
    assert playback["spatialProcessingId"] == spatial["id"]
    assert "oscillator" in spatial["engine"].lower() and "no oscillator" in spatial["engine"].lower()
    assert spatial["resourceType"] == "technical-handoff-no-external-ir"
    assert solo["arrangement"]["automaticPlaybackAllowedInRuntime"] is False
    assert solo["events"]
    attacks = [event["expectedAttackBeat"] for event in solo["events"]]
    assert attacks == sorted(attacks)
    for event in solo["events"]:
        assert set(event["timingByTempoBpm"]) == {str(tempo) for tempo in tempos}
        assert event["durationBeats"] > 0

    missing = []
    mismatched = []
    audio_rows = []
    for item in manifest["files"]:
        path = Path(item["localPath"])
        if not path.is_file():
            missing.append(str(path))
            continue
        if sha256(path) != item["sha256"]:
            mismatched.append(str(path))
        if path.suffix.lower() in {".mp3", ".wav", ".ogg"}:
            metrics = audio_metrics(path, web_ready=item["role"] != "sample-source")
            if item["role"] == "runtime-solo-sample":
                assert metrics["peak"] <= 0.72, (path, metrics["peak"])
            audio_rows.append({"file": str(path), **metrics})
    assert not missing, missing
    assert not mismatched, mismatched

    assert len(render["variants"]) == len(tempos)
    for variant in render["variants"]:
        assert 20.0 <= variant["musicalDurationSeconds"] <= 30.0, variant
        assert variant["accompanimentMetrics"]["finalPeak"] <= 0.76
        assert variant["accompanimentMetrics"]["limiterOrWaveshaperUsed"] is False
        assert variant["combinedQa"]["peak"] < 0.9
        assert variant["combinedQa"]["limiterOrWaveshaperUsed"] is False
        assert variant["combinedQa"]["runtimeAllowed"] is False

    source_licenses = {item["license"] for item in manifest["files"] if item["role"] in {"notation-or-rights-source", "sample-source"}}
    assert source_licenses <= {"Public Domain", "CC0-1.0"}, source_licenses
    return {
        "packageId": package_id,
        "status": "PASS",
        "soloEvents": len(solo["events"]),
        "accompanimentTracks": sorted(accompaniment["tracks"]),
        "tempoVariantsBpm": tempos,
        "timbres": [item["id"] for item in instruments["timbres"]],
        "releaseProfiles": instruments["releaseProfileIds"],
        "manifestFilesVerified": len(manifest["files"]),
        "audioFilesDecoded": len(audio_rows),
        "renderVariants": [
            {
                "tempoBpm": item["tempoBpm"],
                "musicalDurationSeconds": item["musicalDurationSeconds"],
                "accompanimentPeak": item["accompanimentMetrics"]["finalPeak"],
                "combinedQaPeak": item["combinedQa"]["peak"],
            }
            for item in render["variants"]
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("handoff_root", type=Path)
    args = parser.parse_args()
    handoff_root = args.handoff_root.resolve()
    catalog = read_json(handoff_root / "catalog.json")
    assert catalog["packageIds"] == EXPECTED_IDS
    results = [validate_package(handoff_root, package_id) for package_id in EXPECTED_IDS]
    print(json.dumps({"status": "PASS", "packages": results}, indent=2))


if __name__ == "__main__":
    main()
