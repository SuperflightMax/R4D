#!/usr/bin/env python3
"""Build the first Music Performance audio package from pinned PD/CC0 sources.

The runtime-facing accompaniment contains no solo melody.  The two reference
renders are QA-only and must never be scheduled in the player.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf


TEMPO_BPM = 104.0
BEAT_SECONDS = 60.0 / TEMPO_BPM
SAMPLE_RATE = 44_100
MUSICAL_BEATS = 48.0
MUSICAL_SECONDS = MUSICAL_BEATS * BEAT_SECONDS
TAIL_SECONDS = 1.75
RENDER_SECONDS = MUSICAL_SECONDS + TAIL_SECONDS

MUTOPIA_COMMIT = "2144afd6f52d56c5b6995b8b589ef1268b3139f0"
MUTOPIA_RELATIVE = (
    "ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/"
    "Dans_l_antre_du_roi_de_la_montagne.ly"
)
MUTOPIA_URL = (
    "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/"
    f"{MUTOPIA_COMMIT}/{MUTOPIA_RELATIVE}"
)

VCSL_MIRROR_COMMIT = "62296c0b7916f273b623513c74b140aa7b9696ee"
VCSL_MIRROR_RAW = (
    "https://raw.githubusercontent.com/smpldsnds/sgossner-vcsl/"
    f"{VCSL_MIRROR_COMMIT}/"
)

NOTE_OFFSETS = {
    "C": 0,
    "C#": 1,
    "D": 2,
    "D#": 3,
    "E": 4,
    "F": 5,
    "F#": 6,
    "G": 7,
    "G#": 8,
    "A": 9,
    "A#": 10,
    "B": 11,
}


def note_to_midi(note: str) -> int:
    match = re.fullmatch(r"([A-G]#?)(-?\d+)", note)
    if not match:
        raise ValueError(f"Unsupported note: {note}")
    pitch, octave = match.groups()
    return (int(octave) + 1) * 12 + NOTE_OFFSETS[pitch]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def solo_bars() -> list[list[tuple[str, float]]]:
    first = [
        [("B3", 0.5), ("C#4", 0.5), ("D4", 0.5), ("E4", 0.5),
         ("F#4", 0.5), ("D4", 0.5), ("F#4", 1.0)],
        [("F4", 0.5), ("C#4", 0.5), ("F4", 1.0),
         ("E4", 0.5), ("C4", 0.5), ("E4", 1.0)],
        [("B3", 0.5), ("C#4", 0.5), ("D4", 0.5), ("E4", 0.5),
         ("F#4", 0.5), ("D4", 0.5), ("F#4", 0.5), ("B4", 0.5)],
        [("A4", 0.5), ("F#4", 0.5), ("D4", 0.5), ("F#4", 0.5),
         ("A4", 2.0)],
    ]
    second = [
        [("F#4", 0.5), ("G#4", 0.5), ("A#4", 0.5), ("B4", 0.5),
         ("C#5", 0.5), ("A#4", 0.5), ("C#5", 1.0)],
        [("D5", 0.5), ("A#4", 0.5), ("D5", 1.0),
         ("C#5", 0.5), ("A#4", 0.5), ("C#5", 1.0)],
        [("F#4", 0.5), ("G#4", 0.5), ("A#4", 0.5), ("B4", 0.5),
         ("C#5", 0.5), ("A#4", 0.5), ("C#5", 1.0)],
        [("D5", 0.5), ("A#4", 0.5), ("D5", 1.0), ("C#5", 2.0)],
    ]
    return first + first + second


def build_solo_events() -> dict:
    events: list[dict] = []
    beat = 0.0
    event_number = 1
    for bar_index, bar in enumerate(solo_bars()):
        bar_beat = 0.0
        for note, duration_beats in bar:
            articulation = "hold" if duration_beats >= 1.0 else "short"
            events.append(
                {
                    "id": f"solo-{event_number:03d}",
                    "sourceMeasure": bar_index + 2,
                    "sliceBar": bar_index + 1,
                    "note": note,
                    "midi": note_to_midi(note),
                    "expectedAttackBeat": round(beat + bar_beat, 6),
                    "expectedAttackSeconds": round((beat + bar_beat) * BEAT_SECONDS, 6),
                    "durationBeats": duration_beats,
                    "expectedDurationSeconds": round(duration_beats * BEAT_SECONDS, 6),
                    "articulation": articulation,
                    "velocity": round(0.70 + 0.16 * (bar_index / 11.0), 3),
                }
            )
            event_number += 1
            bar_beat += duration_beats
        if not math.isclose(bar_beat, 4.0):
            raise ValueError(f"Bar {bar_index + 1} is {bar_beat} beats, expected 4")
        beat += 4.0

    return {
        "schema": "r4d.music-performance.solo-events.v1",
        "piece": "In the Hall of the Mountain King",
        "composer": "Edvard Grieg",
        "source": {
            "kind": "public-domain LilyPond edition",
            "url": MUTOPIA_URL,
            "license": "Public Domain",
            "reference": "Mutopia-2013/12/07-1888; source edition The University Society, 1918",
        },
        "arrangement": {
            "author": "builder-r4d-music-audio-01",
            "description": (
                "First 12 sounding measures after the opening fermata, set in a comfortable "
                "recorder register; pitch classes, intervals and notated durations follow the "
                "public-domain piano edition."
            ),
            "tempoBpm": TEMPO_BPM,
            "timeSignature": [4, 4],
            "musicalDurationSeconds": round(MUSICAL_SECONDS, 6),
            "automaticPlaybackAllowedInRuntime": False,
        },
        "events": events,
    }


def accompaniment_harmony(bar_index: int) -> tuple[list[str], list[str]]:
    if bar_index in (0, 1, 2, 4, 5, 6):
        return ["B1", "F#2", "B1", "F#2"], ["B2", "D3", "F#3"]
    if bar_index in (3, 7):
        return ["D2", "A2", "D2", "A2"], ["D3", "F#3", "A3"]
    if bar_index in (8, 10):
        return ["F#2", "C#3", "F#2", "C#3"], ["F#2", "A#2", "C#3"]
    return ["D2", "A#2", "F#2", "C#3"], ["D2", "F#2", "A#2"]


def build_accompaniment_events() -> dict:
    tracks = {"pianoBass": [], "pianoInner": [], "timpani": []}
    for bar_index in range(12):
        gain = 0.50 + 0.18 * (bar_index / 11.0)
        bass, chord = accompaniment_harmony(bar_index)
        for quarter, note in enumerate(bass):
            tracks["pianoBass"].append(
                {
                    "note": note,
                    "midi": note_to_midi(note),
                    "attackBeat": bar_index * 4.0 + quarter,
                    "durationBeats": 0.72,
                    "velocity": round(gain, 3),
                }
            )
        for attack in (1.5, 3.5):
            for chord_index, note in enumerate(chord):
                tracks["pianoInner"].append(
                    {
                        "note": note,
                        "midi": note_to_midi(note),
                        "attackBeat": bar_index * 4.0 + attack + chord_index * 0.025,
                        "durationBeats": 0.42,
                        "velocity": round(gain * (0.50 + chord_index * 0.06), 3),
                    }
                )
        if bar_index in (0, 4, 8, 11):
            timpani_note = "B1" if bar_index < 8 else "F#2"
            tracks["timpani"].append(
                {
                    "note": timpani_note,
                    "midi": note_to_midi(timpani_note),
                    "attackBeat": bar_index * 4.0,
                    "durationBeats": 2.0,
                    "velocity": round(0.42 + 0.12 * (bar_index / 11.0), 3),
                }
            )

    return {
        "schema": "r4d.music-performance.accompaniment-events.v1",
        "piece": "In the Hall of the Mountain King",
        "tempoBpm": TEMPO_BPM,
        "timeSignature": [4, 4],
        "musicalDurationSeconds": round(MUSICAL_SECONDS, 6),
        "arrangement": {
            "author": "builder-r4d-music-audio-01",
            "basis": (
                "Own three-part sample arrangement. The quarter-note bass motion follows the "
                "public-domain left hand; inner chord pulses and timpani punctuation are new."
            ),
            "containsSoloMelody": False,
            "tracks": ["pianoBass", "pianoInner", "timpani"],
        },
        "tracks": tracks,
    }


def decode_audio(path: Path) -> tuple[np.ndarray, int]:
    audio, sample_rate = sf.read(path, dtype="float32", always_2d=True)
    audio = np.nan_to_num(audio)
    audio -= np.mean(audio, axis=0, keepdims=True)
    threshold = max(float(np.max(np.abs(audio))) * 0.0015, 1e-5)
    active = np.flatnonzero(np.max(np.abs(audio), axis=1) > threshold)
    if active.size:
        pre_roll = int(0.008 * sample_rate)
        audio = audio[max(0, int(active[0]) - pre_roll):]
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    elif audio.shape[1] > 2:
        audio = audio[:, :2]
    peak = float(np.max(np.abs(audio)))
    if peak > 0:
        audio = audio * (0.92 / peak)
    return audio.astype(np.float32), sample_rate


def resample_linear(audio: np.ndarray, source_rate: int, ratio: float = 1.0) -> np.ndarray:
    target_length = max(1, int(round(len(audio) * SAMPLE_RATE / source_rate / ratio)))
    positions = np.arange(target_length, dtype=np.float64) * source_rate * ratio / SAMPLE_RATE
    positions = np.minimum(positions, len(audio) - 1)
    base = np.arange(len(audio), dtype=np.float64)
    channels = [np.interp(positions, base, audio[:, channel]) for channel in range(audio.shape[1])]
    return np.stack(channels, axis=1).astype(np.float32)


def nearest_zone(target_midi: int, zones: dict[int, Path]) -> tuple[int, Path]:
    root = min(zones, key=lambda candidate: (abs(candidate - target_midi), candidate))
    return root, zones[root]


def pan_stereo(audio: np.ndarray, pan: float) -> np.ndarray:
    pan = max(-1.0, min(1.0, pan))
    left = math.cos((pan + 1.0) * math.pi / 4.0)
    right = math.sin((pan + 1.0) * math.pi / 4.0)
    mono = np.mean(audio, axis=1)
    return np.column_stack((mono * left, mono * right)).astype(np.float32)


def add_sample(
    mix: np.ndarray,
    source: tuple[np.ndarray, int],
    root_midi: int,
    target_midi: int,
    attack_seconds: float,
    gate_seconds: float,
    gain: float,
    pan: float,
    release_seconds: float,
) -> None:
    ratio = 2.0 ** ((target_midi - root_midi) / 12.0)
    audio = resample_linear(source[0], source[1], ratio)
    usable_seconds = min(len(audio) / SAMPLE_RATE, gate_seconds + release_seconds)
    usable_frames = max(1, int(round(usable_seconds * SAMPLE_RATE)))
    audio = audio[:usable_frames]
    fade_frames = min(len(audio), max(1, int(round(release_seconds * SAMPLE_RATE))))
    if fade_frames:
        audio[-fade_frames:] *= np.linspace(1.0, 0.0, fade_frames, dtype=np.float32)[:, None]
    audio = pan_stereo(audio, pan) * gain
    start = int(round(attack_seconds * SAMPLE_RATE))
    end = min(len(mix), start + len(audio))
    if end > start:
        mix[start:end] += audio[:end - start]


def soft_limit(audio: np.ndarray, target_peak: float = 0.90) -> np.ndarray:
    peak = float(np.max(np.abs(audio)))
    if peak == 0:
        raise ValueError("Render is silent")
    if peak > target_peak:
        audio = audio * (target_peak / peak)
    return np.tanh(audio * 1.08).astype(np.float32) / math.tanh(1.08)


def source_path(vcsl_root: Path, relative: str) -> Path:
    path = vcsl_root / Path(relative)
    if not path.is_file():
        raise FileNotFoundError(path)
    return path


def build_zone_map(vcsl_root: Path, articulation: str) -> dict[int, Path]:
    prefix = "Stac" if articulation == "short" else "Sus"
    folder = "Staccato" if articulation == "short" else "Sustain"
    roots = ["A#3", "C4", "D4", "E4", "F#4", "G#4", "A#4", "C5", "D5"]
    return {
        note_to_midi(root): source_path(
            vcsl_root,
            "Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/"
            f"{folder}/AltRecorder_{prefix}_{root}_rr1_Main.ogg",
        )
        for root in roots
    }


def build_piano_zones(vcsl_root: Path) -> dict[int, Path]:
    roots = ["G1", "C2", "F2", "A2", "C3", "E3", "G3", "B3"]
    return {
        note_to_midi(root): source_path(
            vcsl_root,
            "Chordophones/Zithers/Grand Piano, Kawai - Legacy/Sustains/"
            f"GrandPno_Main_Sus_{root}_v2_rr1.ogg",
        )
        for root in roots
    }


def convert_runtime_samples(
    package_root: Path,
    zone_maps: dict[str, dict[int, Path]],
) -> dict:
    instrument = {
        "schema": "r4d.music-performance.sample-instrument.v1",
        "id": "vcsl-baroque-alto-recorder-v1",
        "name": "VCSL Baroque Alto Recorder",
        "sampleSource": {
            "project": "Versilian Community Sample Library",
            "mirror": "smpldsnds/sgossner-vcsl",
            "commit": VCSL_MIRROR_COMMIT,
            "license": "CC0-1.0",
            "attributionRequired": False,
            "credit": "Versilian Studios / Sam Gossner",
        },
        "playback": {
            "engine": "AudioBufferSourceNode playbackRate; no oscillator",
            "short": {"oneShot": True, "releaseSeconds": 0.10},
            "hold": {"oneShot": False, "loop": False, "releaseSeconds": 0.42},
            "noteOff": "stop the active source through a GainNode release ramp",
        },
        "zones": {"short": [], "hold": []},
    }
    for articulation, zones in zone_maps.items():
        output_dir = package_root / "solo" / articulation
        output_dir.mkdir(parents=True, exist_ok=True)
        for root_midi, source in sorted(zones.items()):
            audio, source_rate = decode_audio(source)
            audio = resample_linear(audio, source_rate)
            output = output_dir / f"{source.stem}.mp3"
            sf.write(output, audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
            instrument["zones"][articulation].append(
                {
                    "rootMidi": root_midi,
                    "rootNote": next(note for note in NOTE_NAMES if note_to_midi(note) == root_midi),
                    "pathFromPackageRoot": output.relative_to(package_root).as_posix(),
                    "sourceUrl": VCSL_MIRROR_RAW + quote(
                        source.relative_to(source.parents[4]).as_posix(), safe="/"
                    ),
                }
            )
    return instrument


NOTE_NAMES = [f"{pitch}{octave}" for octave in range(0, 8) for pitch in NOTE_OFFSETS]


def render_package(
    vcsl_root: Path,
    package_root: Path,
    solo_data: dict,
    accompaniment_data: dict,
) -> dict:
    short_zones = build_zone_map(vcsl_root, "short")
    hold_zones = build_zone_map(vcsl_root, "hold")
    piano_zones = build_piano_zones(vcsl_root)
    timpani_path = source_path(
        vcsl_root,
        "Membranophones/Struck Membranophones/Timpani 2/Hit/"
        "Timpani1C_hit_v3_rr1_main.ogg",
    )

    decoded: dict[Path, tuple[np.ndarray, int]] = {}
    for path in set(short_zones.values()) | set(hold_zones.values()) | set(piano_zones.values()) | {timpani_path}:
        decoded[path] = decode_audio(path)

    frames = int(round(RENDER_SECONDS * SAMPLE_RATE))
    accompaniment = np.zeros((frames, 2), dtype=np.float32)
    for event in accompaniment_data["tracks"]["pianoBass"]:
        root, path = nearest_zone(event["midi"], piano_zones)
        add_sample(
            accompaniment, decoded[path], root, event["midi"],
            event["attackBeat"] * BEAT_SECONDS,
            event["durationBeats"] * BEAT_SECONDS,
            event["velocity"] * 0.58, -0.18, 0.65,
        )
    for event in accompaniment_data["tracks"]["pianoInner"]:
        root, path = nearest_zone(event["midi"], piano_zones)
        add_sample(
            accompaniment, decoded[path], root, event["midi"],
            event["attackBeat"] * BEAT_SECONDS,
            event["durationBeats"] * BEAT_SECONDS,
            event["velocity"] * 0.50, 0.24, 0.48,
        )
    for event in accompaniment_data["tracks"]["timpani"]:
        add_sample(
            accompaniment, decoded[timpani_path], note_to_midi("C2"), event["midi"],
            event["attackBeat"] * BEAT_SECONDS,
            event["durationBeats"] * BEAT_SECONDS,
            event["velocity"] * 0.42, 0.0, 1.10,
        )
    accompaniment = soft_limit(accompaniment, 0.86)

    solo_reference = np.zeros((frames, 2), dtype=np.float32)
    for event in solo_data["events"]:
        zones = short_zones if event["articulation"] == "short" else hold_zones
        root, path = nearest_zone(event["midi"], zones)
        release = 0.10 if event["articulation"] == "short" else 0.42
        add_sample(
            solo_reference, decoded[path], root, event["midi"],
            event["expectedAttackSeconds"], event["expectedDurationSeconds"],
            event["velocity"] * 0.48, 0.06, release,
        )
    solo_reference = soft_limit(solo_reference, 0.82)
    full_reference = soft_limit(accompaniment * 0.78 + solo_reference * 0.82, 0.89)

    package_root.mkdir(parents=True, exist_ok=True)
    render_dir = package_root / "accompaniment"
    qa_dir = package_root / "qa-reference-only"
    render_dir.mkdir(parents=True, exist_ok=True)
    qa_dir.mkdir(parents=True, exist_ok=True)

    wav_path = render_dir / "mountain-king-accompaniment-v1.wav"
    mp3_path = render_dir / "mountain-king-accompaniment-v1.mp3"
    solo_ref_path = qa_dir / "solo-reference-not-for-runtime.mp3"
    full_ref_path = qa_dir / "full-reference-not-for-runtime.mp3"
    sf.write(wav_path, accompaniment, SAMPLE_RATE, subtype="PCM_24")
    sf.write(mp3_path, accompaniment, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
    sf.write(solo_ref_path, solo_reference, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
    sf.write(full_ref_path, full_reference, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")

    instrument = convert_runtime_samples(
        package_root,
        {"short": short_zones, "hold": hold_zones},
    )
    return instrument


def build_manifest(
    repo_root: Path,
    repo_package: Path,
    external_root: Path,
    vcsl_root: Path,
    mutopia_source: Path,
) -> dict:
    files: list[dict] = []

    def add_file(path: Path, role: str, source_url: str | None, license_name: str) -> None:
        files.append(
            {
                "role": role,
                "localPath": str(path),
                "bytes": path.stat().st_size,
                "sha256": sha256(path),
                "sourceUrl": source_url,
                "license": license_name,
            }
        )

    repo_roles = {
        "solo-events.json": "runtime-data",
        "accompaniment-events.json": "arrangement-data",
        "instrument.json": "runtime-instrument-map",
        "build_package.py": "reproducible-build",
        "validate_package.py": "technical-validation",
        "README.md": "handoff-documentation",
        "RIGHTS-GATE-WELLERMAN.md": "rights-evidence",
    }
    for path in sorted(repo_package.rglob("*")):
        if path.is_file() and path.name != "manifest.json":
            add_file(
                path,
                repo_roles.get(path.name, "repository-package-file"),
                None,
                "Own data/code/documentation from PD and CC0 sources",
            )

    for path in sorted(external_root.rglob("*")):
        if path.is_file():
            role = "qa-reference-only" if "qa-reference-only" in path.parts else "runtime-audio"
            if path.suffix.lower() == ".wav":
                role = "lossless-render-source"
            add_file(path, role, None, "Own render from PD score and CC0 samples")

    add_file(mutopia_source, "notation-source", MUTOPIA_URL, "Public Domain")
    for path in sorted(vcsl_root.rglob("*")):
        if path.is_file():
            relative = path.relative_to(vcsl_root).as_posix()
            add_file(
                path,
                "sample-source",
                VCSL_MIRROR_RAW + quote(relative, safe="/"),
                "CC0-1.0",
            )

    return {
        "schema": "r4d.music-performance.music-manifest.v1",
        "packageId": "mountain-king-v1",
        "generatedBy": "builder-r4d-music-audio-01",
        "musicalDurationSeconds": round(MUSICAL_SECONDS, 6),
        "renderDurationSeconds": round(RENDER_SECONDS, 6),
        "rights": {
            "score": "Mutopia public-domain edition, pinned GitHub commit",
            "arrangement": "Original for this R4D package; accompaniment contains no solo melody",
            "samples": "VCSL CC0 files converted to Opus by pinned smpldsnds mirror",
            "requiredAttribution": [],
            "voluntaryCredit": [
                "Edvard Grieg; Mutopia typesetter Coyau",
                "Versilian Studios / Sam Gossner",
            ],
        },
        "selfHashExcluded": True,
        "files": files,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", type=Path, required=True)
    parser.add_argument("--external-root", type=Path, required=True)
    parser.add_argument("--vcsl-root", type=Path, required=True)
    parser.add_argument("--mutopia-source", type=Path, required=True)
    args = parser.parse_args()

    repo_root = args.repo_root.resolve()
    repo_package = repo_root / "experiments/music-performance/MUSIC-PERFORMANCE-01/music/mountain-king-v1"
    external_root = args.external_root.resolve()
    solo_data = build_solo_events()
    accompaniment_data = build_accompaniment_events()

    write_json(repo_package / "solo-events.json", solo_data)
    write_json(repo_package / "accompaniment-events.json", accompaniment_data)
    instrument = render_package(args.vcsl_root.resolve(), external_root, solo_data, accompaniment_data)
    write_json(repo_package / "instrument.json", instrument)
    manifest = build_manifest(
        repo_root,
        repo_package,
        external_root,
        args.vcsl_root.resolve(),
        args.mutopia_source.resolve(),
    )
    write_json(repo_package / "manifest.json", manifest)

    print(json.dumps({
        "soloEvents": len(solo_data["events"]),
        "musicalDurationSeconds": round(MUSICAL_SECONDS, 6),
        "renderDurationSeconds": round(RENDER_SECONDS, 6),
        "manifestFiles": len(manifest["files"]),
        "externalRoot": str(external_root),
    }, indent=2))


if __name__ == "__main__":
    main()
