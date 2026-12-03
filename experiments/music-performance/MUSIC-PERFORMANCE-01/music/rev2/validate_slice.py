#!/usr/bin/env python3
"""Objective validation for the rev2 Mountain King factual slice."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import subprocess
from pathlib import Path

import soundfile as sf


HERE = Path(__file__).resolve().parent
PACKAGE_ID = "r4d-music-mountain-king-rev2-slice-01"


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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--k-root",
        type=Path,
        default=Path(r"K:\Agents\R4D\Music-Performance-01\music\rev2"),
    )
    args = parser.parse_args()
    package = args.k_root / "package" / PACKAGE_ID
    generated = HERE / "mountain-king-slice"

    motifs = read_json(generated / "motif-events.json")
    accompaniment = read_json(generated / "accompaniment-events.json")
    instruments = read_json(generated / "instrument-map.json")
    tempo = read_json(generated / "tempo-validation.json")
    sources = read_json(generated / "source-lock.json")
    overlap = read_json(generated / "no-hidden-solo-audit.json")
    manifest = read_json(package / "manifest.json")

    actions = motifs["actions"]
    note_count = sum(len(action["notes"]) for action in actions)
    check(len(actions) == 24, "expected exactly 24 game actions")
    check(note_count == 76, "motifs must preserve all 76 declared solo notes")
    check(all(action["notes"][0]["offsetBeats"] == 0 for action in actions), "every action needs immediate first attack")
    check([action["expectedBeat"] for action in actions] == list(range(0, 48, 2)), "actions must cover every two-beat window")
    check([action["expectedBeat"] for action in actions if action["type"] == "hold"] == [14.0, 30.0, 46.0], "only three declared cadence holds expected")
    check(all(action["lane"] in [1, 2, 3, 4] for action in actions), "invalid lane")
    check(all(action["hand"] == ("left" if action["lane"] <= 2 else "right") for action in actions), "hand/lane mismatch")
    check(all(actions[index]["hand"] != actions[index + 1]["hand"] for index in range(len(actions) - 1)), "slice must alternate hands")

    check(accompaniment["arrangement"]["containsSoloMelody"] is False, "accompaniment must reject hidden solo")
    check(set(accompaniment["tracks"]) == {"pianoBass", "pianoInner", "celloSpiccato", "celloSustain", "timpani"}, "missing rich accompaniment layer")
    check(overlap["accompanimentContainsSoloSequence"] is False, "hidden solo audit failed")

    check(instruments["allSourcesRealSampled"] is True, "all instruments must be sample based")
    check(instruments["oscillatorsOrGeneratedTones"] is False, "oscillator/technical tone is forbidden")
    check(len(instruments["roles"]["soloShort"]) == 7, "seven violin short zones expected")
    check(len(instruments["roles"]["soloHold"]) == 7, "seven violin hold zones expected")
    check(set(instruments["releaseProfiles"]) == {"articulated", "natural"}, "two release profiles expected")

    pitch_digests = {report["pitchPlanSha256"] for report in tempo["reports"]}
    check(tempo["pitchPlanSha256IdenticalAcrossTempos"] is True and len(pitch_digests) == 1, "pitch plan changed with BPM")
    check([report["bpm"] for report in tempo["reports"]] == [72, 96, 120], "three validation BPM points required")
    for report in tempo["reports"]:
        expected_spacing = 120 / report["bpm"]
        check(math.isclose(report["actionSpacingSeconds"], expected_spacing, abs_tol=1e-6), "action spacing does not scale with BPM")
        for render_type in ["accompaniment", "idealInputReference"]:
            levels = report[render_type]["levels"]
            check(levels["finalPeak"] <= 0.700001, "render exceeds documented -3.1 dBFS peak target")
            check(levels["limiterOrWaveshaperUsed"] is False, "limiter or waveshaper forbidden")

    runner_js = (package / "app.js").read_text(encoding="utf-8")
    check("createOscillator" not in runner_js and "OscillatorNode" not in runner_js, "runner contains oscillator")
    check("playbackRate.value = 2 ** ((midi - zone.rootMidi) / 12)" in runner_js, "explicit note/root pitch mapping missing")
    check("const secondsPerBeat = 60 / bpm" in runner_js, "manual BPM event scheduler missing")
    subprocess.run(["node", "--check", str(package / "app.js")], check=True, capture_output=True, text=True)

    for entry in sources["entries"]:
        path = Path(entry["localPath"])
        check(path.is_file(), f"missing source: {path}")
        check(sha256(path) == entry["sha256"], f"source hash mismatch: {path}")
        check(entry["license"] in {"Public Domain", "CC0-1.0"}, f"unapproved license: {entry['license']}")

    manifest_paths = set()
    decoded_audio = 0
    durations = {}
    for entry in manifest["files"]:
        path = package / entry["path"]
        check(path.is_file(), f"missing package file: {path}")
        check(sha256(path) == entry["sha256"], f"package hash mismatch: {path}")
        manifest_paths.add(entry["path"])
        if "audio" in entry:
            info = sf.info(path)
            check(info.frames > 0 and info.samplerate == 44_100 and info.channels == 2, f"audio format invalid: {path}")
            decoded_audio += 1
            if entry["path"].startswith("renders/accompaniment-") and entry["path"].endswith(".wav"):
                durations[entry["path"]] = round(info.duration, 6)

    actual_paths = {
        path.relative_to(package).as_posix()
        for path in package.rglob("*") if path.is_file() and path.name != "manifest.json"
    }
    check(actual_paths == manifest_paths, "manifest file set differs from package")
    check(manifest["pitchInvariantAcrossValidationPoints"] is True, "manifest pitch invariant false")
    check(manifest["manifestSelfHashExcluded"] is True, "manifest self-hash policy missing")

    result = {
        "status": "PASS",
        "packageId": PACKAGE_ID,
        "gameActions": len(actions),
        "soloNotesPreserved": note_count,
        "normalMotifs": sum(action["type"] == "motif" for action in actions),
        "specialHolds": sum(action["type"] == "hold" for action in actions),
        "sourceFilesVerified": len(sources["entries"]),
        "packageFilesVerifiedExcludingManifest": len(manifest["files"]),
        "audioFilesDecoded": decoded_audio,
        "pitchPlanSha256": next(iter(pitch_digests)),
        "renderDurationsSeconds": durations,
        "manifestSha256": sha256(package / "manifest.json"),
    }
    (generated / "validation-report.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
