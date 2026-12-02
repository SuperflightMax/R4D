#!/usr/bin/env python3
"""Extract a channel RMS envelope and signal regions from an external PCM WAV."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import wave
from pathlib import Path


def decode_sample(raw: bytes, width: int) -> int:
    if width == 1:
        return raw[0] - 128
    if width == 2:
        return int.from_bytes(raw, "little", signed=True)
    if width == 3:
        sign = b"\xff" if raw[2] & 0x80 else b"\x00"
        return int.from_bytes(raw + sign, "little", signed=True)
    if width == 4:
        return int.from_bytes(raw, "little", signed=True)
    raise ValueError(f"Unsupported PCM sample width: {width} bytes")


def dbfs(value: float) -> float:
    return -120.0 if value <= 0 else 20.0 * math.log10(value)


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wav", required=True, type=Path)
    parser.add_argument("--channel", type=int, default=0, help="zero-based channel")
    parser.add_argument("--window-ms", type=float, default=5.0)
    parser.add_argument("--noise-seconds", type=float, default=0.5)
    parser.add_argument("--threshold-db", type=float, default=12.0,
                        help="dB above measured noise RMS")
    parser.add_argument("--floor-dbfs", type=float, default=-55.0)
    parser.add_argument("--min-region-ms", type=float, default=12.0)
    parser.add_argument("--merge-gap-ms", type=float, default=20.0)
    parser.add_argument("--out-dir", required=True, type=Path)
    args = parser.parse_args()

    wav_path = args.wav.resolve(strict=True)
    out_dir = args.out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    summary_path = out_dir / "summary.json"
    if summary_path.exists():
        raise FileExistsError(f"Refusing to overwrite existing evidence: {summary_path}")

    envelope = []
    with wave.open(str(wav_path), "rb") as source:
        if source.getcomptype() != "NONE":
            raise ValueError("Only uncompressed PCM WAV is supported")
        channels = source.getnchannels()
        width = source.getsampwidth()
        rate = source.getframerate()
        frames_total = source.getnframes()
        if args.channel < 0 or args.channel >= channels:
            raise ValueError(f"Channel {args.channel} outside 0..{channels - 1}")
        window_frames = max(1, round(rate * args.window_ms / 1000.0))
        max_abs = float(1 << (width * 8 - 1))
        frame_index = 0
        frame_width = width * channels

        while frame_index < frames_total:
            raw = source.readframes(min(window_frames, frames_total - frame_index))
            count = len(raw) // frame_width
            if count == 0:
                break
            square_sum = 0.0
            peak = 0.0
            offset = args.channel * width
            for index in range(count):
                start = index * frame_width + offset
                sample = decode_sample(raw[start:start + width], width) / max_abs
                square_sum += sample * sample
                peak = max(peak, abs(sample))
            rms = math.sqrt(square_sum / count)
            envelope.append({
                "start_s": frame_index / rate,
                "end_s": (frame_index + count) / rate,
                "rms": rms,
                "rms_dbfs": dbfs(rms),
                "peak": peak,
                "peak_dbfs": dbfs(peak),
            })
            frame_index += count

    noise_values = [row["rms"] for row in envelope if row["start_s"] < args.noise_seconds]
    noise_rms = math.sqrt(sum(value * value for value in noise_values) / len(noise_values)) if noise_values else 0.0
    threshold = max(
        noise_rms * (10.0 ** (args.threshold_db / 20.0)),
        10.0 ** (args.floor_dbfs / 20.0),
    )

    raw_regions = []
    active_start = None
    active_peak = 0.0
    for row in envelope:
        active = row["rms"] >= threshold
        if active and active_start is None:
            active_start = row["start_s"]
            active_peak = row["peak"]
        elif active:
            active_peak = max(active_peak, row["peak"])
        elif active_start is not None:
            raw_regions.append([active_start, row["start_s"], active_peak])
            active_start = None
            active_peak = 0.0
    if active_start is not None and envelope:
        raw_regions.append([active_start, envelope[-1]["end_s"], active_peak])

    merged = []
    merge_gap = args.merge_gap_ms / 1000.0
    for region in raw_regions:
        if merged and region[0] - merged[-1][1] <= merge_gap:
            merged[-1][1] = region[1]
            merged[-1][2] = max(merged[-1][2], region[2])
        else:
            merged.append(region)
    min_duration = args.min_region_ms / 1000.0
    regions = [region for region in merged if region[1] - region[0] >= min_duration]

    with (out_dir / "envelope.csv").open("x", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=envelope[0].keys() if envelope else ["start_s", "end_s", "rms", "rms_dbfs", "peak", "peak_dbfs"])
        writer.writeheader()
        writer.writerows(envelope)

    with (out_dir / "regions.csv").open("x", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["index", "start_s", "end_s", "duration_s", "peak_dbfs"])
        writer.writeheader()
        for index, (start, end, peak) in enumerate(regions, start=1):
            writer.writerow({
                "index": index,
                "start_s": f"{start:.9f}",
                "end_s": f"{end:.9f}",
                "duration_s": f"{end - start:.9f}",
                "peak_dbfs": f"{dbfs(peak):.3f}",
            })

    summary = {
        "schema": "mpqa.wav-analysis.v1",
        "status": "ANALYZED_NOT_A_PRODUCT_VERDICT",
        "wav": str(wav_path),
        "wav_sha256": file_sha256(wav_path),
        "channels": channels,
        "selected_channel": args.channel,
        "sample_rate": rate,
        "sample_width_bytes": width,
        "frames": frames_total,
        "duration_s": frames_total / rate,
        "window_ms": args.window_ms,
        "noise_seconds": args.noise_seconds,
        "noise_rms_dbfs": dbfs(noise_rms),
        "threshold_dbfs": dbfs(threshold),
        "region_count": len(regions),
        "regions": [
            {"start_s": start, "end_s": end, "duration_s": end - start, "peak_dbfs": dbfs(peak)}
            for start, end, peak in regions
        ],
        "limitation": "Composite accompaniment may mask solo onset; use trace, paired baseline and physical observation. Regions alone are not proof of a note.",
    }
    with summary_path.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(summary, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
    print(json.dumps({"status": summary["status"], "regions": len(regions), "out": str(out_dir)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
