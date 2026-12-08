#!/usr/bin/env python3
"""Measure MuseScore WAV renders and verify featured-part onset audibility."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def decode_wav(path: Path) -> tuple[int, int, int, str, list[float]]:
    """Decode little-endian PCM or IEEE-float RIFF/WAVE without third-party modules."""
    blob = path.read_bytes()
    if blob[:4] != b"RIFF" or blob[8:12] != b"WAVE":
        raise ValueError(f"Not a RIFF/WAVE file: {path}")
    chunks: dict[bytes, bytes] = {}
    offset = 12
    while offset + 8 <= len(blob):
        chunk_id = blob[offset : offset + 4]
        chunk_size = struct.unpack_from("<I", blob, offset + 4)[0]
        start = offset + 8
        chunks[chunk_id] = blob[start : start + chunk_size]
        offset = start + chunk_size + (chunk_size & 1)
    if b"fmt " not in chunks or b"data" not in chunks:
        raise ValueError(f"Missing fmt/data chunk: {path}")
    fmt = chunks[b"fmt "]
    audio_format, channels, sample_rate, _, _, bit_depth = struct.unpack_from("<HHIIHH", fmt)
    raw = chunks[b"data"]
    sample_width = bit_depth // 8
    if audio_format == 3 and bit_depth == 32:
        values = struct.unpack(f"<{len(raw) // 4}f", raw)
        scale = 1.0
        encoding = "IEEE_FLOAT"
    elif audio_format == 1 and sample_width == 2:
        values = struct.unpack(f"<{len(raw) // 2}h", raw)
        scale = 32768.0
        encoding = "PCM"
    elif audio_format == 1 and sample_width == 3:
        values = []
        for offset in range(0, len(raw), 3):
            value = int.from_bytes(raw[offset : offset + 3], "little", signed=False)
            if value & 0x800000:
                value -= 0x1000000
            values.append(value)
        scale = 8388608.0
        encoding = "PCM"
    elif audio_format == 1 and sample_width == 4:
        values = struct.unpack(f"<{len(raw) // 4}i", raw)
        scale = 2147483648.0
        encoding = "PCM"
    else:
        raise ValueError(f"Unsupported WAV format={audio_format}, bits={bit_depth}")
    return sample_rate, channels, bit_depth, encoding, [value / scale for value in values]


def dbfs(value: float) -> float | None:
    if value <= 0:
        return None
    return round(20 * math.log10(value), 3)


def signal_stats(samples: list[float]) -> dict:
    peak = max((abs(value) for value in samples), default=0.0)
    rms = math.sqrt(sum(value * value for value in samples) / max(1, len(samples)))
    return {"peak": round(peak, 9), "peakDbfs": dbfs(peak), "rms": round(rms, 9), "rmsDbfs": dbfs(rms)}


def window_stats(samples: list[float], sample_rate: int, channels: int, start: float, duration: float) -> dict:
    first = max(0, round(start * sample_rate) * channels)
    last = min(len(samples), round((start + duration) * sample_rate) * channels)
    return signal_stats(samples[first:last])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("events_json", type=Path)
    parser.add_argument("full_wav", type=Path)
    parser.add_argument("solo_wav", type=Path)
    parser.add_argument("accompaniment_wav", type=Path)
    parser.add_argument("output_json", type=Path)
    args = parser.parse_args()

    events = json.loads(args.events_json.read_text(encoding="utf-8"))
    decoded = {}
    for role, path in (("full", args.full_wav), ("solo", args.solo_wav), ("accompaniment", args.accompaniment_wav)):
        sample_rate, channels, bit_depth, encoding, samples = decode_wav(path)
        decoded[role] = {
            "path": str(path),
            "sha256": sha256(path),
            "sampleRate": sample_rate,
            "channels": channels,
            "bitDepth": bit_depth,
            "encoding": encoding,
            "durationSeconds": round(len(samples) / (sample_rate * channels), 6),
            "stats": signal_stats(samples),
            "samples": samples,
        }
    formats = {(item["sampleRate"], item["channels"], item["bitDepth"]) for item in decoded.values()}
    if len(formats) != 1:
        raise ValueError(f"Render format mismatch: {formats}")

    sample_rate = decoded["full"]["sampleRate"]
    channels = decoded["full"]["channels"]
    full_samples = decoded["full"]["samples"]
    solo_samples = decoded["solo"]["samples"]
    accompaniment_samples = decoded["accompaniment"]["samples"]
    if not (len(full_samples) == len(solo_samples) == len(accompaniment_samples)):
        raise ValueError("Render sample counts differ; sample-domain comparison is invalid")
    mix_minus_accompaniment = [full - accompaniment for full, accompaniment in zip(full_samples, accompaniment_samples)]
    dot = sum(delta * solo for delta, solo in zip(mix_minus_accompaniment, solo_samples))
    delta_energy = sum(delta * delta for delta in mix_minus_accompaniment)
    solo_energy = sum(solo * solo for solo in solo_samples)
    best_fit_gain = dot / solo_energy if solo_energy else 0.0
    residual_energy = sum(
        (delta - best_fit_gain * solo) ** 2
        for delta, solo in zip(mix_minus_accompaniment, solo_samples)
    )
    correlation = dot / math.sqrt(delta_energy * solo_energy) if delta_energy and solo_energy else 0.0
    onset_checks = []
    for event in events["featuredPart"]["events"]:
        start = event["relativeStartSeconds"]
        duration = min(0.08, max(0.03, event["durationSeconds"]))
        item = {
            "relativeStartSeconds": start,
            "midi": event["midi"],
            "note": event["note"],
            "windowSeconds": duration,
            "full": window_stats(decoded["full"]["samples"], sample_rate, channels, start, duration),
            "solo": window_stats(decoded["solo"]["samples"], sample_rate, channels, start, duration),
            "accompaniment": window_stats(decoded["accompaniment"]["samples"], sample_rate, channels, start, duration),
        }
        item["soloOnsetPresent"] = item["solo"]["rmsDbfs"] is not None and item["solo"]["rmsDbfs"] > -70.0
        item["fullOnsetPresent"] = item["full"]["rmsDbfs"] is not None and item["full"]["rmsDbfs"] > -70.0
        onset_checks.append(item)

    for item in decoded.values():
        del item["samples"]
    report = {
        "packageId": events["packageId"],
        "eventsSha256": sha256(args.events_json),
        "renders": decoded,
        "featuredPart": {
            "expectedNoteOnCount": len(onset_checks),
            "soloOnsetPresentCount": sum(item["soloOnsetPresent"] for item in onset_checks),
            "fullOnsetPresentCount": sum(item["fullOnsetPresent"] for item in onset_checks),
            "allExpectedSoloOnsetsPresent": all(item["soloOnsetPresent"] for item in onset_checks),
            "allExpectedFullWindowsNonSilent": all(item["fullOnsetPresent"] for item in onset_checks),
            "onsetChecks": onset_checks,
        },
        "mixComparison": {
            "method": "Sample-aligned full minus accompaniment, compared with the independently rendered solo stem.",
            "sampleCountsEqual": True,
            "mixMinusAccompanimentStats": signal_stats(mix_minus_accompaniment),
            "bestFitSoloGain": round(best_fit_gain, 9),
            "correlationWithSolo": round(correlation, 9),
            "residualEnergyRatio": round(residual_energy / delta_energy, 9) if delta_energy else None,
            "interpretation": "A high correlation and low residual ratio show that the featured part present in the full mix follows the independently rendered solo signal; this is evidence against missing note-ons, not a substitute for a musical balance decision.",
        },
        "interpretationLimit": "Energy at an expected onset proves that rendered audio is present in that window. The solo-only stem distinguishes a missing rendered note from masking, but this metric does not replace listening for musical balance.",
    }
    args.output_json.parent.mkdir(parents=True, exist_ok=True)
    args.output_json.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({
        "output": str(args.output_json),
        "soloOnsets": report["featuredPart"]["soloOnsetPresentCount"],
        "expected": report["featuredPart"]["expectedNoteOnCount"],
        "fullPeakDbfs": report["renders"]["full"]["stats"]["peakDbfs"],
    }, indent=2))


if __name__ == "__main__":
    main()
