#!/usr/bin/env python3
"""Build an exact-master spectral-complement player/backing risk gate.

This does not pretend to be a recovered multitrack session. It assigns a
time/frequency ownership mask to the authored Steel/Keys/Bells role, writes
the exact complementary backing, and proves that player + backing reconstruct
the same master-derived signal. The approach keeps the industrial master
instead of substituting a General MIDI performance.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf


SAMPLE_RATE = 44_100
FFT_SIZE = 4096
HOP = 1024
RENDER_SHIFT_SECONDS = 0.12
RISK_START_SECONDS = 7.5
RISK_END_SECONDS = 55.75

ROLE_PHASES = [
    {"start": 8.5, "end": 34.8, "tracks": ["Steel", "Keys", "Bells"], "role": "Steel theme with octave keyboard/bell doubling"},
    {"start": 34.8, "end": 53.25, "tracks": ["Keys", "Bells"], "role": "Keyboard and bell theme while Steel is silent"},
    {"start": 53.25, "end": 55.75, "tracks": ["Steel", "Keys", "Bells"], "role": "Heavy Steel theme return with keyboard support"},
]

GROUP_BEATS = [16.0, 20.0, 64.0, 68.0, 72.0, 76.0, 80.0, 84.0, 88.0, 92.0, 96.0]

TRACK_MASK = {
    "Steel": {"width": 0.046, "harmonics": 38, "strength": 0.995, "release": 0.34},
    "Keys": {"width": 0.028, "harmonics": 22, "strength": 0.96, "release": 0.24},
    "Bells": {"width": 0.022, "harmonics": 34, "strength": 0.975, "release": 0.82},
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def normalize_tempos(items) -> list[tuple[float, float]]:
    result = []
    for item in items:
        if isinstance(item, str):
            beat, bpm = item.split()
        else:
            beat, bpm = item
        result.append((float(beat), float(bpm)))
    return sorted(result)


def beat_to_seconds(beat: float, tempos: list[tuple[float, float]]) -> float:
    seconds = 0.0
    for index, (start, bpm) in enumerate(tempos):
        end = tempos[index + 1][0] if index + 1 < len(tempos) else beat
        if beat <= start:
            break
        seconds += (min(beat, end) - start) * 60.0 / bpm
        if beat <= end:
            break
    return seconds + RENDER_SHIFT_SECONDS


def dbfs(value: float) -> float | None:
    return round(20.0 * math.log10(value), 3) if value > 0 else None


def stats(samples: np.ndarray) -> dict:
    peak = float(np.max(np.abs(samples)))
    rms = float(np.sqrt(np.mean(np.square(samples, dtype=np.float64))))
    return {"peak": peak, "peakDbfs": dbfs(peak), "rms": rms, "rmsDbfs": dbfs(rms)}


def file_record(path: Path) -> dict:
    info = sf.info(path)
    data, rate = sf.read(path, dtype="float32", always_2d=True)
    return {
        "path": str(path),
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
        "sampleRate": rate,
        "channels": info.channels,
        "frames": info.frames,
        "durationSeconds": round(info.duration, 6),
        "format": info.format,
        "subtype": info.subtype,
        "stats": stats(data),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source_flac", type=Path)
    parser.add_argument("score_json", type=Path)
    parser.add_argument("output_root", type=Path)
    parser.add_argument("--rhythm-guitars", type=Path)
    args = parser.parse_args()

    args.output_root.mkdir(parents=True, exist_ok=True)
    payload = json.loads(args.score_json.read_text(encoding="utf-8"))
    score = payload["score"]
    tempos = normalize_tempos(score["tempos"])
    tracks = {track["name"]: track for track in score["tracks"]}

    source, rate = sf.read(args.source_flac, dtype="float32", always_2d=True)
    if rate != SAMPLE_RATE or source.shape[1] != 2:
        raise ValueError(f"Expected 44.1 kHz stereo source, got {rate} Hz / {source.shape[1]} channels")
    rhythm_guitars = None
    if args.rhythm_guitars:
        rhythm_guitars, guitar_rate = sf.read(args.rhythm_guitars, dtype="float32", always_2d=True)
        if guitar_rate != SAMPLE_RATE or rhythm_guitars.shape != source.shape:
            raise ValueError("Rhythm-guitar stem must match the source master format and frame count")

    role_events = []
    for phase_index, phase in enumerate(ROLE_PHASES):
        for track_name in phase["tracks"]:
            for beat, duration, midi, velocity in tracks[track_name]["notes"]:
                start = beat_to_seconds(float(beat), tempos)
                end = beat_to_seconds(float(beat) + float(duration), tempos)
                if start < phase["end"] and end > phase["start"]:
                    role_events.append(
                        {
                            "phaseIndex": phase_index,
                            "track": track_name,
                            "beat": float(beat),
                            "durationBeats": float(duration),
                            "startSeconds": start,
                            "endSeconds": end,
                            "midi": int(midi),
                            "velocity": int(velocity),
                        }
                    )
    role_events.sort(key=lambda item: (item["startSeconds"], item["track"], item["midi"]))

    window = np.sqrt(np.hanning(FFT_SIZE).astype(np.float32))
    frequencies = np.fft.rfftfreq(FFT_SIZE, 1.0 / SAMPLE_RATE).astype(np.float32)

    @lru_cache(maxsize=None)
    def harmonic_template(track_name: str, midi: int) -> np.ndarray:
        rule = TRACK_MASK[track_name]
        fundamental = 440.0 * 2.0 ** ((midi - 69) / 12.0)
        mask = np.zeros_like(frequencies)
        for harmonic in range(1, rule["harmonics"] + 1):
            center = fundamental * harmonic
            if center >= SAMPLE_RATE / 2:
                break
            width = max(SAMPLE_RATE / FFT_SIZE * 1.35, center * rule["width"])
            weight = rule["strength"] / harmonic ** (0.055 if track_name == "Steel" else 0.16)
            mask = np.maximum(mask, weight * np.exp(-0.5 * ((frequencies - center) / width) ** 2))
        return np.clip(mask, 0.0, 1.0).astype(np.float32)

    pad = FFT_SIZE
    padded = np.pad(source, ((pad, pad + FFT_SIZE), (0, 0)))
    full_ola = np.zeros_like(padded, dtype=np.float64)
    player_ola = np.zeros_like(padded, dtype=np.float64)
    backing_ola = np.zeros_like(padded, dtype=np.float64)
    norm = np.zeros(len(padded), dtype=np.float64)
    owned_full_energy = 0.0
    owned_backing_energy = 0.0
    frame_masks = []

    frame_count = 1 + (len(padded) - FFT_SIZE) // HOP
    for frame_index in range(frame_count):
        offset = frame_index * HOP
        center_seconds = (offset + FFT_SIZE / 2 - pad) / SAMPLE_RATE
        mask = np.zeros(len(frequencies), dtype=np.float32)
        for event in role_events:
            rule = TRACK_MASK[event["track"]]
            attack_pad = 0.035
            release = rule["release"]
            if center_seconds < event["startSeconds"] - attack_pad or center_seconds > event["endSeconds"] + release:
                continue
            if center_seconds < event["startSeconds"]:
                envelope = (center_seconds - (event["startSeconds"] - attack_pad)) / attack_pad
            elif center_seconds > event["endSeconds"]:
                envelope = 1.0 - (center_seconds - event["endSeconds"]) / release
            else:
                envelope = 1.0
            mask = np.maximum(mask, harmonic_template(event["track"], event["midi"]) * max(0.0, min(1.0, envelope)))

        frame = padded[offset : offset + FFT_SIZE] * window[:, None]
        spectrum = np.fft.rfft(frame, axis=0)
        player_spectrum = spectrum * mask[:, None]
        backing_spectrum = spectrum * (1.0 - mask[:, None])
        full_frame = np.fft.irfft(spectrum, n=FFT_SIZE, axis=0) * window[:, None]
        player_frame = np.fft.irfft(player_spectrum, n=FFT_SIZE, axis=0) * window[:, None]
        backing_frame = np.fft.irfft(backing_spectrum, n=FFT_SIZE, axis=0) * window[:, None]
        full_ola[offset : offset + FFT_SIZE] += full_frame
        player_ola[offset : offset + FFT_SIZE] += player_frame
        backing_ola[offset : offset + FFT_SIZE] += backing_frame
        norm[offset : offset + FFT_SIZE] += window * window
        owned = mask >= 0.5
        if np.any(owned):
            owned_full_energy += float(np.sum(np.abs(spectrum[owned]) ** 2))
            owned_backing_energy += float(np.sum(np.abs(backing_spectrum[owned]) ** 2))
        frame_masks.append(float(np.mean(mask)))

    valid = norm > 1.0e-8
    for array in (full_ola, player_ola, backing_ola):
        array[valid] /= norm[valid, None]
    full = full_ola[pad : pad + len(source)].astype(np.float32)
    player = player_ola[pad : pad + len(source)].astype(np.float32)
    backing = backing_ola[pad : pad + len(source)].astype(np.float32)

    rhythm_projection_transfer_alpha = None
    if rhythm_guitars is not None:
        heavy_ranges = [(7.5, 34.8), (44.0, 55.75)]
        heavy_indices = np.concatenate(
            [
                np.arange(round(start * SAMPLE_RATE), round(end * SAMPLE_RATE))
                for start, end in heavy_ranges
            ]
        )
        player_heavy = player[heavy_indices].astype(np.float64).ravel()
        guitar_heavy = rhythm_guitars[heavy_indices].astype(np.float64).ravel()
        rhythm_projection_transfer_alpha = float(
            np.dot(player_heavy, guitar_heavy) / np.dot(guitar_heavy, guitar_heavy)
        )
        # The archive provides this exact, time-aligned rhythm-guitar stem. Move
        # its linear projection out of the player role and into the backing so
        # the industrial bed stays continuous without duplicating any sample.
        rhythm_projection = rhythm_guitars * rhythm_projection_transfer_alpha
        player = (player - rhythm_projection).astype(np.float32)
        backing = (backing + rhythm_projection).astype(np.float32)

    source_residual = source - full
    complement_residual = full - player - backing
    slice_first = round(RISK_START_SECONDS * SAMPLE_RATE)
    slice_last = round(RISK_END_SECONDS * SAMPLE_RATE)
    risk_full = full[slice_first:slice_last]
    risk_player = player[slice_first:slice_last]
    risk_backing = backing[slice_first:slice_last]

    outputs = {
        "fullReference": args.output_root / "shchedryk-risk-07.5-55.75-full-reference.wav",
        "playerRole": args.output_root / "shchedryk-risk-07.5-55.75-player-role.wav",
        "backing": args.output_root / "shchedryk-risk-07.5-55.75-backing.wav",
    }
    sf.write(outputs["fullReference"], risk_full, SAMPLE_RATE, subtype="FLOAT")
    sf.write(outputs["playerRole"], risk_player, SAMPLE_RATE, subtype="FLOAT")
    sf.write(outputs["backing"], risk_backing, SAMPLE_RATE, subtype="FLOAT")

    motif_root = args.output_root / "motifs"
    motif_root.mkdir(parents=True, exist_ok=True)
    groups = []
    for index, start_beat in enumerate(GROUP_BEATS, 1):
        end_beat = start_beat + 4.0
        events = [
            event
            for event in role_events
            if start_beat <= event["beat"] < end_beat
        ]
        if not events:
            continue
        first_attack = min(event["startSeconds"] for event in events)
        last_release = max(event["endSeconds"] + TRACK_MASK[event["track"]]["release"] for event in events)
        clip_start = max(0.0, first_attack - 0.025)
        clip_end = min(len(player) / SAMPLE_RATE, last_release)
        clip = player[round(clip_start * SAMPLE_RATE) : round(clip_end * SAMPLE_RATE)].copy()
        fade = min(round(0.008 * SAMPLE_RATE), len(clip) // 2)
        if fade:
            clip[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
            clip[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)[:, None]
        path = motif_root / f"shchedryk-role-{index:02d}-beat-{start_beat:g}.wav"
        sf.write(path, clip, SAMPLE_RATE, subtype="FLOAT")
        groups.append(
            {
                "id": f"shchedryk-role-{index:02d}",
                "startBeat": start_beat,
                "endBeat": end_beat,
                "sourceFirstAttackSeconds": round(first_attack, 6),
                "sourceLastReleaseSeconds": round(last_release, 6),
                "clipLeadingSecondsBeforeFirstAttack": round(first_attack - clip_start, 6),
                "tracks": sorted({event["track"] for event in events}),
                "eventCount": len(events),
                "events": [
                    {
                        "track": event["track"],
                        "relativeAttackSeconds": round(event["startSeconds"] - first_attack, 6),
                        "durationSeconds": round(event["endSeconds"] - event["startSeconds"], 6),
                        "midi": event["midi"],
                        "velocity": event["velocity"],
                    }
                    for event in events
                ],
                "audio": file_record(path),
            }
        )

    written_full, _ = sf.read(outputs["fullReference"], dtype="float32", always_2d=True)
    written_player, _ = sf.read(outputs["playerRole"], dtype="float32", always_2d=True)
    written_backing, _ = sf.read(outputs["backing"], dtype="float32", always_2d=True)
    written_residual = written_full - written_player - written_backing

    industrial_evidence = None
    if rhythm_guitars is not None:
        heavy_ranges = [(7.5, 34.8), (44.0, 55.75)]
        heavy_indices = np.concatenate(
            [
                np.arange(round(start * SAMPLE_RATE), round(end * SAMPLE_RATE))
                for start, end in heavy_ranges
            ]
        )
        guitar_heavy = rhythm_guitars[heavy_indices].astype(np.float64).ravel()
        full_heavy = full[heavy_indices].astype(np.float64).ravel()
        backing_heavy = backing[heavy_indices].astype(np.float64).ravel()
        player_heavy = player[heavy_indices].astype(np.float64).ravel()

        def correlation(left: np.ndarray, right: np.ndarray) -> float:
            return float(np.dot(left, right) / math.sqrt(np.dot(left, left) * np.dot(right, right)))

        full_projection = float(np.dot(full_heavy, guitar_heavy))
        backing_projection = float(np.dot(backing_heavy, guitar_heavy))
        player_projection = float(np.dot(player_heavy, guitar_heavy))
        industrial_evidence = {
            "rhythmGuitarStemPath": str(args.rhythm_guitars),
            "rhythmGuitarStemSha256": sha256(args.rhythm_guitars),
            "heavyRangesSeconds": heavy_ranges,
            "fullVsRhythmGuitarCorrelation": round(correlation(full_heavy, guitar_heavy), 6),
            "backingVsRhythmGuitarCorrelation": round(correlation(backing_heavy, guitar_heavy), 6),
            "playerVsRhythmGuitarCorrelation": round(correlation(player_heavy, guitar_heavy), 6),
            "backingRhythmProjectionRetentionRatio": round(backing_projection / full_projection, 6),
            "backingRhythmProjectionRetentionDb": round(20.0 * math.log10(abs(backing_projection / full_projection)), 3),
            "playerShareOfRhythmProjectionRatio": round(player_projection / full_projection, 6),
            "rhythmProjectionTransferAlpha": rhythm_projection_transfer_alpha,
        }

    report = {
        "schemaVersion": 1,
        "packageId": "music-rev5-astra-shchedryk-industrial-risk-v001",
        "source": {
            "flacPath": str(args.source_flac),
            "flacSha256": sha256(args.source_flac),
            "scorePath": str(args.score_json),
            "scoreSha256": sha256(args.score_json),
            "rhythmGuitarStem": (
                {"path": str(args.rhythm_guitars), "sha256": sha256(args.rhythm_guitars)}
                if args.rhythm_guitars
                else None
            ),
            "sampleRate": SAMPLE_RATE,
            "channels": 2,
            "sourceDurationSeconds": round(len(source) / SAMPLE_RATE, 6),
        },
        "riskWindow": {"startSeconds": RISK_START_SECONDS, "endSeconds": RISK_END_SECONDS},
        "method": {
            "name": "authored event-guided STFT complementary ownership mask",
            "fftSize": FFT_SIZE,
            "hop": HOP,
            "window": "sqrt-Hann with overlap-add normalization",
            "rolePhases": ROLE_PHASES,
            "noHiddenDuplicateConstruction": "player = mask * exact-master STFT; backing = (1-mask) * the same STFT. The exact provided rhythm-guitar stem projection is then moved player -> backing with equal and opposite samples, so the outputs remain complementary and no owned sample is copied into both.",
            "notGeneralMidi": True,
            "externalSampleLibraryUsed": False,
        },
        "outputs": {name: file_record(path) for name, path in outputs.items()},
        "motifGroupCount": len(groups),
        "motifGroups": groups,
        "validation": {
            "sourceReconstructionResidualPeak": float(np.max(np.abs(source_residual))),
            "sourceReconstructionResidualRms": float(np.sqrt(np.mean(source_residual.astype(np.float64) ** 2))),
            "inMemoryComplementResidualPeak": float(np.max(np.abs(complement_residual))),
            "inMemoryComplementResidualRms": float(np.sqrt(np.mean(complement_residual.astype(np.float64) ** 2))),
            "writtenComplementResidualPeak": float(np.max(np.abs(written_residual))),
            "writtenComplementResidualRms": float(np.sqrt(np.mean(written_residual.astype(np.float64) ** 2))),
            "ownedBandSuppressionDbBeforeRhythmProjectionTransfer": round(10.0 * math.log10(owned_full_energy / max(owned_backing_energy, 1.0e-30)), 3),
            "meanMaskCoverage": round(float(np.mean(frame_masks)), 6),
            "riskFullStats": stats(risk_full),
            "riskPlayerStats": stats(risk_player),
            "riskBackingStats": stats(risk_backing),
            "industrialRhythmEvidence": industrial_evidence,
        },
        "roleEvidence": {
            "allRoleEvents": len(role_events),
            "phaseEventCounts": [sum(event["phaseIndex"] == index for event in role_events) for index in range(len(ROLE_PHASES))],
            "steelEventsBetween34And53": sum(event["track"] == "Steel" and 34.0 <= event["startSeconds"] < 53.0 for event in role_events),
            "keysOrBellsEventsBetween34And53": sum(event["track"] in ("Keys", "Bells") and 34.0 <= event["startSeconds"] < 53.0 for event in role_events),
        },
        "limitations": [
            "This is an exact-master spectral complement, not recovered pre-master multitrack stems.",
            "The player stem can contain time/frequency-coincident bleed from drums or accompaniment; the complementary construction prevents duplication but cannot prove perceptual isolation.",
            "Independent listening review must decide whether theme removal and player audibility are sufficient before this method is expanded to all six full levels.",
            "Motif clips preserve source timbre and internal intervals, but final tap scheduling/pause behavior belongs to Product Builder integration and is not claimed here.",
        ],
    }
    report_path = args.output_root / "risk-gate.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"report": str(report_path), "groups": len(groups), "validation": report["validation"]}, indent=2))


if __name__ == "__main__":
    main()
