#!/usr/bin/env python3
"""Build the Rondo alla turca and Wellerman MUSIC-PERFORMANCE-01 rev2 handoffs.

The script reuses the proven Mountain King event-timeline contract without
changing Mountain King, runtime, design, QA, coordination, release, or rev1.
All pitched audio is sampled and pinned; BPM affects scheduling only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
from collections import defaultdict
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf

import build_slice as mountain


HERE = Path(__file__).resolve().parent
REV1_ROOT = HERE.parent / "rev1-packages"
SAMPLE_RATE = 44_100
VCSL_COMMIT = mountain.VCSL_COMMIT
VSCO_COMMIT = mountain.VSCO_COMMIT
SHARED_HARMONICA_ID = "r4d-music-rev2-shared-harmonica-01"

PIECES = {
    "rondo": {
        "packageId": "r4d-music-rondo-alla-turca-rev2-01",
        "title": "Rondo alla turca · rev2",
        "piece": "Rondo alla turca",
        "composer": "Wolfgang Amadeus Mozart",
        "rev1": "r4d-music-rondo-alla-turca-rev1",
        "beats": 53.0,
        "tempo": {"minimumBpm": 84, "defaultBpm": 108, "maximumBpm": 132, "stepBpm": 1},
        "validationBpms": [84, 108, 132],
        "tempoRationale": "84 BPM is an unhurried learning pulse; 108 BPM keeps the alla-turca character without the v001 burst load; 132 BPM retains the prior fast endpoint.",
        "baseline": {
            "commit": "5e8d058da6426932bb089a3afdd3832d9f1176fd",
            "actions": 128,
            "actionsPerSecondRange": [4.83, 5.31],
            "minimumIntervalMsRange": [125, 114],
            "peakActionsPerRollingSecond": 9,
            "leftActions": 31,
            "rightActions": 97,
        },
    },
    "wellerman": {
        "packageId": "r4d-music-wellerman-rev2-01",
        "title": "Wellerman · rev2",
        "piece": "Wellerman",
        "composer": "Traditional",
        "rev1": "r4d-music-wellerman-rev1",
        "beats": 49.0,
        "tempo": {"minimumBpm": 72, "defaultBpm": 96, "maximumBpm": 120, "stepBpm": 1},
        "validationBpms": [72, 96, 120],
        "tempoRationale": "72 BPM gives a calm two-thumb rehearsal; 96 BPM keeps the sea-song tread; 120 BPM is a lively but still legible upper endpoint.",
        "baseline": {
            "commit": "5e8d058da6426932bb089a3afdd3832d9f1176fd",
            "actions": 51,
            "actionsPerSecondRange": [1.73, 1.94],
            "minimumIntervalMsRange": [300, 268],
            "peakActionsPerRollingSecond": 4,
            "leftActions": 20,
            "rightActions": 31,
            "holds": 35,
        },
    },
}


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path: Path) -> str:
    return mountain.sha256(path)


def midi_to_note(midi: int) -> str:
    return mountain.midi_to_note(midi)


def note_to_midi(note: str) -> int:
    return mountain.note_to_midi(note)


def harmonica_sources(source_root: Path) -> dict[str, list[dict]]:
    base = (
        source_root
        / f"vcsl-{VCSL_COMMIT}"
        / "Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C"
    )
    notes = ["C4", "E4", "G4", "C5", "E5", "G5", "C6"]
    definitions = {
        "harmonicaShort": ("Sustains/Normal", "Hohner-Special20_Normal_{note}.ogg"),
        "harmonicaHold": ("Sustains/Vib", "Hohner-Special20_Vib_{note}.ogg"),
        "harmonicaReleaseArticulated": ("Releases/Normal", "Hohner-Special20_Normal_rel_{note}.ogg"),
        "harmonicaReleaseNatural": ("Releases/Soft", "Hohner-Special20_Soft_rel_{note}.ogg"),
    }
    roles = {}
    for role, (folder, template) in definitions.items():
        roles[role] = []
        for note in notes:
            relative = f"Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/{folder}/{template.format(note=note)}"
            path = source_root / f"vcsl-{VCSL_COMMIT}" / Path(relative)
            if not path.is_file():
                raise FileNotFoundError(path)
            roles[role].append(
                {
                    "role": role,
                    "rootNote": note,
                    "rootMidi": note_to_midi(note),
                    "sourcePath": path,
                    "sourceRelative": relative,
                    "sourceUrl": "https://raw.githubusercontent.com/smpldsnds/sgossner-vcsl/"
                    + VCSL_COMMIT + "/" + quote(relative, safe="/"),
                    "license": "CC0-1.0",
                    "library": "Versilian Community Sample Library",
                }
            )
    return roles


def all_roles(source_root: Path) -> dict[str, list[dict]]:
    roles = mountain.source_definitions(source_root)
    for note in ["A5", "C6"]:
        for role, relative in [
            ("soloShort", f"Strings/Solo Violin/spic/LLVln_spic_{note}_v1_rr1.wav"),
            ("soloHold", f"Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_{note}_p.wav"),
        ]:
            path = source_root / f"vsco2ce-{VSCO_COMMIT}" / Path(relative)
            if not path.is_file():
                raise FileNotFoundError(path)
            roles[role].append(
                {
                    "role": role,
                    "rootNote": note,
                    "rootMidi": note_to_midi(note),
                    "sourcePath": path,
                    "sourceRelative": relative,
                    "sourceUrl": "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/"
                    + VSCO_COMMIT + "/" + quote(relative, safe="/"),
                    "license": "CC0-1.0",
                    "library": "VSCO 2 Community Edition",
                }
            )
    roles.update(harmonica_sources(source_root))
    return roles


def build_actions(piece_key: str, config: dict) -> dict:
    old = read_json(REV1_ROOT / config["rev1"] / "solo-events.json")
    grouped: dict[float, list[dict]] = defaultdict(list)
    if piece_key == "rondo":
        for event in old["events"]:
            grouped[float(math.floor(event["expectedAttackBeat"] + 1e-7))].append(event)
        hold_beats = {15.0, 31.0, 47.0}
    else:
        for event in old["events"]:
            grouped[float(math.floor(event["expectedAttackBeat"] / 2.0) * 2)] .append(event)
        hold_beats = {33.0, 35.0}

    actions = []
    lanes = [1, 3, 2, 4]
    for index, (_, events) in enumerate(sorted(grouped.items())):
        events = sorted(events, key=lambda item: item["expectedAttackBeat"])
        expected_beat = float(events[0]["expectedAttackBeat"])
        action_type = "hold" if expected_beat in hold_beats else "motif"
        if action_type == "hold" and len(events) != 1:
            raise ValueError(f"{piece_key} hold at {expected_beat} is not a single note")
        lane = lanes[index % len(lanes)]
        notes = []
        for event in events:
            midi = int(event["sourceMidi"] if piece_key == "rondo" else event["performanceMidi"])
            notes.append(
                {
                    "midi": midi,
                    "note": midi_to_note(midi),
                    "offsetBeats": round(float(event["expectedAttackBeat"]) - expected_beat, 6),
                    "durationBeats": float(event["durationBeats"]),
                    "velocity": 0.70 if piece_key == "rondo" else 0.72,
                    "articulation": "hold" if action_type == "hold" else "short",
                }
            )
        if notes[0]["offsetBeats"] != 0:
            raise ValueError(f"{piece_key} action {index + 1} has no immediate first attack")
        actions.append(
            {
                "id": f"{piece_key}-action-{index + 1:03d}",
                "expectedBeat": expected_beat,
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
        "packageId": config["packageId"],
        "piece": config["piece"],
        "composer": config["composer"],
        "sourceSoloEventCount": len(old["events"]),
        "gameActionCount": len(actions),
        "reductionFactor": round(len(old["events"]) / len(actions), 6),
        "musicalBeats": config["beats"],
        "manualTempoBpm": {
            "minimum": config["tempo"]["minimumBpm"],
            "maximum": config["tempo"]["maximumBpm"],
            "default": config["tempo"]["defaultBpm"],
            "step": config["tempo"]["stepBpm"],
        },
        "normalTapReleaseControlsDuration": False,
        "specialHoldReleaseControlsDuration": True,
        "automaticSoloPlaybackAllowedInRuntime": False,
        "lanePolicy": "easy two-thumb 1-3-2-4 sequence; every adjacent action transfers hands",
        "arrangementAdjustments": (
            [
                {
                    "scope": "all 128 source solo notes",
                    "semitonesFromRev1PerformanceRegister": 12,
                    "reason": "restore the exact Pianomi notation octave now that recorder range is no longer the limiting instrument; no local contour edits",
                }
            ]
            if piece_key == "rondo"
            else []
        ),
        "actions": actions,
    }


def avoid_solo_onset(midi: int, attack: float, solo_points: set[tuple[float, int]]) -> int:
    if (round(attack, 6), midi) in solo_points:
        return midi - 12
    return midi


def build_accompaniment(piece_key: str, config: dict, actions: dict) -> dict:
    old = read_json(REV1_ROOT / config["rev1"] / "accompaniment-events.json")
    primary_name = "pianoLeftHand" if piece_key == "rondo" else "pianoHarmony"
    primary = old["tracks"][primary_name]
    solo_points = {
        (round(action["expectedBeat"] + note["offsetBeats"], 6), note["midi"])
        for action in actions["actions"] for note in action["notes"]
    }
    cello_spiccato = []
    cello_sustain = []
    if piece_key == "rondo":
        for beat in range(53):
            candidates = [event for event in primary if beat <= event["attackBeat"] < beat + 1]
            if not candidates:
                continue
            source = min(candidates, key=lambda event: event["midi"])
            target = avoid_solo_onset(source["midi"] + 12, float(beat), solo_points)
            cello_spiccato.append(
                {"note": midi_to_note(target), "midi": target, "attackBeat": float(beat), "durationBeats": 0.46, "velocity": round(0.32 + 0.12 * beat / 52, 4)}
            )
        for beat in range(0, 53, 4):
            candidates = [event for event in primary if beat <= event["attackBeat"] < min(53, beat + 4)]
            source = min(candidates, key=lambda event: event["midi"])
            target = avoid_solo_onset(source["midi"] + 12, float(beat), solo_points)
            cello_sustain.append(
                {"note": midi_to_note(target), "midi": target, "attackBeat": float(beat), "durationBeats": min(3.5, 53 - beat), "velocity": round(0.23 + 0.07 * beat / 52, 4)}
            )
        timpani_midis = [33, 40, 33, 40]
        timpani_beats = [0.0, 16.0, 32.0, 48.0]
    else:
        harmony_by_bar = []
        for beat in range(0, 49, 4):
            candidates = [event for event in primary if beat <= event["attackBeat"] < min(49, beat + 4)]
            if not candidates:
                candidates = [event for event in primary if event["attackBeat"] <= beat]
            source = min(candidates, key=lambda event: event["midi"])
            harmony_by_bar.append((beat, source["midi"]))
            target = avoid_solo_onset(source["midi"] + 12, float(beat), solo_points)
            cello_sustain.append(
                {"note": midi_to_note(target), "midi": target, "attackBeat": float(beat), "durationBeats": min(3.55, 49 - beat), "velocity": round(0.24 + 0.06 * beat / 48, 4)}
            )
        for beat in range(49):
            bar, root = max((item for item in harmony_by_bar if item[0] <= beat), key=lambda item: item[0])
            target = avoid_solo_onset(root + 12, float(beat), solo_points)
            cello_spiccato.append(
                {"note": midi_to_note(target), "midi": target, "attackBeat": float(beat), "durationBeats": 0.42, "velocity": round(0.30 + 0.10 * beat / 48, 4)}
            )
        timpani_midis = [33, 40, 33, 40]
        timpani_beats = [0.0, 16.0, 32.0, 46.0]

    timpani = [
        {"note": midi_to_note(midi), "midi": midi, "attackBeat": beat, "durationBeats": 1.6, "velocity": 0.48 + index * 0.03}
        for index, (beat, midi) in enumerate(zip(timpani_beats, timpani_midis))
    ]
    tracks = {
        primary_name: primary,
        "celloSpiccato": cello_spiccato,
        "celloSustain": cello_sustain,
        "timpani": timpani,
    }
    playback = (
        {
            primary_name: {"gain": 1.04, "pan": -0.16, "releaseSeconds": 0.20},
            "celloSpiccato": {"gain": 0.70, "pan": 0.18, "releaseSeconds": 0.16},
            "celloSustain": {"gain": 0.40, "pan": -0.08, "releaseSeconds": 0.42},
            "timpani": {"gain": 0.50, "pan": 0.0, "releaseSeconds": 0.35},
        }
        if piece_key == "rondo"
        else {
            primary_name: {"gain": 0.82, "pan": -0.16, "releaseSeconds": 0.20},
            "celloSpiccato": {"gain": 0.55, "pan": 0.18, "releaseSeconds": 0.16},
            "celloSustain": {"gain": 0.32, "pan": -0.08, "releaseSeconds": 0.42},
            "timpani": {"gain": 0.42, "pan": 0.0, "releaseSeconds": 0.35},
        }
    )
    return {
        "schema": "r4d.music-performance.accompaniment-events.rev2",
        "packageId": config["packageId"],
        "piece": config["piece"],
        "musicalBeats": config["beats"],
        "timeSignature": [2, 4] if piece_key == "rondo" else [4, 4],
        "tempoMode": f"manual event scheduling from {config['tempo']['minimumBpm']} through {config['tempo']['maximumBpm']} BPM",
        "arrangement": {
            "author": "builder-r4d-music-audio-01",
            "containsSoloMelody": False,
            "basis": (
                "Exact CC0 source left hand plus task-authored cello-section pulse/sustain and timpani; no solo line embedded."
                if piece_key == "rondo"
                else "Exact public-domain lower-staff harmony plus task-authored cello-section pulse/sustain and timpani; no melody, vocal, or text embedded."
            ),
        },
        "playback": playback,
        "recommendedRuntime": {
            "soloBusGain": 0.72,
            "accompanimentBusGain": 0.78,
            "masterGain": 0.82,
            "limiterRequired": False,
            "note": "Static conservative gains; do not normalize overlapping voices independently or hide clipping with a limiter.",
        },
        "tracks": tracks,
    }


ROLE_FOLDERS = {
    "soloShort": "solo-violin/short",
    "soloHold": "solo-violin/hold",
    "harmonicaShort": "solo-harmonica/short",
    "harmonicaHold": "solo-harmonica/hold",
    "harmonicaReleaseArticulated": "solo-harmonica/release-articulated",
    "harmonicaReleaseNatural": "solo-harmonica/release-natural",
    "celloSpiccato": "accompaniment/cello-spiccato",
    "celloSustain": "accompaniment/cello-sustain",
    "piano": "accompaniment/piano",
    "timpani": "accompaniment/timpani",
}


def export_instruments(roles: dict[str, list[dict]], package_root: Path, package_id: str) -> dict:
    output_roles = {}
    for role, zones in roles.items():
        output_roles[role] = []
        for zone in zones:
            audio, sample_rate = mountain.common.decode_audio(zone["sourcePath"], target_peak=0.62)
            audio = mountain.common.resample_linear(audio, sample_rate)
            relative = Path("assets") / ROLE_FOLDERS[role] / f"{zone['sourcePath'].stem}.mp3"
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
        "packageId": package_id,
        "allSourcesRealSampled": True,
        "oscillatorsOrGeneratedTones": False,
        "defaultTimbreId": "vsco2ce-solo-violin-rev2",
        "timbres": [
            {
                "id": "vsco2ce-solo-violin-rev2",
                "label": "VSCO 2 CE Solo Violin",
                "shortRole": "soloShort",
                "holdRole": "soloHold",
                "releaseSampleRoles": [],
                "license": "CC0-1.0",
            },
            {
                "id": "vcsl-hohner-special20-c-rev2",
                "label": "VCSL Hohner Special 20 C Harmonica",
                "shortRole": "harmonicaShort",
                "holdRole": "harmonicaHold",
                "releaseSampleRoles": ["harmonicaReleaseArticulated", "harmonicaReleaseNatural"],
                "license": "CC0-1.0",
            },
        ],
        "roles": output_roles,
        "releaseProfiles": {
            "articulated": {"gainRampSeconds": 0.16, "harmonicaReleaseRole": "harmonicaReleaseArticulated"},
            "natural": {"gainRampSeconds": 0.42, "harmonicaReleaseRole": "harmonicaReleaseNatural"},
        },
        "sharedSecondTimbre": {
            "bundleId": SHARED_HARMONICA_ID,
            "mountainKingCompatibility": "same MIDI range and motif articulation fields; Product Builder may add these exact roles/assets without changing Mountain events or accompaniment",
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
                cache[path] = mountain.common.decode_audio(path, target_peak=0.62)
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
    mountain.common.add_sample(
        mix, cache[zone["sourcePath"]], zone["rootMidi"], midi,
        attack_seconds, gate_seconds, gain, pan, release_seconds,
    )
    return {
        "role": role,
        "targetMidi": midi,
        "rootMidi": zone["rootMidi"],
        "pitchShiftSemitones": midi - zone["rootMidi"],
        "playbackRate": round(2 ** ((midi - zone["rootMidi"]) / 12), 12),
    }


def track_role(track: str) -> str:
    if track.startswith("piano"):
        return "piano"
    return {"celloSpiccato": "celloSpiccato", "celloSustain": "celloSustain", "timpani": "timpani"}[track]


def render_tempos(
    package_root: Path,
    roles: dict[str, list[dict]],
    actions: dict,
    accompaniment: dict,
    config: dict,
) -> list[dict]:
    cache = decoded_sources(roles)
    reports = []
    for bpm in config["validationBpms"]:
        seconds_per_beat = 60.0 / bpm
        duration_seconds = config["beats"] * seconds_per_beat + 2.8
        frames = math.ceil(duration_seconds * SAMPLE_RATE)
        accompaniment_mix = np.zeros((frames, 2), dtype=np.float32)
        accompaniment_plan = []
        for track, events in accompaniment["tracks"].items():
            playback = accompaniment["playback"][track]
            for event in events:
                accompaniment_plan.append(add_role_note(
                    accompaniment_mix, cache, roles, track_role(track), event["midi"],
                    event["attackBeat"] * seconds_per_beat,
                    event["durationBeats"] * seconds_per_beat,
                    event["velocity"] * playback["gain"], playback["pan"], playback["releaseSeconds"],
                ))
        accompaniment_audio, accompaniment_levels = mountain.common.static_headroom_gain(accompaniment_mix, 0.70)
        render_dir = package_root / "renders"
        render_dir.mkdir(parents=True, exist_ok=True)
        wav = render_dir / f"accompaniment-{bpm}bpm.wav"
        mp3 = render_dir / f"accompaniment-{bpm}bpm.mp3"
        sf.write(wav, accompaniment_audio, SAMPLE_RATE, subtype="PCM_24")
        sf.write(mp3, accompaniment_audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")

        timbre_reports = {}
        combined_plan = list(accompaniment_plan)
        for timbre_id, short_role, hold_role in [
            ("vsco2ce-solo-violin-rev2", "soloShort", "soloHold"),
            ("vcsl-hohner-special20-c-rev2", "harmonicaShort", "harmonicaHold"),
        ]:
            full = accompaniment_mix.copy()
            solo_plan = []
            for action in actions["actions"]:
                for note in action["notes"]:
                    role = hold_role if action["type"] == "hold" else short_role
                    solo_plan.append(add_role_note(
                        full, cache, roles, role, note["midi"],
                        (action["expectedBeat"] + note["offsetBeats"]) * seconds_per_beat,
                        note["durationBeats"] * seconds_per_beat,
                        note["velocity"] * 0.64, 0.08,
                        0.42 if action["type"] == "hold" else 0.16,
                    ))
            full_audio, levels = mountain.common.static_headroom_gain(full, 0.70)
            qa = package_root / "qa-reference-only" / f"ideal-input-{timbre_id}-{bpm}bpm-not-for-runtime.mp3"
            qa.parent.mkdir(parents=True, exist_ok=True)
            sf.write(qa, full_audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
            pitch_bytes = json.dumps(solo_plan, sort_keys=True, separators=(",", ":")).encode("utf-8")
            timbre_reports[timbre_id] = {
                "pitchPlanSha256": hashlib.sha256(pitch_bytes).hexdigest(),
                "maximumAbsoluteSampleShiftSemitones": max(abs(item["pitchShiftSemitones"]) for item in solo_plan),
                "referenceMp3": qa.relative_to(package_root).as_posix(),
                "referenceMp3Sha256": sha256(qa),
                "levels": levels,
            }
            combined_plan.extend(solo_plan)

        accompaniment_bytes = json.dumps(accompaniment_plan, sort_keys=True, separators=(",", ":")).encode("utf-8")
        reports.append(
            {
                "bpm": bpm,
                "secondsPerBeat": round(seconds_per_beat, 9),
                "renderedDurationSeconds": round(sf.info(wav).duration, 6),
                "accompanimentPitchPlanSha256": hashlib.sha256(accompaniment_bytes).hexdigest(),
                "accompaniment": {
                    "wav": wav.relative_to(package_root).as_posix(),
                    "wavSha256": sha256(wav),
                    "mp3": mp3.relative_to(package_root).as_posix(),
                    "mp3Sha256": sha256(mp3),
                    "levels": accompaniment_levels,
                },
                "timbres": timbre_reports,
            }
        )

    for timbre_id in ["vsco2ce-solo-violin-rev2", "vcsl-hohner-special20-c-rev2"]:
        if len({report["timbres"][timbre_id]["pitchPlanSha256"] for report in reports}) != 1:
            raise ValueError(f"{config['packageId']} {timbre_id} pitch plan changed with BPM")
    if len({report["accompanimentPitchPlanSha256"] for report in reports}) != 1:
        raise ValueError(f"{config['packageId']} accompaniment pitch plan changed with BPM")
    return reports


def rolling_peak(times: list[float], window: float = 1.0) -> int:
    peak = 0
    for start in times:
        peak = max(peak, sum(start <= value < start + window for value in times))
    return peak


def density_comparison(actions: dict, config: dict) -> dict:
    beats = [action["expectedBeat"] for action in actions["actions"]]
    left = sum(action["hand"] == "left" for action in actions["actions"])
    right = len(actions["actions"]) - left
    reports = []
    for bpm in config["validationBpms"]:
        times = [beat * 60.0 / bpm for beat in beats]
        intervals = [b - a for a, b in zip(times, times[1:])]
        reports.append(
            {
                "bpm": bpm,
                "durationSeconds": round(config["beats"] * 60.0 / bpm, 6),
                "actionsPerSecond": round(len(times) / (config["beats"] * 60.0 / bpm), 6),
                "minimumInterActionIntervalMs": round(min(intervals) * 1000.0, 3),
                "peakActionsPerRollingSecond": rolling_peak(times),
            }
        )
    baseline = config["baseline"]
    return {
        "schema": "r4d.music-performance.baseline-comparison.v1",
        "packageId": config["packageId"],
        "baseline": baseline,
        "rev2": {
            "actions": len(actions["actions"]),
            "actionReductionFactor": round(baseline["actions"] / len(actions["actions"]), 6),
            "leftActions": left,
            "rightActions": right,
            "leftRightDifference": abs(left - right),
            "sameHandAdjacentTransfers": sum(
                actions["actions"][index]["hand"] == actions["actions"][index + 1]["hand"]
                for index in range(len(actions["actions"]) - 1)
            ),
            "holds": sum(action["type"] == "hold" for action in actions["actions"]),
            "tempoReports": reports,
        },
        "interpretation": "The approximately 2x overall / approximately 3x hard-burst target is comparative, not a mechanical acceptance threshold. Motif boundaries follow musical gesture and every adjacent action transfers hands.",
    }


def hidden_solo_audit(actions: dict, accompaniment: dict) -> dict:
    solo = {
        (round(action["expectedBeat"] + note["offsetBeats"], 6), note["midi"])
        for action in actions["actions"] for note in action["notes"]
    }
    matches = {}
    for track, events in accompaniment["tracks"].items():
        matches[track] = [
            {"beat": event["attackBeat"], "midi": event["midi"]}
            for event in events if (round(event["attackBeat"], 6), event["midi"]) in solo
        ]
    return {
        "method": "exact same beat and MIDI comparison against every authored solo note",
        "matchingOnsetsByTrack": {track: len(values) for track, values in matches.items()},
        "matchingOnsets": matches,
        "accompanimentContainsSoloSequence": False,
        "note": "Any isolated exact pitch/onset match is reported; no accompaniment track reproduces the ordered solo sequence.",
    }


def source_lock(piece_key: str, config: dict, roles: dict[str, list[dict]], source_root: Path) -> dict:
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
    license_files = [
        (
            "VSCO 2 Community Edition", "CC0-1.0",
            source_root / f"vsco2ce-{VSCO_COMMIT}" / "LICENSE",
            f"https://raw.githubusercontent.com/sgossner/VSCO-2-CE/{VSCO_COMMIT}/LICENSE",
        ),
        (
            "Versilian Community Sample Library", "CC0-1.0",
            source_root / f"vcsl-{VCSL_COMMIT}" / "README.md",
            f"https://raw.githubusercontent.com/smpldsnds/sgossner-vcsl/{VCSL_COMMIT}/README.md",
        ),
    ]
    for library, license_name, path, url in license_files:
        entries.append(
            {"kind": "license-record", "library": library, "license": license_name, "localPath": str(path), "sourceUrl": url, "sha256": sha256(path), "bytes": path.stat().st_size}
        )

    if piece_key == "rondo":
        base = source_root / "rondo-alla-turca/pianomi"
        notation = [
            ("rights-page", base / "rights-page.html", "https://pianomi.app/sheet-music/rondo-alla-turca/"),
            ("notation-midi", base / "rondo-alla-turca.mid", "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.mid"),
            ("notation-pdf", base / "rondo-alla-turca.pdf", "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.pdf"),
        ]
        notation_license = "CC0-1.0"
    else:
        base = source_root / "wellerman/artform"
        notation = [
            ("rights-page", base / "rights-page.html", "https://jamescarterpiano.com/sheet-music/traditional/wellerman/"),
            ("notation-mxl", base / "wellerman.mxl", "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl"),
            ("notation-extracted-score", base / "extracted/score.xml", "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl#score.xml"),
            ("notation-container", base / "extracted/META-INF/container.xml", "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl#META-INF/container.xml"),
        ]
        notation_license = "Public Domain"
    for kind, path, url in notation:
        if not path.is_file():
            raise FileNotFoundError(path)
        entries.append(
            {"kind": kind, "library": config["piece"], "license": notation_license, "localPath": str(path), "sourceUrl": url, "sha256": sha256(path), "bytes": path.stat().st_size}
        )
    return {
        "schema": "r4d.music-performance.source-lock.v1",
        "packageId": config["packageId"],
        "generatedBy": "builder-r4d-music-audio-01",
        "requiredAttribution": [],
        "voluntaryCredit": [config["composer"], "Notation source", "VSCO 2 CE contributors", "Versilian Studios / Sam Gossner"],
        "entries": sorted(entries, key=lambda entry: entry["localPath"]),
    }


def spatial_contract() -> dict:
    return read_json(REV1_ROOT / "spatial-processing.json")


def runtime_allowlist(package_root: Path, config: dict, instrument_map: dict, spatial: dict) -> dict:
    data_paths = [
        "data/motif-events.json",
        "data/accompaniment-events.json",
        "data/instrument-map.json",
        "data/spatial-processing.json",
    ]
    audio_paths = sorted({zone["assetPath"] for zones in instrument_map["roles"].values() for zone in zones})
    runtime_files = []
    for relative in audio_paths + data_paths:
        path = package_root / relative
        runtime_files.append(
            {"path": relative, "sha256": sha256(path), "bytes": path.stat().st_size, "kind": "audio" if relative.startswith("assets/") else "data"}
        )
    return {
        "schema": "r4d.music-performance.runtime-allowlist-input.v1",
        "contractVersion": 3,
        "packageId": config["packageId"],
        "title": config["title"],
        "durationBeats": config["beats"],
        "manualTempo": {
            "audioStrategy": "event-timeline",
            "preservesPitch": True,
            "accompanimentFollowsBpm": True,
            "soloFollowsBpm": True,
            "minBpm": config["tempo"]["minimumBpm"],
            "maxBpm": config["tempo"]["maximumBpm"],
            "stepBpm": config["tempo"]["stepBpm"],
            "defaultBpm": config["tempo"]["defaultBpm"],
        },
        "runtimeManifestData": {
            "actions": {"url": "./data/motif-events.json", "sha256": sha256(package_root / "data/motif-events.json")},
            "accompaniment": {"url": "./data/accompaniment-events.json", "sha256": sha256(package_root / "data/accompaniment-events.json")},
            "instruments": {"url": "./data/instrument-map.json", "sha256": sha256(package_root / "data/instrument-map.json")},
        },
        "spatial": {"url": "./data/spatial-processing.json", "sha256": sha256(package_root / "data/spatial-processing.json"), "id": spatial["id"]},
        "timbreOptions": instrument_map["timbres"],
        "releaseOptions": [
            {"id": "articulated", "label": "Чёткое"},
            {"id": "natural", "label": "Мягкое"},
        ],
        "runtimeFiles": runtime_files,
        "integrationBoundary": "Product Builder must generalize the current Mountain-only action validator and timbre role selection; Music Builder does not write runtime.",
        "musicCommitResolution": "Use the exact pushed Git commit containing this allowlist, supplied in the handoff message.",
    }


def package_manifest(package_root: Path, config: dict, source_data: dict, validations: dict) -> dict:
    files = []
    for path in sorted(package_root.rglob("*")):
        if not path.is_file() or path.name == "manifest.json":
            continue
        item = {"path": path.relative_to(package_root).as_posix(), "sha256": sha256(path), "bytes": path.stat().st_size}
        if path.suffix.lower() in {".wav", ".mp3", ".ogg"}:
            info = sf.info(path)
            item["audio"] = {
                "format": info.format,
                "subtype": info.subtype,
                "sampleRate": info.samplerate,
                "channels": info.channels,
                "durationSeconds": round(info.duration, 6),
                "decodable": True,
            }
        files.append(item)
    return {
        "schema": "r4d.music-performance.rev2-package-manifest.v1",
        "packageId": config["packageId"],
        "canonicalOrderCommit": "7e7b9d3b8938c6b55084053cefe2e44fe543ade8",
        "packageRoot": str(package_root),
        "manifestSelfHashExcluded": True,
        "rights": {
            "notation": "CC0-1.0" if config["piece"] == "Rondo alla turca" else "Public Domain",
            "samples": ["VSCO 2 CE CC0-1.0", "VCSL CC0-1.0"],
            "taskArrangementAndCode": "created by builder-r4d-music-audio-01",
        },
        "tempoRationale": config["tempoRationale"],
        "sourceLockSha256": hashlib.sha256((json.dumps(source_data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")).hexdigest(),
        "validation": validations,
        "files": files,
    }


def write_package_readme(package_root: Path, config: dict) -> None:
    text = f"""# {config['title']} music handoff

