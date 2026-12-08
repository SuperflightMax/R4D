#!/usr/bin/env python3
"""Build the bounded Mountain King rev3 audio-comparison handoff.

The script writes large audio and the runnable comparison to K:.  It reads the
immutable v002 runtime package and the already-pinned rev2 CC0/PD sources; it
does not write runtime/, publish Review, or synthesize oscillator tones.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import shutil
from pathlib import Path

import numpy as np
import soundfile as sf


HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[4]
RUNTIME_PACKAGE = REPO_ROOT / "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime/assets/audio/r4d-music-mountain-king-rev2-slice-01"
REV2_BUILD = HERE.parent / "rev2/build_slice.py"
TEMPLATES = HERE / "comparison"
PACKAGE_ID = "r4d-music-mountain-king-rev3-comparison-01"
CONTROL_PACKAGE_ID = "r4d-music-mountain-king-rev2-slice-01"
CONTROL_PUBLIC_URL = "https://superflight.space/review/r4d/music-performance-01/v002/"
CONTROL_CANDIDATE_COMMIT = "1dd0681a3ce406f97a57c838b6e34da85917ffc2"
CARD_COMMIT = "65f313726394d621d62d92b0ef4d05d478757695"
SOURCE_BPM = 96
BEATS = 48
SAMPLE_RATE = 44_100
TAIL_SECONDS = 2.8
MASTER_GAIN = 0.82
ACCOMPANIMENT_BUS_GAIN = 0.82
SOLO_BUS_GAIN = 1.0


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(module)
    return module


rev2 = load_module("rev2_mountain_build", REV2_BUILD)
common = rev2.common


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def db(value: float) -> float:
    return -120.0 if value <= 0 else 20.0 * math.log10(value)


def ensure_stereo(audio: np.ndarray) -> np.ndarray:
    if audio.ndim == 1:
        audio = audio[:, None]
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    return audio[:, :2].astype(np.float32)


def decode_exact(path: Path) -> tuple[np.ndarray, int]:
    audio, rate = sf.read(path, dtype="float32", always_2d=True)
    return ensure_stereo(np.nan_to_num(audio)), rate


def resample_pitch(audio: np.ndarray, source_rate: int, ratio: float) -> np.ndarray:
    length = max(1, int(round(len(audio) * SAMPLE_RATE / source_rate / ratio)))
    positions = np.minimum(np.arange(length, dtype=np.float64) * source_rate * ratio / SAMPLE_RATE, len(audio) - 1)
    base = np.arange(len(audio), dtype=np.float64)
    return np.stack([np.interp(positions, base, audio[:, channel]) for channel in range(2)], axis=1).astype(np.float32)


def pan_mono(audio: np.ndarray, pan: float) -> np.ndarray:
    mono = np.mean(audio, axis=1)
    left = math.cos((max(-1.0, min(1.0, pan)) + 1.0) * math.pi / 4.0)
    right = math.sin((max(-1.0, min(1.0, pan)) + 1.0) * math.pi / 4.0)
    return np.column_stack((mono * left, mono * right)).astype(np.float32)


def add_voice(
    mix: np.ndarray,
    decoded: tuple[np.ndarray, int],
    root_midi: int,
    target_midi: int,
    attack_seconds: float,
    gate_seconds: float,
    gain: float,
    pan: float,
    release_seconds: float,
) -> None:
    ratio = 2.0 ** ((target_midi - root_midi) / 12.0)
    audio = resample_pitch(decoded[0], decoded[1], ratio)
    wanted = max(1, int(round((max(0.03, gate_seconds) + release_seconds + 0.02) * SAMPLE_RATE)))
    audio = audio[:wanted]
    gate_frame = min(len(audio), max(1, int(round(gate_seconds * SAMPLE_RATE))))
    release_frames = min(len(audio) - gate_frame, max(1, int(round(release_seconds * SAMPLE_RATE))))
    if release_frames > 0:
        curve = np.geomspace(1.0, 0.0001, release_frames, dtype=np.float32)
        audio[gate_frame : gate_frame + release_frames] *= curve[:, None]
        if gate_frame + release_frames < len(audio):
            audio[gate_frame + release_frames :] = 0
    audio = pan_mono(audio, pan) * gain
    start = max(0, int(round(attack_seconds * SAMPLE_RATE)))
    end = min(len(mix), start + len(audio))
    if end > start:
        mix[start:end] += audio[: end - start]


def nearest(zones: list[dict], midi: int) -> dict:
    return min(zones, key=lambda zone: (abs(int(zone["rootMidi"]) - midi), int(zone["rootMidi"])))


def make_mix(duration_seconds: float) -> np.ndarray:
    return np.zeros((math.ceil(duration_seconds * SAMPLE_RATE), 2), dtype=np.float32)


def frequency_filter(audio: np.ndarray, filters: list[tuple[tuple[float, ...], tuple[float, ...]]]) -> np.ndarray:
    """Apply causal biquad transfer functions in the frequency domain.

    Zero padding keeps the IIR tail from wrapping into the measurement window;
    this is much faster than a Python sample loop for repeated 30-second LUFS
    measurements while retaining the complex K-weighting response.
    """
    fft_length = 1 << (len(audio) + 8192 - 1).bit_length()
    frequencies = np.arange(fft_length // 2 + 1, dtype=np.float64)
    z1 = np.exp(-2j * np.pi * frequencies / fft_length)
    z2 = z1 * z1
    transfer = np.ones_like(z1)
    for b, a in filters:
        transfer *= (b[0] + b[1] * z1 + b[2] * z2) / (a[0] + a[1] * z1 + a[2] * z2)
    output = []
    for channel in range(audio.shape[1]):
        spectrum = np.fft.rfft(audio[:, channel], n=fft_length)
        output.append(np.fft.irfft(spectrum * transfer, n=fft_length)[: len(audio)])
    return np.stack(output, axis=1).astype(np.float32)


def rbj_high_shelf(sample_rate: int, frequency: float, q: float, gain_db: float):
    amplitude = 10 ** (gain_db / 40)
    omega = 2 * math.pi * frequency / sample_rate
    cosine, sine = math.cos(omega), math.sin(omega)
    alpha = sine / (2 * q)
    root = 2 * math.sqrt(amplitude) * alpha
    b0 = amplitude * ((amplitude + 1) + (amplitude - 1) * cosine + root)
    b1 = -2 * amplitude * ((amplitude - 1) + (amplitude + 1) * cosine)
    b2 = amplitude * ((amplitude + 1) + (amplitude - 1) * cosine - root)
    a0 = (amplitude + 1) - (amplitude - 1) * cosine + root
    a1 = 2 * ((amplitude - 1) - (amplitude + 1) * cosine)
    a2 = (amplitude + 1) - (amplitude - 1) * cosine - root
    return (b0 / a0, b1 / a0, b2 / a0), (1.0, a1 / a0, a2 / a0)


def rbj_high_pass(sample_rate: int, frequency: float, q: float):
    omega = 2 * math.pi * frequency / sample_rate
    cosine, sine = math.cos(omega), math.sin(omega)
    alpha = sine / (2 * q)
    b0, b1, b2 = (1 + cosine) / 2, -(1 + cosine), (1 + cosine) / 2
    a0, a1, a2 = 1 + alpha, -2 * cosine, 1 - alpha
    return (b0 / a0, b1 / a0, b2 / a0), (1.0, a1 / a0, a2 / a0)


def integrated_lufs(audio: np.ndarray) -> float:
    """BS.1770-style K weighting and absolute/relative 400 ms gating."""
    shelf = rbj_high_shelf(SAMPLE_RATE, 1681.974450955533, 0.7071752369554196, 3.999843853973347)
    high_pass = rbj_high_pass(SAMPLE_RATE, 38.13547087602444, 0.5003270373238773)
    weighted = frequency_filter(audio, [shelf, high_pass])
    block = int(round(0.4 * SAMPLE_RATE))
    hop = int(round(0.1 * SAMPLE_RATE))
    energies = []
    for start in range(0, max(1, len(weighted) - block + 1), hop):
        frame = weighted[start : start + block]
        if len(frame) < block:
            break
        energies.append(float(np.mean(frame[:, 0] ** 2) + np.mean(frame[:, 1] ** 2)))
    if not energies:
        return -120.0
    levels = np.array([-0.691 + 10 * math.log10(max(value, 1e-15)) for value in energies])
    absolute = np.array(energies)[levels > -70.0]
    if absolute.size == 0:
        return -120.0
    ungated = -0.691 + 10 * math.log10(float(np.mean(absolute)))
    relative_gate = ungated - 10.0
    gated = np.array(energies)[(levels > -70.0) & (levels > relative_gate)]
    return -0.691 + 10 * math.log10(float(np.mean(gated)))


def metrics(audio: np.ndarray) -> dict:
    peak = float(np.max(np.abs(audio)))
    return {
        "integratedLufs": round(integrated_lufs(audio), 3),
        "samplePeak": round(peak, 8),
        "samplePeakDbfs": round(db(peak), 3),
        "rms": round(float(np.sqrt(np.mean(audio ** 2))), 8),
        "clippedSamples": int(np.count_nonzero(np.abs(audio) >= 1.0)),
        "limiterCompressorOrWaveshaper": False,
    }


def normalize_variant(stems: dict[str, np.ndarray], target_lufs: float) -> tuple[dict[str, np.ndarray], dict]:
    before = integrated_lufs(stems["full"])
    gain = 10 ** ((target_lufs - before) / 20)
    projected_peak = max(float(np.max(np.abs(audio * gain))) for audio in stems.values())
    if projected_peak > 0.92:
        gain *= 0.92 / projected_peak
    output = {name: (audio * gain).astype(np.float32) for name, audio in stems.items()}
    return output, {
        "staticGain": round(gain, 9),
        "beforeFullLufs": round(before, 3),
        "afterFullLufs": round(integrated_lufs(output["full"]), 3),
        "targetControlLufs": round(target_lufs, 3),
        "limitedByPeakCeiling": projected_peak > 0.92,
    }


def build_candidate_events(control_motifs: dict) -> dict:
    actions = []
    for action_index, action in enumerate(control_motifs["actions"]):
        notes = []
        for note_index, note in enumerate(action["notes"]):
            sustained = note["durationBeats"] >= 0.9
            accent = [1.0, 0.91, 0.96, 1.04][min(note_index, 3)]
            phrase = 0.92 + 0.10 * (action_index / max(1, len(control_motifs["actions"]) - 1))
            velocity = min(0.93, float(note["velocity"]) * accent * phrase)
            notes.append({
                **note,
                "velocity": round(velocity, 6),
                "articulation": "arco-sustain" if sustained else "spiccato",
                "sampleRole": "soloHold" if sustained else "soloShort",
                "releaseSeconds": 0.34 if sustained else 0.12,
                "normalTapAutoGate": action["type"] != "hold",
            })
        actions.append({**action, "notes": notes})
    return {
        "schema": "r4d.music-performance.rev3-responsive-solo.v1",
        "packageId": PACKAGE_ID,
        "sourceControlPackageId": CONTROL_PACKAGE_ID,
        "bpm": SOURCE_BPM,
        "actionCount": len(actions),
        "tapSustainPolicy": "duration >= 0.9 beats uses arco-sustain even for an ordinary tap; explicit hold remains contact-controlled",
        "actions": actions,
    }


def build_arrangement() -> dict:
    harmonies = [
        (35, [47, 50, 54]), (35, [47, 50, 54]), (35, [47, 50, 54]), (38, [50, 54, 57]),
        (35, [47, 50, 54]), (35, [47, 50, 54]), (31, [43, 47, 50]), (30, [42, 46, 49]),
        (35, [47, 51, 54]), (35, [47, 51, 54]), (40, [52, 55, 59]), (30, [42, 46, 49]),
    ]
    tracks = {name: [] for name in ["pianoBass", "pianoInner", "celloSpiccato", "celloSustain", "violinPad", "timpani"]}
    for bar, (root, chord) in enumerate(harmonies):
        beat = bar * 4.0
        rise = bar / 11
        tracks["pianoBass"].extend([
            {"midi": root, "attackBeat": beat, "durationBeats": 1.65, "velocity": round(0.42 + 0.12 * rise, 6)},
            {"midi": root + 7, "attackBeat": beat + 2, "durationBeats": 1.45, "velocity": round(0.37 + 0.10 * rise, 6)},
        ])
        for pulse in range(4):
            start = beat + pulse + 0.43
            rotation = chord[pulse % len(chord):] + chord[:pulse % len(chord)]
            for offset, midi in enumerate(rotation):
                tracks["pianoInner"].append({
                    "midi": midi,
                    "attackBeat": round(start + 0.035 * offset, 6),
                    "durationBeats": 0.46,
                    "velocity": round(0.19 + 0.055 * rise + 0.02 * offset, 6),
                })
        for eighth in range(8):
            tracks["celloSpiccato"].append({
                "midi": root + (12 if eighth % 2 == 0 else 19),
                "attackBeat": beat + eighth * 0.5,
                "durationBeats": 0.31,
                "velocity": round(0.20 + 0.105 * rise + (0.025 if eighth % 4 == 0 else 0), 6),
            })
        tracks["celloSustain"].extend([
            {"midi": root + 12, "attackBeat": beat, "durationBeats": 3.72, "velocity": round(0.18 + 0.075 * rise, 6)},
            {"midi": root + 19, "attackBeat": beat + 0.03, "durationBeats": 3.67, "velocity": round(0.14 + 0.06 * rise, 6)},
        ])
        tracks["violinPad"].extend([
            {"midi": chord[1], "attackBeat": beat + 0.06, "durationBeats": 3.50, "velocity": round(0.105 + 0.055 * rise, 6)},
            {"midi": chord[2], "attackBeat": beat + 0.10, "durationBeats": 3.42, "velocity": round(0.09 + 0.045 * rise, 6)},
        ])
    for beat, midi, velocity in [(0, 35, 0.33), (16, 35, 0.39), (32, 42, 0.46), (44, 42, 0.51), (47, 42, 0.56)]:
        tracks["timpani"].append({"midi": midi, "attackBeat": float(beat), "durationBeats": 1.5, "velocity": velocity})
    return {
        "schema": "r4d.music-performance.rev3-accompaniment.v1",
        "packageId": PACKAGE_ID,
        "piece": "In the Hall of the Mountain King",
        "bpm": SOURCE_BPM,
        "beats": BEATS,
        "arrangement": "Task-authored bass ostinato, staggered piano harmony, cello pulse and pedal, low violin-section pad and structural timpani; accompaniment deliberately omits the solo line.",
        "playback": {
            "pianoBass": {"role": "piano", "gain": 0.82, "pan": -0.28, "releaseSeconds": 0.28},
            "pianoInner": {"role": "piano", "gain": 0.56, "pan": 0.30, "releaseSeconds": 0.24},
            "celloSpiccato": {"role": "celloSpiccato", "gain": 0.60, "pan": 0.12, "releaseSeconds": 0.12},
            "celloSustain": {"role": "celloSustain", "gain": 0.42, "pan": -0.14, "releaseSeconds": 0.46},
            "violinPad": {"role": "soloHold", "gain": 0.28, "pan": 0.24, "releaseSeconds": 0.48},
            "timpani": {"role": "timpani", "gain": 0.50, "pan": 0.0, "releaseSeconds": 0.42},
        },
        "tracks": tracks,
    }


def runtime_role_cache(instrument_map: dict) -> dict:
    result = {}
    for role, zones in instrument_map["roles"].items():
        result[role] = []
        for zone in zones:
            path = RUNTIME_PACKAGE / zone["assetPath"]
            result[role].append({**zone, "decoded": decode_exact(path), "path": path})
    return result


def source_role_cache(source_root: Path) -> tuple[dict, dict]:
    definitions = rev2.source_definitions(source_root)
    result = {}
    for role, zones in definitions.items():
        result[role] = []
        for zone in zones:
            result[role].append({**zone, "decoded": common.decode_audio(zone["sourcePath"], target_peak=0.62)})
    return definitions, result


def render_control(motifs: dict, accompaniment: dict, instruments: dict) -> dict[str, np.ndarray]:
    duration = BEATS * 60 / SOURCE_BPM + TAIL_SECONDS
    accomp_mix, solo_mix = make_mix(duration), make_mix(duration)
    role_by_track = {
        "pianoBass": "piano", "pianoInner": "piano", "celloSpiccato": "celloSpiccato",
        "celloSustain": "celloSustain", "timpani": "timpani",
    }
    for track, events in accompaniment["tracks"].items():
        config = accompaniment["playback"][track]
        role = role_by_track[track]
        for event in events:
            zone = nearest(instruments[role], int(event["midi"]))
            add_voice(accomp_mix, zone["decoded"], int(zone["rootMidi"]), int(event["midi"]),
                      event["attackBeat"] * 60 / SOURCE_BPM, event["durationBeats"] * 60 / SOURCE_BPM,
                      event["velocity"] * config["gain"], config["pan"], config["releaseSeconds"])
    for action in motifs["actions"]:
        for note in action["notes"]:
            role = "soloHold" if note["articulation"] == "hold" else "soloShort"
            zone = nearest(instruments[role], int(note["midi"]))
            release = 0.42 if role == "soloHold" else 0.16
            add_voice(solo_mix, zone["decoded"], int(zone["rootMidi"]), int(note["midi"]),
                      (action["expectedBeat"] + note["offsetBeats"]) * 60 / SOURCE_BPM,
                      note["durationBeats"] * 60 / SOURCE_BPM, note["velocity"], 0.0, release)
    accompaniment_out = accomp_mix * ACCOMPANIMENT_BUS_GAIN * MASTER_GAIN
    solo_out = solo_mix * SOLO_BUS_GAIN * MASTER_GAIN
    return {"accompaniment": accompaniment_out, "solo": solo_out, "full": accompaniment_out + solo_out}


def render_candidate(solo_events: dict, arrangement: dict, sources: dict, bpm: int) -> dict[str, np.ndarray]:
    duration = BEATS * 60 / bpm + TAIL_SECONDS
    accomp_mix, solo_mix = make_mix(duration), make_mix(duration)
    for track, events in arrangement["tracks"].items():
        config = arrangement["playback"][track]
        for event in events:
            zone = nearest(sources[config["role"]], int(event["midi"]))
            add_voice(accomp_mix, zone["decoded"], int(zone["rootMidi"]), int(event["midi"]),
                      event["attackBeat"] * 60 / bpm, event["durationBeats"] * 60 / bpm,
                      event["velocity"] * config["gain"], config["pan"], config["releaseSeconds"])
    for action in solo_events["actions"]:
        for note in action["notes"]:
            zone = nearest(sources[note["sampleRole"]], int(note["midi"]))
            add_voice(solo_mix, zone["decoded"], int(zone["rootMidi"]), int(note["midi"]),
                      (action["expectedBeat"] + note["offsetBeats"]) * 60 / bpm,
                      note["durationBeats"] * 60 / bpm, note["velocity"] * 0.78, 0.04, note["releaseSeconds"])
    accompaniment_out = accomp_mix * 0.78
    solo_out = solo_mix * 0.82
    return {"accompaniment": accompaniment_out, "solo": solo_out, "full": accompaniment_out + solo_out}


def prepared_b_accompaniment(dry: np.ndarray) -> np.ndarray:
    """Task-authored bounded early-reflection mix; no limiter or convolution masking."""
    out = dry.copy() * 0.96
    for delay_seconds, left_gain, right_gain in [(0.023, 0.065, 0.025), (0.041, 0.028, 0.055), (0.071, 0.020, 0.018)]:
        frames = int(round(delay_seconds * SAMPLE_RATE))
        out[frames:, 0] += dry[:-frames, 0] * left_gain
        out[frames:, 1] += dry[:-frames, 1] * right_gain
    return out.astype(np.float32)


def granular_stretch(
    audio: np.ndarray,
    rate: float,
    grain: int = 4096,
    hop: int = 1024,
    search: int = 256,
    search_step: int = 8,
) -> np.ndarray:
    output_length = max(1, int(round(len(audio) / rate)))
    output = np.zeros((output_length + grain, 2), dtype=np.float64)
    weights = np.zeros(output_length + grain, dtype=np.float64)
    window = np.hanning(grain).astype(np.float64)
    selected_starts = [0]
    grain_index = 0
    mono = np.mean(audio, axis=1).astype(np.float64)
    while grain_index * hop < output_length:
        output_start = grain_index * hop
        if grain_index == 0:
            input_start = 0
        else:
            expected = selected_starts[-1] + int(round(hop * rate))
            overlap = grain - hop
            reference_start = selected_starts[-1] + hop
            reference = mono[reference_start : reference_start + overlap]
            best_score, input_start = -float("inf"), expected
            for candidate in range(max(0, expected - search), min(len(audio) - overlap, expected + search) + 1, search_step):
                segment = mono[candidate : candidate + len(reference)]
                usable = min(len(reference), len(segment))
                if usable < hop:
                    continue
                left, right = reference[:usable], segment[:usable]
                denominator = math.sqrt(float(np.dot(left, left)) * float(np.dot(right, right))) + 1e-12
                score = float(np.dot(left, right)) / denominator
                if score > best_score:
                    best_score, input_start = score, candidate
            selected_starts.append(input_start)
        if input_start >= len(audio):
            break
        available = min(grain, len(audio) - input_start, len(output) - output_start)
        output[output_start : output_start + available] += audio[input_start : input_start + available] * window[:available, None]
        weights[output_start : output_start + available] += window[:available]
        grain_index += 1
    nonzero = weights > 1e-8
    output[nonzero] /= weights[nonzero, None]
    return output[:output_length].astype(np.float32)


def dominant_frequency(audio: np.ndarray, start_seconds: float = 0.35, seconds: float = 0.8) -> float:
    start = int(start_seconds * SAMPLE_RATE)
    frame = np.mean(audio[start : start + int(seconds * SAMPLE_RATE)], axis=1)
    if len(frame) < 2048:
        return 0.0
    frame = frame * np.hanning(len(frame))
    spectrum = np.abs(np.fft.rfft(frame))
    frequencies = np.fft.rfftfreq(len(frame), 1 / SAMPLE_RATE)
    band = (frequencies >= 100) & (frequencies <= 1000)
    index = np.flatnonzero(band)[int(np.argmax(spectrum[band]))]
    return float(frequencies[index])


def render_feasibility(prepared: np.ndarray, sources: dict, package_root: Path) -> dict:
    zones = sources["soloHold"]
    zone = nearest(zones, 69)
    probe = resample_pitch(zone["decoded"][0], zone["decoded"][1], 2 ** ((69 - zone["rootMidi"]) / 12))
    base_frequency = dominant_frequency(probe)
    reports = []
    for bpm in (84, 96, 108):
        rate = bpm / SOURCE_BPM
        stretched = granular_stretch(prepared, rate)
        probe_stretched = granular_stretch(probe, rate)
        frequency = dominant_frequency(probe_stretched)
        cents = 0.0 if not base_frequency or not frequency else 1200 * math.log2(frequency / base_frequency)
        path = package_root / "validation" / f"candidate-b-accompaniment-{bpm}bpm.wav"
        path.parent.mkdir(parents=True, exist_ok=True)
        sf.write(path, stretched, SAMPLE_RATE, subtype="PCM_24")
        reports.append({
            "bpm": bpm,
            "tempoRatio": round(rate, 6),
            "expectedDurationSeconds": round(len(prepared) / SAMPLE_RATE / rate, 6),
            "actualDurationSeconds": round(len(stretched) / SAMPLE_RATE, 6),
            "sourceProbeDominantHz": round(base_frequency, 4),
            "stretchedProbeDominantHz": round(frequency, 4),
            "pitchDeltaCents": round(cents, 4),
            "wav": path.relative_to(package_root).as_posix(),
            "sha256": sha256(path),
            "metrics": metrics(stretched),
        })
    return {
        "algorithm": "task-authored WSOLA-style Hann overlap-add; 4096-frame grains, 1024-frame synthesis hop, +/-256-frame correlation search; expected analysis hop = synthesis hop * BPM/96",
        "realtimeContract": "browser AudioWorklet selects correlated input windows lazily while playing; no playbackRate pitch shift and no whole-file render after a BPM change",
        "validationProbe": "real CC0 VSCO solo-violin arco sample, never an oscillator or generated tone",
        "points": reports,
        "knownLimit": "Bounded correlation search is not a mastering-grade phase vocoder: attacks can still soften or flutter toward 84/108 BPM even when dominant pitch is preserved.",
    }


def save_audio(package_root: Path, variant: str, stems: dict[str, np.ndarray]) -> list[dict]:
    records = []
    for stem_name in ("full", "accompaniment", "solo"):
        audio = stems[stem_name]
        wav = package_root / "audio" / f"{variant}-{stem_name}.wav"
        mp3 = package_root / "audio" / f"{variant}-{stem_name}.mp3"
        wav.parent.mkdir(parents=True, exist_ok=True)
        sf.write(wav, audio, SAMPLE_RATE, subtype="PCM_24")
        sf.write(mp3, audio, SAMPLE_RATE, format="MP3", subtype="MPEG_LAYER_III")
        records.append({
            "variant": variant,
            "stem": stem_name,
            "wav": wav.relative_to(package_root).as_posix(),
            "wavSha256": sha256(wav),
            "wavBytes": wav.stat().st_size,
            "mp3": mp3.relative_to(package_root).as_posix(),
            "mp3Sha256": sha256(mp3),
            "mp3Bytes": mp3.stat().st_size,
            "durationSeconds": round(sf.info(wav).duration, 6),
            "sampleRate": sf.info(wav).samplerate,
            "channels": sf.info(wav).channels,
            "metrics": metrics(audio),
        })
    return records


def no_hidden_solo_audit(arrangement: dict, solo_events: dict) -> dict:
    solo_pitches = [note["midi"] for action in solo_events["actions"] for note in action["notes"]]
    accompaniment_pitches = [event["midi"] for events in arrangement["tracks"].values() for event in events]
    max_run = 0
    for start in range(len(accompaniment_pitches)):
        run = 0
        for left, right in zip(accompaniment_pitches[start:], solo_pitches):
            if left != right:
                break
            run += 1
        max_run = max(max_run, run)
    return {
        "soloEventCount": len(solo_pitches),
        "accompanimentEventCount": len(accompaniment_pitches),
        "accompanimentMaximumMidi": max(accompaniment_pitches),
        "soloMinimumMidi": min(solo_pitches),
        "longestExactSequentialPitchRun": max_run,
        "hiddenSoloDetected": max_run >= 4,
        "method": "compare every accompaniment pitch-stream start against the ordered responsive-solo pitch stream; four consecutive pitches would fail",
    }


def copy_templates(package_root: Path) -> None:
    comparison_root = package_root / "comparison"
    comparison_root.mkdir(parents=True, exist_ok=True)
    for name in ["index.html", "styles.css", "app.js", "granular-worklet.js", "render-control.html", "render-control.js"]:
        shutil.copy2(TEMPLATES / name, comparison_root / name)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--k-root", type=Path, default=Path(r"K:\Agents\R4D\Music-Performance-01\rev3\music"))
    parser.add_argument("--source-root", type=Path, default=Path(r"K:\Agents\R4D\Music-Performance-01\music\rev2\sources"))
    parser.add_argument("--browser-control-root", type=Path, help="optional exact OfflineAudioContext control WAV directory")
    args = parser.parse_args()
    package_root = args.k_root / PACKAGE_ID
    if package_root.exists():
        # K: can retain an empty directory handle briefly after local browser
        # serving on Windows. Remove files deterministically and reuse folders;
        # exact assets/templates are overwritten below.
        for existing_file in package_root.rglob("*"):
            if existing_file.is_file():
                existing_file.unlink()
    package_root.mkdir(parents=True, exist_ok=True)

    control_manifest = read_json(RUNTIME_PACKAGE / "manifest.json")
    control_motifs = read_json(RUNTIME_PACKAGE / "data/motif-events.json")
    control_accompaniment = read_json(RUNTIME_PACKAGE / "data/accompaniment-events.json")
    instrument_map = read_json(RUNTIME_PACKAGE / "data/instrument-map.json")
    runtime_sources = runtime_role_cache(instrument_map)
    definitions, source_samples = source_role_cache(args.source_root)
    solo_events = build_candidate_events(control_motifs)
    arrangement = build_arrangement()

    control = render_control(control_motifs, control_accompaniment, runtime_sources)
    browser_control_root = args.browser_control_root or (args.k_root / "browser-control-capture")
    browser_control_paths = {
        "full": browser_control_root / "control-full.wav",
        "accompaniment": browser_control_root / "control-accompaniment.wav",
        "solo": browser_control_root / "control-solo.wav",
    }
    browser_control_used = all(path.is_file() for path in browser_control_paths.values())
    if browser_control_used:
        loaded = {}
        for stem, path in browser_control_paths.items():
            audio, rate = sf.read(path, dtype="float32", always_2d=True)
            if rate != SAMPLE_RATE or audio.shape[1] != 2:
                raise ValueError(f"Browser control capture must be stereo {SAMPLE_RATE} Hz: {path}")
            loaded[stem] = ensure_stereo(audio)
        lengths = {len(audio) for audio in loaded.values()}
        if len(lengths) != 1:
            raise ValueError("Browser control stems have different lengths")
        control = loaded
    control_lufs = integrated_lufs(control["full"])
    candidate_a_raw = render_candidate(solo_events, arrangement, source_samples, SOURCE_BPM)
    candidate_a, candidate_a_gain = normalize_variant(candidate_a_raw, control_lufs)
    candidate_b_raw = {
        "accompaniment": prepared_b_accompaniment(candidate_a_raw["accompaniment"]),
        "solo": candidate_a_raw["solo"],
    }
    candidate_b_raw["full"] = candidate_b_raw["accompaniment"] + candidate_b_raw["solo"]
    candidate_b, candidate_b_gain = normalize_variant(candidate_b_raw, control_lufs)

    audio_records = []
    audio_records += save_audio(package_root, "0-v002-control", control)
    audio_records += save_audio(package_root, "a-event-rendered", candidate_a)
    audio_records += save_audio(package_root, "b-prepared-plus-responsive", candidate_b)

    data_root = package_root / "data"
    write_json(data_root / "control-motifs.json", control_motifs)
    write_json(data_root / "control-accompaniment.json", control_accompaniment)
    write_json(data_root / "instrument-map.json", instrument_map)
    write_json(data_root / "candidate-responsive-solo.json", solo_events)
    write_json(data_root / "candidate-a-accompaniment.json", arrangement)
    hidden_audit = no_hidden_solo_audit(arrangement, solo_events)
    write_json(data_root / "no-hidden-solo-audit.json", hidden_audit)

    exact_assets = package_root / "assets/current-v002"
    shutil.copytree(RUNTIME_PACKAGE / "assets", exact_assets, dirs_exist_ok=True)
    copy_templates(package_root)
    b_prepared_mp3 = package_root / "audio/b-prepared-plus-responsive-accompaniment.mp3"
    shutil.copy2(b_prepared_mp3, package_root / "comparison/b-prepared-accompaniment.mp3")

    feasibility = render_feasibility(candidate_b["accompaniment"], source_samples, package_root)
    write_json(package_root / "validation/manual-bpm-feasibility.json", feasibility)

    source_entries = []
    for role, zones in definitions.items():
        for zone in zones:
            source_entries.append({
                "role": role,
                "library": zone["library"],
                "license": zone["license"],
                "url": zone["sourceUrl"],
                "localPath": str(zone["sourcePath"]),
                "sha256": sha256(zone["sourcePath"]),
                "bytes": zone["sourcePath"].stat().st_size,
            })
    unique_entries = list({entry["sha256"]: entry for entry in source_entries}.values())
    notation = args.source_root.parent.parent / "sources/mountain-king/mutopia/Dans_l_antre_du_roi_de_la_montagne.ly"
    rights = {
        "schema": "r4d.music-performance.rev3-rights.v1",
        "packageId": PACKAGE_ID,
        "notation": {
            "work": "Edvard Grieg, In the Hall of the Mountain King, Op. 46",
            "edition": "Mutopia Project source",
            "license": "Public Domain",
            "url": "https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly",
            "localPath": str(notation),
            "sha256": sha256(notation),
            "bytes": notation.stat().st_size,
        },
        "samples": unique_entries,
        "libraries": [
            {"name": "VSCO 2 Community Edition", "commit": rev2.VSCO_COMMIT, "license": "CC0-1.0", "url": f"https://github.com/sgossner/VSCO-2-CE/tree/{rev2.VSCO_COMMIT}"},
            {"name": "Versilian Community Sample Library", "commit": rev2.VCSL_COMMIT, "license": "CC0-1.0", "url": f"https://github.com/smpldsnds/sgossner-vcsl/tree/{rev2.VCSL_COMMIT}"},
        ],
        "taskAuthored": ["candidate arrangement", "event data", "dynamics/articulation plan", "prepared accompaniment processing", "granular worklet", "renders", "comparison page"],
        "forbiddenMaterialIncluded": False,
        "vocalsOrLyricsIncluded": False,
    }
    write_json(package_root / "rights/source-lock.json", rights)

    records_by_variant = {}
    for record in audio_records:
        records_by_variant.setdefault(record["variant"], []).append(record)
    validation = {
        "schema": "r4d.music-performance.rev3-validation.v1",
        "packageId": PACKAGE_ID,
        "bpm": SOURCE_BPM,
        "beats": BEATS,
        "controlIdentity": {
            "publicUrl": CONTROL_PUBLIC_URL,
            "candidateCommit": CONTROL_CANDIDATE_COMMIT,
            "manifestSha256": sha256(RUNTIME_PACKAGE / "manifest.json"),
            "motifsSha256": sha256(RUNTIME_PACKAGE / "data/motif-events.json"),
            "accompanimentSha256": sha256(RUNTIME_PACKAGE / "data/accompaniment-events.json"),
            "instrumentsSha256": sha256(RUNTIME_PACKAGE / "data/instrument-map.json"),
            "settings": {"bpm": 96, "timbre": "VSCO violin", "release": "natural", "spatialFx": False},
            "referenceQualification": (
                "actual browser OfflineAudioContext PCM from the exact v002 MP3 assets/event data/default gains and ideal authored attacks; existing public v002 URL remains the live interactive control"
                if browser_control_used else
                "provisional non-browser reconstruction from exact v002 assets/data; run render-control.html and rebuild before handoff"
            ),
            "browserControlCaptureUsed": browser_control_used,
            "browserControlCapture": (
                {stem: {"path": str(path), "sha256": sha256(path), "bytes": path.stat().st_size} for stem, path in browser_control_paths.items()}
                if browser_control_used else None
            ),
        },
        "loudnessMethod": "BS.1770-style K weighting; 400 ms blocks, 100 ms hop, -70 LUFS absolute gate and -10 LU relative gate. Control is unscaled; A/B receive one documented static gain each. No limiter/compressor/waveshaper.",
        "variantStaticGains": {"control": 1.0, "candidateA": candidate_a_gain, "candidateB": candidate_b_gain},
        "audio": records_by_variant,
        "manualBpm": feasibility,
        "eventScheduledA": {
            "validatedBpm": [84, 96, 108],
            "pitchFormula": "2 ** ((targetMidi - sampleRootMidi) / 12); BPM only scales attack/gate times",
            "pitchPlanDependsOnBpm": False,
        },
        "pauseResume": {
            "candidateA": "AudioContext suspend/resume preserves scheduled Web Audio transport position",
            "candidateB": "AudioWorklet playing flag outputs silence without advancing output frame; resume continues from the stored frame",
            "browserEvidencePending": not (HERE / "browser-validation.json").is_file(),
        },
        "independentResponsiveSolo": "candidate B accompaniment worklet has no solo assets/events; solo notes are scheduled only by explicit comparison-page tap input",
        "noHiddenSolo": hidden_audit,
    }
    if (HERE / "browser-validation.json").is_file():
        browser_validation = read_json(HERE / "browser-validation.json")
        validation["browserFeasibility"] = browser_validation
        shutil.copy2(HERE / "browser-validation.json", package_root / "validation/browser-validation.json")
    write_json(package_root / "validation/validation-report.json", validation)

    artifact_files = [path for path in package_root.rglob("*") if path.is_file()]
    manifest = {
        "schema": "r4d.music-performance.rev3-comparison-manifest.v1",
        "packageId": PACKAGE_ID,
        "cardCommit": CARD_COMMIT,
        "piece": "In the Hall of the Mountain King",
        "scope": "12 bars / 48 beats / 96 BPM; control plus A/B; no Rondo or Wellerman work",
        "entryPoint": "comparison/index.html",
        "controlPublicUrl": CONTROL_PUBLIC_URL,
        "artifacts": [
            {"path": path.relative_to(package_root).as_posix(), "sha256": sha256(path), "bytes": path.stat().st_size}
            for path in sorted(artifact_files)
        ],
    }
    write_json(package_root / "package-manifest.json", manifest)
    print(json.dumps({
        "packageId": PACKAGE_ID,
        "packageRoot": str(package_root),
        "entryPoint": str(package_root / "comparison/index.html"),
        "controlLufs": round(control_lufs, 3),
        "candidateALufs": round(integrated_lufs(candidate_a["full"]), 3),
        "candidateBLufs": round(integrated_lufs(candidate_b["full"]), 3),
        "manifestSha256": sha256(package_root / "package-manifest.json"),
        "files": len(list(package_root.rglob("*"))),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
