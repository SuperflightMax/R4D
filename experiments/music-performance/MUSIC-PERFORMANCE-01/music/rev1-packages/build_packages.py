#!/usr/bin/env python3
"""Build the complete three-piece MUSIC-PERFORMANCE-01 rev1 handoff.

The runtime accompaniment never contains the solo line.  Full-reference files
are QA-only.  Rendering uses conservative static gain and no limiter,
compressor, waveshaper, oscillator, or synthesized placeholder.
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote

import numpy as np
import soundfile as sf

from common import (
    SAMPLE_RATE,
    add_sample,
    dbfs,
    decode_audio,
    midi_to_note,
    nearest_zone,
    note_to_midi,
    parse_midi,
    read_json,
    resample_linear,
    sha256,
    static_headroom_gain,
    write_json,
)


BUILDER_ID = "builder-r4d-music-audio-01"
VCSL_COMMIT = "62296c0b7916f273b623513c74b140aa7b9696ee"
VCSL_RAW = f"https://raw.githubusercontent.com/smpldsnds/sgossner-vcsl/{VCSL_COMMIT}/"

MOUNTAIN_ID = "r4d-music-mountain-king-rev1"
RONDO_ID = "r4d-music-rondo-alla-turca-rev1"
WELLERMAN_ID = "r4d-music-wellerman-rev1"
PACKAGE_IDS = [MOUNTAIN_ID, RONDO_ID, WELLERMAN_ID]

RECORDER_ROOTS = ["A#3", "C4", "D4", "E4", "F#4", "G#4", "A#4", "C5", "D5"]
HARMONICA_ROOTS = ["C4", "E4", "G4", "C5", "E5", "G5", "C6"]
PIANO_ROOTS = ["G1", "C2", "F2", "A2", "C3", "E3", "G3", "B3"]


def source_path(root: Path, relative: str) -> Path:
    path = root / Path(relative)
    if not path.is_file():
        raise FileNotFoundError(path)
    return path


def recorder_zones(vcsl_root: Path, articulation: str) -> dict[int, Path]:
    folder, token = ("Staccato", "Stac") if articulation == "short" else ("Sustain", "Sus")
    return {
        note_to_midi(note): source_path(
            vcsl_root,
            "Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/"
            f"{folder}/AltRecorder_{token}_{note}_rr1_Main.ogg",
        )
        for note in RECORDER_ROOTS
    }


def harmonica_zones(vcsl_root: Path, role: str) -> dict[int, Path]:
    role_parts = {
        "short": ("Sustains/Normal", "Normal", ""),
        "hold": ("Sustains/Vib", "Vib", ""),
        "release-tight": ("Releases/Normal", "Normal", "_rel"),
        "release-natural": ("Releases/Soft", "Soft", "_rel"),
    }
    folder, token, release_token = role_parts[role]
    return {
        note_to_midi(note): source_path(
            vcsl_root,
            "Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/"
            f"{folder}/Hohner-Special20_{token}{release_token}_{note}.ogg",
        )
        for note in HARMONICA_ROOTS
    }


def piano_zones(vcsl_root: Path) -> dict[int, Path]:
    return {
        note_to_midi(note): source_path(
            vcsl_root,
            "Chordophones/Zithers/Grand Piano, Kawai - Legacy/Sustains/"
            f"GrandPno_Main_Sus_{note}_v2_rr1.ogg",
        )
        for note in PIANO_ROOTS
    }


def timing_by_tempo(attack_beat: float, duration_beats: float, tempos: list[int]) -> dict:
    return {
        str(tempo): {
            "expectedAttackSeconds": round(attack_beat * 60.0 / tempo, 6),
            "expectedDurationSeconds": round(duration_beats * 60.0 / tempo, 6),
        }
        for tempo in tempos
    }


def finalize_solo_events(
    *,
    piece: str,
    composer: str,
    package_id: str,
    source: dict,
    raw_events: list[dict],
    tempos: list[int],
    musical_beats: float,
    transposition: int,
    arrangement_note: str,
) -> dict:
    events = []
    for index, raw in enumerate(sorted(raw_events, key=lambda item: (item["attackBeat"], item["midi"]))):
        performance_midi = raw["midi"] + transposition
        duration = round(raw["durationBeats"], 6)
        articulation = "hold" if duration >= 0.75 else "short"
        event = {
            "id": f"solo-{index + 1:03d}",
            "sourceMeasure": raw.get("sourceMeasure"),
            "sourceMidi": raw["midi"],
            "sourceNote": midi_to_note(raw["midi"]),
            "performanceMidi": performance_midi,
            "performanceNote": midi_to_note(performance_midi),
            "expectedAttackBeat": round(raw["attackBeat"], 6),
            "durationBeats": duration,
            "articulation": articulation,
            "velocity": round(raw.get("velocity", 0.72), 4),
            "timingByTempoBpm": timing_by_tempo(raw["attackBeat"], duration, tempos),
        }
        if raw.get("sourceChordMidi"):
            event["sourceChordMidi"] = raw["sourceChordMidi"]
            event["melodySelection"] = "highest source note retained for the monophonic playable line"
        events.append(event)
    return {
        "schema": "r4d.music-performance.solo-events.v2",
        "packageId": package_id,
        "piece": piece,
        "composer": composer,
        "source": source,
        "arrangement": {
            "author": BUILDER_ID,
            "description": arrangement_note,
            "transpositionSemitones": transposition,
            "automaticPlaybackAllowedInRuntime": False,
        },
        "timeSignature": source["timeSignature"],
        "musicalBeats": musical_beats,
        "tempoVariantsBpm": tempos,
        "events": events,
    }


def build_mountain(repo_root: Path) -> tuple[dict, dict, dict]:
    legacy = repo_root / "experiments/music-performance/MUSIC-PERFORMANCE-01/music/mountain-king-v1"
    old_solo = read_json(legacy / "solo-events.json")
    old_accompaniment = read_json(legacy / "accompaniment-events.json")
    tempos = [104, 120]
    raw_events = [
        {
            "sourceMeasure": event["sourceMeasure"],
            "midi": event["midi"],
            "attackBeat": event["expectedAttackBeat"],
            "durationBeats": event["durationBeats"],
            "velocity": event["velocity"],
        }
        for event in old_solo["events"]
    ]
    source = {
        "kind": "public-domain LilyPond edition",
        "url": "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
        "license": "Public Domain",
        "reference": "Mutopia-2013/12/07-1888; The University Society, 1918",
        "timeSignature": [4, 4],
    }
    solo = finalize_solo_events(
        piece="In the Hall of the Mountain King",
        composer="Edvard Grieg",
        package_id=MOUNTAIN_ID,
        source=source,
        raw_events=raw_events,
        tempos=tempos,
        musical_beats=48.0,
        transposition=0,
        arrangement_note="Existing verified 12-bar playable line retained in the recorder register.",
    )
    accompaniment = {
        "schema": "r4d.music-performance.accompaniment-events.v2",
        "packageId": MOUNTAIN_ID,
        "piece": solo["piece"],
        "tempoVariantsBpm": tempos,
        "timeSignature": [4, 4],
        "musicalBeats": 48.0,
        "arrangement": {
            "author": BUILDER_ID,
            "basis": old_accompaniment["arrangement"]["basis"],
            "containsSoloMelody": False,
            "tracks": ["pianoBass", "pianoInner", "timpani"],
        },
        "tracks": old_accompaniment["tracks"],
    }
    config = {
        "trackGains": {"pianoBass": 1.05, "pianoInner": 0.66, "timpani": 0.58},
        "trackPans": {"pianoBass": -0.18, "pianoInner": 0.24, "timpani": 0.0},
    }
    return solo, accompaniment, config


def build_rondo(rondo_midi: Path) -> tuple[dict, dict, dict]:
    parsed = parse_midi(rondo_midi)
    if parsed["format"] != 1 or len(parsed["tracks"]) < 2:
        raise ValueError("Expected Pianomi Rondo format-1 MIDI with right/left-hand tracks")
    division = parsed["division"]
    window_end_tick = 25_440  # upbeat plus bars 1-26; bar 27 starts the A-major section
    grouped: dict[int, list[dict]] = {}
    for note in parsed["tracks"][0]["notes"]:
        if note["startTick"] < window_end_tick:
            grouped.setdefault(note["startTick"], []).append(note)
    raw_solo: list[dict] = []
    for start_tick, group in sorted(grouped.items()):
        melody = max(group, key=lambda item: item["midi"])
        end_tick = min(melody["endTick"], window_end_tick)
        attack_beat = start_tick / division
        raw_solo.append(
            {
                "sourceMeasure": 0 if attack_beat < 1 else int((attack_beat - 1) // 2) + 1,
                "midi": melody["midi"],
                "attackBeat": attack_beat,
                "durationBeats": max(1 / 16, (end_tick - start_tick) / division),
                "velocity": melody["velocity"] / 127.0,
                "sourceChordMidi": [item["midi"] for item in group] if len(group) > 1 else None,
            }
        )
    source = {
        "kind": "CC0 Standard MIDI and PDF transcription",
        "url": "https://pianomi.app/sheet-music/rondo-alla-turca/",
        "midiUrl": "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.mid",
        "pdfUrl": "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.pdf",
        "license": "CC0-1.0",
        "reference": "Transcription by Traume; checked and corrected by Pianomi",
        "timeSignature": [2, 4],
        "sourceWindowTicks": [0, window_end_tick],
        "midiTicksPerQuarter": division,
    }
    tempos = [120, 132]
    musical_beats = window_end_tick / division
    solo = finalize_solo_events(
        piece="Rondo alla turca",
        composer="Wolfgang Amadeus Mozart",
        package_id=RONDO_ID,
        source=source,
        raw_events=raw_solo,
        tempos=tempos,
        musical_beats=musical_beats,
        transposition=-12,
        arrangement_note=(
            "Recognizable complete opening A-minor span through bar 26; melody moved down one octave "
            "for the sampled solo instruments. Source chords, if any, are reduced to their top melody note."
        ),
    )
    left_events = []
    for note in parsed["tracks"][1]["notes"]:
        if note["startTick"] >= window_end_tick:
            continue
        end_tick = min(note["endTick"], window_end_tick)
        left_events.append(
            {
                "note": midi_to_note(note["midi"]),
                "midi": note["midi"],
                "attackBeat": round(note["startTick"] / division, 6),
                "durationBeats": round(max(1 / 16, (end_tick - note["startTick"]) / division), 6),
                "velocity": round(note["velocity"] / 127.0, 4),
            }
        )
    accompaniment = {
        "schema": "r4d.music-performance.accompaniment-events.v2",
        "packageId": RONDO_ID,
        "piece": solo["piece"],
        "tempoVariantsBpm": tempos,
        "timeSignature": [2, 4],
        "musicalBeats": musical_beats,
        "arrangement": {
            "author": "Traume / Pianomi; isolated by builder-r4d-music-audio-01",
            "basis": "CC0 left-hand MIDI track from the exact notation source.",
            "containsSoloMelody": False,
            "tracks": ["pianoLeftHand"],
        },
        "tracks": {"pianoLeftHand": left_events},
    }
    config = {
        "trackGains": {"pianoLeftHand": 1.2},
        "trackPans": {"pianoLeftHand": -0.12},
    }
    return solo, accompaniment, config


def xml_pitch_to_midi(note: ET.Element) -> int:
    pitch = note.find("pitch")
    if pitch is None:
        raise ValueError("Expected pitched MusicXML note")
    step = pitch.findtext("step")
    alter = int(pitch.findtext("alter", "0"))
    octave = int(pitch.findtext("octave"))
    offsets = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    return (octave + 1) * 12 + offsets[step] + alter


def parse_wellerman_musicxml(score_xml: Path) -> tuple[list[dict], list[dict], float]:
    root = ET.parse(score_xml).getroot()
    part = root.find("part")
    if part is None:
        raise ValueError("MusicXML has no part")
    divisions = 1
    absolute_beat = 0.0
    solo: list[dict] = []
    harmony: list[dict] = []
    measures = list(part.findall("measure"))
    for measure in measures:
        number = int(measure.attrib["number"])
        if number > 12:
            break
        divisions_text = measure.findtext("attributes/divisions")
        if divisions_text:
            divisions = int(divisions_text)
        upper_cursor = 0.0
        upper_last_start = 0.0
        after_backup = False
        lower_cursor = 0.0
        lower_last_start = 0.0
        lower_max = 0.0
        for child in measure:
            if child.tag == "backup":
                after_backup = True
                lower_cursor = 0.0
                continue
            if child.tag != "note":
                continue
            duration = int(child.findtext("duration", "0")) / divisions
            is_chord = child.find("chord") is not None
            staff = child.findtext("staff", "1")
            is_rest = child.find("rest") is not None
            if not after_backup and staff == "1":
                start = upper_last_start if is_chord else upper_cursor
                if not is_chord:
                    upper_last_start = start
                    upper_cursor += duration
                if not is_rest:
                    solo.append(
                        {
                            "sourceMeasure": number,
                            "midi": xml_pitch_to_midi(child),
                            "attackBeat": absolute_beat + start,
                            "durationBeats": duration,
                            "velocity": 0.72,
                        }
                    )
            elif after_backup and staff == "2":
                start = lower_last_start if is_chord else lower_cursor
                if not is_chord:
                    lower_last_start = start
                    lower_cursor += duration
                lower_max = max(lower_max, start + duration)
                if not is_rest:
                    harmony.append(
                        {
                            "note": midi_to_note(xml_pitch_to_midi(child)),
                            "midi": xml_pitch_to_midi(child),
                            "attackBeat": round(absolute_beat + start, 6),
                            "durationBeats": round(duration, 6),
                            "velocity": 0.46,
                        }
                    )
        # The source encodes the one-beat pickup over a hidden four-beat lower-staff
        # rest.  Runtime timing follows the sounding upper pickup, not print spacing.
        measure_beats = upper_cursor if number == 0 else max(upper_cursor, lower_max)
        if measure_beats <= 0:
            raise ValueError(f"Empty Wellerman measure {number}")
        absolute_beat += measure_beats
    if not math.isclose(absolute_beat, 49.0):
        raise ValueError(f"Expected 49 beats through measure 12, got {absolute_beat}")
    return solo, harmony, absolute_beat


def build_wellerman(score_xml: Path) -> tuple[dict, dict, dict]:
    raw_solo, harmony, musical_beats = parse_wellerman_musicxml(score_xml)
    source = {
        "kind": "public-domain MusicXML piano setting",
        "url": "https://jamescarterpiano.com/sheet-music/traditional/wellerman/",
        "musicXmlUrl": "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl",
        "license": "Public Domain",
        "reference": "Artform: Words and tune traditional; piano setting marked public domain",
        "timeSignature": [4, 4],
        "sourceMeasures": [0, 12],
        "lyricsUsed": False,
    }
    tempos = [100, 112]
    solo = finalize_solo_events(
        piece="Wellerman",
        composer="Traditional",
        package_id=WELLERMAN_ID,
        source=source,
        raw_events=raw_solo,
        tempos=tempos,
        musical_beats=musical_beats,
        transposition=-12,
        arrangement_note=(
            "Instrumental pickup, verse, and first refrain phrase through source measure 12; "
            "melody moved down one octave. Lyrics are not exported to runtime data or audio."
        ),
    )
    accompaniment = {
        "schema": "r4d.music-performance.accompaniment-events.v2",
        "packageId": WELLERMAN_ID,
        "piece": solo["piece"],
        "tempoVariantsBpm": tempos,
        "timeSignature": [4, 4],
        "musicalBeats": musical_beats,
        "arrangement": {
            "author": "Artform public-domain setting; isolated by builder-r4d-music-audio-01",
            "basis": "Public-domain lower-staff harmony only; no melody, vocal, or text.",
            "containsSoloMelody": False,
            "tracks": ["pianoHarmony"],
        },
        "tracks": {"pianoHarmony": harmony},
    }
    config = {
        "trackGains": {"pianoHarmony": 0.9},
        "trackPans": {"pianoHarmony": -0.1},
    }
    return solo, accompaniment, config


def spatial_handoff() -> dict:
    return {
        "schema": "r4d.music-performance.spatial-processing.v1",
        "id": "moderate-early-reflections-native-webaudio-v1",
        "resourceType": "technical-handoff-no-external-ir",
        "author": BUILDER_ID,
        "rights": "Original configuration; no third-party audio resource required",
        "engine": "native Web Audio nodes only; no oscillator and no generated sound source",
        "routing": {
            "dry": {"gain": 0.9},
            "earlyReflectionA": {
                "nodes": ["BiquadFilterNode(lowpass, 5800 Hz, Q 0.45)", "DelayNode(0.023 s)", "StereoPannerNode(-0.35)"],
                "gain": 0.1,
            },
            "earlyReflectionB": {
                "nodes": ["BiquadFilterNode(lowpass, 4600 Hz, Q 0.5)", "DelayNode(0.041 s)", "StereoPannerNode(+0.30)"],
                "gain": 0.07,
            },
            "wetBus": {"gain": 0.92},
        },
        "toggle": {
            "off": {"dry": 1.0, "wet": 0.0},
            "on": {"dry": 0.9, "wet": 1.0},
            "transition": "equal-power or linear 80 ms gain ramps; never disconnect a live source abruptly",
        },
        "safety": {
            "maxWetContribution": 0.17,
            "recommendedInputPeakDbfs": -5.0,
            "verifyOutputPeakBelowDbfs": -1.0,
            "note": "This is a restrained early-reflection effect, not a reverb substitute. Disable on CPU pressure.",
        },
    }


def convert_zone_set(
    *,
    package_root: Path,
    vcsl_root: Path,
    timbre_id: str,
    role: str,
    zones: dict[int, Path],
    used_sources: set[Path],
) -> list[dict]:
    output_dir = package_root / "solo" / timbre_id / role
    output_dir.mkdir(parents=True, exist_ok=True)
    result = []
    for root_midi, source in sorted(zones.items()):
        used_sources.add(source)
        audio, source_rate = decode_audio(source, target_peak=0.68)
        audio = resample_linear(audio, source_rate)
        output = output_dir / f"{source.stem}.mp3"
        sf.write(output, audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
        relative = source.relative_to(vcsl_root).as_posix()
        result.append(
            {
                "rootMidi": root_midi,
                "rootNote": midi_to_note(root_midi),
                "pathFromPackageRoot": output.relative_to(package_root).as_posix(),
                "sourceLocalPath": str(source),
                "sourceUrl": VCSL_RAW + quote(relative, safe="/"),
                "sourceLicense": "CC0-1.0",
                "outputPeakTarget": 0.68,
            }
        )
    return result


def build_instruments(package_root: Path, vcsl_root: Path) -> tuple[dict, dict, set[Path]]:
    used_sources: set[Path] = set()
    recorder_maps = {
        "short": recorder_zones(vcsl_root, "short"),
        "hold": recorder_zones(vcsl_root, "hold"),
    }
    harmonica_maps = {
        role: harmonica_zones(vcsl_root, role)
        for role in ("short", "hold", "release-tight", "release-natural")
    }
    recorder = {
        "id": "vcsl-baroque-alto-recorder-rev1",
        "name": "VCSL Baroque Alto Recorder",
        "sampleSource": {"project": "VCSL", "license": "CC0-1.0", "commit": VCSL_COMMIT},
        "engine": "AudioBufferSourceNode playbackRate through GainNode; no oscillator",
        "recommendedSoloGain": 0.36,
        "zones": {},
        "releaseProfiles": {
            "articulated": {"gainRampSeconds": 0.12, "releaseSampleRole": None},
            "natural": {"gainRampSeconds": 0.42, "releaseSampleRole": None},
        },
    }
    harmonica = {
        "id": "vcsl-hohner-special20-c-rev1",
        "name": "VCSL Hohner Special 20 C Harmonica",
        "sampleSource": {"project": "VCSL", "license": "CC0-1.0", "commit": VCSL_COMMIT},
        "engine": "AudioBufferSourceNode playbackRate through GainNode; no oscillator",
        "recommendedSoloGain": 0.3,
        "zones": {},
        "releaseProfiles": {
            "articulated": {"gainRampSeconds": 0.18, "releaseSampleRole": "release-tight", "releaseSampleGain": 0.18},
            "natural": {"gainRampSeconds": 0.55, "releaseSampleRole": "release-natural", "releaseSampleGain": 0.24},
        },
    }
    for role, zones in recorder_maps.items():
        recorder["zones"][role] = convert_zone_set(
            package_root=package_root,
            vcsl_root=vcsl_root,
            timbre_id="recorder",
            role=role,
            zones=zones,
            used_sources=used_sources,
        )
    for role, zones in harmonica_maps.items():
        harmonica["zones"][role] = convert_zone_set(
            package_root=package_root,
            vcsl_root=vcsl_root,
            timbre_id="harmonica",
            role=role,
            zones=zones,
            used_sources=used_sources,
        )
    instruments = {
        "schema": "r4d.music-performance.sample-instruments.v2",
        "sourceLicense": "CC0-1.0",
        "sourceCommit": VCSL_COMMIT,
        "timbres": [recorder, harmonica],
        "releaseProfileIds": ["articulated", "natural"],
    }
    decoded_maps = {
        "recorder-short": recorder_maps["short"],
        "recorder-hold": recorder_maps["hold"],
        "harmonica-short": harmonica_maps["short"],
        "harmonica-hold": harmonica_maps["hold"],
    }
    return instruments, decoded_maps, used_sources


def render_piece(
    *,
    package_root: Path,
    solo: dict,
    accompaniment: dict,
    render_config: dict,
    vcsl_root: Path,
    decoded_solo_maps: dict,
    used_sources: set[Path],
) -> dict:
    piano = piano_zones(vcsl_root)
    timpani = source_path(
        vcsl_root,
        "Membranophones/Struck Membranophones/Timpani 2/Hit/Timpani1C_hit_v3_rr1_main.ogg",
    )
    used_sources.update(piano.values())
    used_sources.add(timpani)
    source_cache: dict[Path, tuple[np.ndarray, int]] = {}
    for path in set(piano.values()) | {timpani} | set(decoded_solo_maps["recorder-short"].values()) | set(decoded_solo_maps["recorder-hold"].values()):
        source_cache[path] = decode_audio(path, target_peak=0.68)

    reports = []
    accompaniment_dir = package_root / "accompaniment"
    qa_dir = package_root / "qa-reference-only"
    accompaniment_dir.mkdir(parents=True, exist_ok=True)
    qa_dir.mkdir(parents=True, exist_ok=True)
    for tempo in solo["tempoVariantsBpm"]:
        beat_seconds = 60.0 / tempo
        musical_seconds = solo["musicalBeats"] * beat_seconds
        render_seconds = musical_seconds + 1.5
        frames = int(round(render_seconds * SAMPLE_RATE))
        raw_accompaniment = np.zeros((frames, 2), dtype=np.float32)
        for track, events in accompaniment["tracks"].items():
            track_gain = render_config["trackGains"][track]
            pan = render_config["trackPans"][track]
            for event in events:
                if "timpani" in track.lower():
                    root_midi, path = note_to_midi("C2"), timpani
                    release = 1.0
                else:
                    root_midi, path = nearest_zone(event["midi"], piano)
                    release = 0.5
                add_sample(
                    raw_accompaniment,
                    source_cache[path],
                    root_midi,
                    event["midi"],
                    event["attackBeat"] * beat_seconds,
                    event["durationBeats"] * beat_seconds,
                    event["velocity"] * track_gain,
                    pan,
                    release,
                )
        rendered_accompaniment, accompaniment_metrics = static_headroom_gain(raw_accompaniment, 0.74)

        raw_solo = np.zeros((frames, 2), dtype=np.float32)
        for event in solo["events"]:
            role = "short" if event["articulation"] == "short" else "hold"
            zones = decoded_solo_maps[f"recorder-{role}"]
            root_midi, path = nearest_zone(event["performanceMidi"], zones)
            timing = event["timingByTempoBpm"][str(tempo)]
            release = 0.12 if role == "short" else 0.42
            add_sample(
                raw_solo,
                source_cache[path],
                root_midi,
                event["performanceMidi"],
                timing["expectedAttackSeconds"],
                timing["expectedDurationSeconds"],
                event["velocity"] * 0.38,
                0.06,
                release,
            )
        rendered_solo, solo_metrics = static_headroom_gain(raw_solo, 0.54)
        full_reference = rendered_accompaniment * 0.72 + rendered_solo * 0.62
        combined_peak = float(np.max(np.abs(full_reference)))
        if combined_peak >= 0.9:
            raise ValueError(f"Unsafe combined peak {combined_peak:.6f} for {solo['packageId']} {tempo} BPM")

        stem = f"{solo['packageId']}-{tempo}bpm-accompaniment"
        wav = accompaniment_dir / f"{stem}.wav"
        mp3 = accompaniment_dir / f"{stem}.mp3"
        qa = qa_dir / f"{solo['packageId']}-{tempo}bpm-full-reference-not-for-runtime.mp3"
        sf.write(wav, rendered_accompaniment, SAMPLE_RATE, subtype="PCM_24")
        sf.write(mp3, rendered_accompaniment, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
        sf.write(qa, full_reference, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
        reports.append(
            {
                "tempoBpm": tempo,
                "musicalDurationSeconds": round(musical_seconds, 6),
                "renderDurationSeconds": round(render_seconds, 6),
                "accompanimentWav": wav.relative_to(package_root).as_posix(),
                "accompanimentMp3": mp3.relative_to(package_root).as_posix(),
                "qaFullReferenceMp3": qa.relative_to(package_root).as_posix(),
                "accompanimentMetrics": accompaniment_metrics,
                "soloQaMetrics": solo_metrics,
                "combinedQa": {
                    "accompanimentGain": 0.72,
                    "soloGain": 0.62,
                    "peak": round(combined_peak, 8),
                    "peakDbfs": round(dbfs(combined_peak), 3),
                    "limiterOrWaveshaperUsed": False,
                    "runtimeAllowed": False,
                },
            }
        )
    return {
        "schema": "r4d.music-performance.render-report.v1",
        "packageId": solo["packageId"],
        "sampleRate": SAMPLE_RATE,
        "channels": 2,
        "runtimeGainRecommendation": {
            "accompanimentBus": 0.72,
            "recorderSolo": 0.36,
            "harmonicaSolo": 0.3,
            "masterCeilingCheckDbfs": -1.0,
        },
        "policy": "No limiter/compressor/waveshaper. Static gain is measured and recorded per render.",
        "variants": reports,
    }


def build_playback_map(solo: dict, instruments: dict, render_report: dict) -> dict:
    return {
        "schema": "r4d.music-performance.playback-map.v1",
        "packageId": solo["packageId"],
        "tempoVariants": [
            {
                "bpm": report["tempoBpm"],
                "musicalDurationSeconds": report["musicalDurationSeconds"],
                "accompanimentMp3": report["accompanimentMp3"],
                "accompanimentWav": report["accompanimentWav"],
            }
            for report in render_report["variants"]
        ],
        "timbres": [
            {"id": timbre["id"], "name": timbre["name"], "recommendedSoloGain": timbre["recommendedSoloGain"]}
            for timbre in instruments["timbres"]
        ],
        "releaseProfiles": [
            {
                "id": "articulated",
                "character": "clean, prompt note-off with the recorded attack left intact",
            },
            {
                "id": "natural",
                "character": "longer acoustic tail; harmonica uses the recorded Soft release zone",
            },
        ],
        "spatialProcessingId": "moderate-early-reflections-native-webaudio-v1",
        "soloScheduling": "Use solo-events.json only in response to player input; never schedule it automatically.",
        "qaReferencePolicy": "Files under qa-reference-only are prohibited in runtime.",
    }


def manifest_row(path: Path, role: str, license_name: str, source_url: str | None = None) -> dict:
    return {
        "role": role,
        "localPath": str(path),
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
        "sourceUrl": source_url,
        "license": license_name,
    }


def build_manifest(
    *,
    package_id: str,
    repo_package: Path,
    handoff_root: Path,
    external_package: Path,
    source_files: list[tuple[Path, str, str]],
    sample_sources: set[Path],
    vcsl_root: Path,
    solo: dict,
) -> dict:
    files: list[dict] = []
    for path in sorted(repo_package.rglob("*")):
        if path.is_file() and path.name != "manifest.json":
            files.append(manifest_row(path, "repository-handoff", "Own data/documentation derived from PD/CC0 sources"))
    for name in (
        ".gitattributes",
        ".gitignore",
        "common.py",
        "build_packages.py",
        "validate_packages.py",
        "spatial-processing.json",
        "catalog.json",
        "README.md",
    ):
        path = handoff_root / name
        files.append(manifest_row(path, "shared-build-or-handoff", "Own code/data/documentation"))
    for path in sorted(external_package.rglob("*")):
        if not path.is_file():
            continue
        if "qa-reference-only" in path.parts:
            role = "qa-reference-only"
        elif "accompaniment" in path.parts:
            role = "runtime-accompaniment-audio"
        else:
            role = "runtime-solo-sample"
        files.append(manifest_row(path, role, "Own render/conversion from PD notation and CC0 samples"))
    for path, source_url, license_name in source_files:
        files.append(manifest_row(path, "notation-or-rights-source", license_name, source_url))
    vcsl_readme = vcsl_root / "README.md"
    files.append(manifest_row(vcsl_readme, "sample-rights-evidence", "CC0-1.0", VCSL_RAW + "README.md"))
    for path in sorted(sample_sources):
        relative = path.relative_to(vcsl_root).as_posix()
        files.append(manifest_row(path, "sample-source", "CC0-1.0", VCSL_RAW + quote(relative, safe="/")))
    return {
        "schema": "r4d.music-performance.music-manifest.v2",
        "packageId": package_id,
        "generatedBy": BUILDER_ID,
        "tempoVariantsBpm": solo["tempoVariantsBpm"],
        "rights": {
            "notation": solo["source"]["license"],
            "arrangement": "Public-domain/CC0 basis or Builder-owned arrangement; see RIGHTS.md",
            "samples": "VCSL CC0-1.0, pinned web mirror commit",
            "requiredAttribution": [],
            "voluntaryCredit": ["Original composer/traditional source", "Notation source", "Versilian Studios / Sam Gossner"],
        },
        "selfHashExcluded": True,
        "files": files,
    }


def package_sources(source_root: Path, package_id: str) -> list[tuple[Path, str, str]]:
    if package_id == MOUNTAIN_ID:
        return [
            (
                source_root / "mountain-king/mutopia/Dans_l_antre_du_roi_de_la_montagne.ly",
                "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
                "Public Domain",
            )
        ]
    if package_id == RONDO_ID:
        base = source_root / "rondo-alla-turca/pianomi"
        return [
            (base / "rights-page.html", "https://pianomi.app/sheet-music/rondo-alla-turca/", "CC0-1.0"),
            (base / "rondo-alla-turca.mid", "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.mid", "CC0-1.0"),
            (base / "rondo-alla-turca.pdf", "https://pianomi.app/sheet-music/rondo-alla-turca/rondo-alla-turca.pdf", "CC0-1.0"),
        ]
    base = source_root / "wellerman/artform"
    return [
        (base / "rights-page.html", "https://jamescarterpiano.com/sheet-music/traditional/wellerman/", "Public Domain"),
        (base / "wellerman.mxl", "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl", "Public Domain"),
        (base / "extracted/score.xml", "https://jamescarterpiano.com/notation/scores/hymns/wellerman.mxl", "Public Domain"),
    ]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", type=Path, required=True)
    parser.add_argument("--external-music-root", type=Path, required=True)
    args = parser.parse_args()
    repo_root = args.repo_root.resolve()
    external_music_root = args.external_music_root.resolve()
    handoff_root = Path(__file__).resolve().parent
    source_root = external_music_root / "sources"
    vcsl_root = source_root / "instruments/VCSL-opus-62296c0"
    package_root = external_music_root / "package"

    spatial = spatial_handoff()
    write_json(handoff_root / "spatial-processing.json", spatial)
    write_json(
        handoff_root / "catalog.json",
        {
            "schema": "r4d.music-performance.catalog.v1",
            "order": "MUSIC-PERFORMANCE-01 rev1",
            "builder": BUILDER_ID,
            "packageIds": PACKAGE_IDS,
            "spatialProcessingId": spatial["id"],
            "largeFilesRoot": str(package_root),
        },
    )

    pieces = {
        MOUNTAIN_ID: build_mountain(repo_root),
        RONDO_ID: build_rondo(source_root / "rondo-alla-turca/pianomi/rondo-alla-turca.mid"),
        WELLERMAN_ID: build_wellerman(source_root / "wellerman/artform/extracted/score.xml"),
    }
    summaries = []
    for package_id, (solo, accompaniment, render_config) in pieces.items():
        repo_package = handoff_root / package_id
        external_package = package_root / package_id
        if external_package.exists():
            shutil.rmtree(external_package)
        external_package.mkdir(parents=True)
        write_json(repo_package / "solo-events.json", solo)
        write_json(repo_package / "accompaniment-events.json", accompaniment)
        instruments, decoded_maps, used_sources = build_instruments(external_package, vcsl_root)
        write_json(repo_package / "instruments.json", instruments)
        render_report = render_piece(
            package_root=external_package,
            solo=solo,
            accompaniment=accompaniment,
            render_config=render_config,
            vcsl_root=vcsl_root,
            decoded_solo_maps=decoded_maps,
            used_sources=used_sources,
        )
        write_json(repo_package / "render-report.json", render_report)
        write_json(repo_package / "playback-map.json", build_playback_map(solo, instruments, render_report))
        write_json(repo_package / "spatial-processing.json", spatial)
        manifest = build_manifest(
            package_id=package_id,
            repo_package=repo_package,
            handoff_root=handoff_root,
            external_package=external_package,
            source_files=package_sources(source_root, package_id),
            sample_sources=used_sources,
            vcsl_root=vcsl_root,
            solo=solo,
        )
        write_json(repo_package / "manifest.json", manifest)
        summaries.append(
            {
                "packageId": package_id,
                "soloEvents": len(solo["events"]),
                "tempoVariantsBpm": solo["tempoVariantsBpm"],
                "timbres": [item["id"] for item in instruments["timbres"]],
                "releaseProfiles": instruments["releaseProfileIds"],
                "manifestFiles": len(manifest["files"]),
                "externalRoot": str(external_package),
            }
        )
    print(json.dumps(summaries, indent=2))


if __name__ == "__main__":
    main()
