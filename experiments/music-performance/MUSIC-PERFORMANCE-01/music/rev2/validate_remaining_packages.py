#!/usr/bin/env python3
"""Objective validator for the Rondo/Wellerman rev2 music handoffs."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import soundfile as sf


HERE = Path(__file__).resolve().parent
EXPECTED = {
    "rondo": {
        "id": "r4d-music-rondo-alla-turca-rev2-01",
        "actions": 53,
        "notes": 128,
        "holds": [15.0, 31.0, 47.0],
        "bpms": [84, 108, 132],
        "baselineActions": 128,
        "baselinePeak": 9,
        "fastPeakMaximum": 3,
        "fastMinimumIntervalMs": 397.0,
    },
    "wellerman": {
        "id": "r4d-music-wellerman-rev2-01",
        "actions": 23,
        "notes": 51,
        "holds": [33.0, 35.0],
        "bpms": [72, 96, 120],
        "baselineActions": 51,
        "baselinePeak": 4,
        "fastPeakMaximum": 2,
        "fastMinimumIntervalMs": 749.0,
    },
}
SHARED_ID = "r4d-music-rev2-shared-harmonica-01"


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def validate_package(piece: str, spec: dict, k_root: Path) -> dict:
    generated = HERE / f"{piece}-slice"
    package = k_root / "package" / spec["id"]
    actions = read_json(generated / "motif-events.json")
    accompaniment = read_json(generated / "accompaniment-events.json")
    instruments = read_json(generated / "instrument-map.json")
    tempo = read_json(generated / "tempo-validation.json")
    density = read_json(generated / "baseline-comparison.json")
    overlap = read_json(generated / "no-hidden-solo-audit.json")
    sources = read_json(generated / "source-lock.json")
    allowlist = read_json(generated / "runtime-allowlist.json")
    manifest = read_json(package / "manifest.json")

    authored = actions["actions"]
    check(actions["packageId"] == spec["id"], f"{piece}: package id mismatch")
    check(len(authored) == spec["actions"], f"{piece}: action count")
    check(sum(len(action["notes"]) for action in authored) == spec["notes"], f"{piece}: source notes not preserved")
    check([action["expectedBeat"] for action in authored if action["type"] == "hold"] == spec["holds"], f"{piece}: hold beats")
    check(all(action["notes"][0]["offsetBeats"] == 0 for action in authored), f"{piece}: first attack must be immediate")
    check(all(action["lane"] == [1, 3, 2, 4][index % 4] for index, action in enumerate(authored)), f"{piece}: lane sequence")
    check(all(action["hand"] == ("left" if action["lane"] <= 2 else "right") for action in authored), f"{piece}: hand/lane mismatch")
    check(all(authored[index]["hand"] != authored[index + 1]["hand"] for index in range(len(authored) - 1)), f"{piece}: same-hand adjacent action")
    for action in authored:
        check(action["id"].startswith(f"{piece}-action-"), f"{piece}: action id")
        for note_index, note in enumerate(action["notes"]):
            check(note["articulation"] == ("hold" if action["type"] == "hold" else "short"), f"{piece}: articulation")
            if note_index:
                check(note["offsetBeats"] > action["notes"][note_index - 1]["offsetBeats"], f"{piece}: note offsets")
    if piece == "rondo":
        adjustments = actions["arrangementAdjustments"]
        check(len(adjustments) == 1, "rondo: one global source-octave restoration expected")
        check(adjustments[0]["semitonesFromRev1PerformanceRegister"] == 12, "rondo: source-octave restoration")
        check("no local contour edits" in adjustments[0]["reason"], "rondo: contour preservation note")
    else:
        check(actions["arrangementAdjustments"] == [], "wellerman: no pitch adjustment expected")

    check(accompaniment["arrangement"]["containsSoloMelody"] is False, f"{piece}: hidden solo flag")
    check(set(accompaniment["tracks"]).issuperset({"celloSpiccato", "celloSustain", "timpani"}), f"{piece}: rich accompaniment missing")
    check(overlap["accompanimentContainsSoloSequence"] is False, f"{piece}: solo sequence in accompaniment")
    check(all(count == 0 for count in overlap["matchingOnsetsByTrack"].values()), f"{piece}: exact solo onset duplicated")

    rev2_density = density["rev2"]
    check(density["baseline"]["commit"] == "5e8d058da6426932bb089a3afdd3832d9f1176fd", f"{piece}: wrong QA baseline")
    check(density["baseline"]["actions"] == spec["baselineActions"], f"{piece}: baseline action count")
    check(rev2_density["actionReductionFactor"] >= 2.0, f"{piece}: less than 2x overall reduction")
    check(rev2_density["leftRightDifference"] <= 1, f"{piece}: hand imbalance")
    check(rev2_density["sameHandAdjacentTransfers"] == 0, f"{piece}: same-hand transfer")
    check(rev2_density["tempoReports"][-1]["peakActionsPerRollingSecond"] <= spec["fastPeakMaximum"], f"{piece}: fast rolling peak")
    check(rev2_density["tempoReports"][-1]["minimumInterActionIntervalMs"] >= spec["fastMinimumIntervalMs"], f"{piece}: fast minimum interval")

    required_roles = {
        "soloShort", "soloHold", "harmonicaShort", "harmonicaHold",
        "harmonicaReleaseArticulated", "harmonicaReleaseNatural",
        "celloSpiccato", "celloSustain", "piano", "timpani",
    }
    check(set(instruments["roles"]) == required_roles, f"{piece}: instrument roles")
    check(instruments["allSourcesRealSampled"] is True, f"{piece}: real sampled flag")
    check(instruments["oscillatorsOrGeneratedTones"] is False, f"{piece}: oscillator flag")
    check({item["id"] for item in instruments["timbres"]} == {"vsco2ce-solo-violin-rev2", "vcsl-hohner-special20-c-rev2"}, f"{piece}: two timbres")
    check(set(instruments["releaseProfiles"]) == {"articulated", "natural"}, f"{piece}: release profiles")

    check([report["bpm"] for report in tempo["reports"]] == spec["bpms"], f"{piece}: validation BPMs")
    accompaniment_pitch = {report["accompanimentPitchPlanSha256"] for report in tempo["reports"]}
    check(len(accompaniment_pitch) == 1, f"{piece}: accompaniment pitch plan changes with BPM")
    level_rows = []
    for timbre in ["vsco2ce-solo-violin-rev2", "vcsl-hohner-special20-c-rev2"]:
        digests = {report["timbres"][timbre]["pitchPlanSha256"] for report in tempo["reports"]}
        check(len(digests) == 1, f"{piece}: {timbre} pitch plan changes with BPM")
        check(max(report["timbres"][timbre]["maximumAbsoluteSampleShiftSemitones"] for report in tempo["reports"]) <= 3, f"{piece}: {timbre} sample shift exceeds 3 semitones")
    for report in tempo["reports"]:
        values = [("accompaniment", report["accompaniment"]["levels"])] + [
            (name, item["levels"]) for name, item in report["timbres"].items()
        ]
        for name, levels in values:
            check(levels["finalPeak"] <= 0.700001, f"{piece}: {name} clips headroom target")
            check(levels["finalPeak"] >= 0.20, f"{piece}: {name} render is impractically quiet")
            check(levels["limiterOrWaveshaperUsed"] is False, f"{piece}: limiter/waveshaper")
            level_rows.append({"bpm": report["bpm"], "render": name, "peakDbfs": levels["finalPeakDbfs"], "staticMasterGain": levels["staticMasterGain"]})

    for entry in sources["entries"]:
        source_path = Path(entry["localPath"])
        check(source_path.is_file(), f"{piece}: missing source {source_path}")
        check(sha256(source_path) == entry["sha256"], f"{piece}: source hash {source_path}")
        check(entry["license"] in {"CC0-1.0", "Public Domain"}, f"{piece}: unapproved license")

    check(allowlist["contractVersion"] == 3, f"{piece}: runtime contract")
    check(len(allowlist["runtimeFiles"]) == 72, f"{piece}: runtime allowlist size")
    allowlisted = {item["path"]: item for item in allowlist["runtimeFiles"]}
    for relative, item in allowlisted.items():
        path = package / relative
        check(path.is_file() and sha256(path) == item["sha256"] and path.stat().st_size == item["bytes"], f"{piece}: allowlist mismatch {relative}")
        check(not relative.startswith(("renders/", "qa-reference-only/")), f"{piece}: render entered runtime allowlist")

    package_paths = set()
    audio_count = 0
    for item in manifest["files"]:
        path = package / item["path"]
        check(path.is_file() and sha256(path) == item["sha256"], f"{piece}: manifest mismatch {item['path']}")
        package_paths.add(item["path"])
        if "audio" in item:
            info = sf.info(path)
            check(info.frames > 0 and info.samplerate == 44_100 and info.channels == 2, f"{piece}: undecodable audio {item['path']}")
            audio_count += 1
    actual_paths = {path.relative_to(package).as_posix() for path in package.rglob("*") if path.is_file() and path.name != "manifest.json"}
    check(actual_paths == package_paths, f"{piece}: package manifest file set")

    return {
        "status": "PASS",
        "packageId": spec["id"],
        "manifestSha256": sha256(package / "manifest.json"),
        "actions": len(authored),
        "notes": sum(len(action["notes"]) for action in authored),
        "holds": len(spec["holds"]),
        "leftActions": rev2_density["leftActions"],
        "rightActions": rev2_density["rightActions"],
        "actionReductionFactor": rev2_density["actionReductionFactor"],
        "runtimeAllowlistFiles": len(allowlisted),
        "manifestFilesExcludingSelf": len(manifest["files"]),
        "decodedAudioFiles": audio_count,
        "levelRows": level_rows,
    }


def validate_shared(k_root: Path) -> dict:
    root = k_root / "shared" / SHARED_ID
    mapping = read_json(root / "harmonica-mapping.json")
    manifest = read_json(root / "manifest.json")
    check(mapping["bundleId"] == SHARED_ID, "shared: bundle id")
    check(set(mapping["roles"]) == {"harmonicaShort", "harmonicaHold", "harmonicaReleaseArticulated", "harmonicaReleaseNatural"}, "shared: roles")
    check(set(mapping["compatiblePackageIds"]) == {
        "r4d-music-mountain-king-rev2-slice-01",
        "r4d-music-rondo-alla-turca-rev2-01",
        "r4d-music-wellerman-rev2-01",
    }, "shared: compatibility")
    listed = set()
    audio = 0
    for item in manifest["files"]:
        path = root / item["path"]
        check(path.is_file() and sha256(path) == item["sha256"], f"shared: manifest {item['path']}")
        listed.add(item["path"])
        if path.suffix == ".mp3":
            info = sf.info(path)
            check(info.frames > 0 and info.samplerate == 44_100 and info.channels == 2, f"shared: audio {item['path']}")
            audio += 1
    actual = {path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file() and path.name != "manifest.json"}
    check(actual == listed, "shared: file set")
    check(audio == 28, "shared: expected 28 harmonica audio assets")
    return {"status": "PASS", "bundleId": SHARED_ID, "manifestSha256": sha256(root / "manifest.json"), "filesExcludingManifest": len(listed), "decodedAudioFiles": audio}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--k-root", type=Path, default=Path(r"K:\Agents\R4D\Music-Performance-01\music\rev2"))
    args = parser.parse_args()
    result = {
        "schema": "r4d.music-performance.remaining-packages-validation.v1",
        "status": "PASS",
        "packages": {piece: validate_package(piece, spec, args.k_root) for piece, spec in EXPECTED.items()},
        "sharedHarmonica": validate_shared(args.k_root),
    }
    write_path = HERE / "remaining-validation-report.json"
    write_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