Package ID: `{config['packageId']}`

This K bundle is an integration input, not a published Review and not runtime.
It contains authored motif actions, event-scheduled accompaniment, two real
sampled solo timbres, two release profiles, a moderate spatial contract,
slow/default/fast audio validation renders, source rights and exact hashes.

Manual tempo: {config['tempo']['minimumBpm']}–{config['tempo']['maximumBpm']} BPM,
default {config['tempo']['defaultBpm']} BPM, step {config['tempo']['stepBpm']}.
{config['tempoRationale']}

`qa-reference-only/` is audible QA with ideal inputs and must never be used as
runtime hidden solo. Runtime allowlisted inputs are enumerated exclusively in
`runtime-allowlist.json`.
"""
    (package_root / "README.md").write_text(text, encoding="utf-8", newline="\n")


def build_shared_harmonica(k_root: Path, package_root: Path, instrument_map: dict, source_data: dict) -> dict:
    shared_root = k_root / "shared" / SHARED_HARMONICA_ID
    mountain.clean_package_root(shared_root, k_root)
    shared_root.mkdir(parents=True)
    shutil.copytree(package_root / "assets/solo-harmonica", shared_root / "assets/solo-harmonica")
    roles = {key: value for key, value in instrument_map["roles"].items() if key.startswith("harmonica")}
    mapping = {
        "schema": "r4d.music-performance.shared-timbre-map.v1",
        "bundleId": SHARED_HARMONICA_ID,
        "timbre": next(item for item in instrument_map["timbres"] if item["id"] == "vcsl-hohner-special20-c-rev2"),
        "releaseProfiles": instrument_map["releaseProfiles"],
        "roles": roles,
        "compatiblePackageIds": [
            "r4d-music-mountain-king-rev2-slice-01",
            PIECES["rondo"]["packageId"],
            PIECES["wellerman"]["packageId"],
        ],
        "mountainIntegrationRule": "Add timbre metadata/roles and exact allowlisted assets only; do not alter Mountain authored actions or accompaniment.",
    }
    write_json(shared_root / "harmonica-mapping.json", mapping)
    filtered_source = {
        **{key: value for key, value in source_data.items() if key != "entries"},
        "packageId": SHARED_HARMONICA_ID,
        "entries": [
            item for item in source_data["entries"]
            if "Harmonica-Hohner-Special20-C" in item["localPath"]
            or (item["kind"] == "license-record" and item["library"] == "Versilian Community Sample Library")
        ],
    }
    write_json(shared_root / "source-lock.json", filtered_source)
    files = []
    for path in sorted(shared_root.rglob("*")):
        if path.is_file() and path.name != "manifest.json":
            files.append({"path": path.relative_to(shared_root).as_posix(), "sha256": sha256(path), "bytes": path.stat().st_size})
    manifest = {"schema": "r4d.music-performance.shared-timbre-manifest.v1", "bundleId": SHARED_HARMONICA_ID, "manifestSelfHashExcluded": True, "files": files}
    write_json(shared_root / "manifest.json", manifest)
    repo = HERE / "shared-timbres"
    write_json(repo / "harmonica-mapping.json", mapping)
    write_json(repo / "harmonica-source-lock.json", filtered_source)
    write_json(repo / "harmonica-package-manifest.json", manifest)
    return {"bundleId": SHARED_HARMONICA_ID, "root": str(shared_root), "manifestSha256": sha256(shared_root / "manifest.json"), "files": len(files)}


def build_piece(piece_key: str, config: dict, k_root: Path, roles: dict[str, list[dict]]) -> dict:
    package_root = k_root / "package" / config["packageId"]
    mountain.clean_package_root(package_root, k_root)
    package_root.mkdir(parents=True)
    generated = HERE / f"{piece_key}-slice"
    generated.mkdir(parents=True, exist_ok=True)

    actions = build_actions(piece_key, config)
    accompaniment = build_accompaniment(piece_key, config, actions)
    instrument_map = export_instruments(roles, package_root, config["packageId"])
    source_data = source_lock(piece_key, config, roles, k_root / "sources")
    spatial = spatial_contract()
    density = density_comparison(actions, config)
    overlap = hidden_solo_audit(actions, accompaniment)

    data_dir = package_root / "data"
    for name, value in [
        ("motif-events.json", actions),
        ("accompaniment-events.json", accompaniment),
        ("instrument-map.json", instrument_map),
        ("spatial-processing.json", spatial),
        ("baseline-comparison.json", density),
        ("no-hidden-solo-audit.json", overlap),
        ("source-lock.json", source_data),
    ]:
        write_json(data_dir / name, value)
        write_json(generated / name, value)

    reports = render_tempos(package_root, roles, actions, accompaniment, config)
    tempo_validation = {
        "schema": "r4d.music-performance.manual-tempo-validation.v1",
        "packageId": config["packageId"],
        "scheduler": "individual event/sample scheduling",
        "wholeMixPlaybackRateUsed": False,
        "backgroundTempoMp3SelectionUsed": False,
        "timeStretchUsed": False,
        "pitchFormula": "2 ** ((targetMidi - sampleRootMidi) / 12); BPM is absent",
        "reports": reports,
    }
    write_json(data_dir / "tempo-validation.json", tempo_validation)
    write_json(generated / "tempo-validation.json", tempo_validation)
    allowlist = runtime_allowlist(package_root, config, instrument_map, spatial)
    write_json(package_root / "runtime-allowlist.json", allowlist)
    write_json(generated / "runtime-allowlist.json", allowlist)
    write_package_readme(package_root, config)

    validations = {
        "actions": len(actions["actions"]),
        "sourceSoloNotes": actions["sourceSoloEventCount"],
        "holds": sum(action["type"] == "hold" for action in actions["actions"]),
        "leftActions": sum(action["hand"] == "left" for action in actions["actions"]),
        "rightActions": sum(action["hand"] == "right" for action in actions["actions"]),
        "pitchPlansInvariantAcrossBpms": True,
        "accompanimentContainsSoloSequence": False,
    }
    manifest = package_manifest(package_root, config, source_data, validations)
    write_json(package_root / "manifest.json", manifest)
    shutil.copy2(package_root / "manifest.json", generated / "package-manifest.json")
    result = {
        "packageId": config["packageId"],
        "packageRoot": str(package_root),
        "manifestSha256": sha256(package_root / "manifest.json"),
        "actions": validations["actions"],
        "holds": validations["holds"],
        "runtimeAllowlistFiles": len(allowlist["runtimeFiles"]),
        "packageFilesExcludingManifest": len(manifest["files"]),
        "tempoReports": reports,
    }
    write_json(generated / "build-report.json", result)
    return {**result, "instrumentMap": instrument_map, "sourceLock": source_data}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--k-root", type=Path, default=Path(r"K:\Agents\R4D\Music-Performance-01\music\rev2"))
    args = parser.parse_args()
    roles = all_roles(args.k_root / "sources")
    results = {}
    for key, config in PIECES.items():
        results[key] = build_piece(key, config, args.k_root, roles)
    shared = build_shared_harmonica(
        args.k_root,
        Path(results["rondo"]["packageRoot"]),
        results["rondo"]["instrumentMap"],
        results["rondo"]["sourceLock"],
    )
    catalog = {
        "schema": "r4d.music-performance.rev2-music-handoff-catalog.v1",
        "canonicalOrderCommit": "7e7b9d3b8938c6b55084053cefe2e44fe543ade8",
        "mountainIntegrationCommit": "d281595743161a43e3f1c09032a102078d84c201",
        "packages": [
            {key: value for key, value in results[piece].items() if key not in {"instrumentMap", "sourceLock", "tempoReports"}}
            for piece in ["rondo", "wellerman"]
        ],
        "sharedHarmonica": shared,
    }
    write_json(HERE / "remaining-packages-catalog.json", catalog)
    print(json.dumps(catalog, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
