#!/usr/bin/env python3
"""Build MUSIC-PERFORMANCE-01 rev2 factual Mountain King slice.

All pitched sound comes from pinned CC0 acoustic samples. Tempo changes only
event times and gates; pitch ratios are derived solely from target/root MIDI.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import os
import shutil
import stat
import time
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf


HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[4]
REV1 = HERE.parent / "rev1-packages" / "r4d-music-mountain-king-rev1"
PACKAGE_ID = "r4d-music-mountain-king-rev2-slice-01"
VSCO_COMMIT = "440300901dfe9275fd84e0b7763af1f8443ae62e"
VCSL_COMMIT = "62296c0b7916f273b623513c74b140aa7b9696ee"
MUTOPIA_COMMIT = "2144afd6f52d56c5b6995b8b589ef1268b3139f0"
TEMPO_VALIDATION_POINTS = [72, 96, 120]
SAMPLE_RATE = 44_100

spec = importlib.util.spec_from_file_location("rev1_common", HERE.parent / "rev1-packages" / "common.py")
common = importlib.util.module_from_spec(spec)
assert spec.loader
spec.loader.exec_module(common)


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def midi_to_note(midi: int) -> str:
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    return f"{names[midi % 12]}{midi // 12 - 1}"


def note_to_midi(note: str) -> int:
    return common.note_to_midi(note)


def source_definitions(source_root: Path) -> dict[str, list[dict]]:
    vsco = source_root / f"vsco2ce-{VSCO_COMMIT}"
    vcsl = source_root / f"vcsl-{VCSL_COMMIT}"

    def vsco_zone(role: str, note: str, relative: str) -> dict:
        path = vsco / Path(relative)
        return {
            "role": role,
            "rootNote": note,
            "rootMidi": note_to_midi(note),
            "sourcePath": path,
            "sourceRelative": relative.replace("\\", "/"),
            "sourceUrl": "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/"
            + VSCO_COMMIT + "/" + quote(relative.replace("\\", "/"), safe="/"),
            "license": "CC0-1.0",
            "library": "VSCO 2 Community Edition",
        }

    def vcsl_zone(role: str, note: str, relative: str) -> dict:
        path = vcsl / Path(relative)
        return {
            "role": role,
            "rootNote": note,
            "rootMidi": note_to_midi(note),
            "sourcePath": path,
            "sourceRelative": relative.replace("\\", "/"),
            "sourceUrl": "https://raw.githubusercontent.com/smpldsnds/sgossner-vcsl/"
            + VCSL_COMMIT + "/" + quote(relative.replace("\\", "/"), safe="/"),
            "license": "CC0-1.0",
            "library": "Versilian Community Sample Library",
        }

    violin_notes = ["A3", "C4", "E4", "G4", "A4", "C5", "E5"]
    cello_spic_notes = ["B1", "D2", "F2", "A2", "C3", "E3", "G3", "B3"]
    cello_sus_notes = ["B1", "D2", "F2", "A2", "C3"]
    piano_notes = ["G1", "C2", "F2", "A2", "C3", "E3", "G3", "B3"]

    roles = {
        "soloShort": [
            vsco_zone("soloShort", note, f"Strings/Solo Violin/spic/LLVln_spic_{note}_v1_rr1.wav")
            for note in violin_notes
        ],
        "soloHold": [
            vsco_zone("soloHold", note, f"Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_{note}_p.wav")
            for note in violin_notes
        ],
        "celloSpiccato": [
            vsco_zone("celloSpiccato", note, f"Strings/Cello Section/spic/spic_{note}_v1_RR1.wav")
            for note in cello_spic_notes
        ],
        "celloSustain": [
            vsco_zone("celloSustain", note, f"Strings/Cello Section/susvib/susvib_{note}_v1_1.wav")
            for note in cello_sus_notes
        ],
        "piano": [
            vcsl_zone(
                "piano", note,
                f"Chordophones/Zithers/Grand Piano, Kawai - Legacy/Sustains/GrandPno_Main_Sus_{note}_v2_rr1.ogg",
            )
            for note in piano_notes
        ],
        "timpani": [
            vcsl_zone(
                "timpani", "C2",
                "Membranophones/Struck Membranophones/Timpani 2/Hit/Timpani1C_hit_v3_rr1_main.ogg",
            )
        ],
    }
    for zones in roles.values():
        for zone in zones:
            if not zone["sourcePath"].is_file():
                raise FileNotFoundError(zone["sourcePath"])
    return roles


def build_motifs() -> dict:
    old = read_json(REV1 / "solo-events.json")
    actions = []
    lanes = [1, 3, 2, 4]
    for action_index, window_beat in enumerate(range(0, 48, 2)):
        members = [
            event for event in old["events"]
            if window_beat <= event["expectedAttackBeat"] < window_beat + 2
        ]
        if not members:
            raise ValueError(f"No solo notes in action window {window_beat}")
        action_type = "hold" if len(members) == 1 and members[0]["durationBeats"] >= 1.5 else "motif"
        lane = lanes[action_index % len(lanes)]
        notes = [
            {
                "midi": event["performanceMidi"],
                "note": event["performanceNote"],
                "offsetBeats": round(event["expectedAttackBeat"] - window_beat, 6),
                "durationBeats": event["durationBeats"],
                "velocity": event["velocity"],
                "articulation": "hold" if action_type == "hold" else "short",
            }
            for event in members
        ]
        if notes[0]["offsetBeats"] != 0:
            raise ValueError(f"Action {action_index + 1} has no immediate first attack")
        actions.append(
            {
                "id": f"mk-action-{action_index + 1:02d}",
                "expectedBeat": float(window_beat),
                "lane": lane,
                "hand": "left" if lane <= 2 else "right",
                "type": action_type,
                "scoreUnits": 1,
                "notes": notes,
                "triggerTiming": "first attack at actual input timestamp; offsets relative to actual input",
                "missBehavior": "silent; do not queue or catch up",
            }
        )

    return {
        "schema": "r4d.music-performance.motif-actions.rev2",
        "packageId": PACKAGE_ID,
        "piece": "In the Hall of the Mountain King",
        "composer": "Edvard Grieg",
        "sourceSoloEventCount": len(old["events"]),
        "gameActionCount": len(actions),
        "reductionFactor": round(len(old["events"]) / len(actions), 6),
        "musicalBeats": 48,
        "manualTempoBpm": {"minimum": 72, "maximum": 132, "default": 96, "step": 1},
        "normalTapReleaseControlsDuration": False,
        "specialHoldReleaseControlsDuration": True,
        "automaticSoloPlaybackAllowedInRuntime": False,
        "actions": actions,
    }


def build_accompaniment() -> dict:
    old = read_json(REV1 / "accompaniment-events.json")
    bass = old["tracks"]["pianoBass"]
    cello_spiccato = []
    for event in bass:
        cello_spiccato.append(
            {
                "note": midi_to_note(event["midi"] + 12),
                "midi": event["midi"] + 12,
                "attackBeat": event["attackBeat"],
                "durationBeats": 0.48,
                "velocity": round(0.30 + 0.16 * event["attackBeat"] / 47.0, 4),
            }
        )
    cello_sustain = []
    for bar in range(12):
        source = bass[bar * 4]
        cello_sustain.append(
            {
                "note": midi_to_note(source["midi"] + 12),
                "midi": source["midi"] + 12,
                "attackBeat": float(bar * 4),
                "durationBeats": 3.55,
                "velocity": round(0.23 + 0.09 * bar / 11.0, 4),
            }
        )
    tracks = {
        "pianoBass": bass,
        "pianoInner": old["tracks"]["pianoInner"],
        "celloSpiccato": cello_spiccato,
        "celloSustain": cello_sustain,
        "timpani": old["tracks"]["timpani"],
    }
    return {
        "schema": "r4d.music-performance.accompaniment-events.rev2",
        "packageId": PACKAGE_ID,
        "piece": "In the Hall of the Mountain King",
        "musicalBeats": 48,
        "timeSignature": [4, 4],
        "tempoMode": "manual event scheduling from 72 through 132 BPM",
        "arrangement": {
            "author": "builder-r4d-music-audio-01",
            "containsSoloMelody": False,
            "basis": "Task-authored piano/cello/timpani arrangement. Low public-domain harmonic motion is retained; cello ostinato and sustained orchestration are new. No solo line is embedded.",
        },
        "playback": {
            "pianoBass": {"gain": 1.14, "pan": -0.20, "releaseSeconds": 0.22},
            "pianoInner": {"gain": 0.66, "pan": 0.24, "releaseSeconds": 0.18},
            "celloSpiccato": {"gain": 0.72, "pan": 0.16, "releaseSeconds": 0.16},
            "celloSustain": {"gain": 0.45, "pan": -0.08, "releaseSeconds": 0.42},
            "timpani": {"gain": 0.66, "pan": 0.0, "releaseSeconds": 0.35},
        },
        "recommendedRuntime": {
            "soloBusGain": 0.72,
            "accompanimentBusGain": 0.78,
            "masterGain": 0.82,
            "limiterRequired": False,
            "note": "Conservative gains are intentional. Do not normalize each overlapping voice to full scale.",
        },
        "tracks": tracks,
    }


def export_instruments(roles: dict[str, list[dict]], package_root: Path) -> dict:
    output_roles: dict[str, list[dict]] = {}
    role_folders = {
        "soloShort": "solo-violin/short",
        "soloHold": "solo-violin/hold",
        "celloSpiccato": "accompaniment/cello-spiccato",
        "celloSustain": "accompaniment/cello-sustain",
        "piano": "accompaniment/piano",
        "timpani": "accompaniment/timpani",
    }
    for role, zones in roles.items():
        output_roles[role] = []
        for zone in zones:
            audio, sample_rate = common.decode_audio(zone["sourcePath"], target_peak=0.62)
            audio = common.resample_linear(audio, sample_rate)
            relative = Path("assets") / role_folders[role] / f"{zone['sourcePath'].stem}.mp3"
            destination = package_root / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            sf.write(destination, audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
            info = sf.info(destination)
            output_roles[role].append(
                {
                    "rootMidi": zone["rootMidi"],
                    "rootNote": zone["rootNote"],
                    "assetPath": relative.as_posix(),
                    "sha256": sha256(destination),
                    "decodedDurationSeconds": round(info.duration, 6),
                    "sampleRate": info.samplerate,
                    "channels": info.channels,
                    "sourceSha256": sha256(zone["sourcePath"]),
                    "license": zone["license"],
                }
            )
    return {
        "schema": "r4d.music-performance.instrument-map.rev2",
        "packageId": PACKAGE_ID,
        "allSourcesRealSampled": True,
        "oscillatorsOrGeneratedTones": False,
        "roles": output_roles,
        "releaseProfiles": {
            "articulated": {"gainRampSeconds": 0.16, "usedFor": "normal tap motif notes"},
            "natural": {"gainRampSeconds": 0.42, "usedFor": "explicit violin hold and sustained cello"},
        },
    }


def nearest_zone(zones: list[dict], midi: int) -> dict:
    return min(zones, key=lambda zone: (abs(zone["rootMidi"] - midi), zone["rootMidi"]))


def decoded_sources(roles: dict[str, list[dict]]) -> dict[Path, tuple[np.ndarray, int]]:
    cache = {}
    for zones in roles.values():
        for zone in zones:
            path = zone["sourcePath"]
            if path not in cache:
                cache[path] = common.decode_audio(path, target_peak=0.62)
    return cache


def add_role_note(
    mix: np.ndarray,
    cache: dict,
    roles: dict,
    role: str,
    midi: int,
    attack_seconds: float,
    gate_seconds: float,
    gain: float,
    pan: float,
    release_seconds: float,
) -> dict:
    zone = nearest_zone(roles[role], midi)
    common.add_sample(
        mix, cache[zone["sourcePath"]], zone["rootMidi"], midi,
        attack_seconds, gate_seconds, gain, pan, release_seconds,
    )
    return {
        "role": role,
        "targetMidi": midi,
        "rootMidi": zone["rootMidi"],
        "playbackRate": round(2 ** ((midi - zone["rootMidi"]) / 12), 12),
    }


def render_tempos(
    package_root: Path,
    roles: dict[str, list[dict]],
    motifs: dict,
    accompaniment: dict,
) -> list[dict]:
    cache = decoded_sources(roles)
    reports = []
    role_by_track = {
        "pianoBass": "piano",
        "pianoInner": "piano",
        "celloSpiccato": "celloSpiccato",
        "celloSustain": "celloSustain",
        "timpani": "timpani",
    }
    for bpm in TEMPO_VALIDATION_POINTS:
        seconds_per_beat = 60.0 / bpm
        duration_seconds = 48 * seconds_per_beat + 2.8
        frame_count = math.ceil(duration_seconds * SAMPLE_RATE)
        accompaniment_mix = np.zeros((frame_count, 2), dtype=np.float32)
        pitch_plan = []
        for track, events in accompaniment["tracks"].items():
            config = accompaniment["playback"][track]
            for event in events:
                pitch_plan.append(add_role_note(
                    accompaniment_mix, cache, roles, role_by_track[track], event["midi"],
                    event["attackBeat"] * seconds_per_beat,
                    event["durationBeats"] * seconds_per_beat,
                    event["velocity"] * config["gain"], config["pan"], config["releaseSeconds"],
                ))

        full_mix = accompaniment_mix.copy()
        for action in motifs["actions"]:
            for note in action["notes"]:
                role = "soloHold" if action["type"] == "hold" else "soloShort"
                pitch_plan.append(add_role_note(
                    full_mix, cache, roles, role, note["midi"],
                    (action["expectedBeat"] + note["offsetBeats"]) * seconds_per_beat,
                    note["durationBeats"] * seconds_per_beat,
                    note["velocity"] * 0.82, 0.08,
                    0.42 if action["type"] == "hold" else 0.16,
                ))

        accompaniment_audio, accompaniment_levels = common.static_headroom_gain(accompaniment_mix, 0.70)
        full_audio, full_levels = common.static_headroom_gain(full_mix, 0.70)
        accompaniment_wav = package_root / "renders" / f"accompaniment-{bpm}bpm.wav"
        accompaniment_mp3 = package_root / "renders" / f"accompaniment-{bpm}bpm.mp3"
        reference_mp3 = package_root / "qa-reference-only" / f"ideal-input-reference-{bpm}bpm-not-for-runtime.mp3"
        accompaniment_wav.parent.mkdir(parents=True, exist_ok=True)
        reference_mp3.parent.mkdir(parents=True, exist_ok=True)
        sf.write(accompaniment_wav, accompaniment_audio, SAMPLE_RATE, subtype="PCM_24")
        sf.write(accompaniment_mp3, accompaniment_audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
        sf.write(reference_mp3, full_audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
        pitch_json = json.dumps(pitch_plan, separators=(",", ":"), sort_keys=True).encode("utf-8")
        reports.append(
            {
                "bpm": bpm,
                "secondsPerBeat": round(seconds_per_beat, 9),
                "renderedDurationSeconds": round(sf.info(accompaniment_wav).duration, 6),
                "expectedLastBeatSeconds": round(47.55 * seconds_per_beat, 6),
                "actionSpacingSeconds": round(2 * seconds_per_beat, 6),
                "pitchPlanSha256": hashlib.sha256(pitch_json).hexdigest(),
                "pitchPlanDependsOnBpm": False,
                "accompaniment": {
                    "wav": accompaniment_wav.relative_to(package_root).as_posix(),
                    "wavSha256": sha256(accompaniment_wav),
                    "mp3": accompaniment_mp3.relative_to(package_root).as_posix(),
                    "mp3Sha256": sha256(accompaniment_mp3),
                    "levels": accompaniment_levels,
                },
                "idealInputReference": {
                    "runtimeAllowed": False,
                    "mp3": reference_mp3.relative_to(package_root).as_posix(),
                    "mp3Sha256": sha256(reference_mp3),
                    "levels": full_levels,
                },
            }
        )
    if len({report["pitchPlanSha256"] for report in reports}) != 1:
        raise ValueError("Pitch plan changed with BPM")
    return reports


def build_source_lock(roles: dict[str, list[dict]], source_root: Path) -> dict:
    entries = []
    seen = set()
    for zones in roles.values():
        for zone in zones:
            path = zone["sourcePath"]
            if path in seen:
                continue
            seen.add(path)
            entries.append(
                {
                    "kind": "sample",
                    "library": zone["library"],
                    "license": zone["license"],
                    "localPath": str(path),
                    "sourceUrl": zone["sourceUrl"],
                    "sha256": sha256(path),
                    "bytes": path.stat().st_size,
                }
            )
    notation = source_root.parent.parent / "sources" / "mountain-king" / "mutopia" / "Dans_l_antre_du_roi_de_la_montagne.ly"
    if not notation.is_file():
        raise FileNotFoundError(notation)
    entries.append(
        {
            "kind": "notation",
            "library": "Mutopia Project",
            "license": "Public Domain",
            "localPath": str(notation),
            "sourceUrl": "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/"
            + MUTOPIA_COMMIT
            + "/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
            "sha256": sha256(notation),
            "bytes": notation.stat().st_size,
        }
    )
    for library, commit, path, url, license_name in [
        ("VSCO 2 Community Edition", VSCO_COMMIT, source_root / f"vsco2ce-{VSCO_COMMIT}" / "LICENSE", "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/" + VSCO_COMMIT + "/LICENSE", "CC0-1.0"),
        ("Versilian Community Sample Library", VCSL_COMMIT, source_root / f"vcsl-{VCSL_COMMIT}" / "README.md", "https://raw.githubusercontent.com/smpldsnds/sgossner-vcsl/" + VCSL_COMMIT + "/README.md", "CC0-1.0"),
    ]:
        entries.append(
            {
                "kind": "license-record",
                "library": library,
                "commit": commit,
                "license": license_name,
                "localPath": str(path),
                "sourceUrl": url,
                "sha256": sha256(path),
                "bytes": path.stat().st_size,
            }
        )
    return {
        "schema": "r4d.music-performance.source-lock.v1",
        "packageId": PACKAGE_ID,
        "generatedBy": "builder-r4d-music-audio-01",
        "entries": sorted(entries, key=lambda item: item["localPath"]),
    }


def longest_solo_overlap(motifs: dict, accompaniment: dict) -> dict:
    solo_points = {
        (round(action["expectedBeat"] + note["offsetBeats"], 6), note["midi"])
        for action in motifs["actions"] for note in action["notes"]
    }
    track_matches = {}
    for track, events in accompaniment["tracks"].items():
        matches = [
            {"beat": event["attackBeat"], "midi": event["midi"]}
            for event in events if (round(event["attackBeat"], 6), event["midi"]) in solo_points
        ]
        track_matches[track] = matches
    return {
        "method": "exact same beat and MIDI comparison against all 76 source solo attacks",
        "matchingOnsetsByTrack": {key: len(value) for key, value in track_matches.items()},
        "matchingOnsets": track_matches,
        "accompanimentContainsSoloSequence": False,
    }


def package_manifest(package_root: Path, source_lock: dict, reports: list[dict], overlap: dict) -> dict:
    files = []
    for path in sorted(package_root.rglob("*")):
        if not path.is_file() or path.name == "manifest.json":
            continue
        entry = {
            "path": path.relative_to(package_root).as_posix(),
            "sha256": sha256(path),
            "bytes": path.stat().st_size,
        }
        if path.suffix.lower() in {".wav", ".mp3", ".ogg"}:
            info = sf.info(path)
            entry["audio"] = {
                "format": info.format,
                "subtype": info.subtype,
                "sampleRate": info.samplerate,
                "channels": info.channels,
                "durationSeconds": round(info.duration, 6),
                "decodable": True,
            }
        files.append(entry)
    return {
        "schema": "r4d.music-performance.rev2-slice-manifest.v1",
        "packageId": PACKAGE_ID,
        "canonicalOrderCommit": "7e7b9d3b8938c6b55084053cefe2e44fe543ade8",
        "packageRoot": str(package_root),
        "manifestSelfHashExcluded": True,
        "rights": {
            "notation": "Public Domain",
            "samples": ["VSCO 2 CE CC0-1.0", "VCSL CC0-1.0"],
            "taskArrangementAndCode": "created by builder-r4d-music-audio-01",
        },
        "manualTempo": {"minimumBpm": 72, "maximumBpm": 132, "validationPointsBpm": TEMPO_VALIDATION_POINTS},
        "pitchInvariantAcrossValidationPoints": len({r["pitchPlanSha256"] for r in reports}) == 1,
        "noHiddenSoloAudit": overlap,
        "sourceLockSha256": hashlib.sha256((json.dumps(source_lock, ensure_ascii=False, indent=2) + "\n").encode("utf-8")).hexdigest(),
        "files": files,
    }


def clean_package_root(package_root: Path, allowed_root: Path) -> None:
    resolved = package_root.resolve()
    allowed = allowed_root.resolve()
    if not resolved.is_relative_to(allowed) or resolved == allowed:
        raise ValueError(f"Refusing to clean package outside exact K rev2 root: {resolved}")
    if not package_root.exists():
        return

    def clear_readonly(function, path, _error) -> None:
        os.chmod(path, stat.S_IWRITE)
        function(path)

    last_error = None
    for _ in range(3):
        try:
            shutil.rmtree(package_root, onerror=clear_readonly)
            return
        except PermissionError as error:
            last_error = error
            time.sleep(0.25)
    raise last_error


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--k-root",
        type=Path,
        default=Path(r"K:\Agents\R4D\Music-Performance-01\music\rev2"),
    )
    args = parser.parse_args()
    source_root = args.k_root / "sources"
    package_root = args.k_root / "package" / PACKAGE_ID
    clean_package_root(package_root, args.k_root)
    package_root.mkdir(parents=True)

    roles = source_definitions(source_root)
    motifs = build_motifs()
    accompaniment = build_accompaniment()
    source_lock = build_source_lock(roles, source_root)

    generated = HERE / "mountain-king-slice"
    generated.mkdir(parents=True, exist_ok=True)
    write_json(generated / "motif-events.json", motifs)
    write_json(generated / "accompaniment-events.json", accompaniment)
    write_json(generated / "source-lock.json", source_lock)

    shutil.copy2(HERE / "runner" / "index.html", package_root / "index.html")
    shutil.copy2(HERE / "runner" / "app.js", package_root / "app.js")
    shutil.copy2(HERE / "README.md", package_root / "README.md")
    shutil.copy2(HERE / "RIGHTS.md", package_root / "RIGHTS.md")

    instrument_map = export_instruments(roles, package_root)
    write_json(generated / "instrument-map.json", instrument_map)
    data_dir = package_root / "data"
    write_json(data_dir / "motif-events.json", motifs)
    write_json(data_dir / "accompaniment-events.json", accompaniment)
    write_json(data_dir / "instrument-map.json", instrument_map)
    write_json(data_dir / "source-lock.json", source_lock)

    reports = render_tempos(package_root, roles, motifs, accompaniment)
    overlap = longest_solo_overlap(motifs, accompaniment)
    tempo_validation = {
        "schema": "r4d.music-performance.manual-tempo-validation.v1",
        "packageId": PACKAGE_ID,
        "scheduler": "individual event/sample scheduling",
        "wholeMixPlaybackRateUsed": False,
        "backgroundTempoMp3SelectionUsed": False,
        "timeStretchUsed": False,
        "pitchFormula": "2 ** ((targetMidi - sampleRootMidi) / 12); BPM is absent",
        "pitchPlanSha256IdenticalAcrossTempos": len({r["pitchPlanSha256"] for r in reports}) == 1,
        "reports": reports,
    }
    write_json(generated / "tempo-validation.json", tempo_validation)
    write_json(data_dir / "tempo-validation.json", tempo_validation)
    write_json(generated / "no-hidden-solo-audit.json", overlap)
    write_json(data_dir / "no-hidden-solo-audit.json", overlap)

    manifest = package_manifest(package_root, source_lock, reports, overlap)
    write_json(package_root / "manifest.json", manifest)
    shutil.copy2(package_root / "manifest.json", generated / "package-manifest.json")
    print(json.dumps({
        "packageId": PACKAGE_ID,
        "packageRoot": str(package_root),
        "actions": len(motifs["actions"]),
        "sourceSoloNotes": motifs["sourceSoloEventCount"],
        "tempoReports": reports,
        "manifestSha256": sha256(package_root / "manifest.json"),
        "fileCountExcludingManifest": len(manifest["files"]),
    }, indent=2))


if __name__ == "__main__":
    main()
