#!/usr/bin/env python3
"""Render and mix the pinned VSCO2 CE comparison package with sfizz.

sfizz performs all sample playback. This script orchestrates the documented
jobs, applies fixed gain/equal-power pan, matches the control slice's RMS when
headroom permits, and writes separable full/accompaniment/featured WAV files.
No limiter, oscillator or synthetic placeholder is used.
"""

from __future__ import annotations

import argparse
import array
import hashlib
import json
import math
import os
import struct
import subprocess
from pathlib import Path


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_wave(path: Path) -> tuple[int, int, int, str, array.array]:
    blob = path.read_bytes()
    if blob[:4] != b"RIFF" or blob[8:12] != b"WAVE":
        raise ValueError(f"Not RIFF/WAVE: {path}")
    chunks: dict[bytes, bytes] = {}
    offset = 12
    while offset + 8 <= len(blob):
        chunk_id = blob[offset : offset + 4]
        size = struct.unpack_from("<I", blob, offset + 4)[0]
        start = offset + 8
        chunks[chunk_id] = blob[start : start + size]
        offset = start + size + (size & 1)
    fmt = chunks[b"fmt "]
    audio_format, channels, sample_rate, _, _, bit_depth = struct.unpack_from("<HHIIHH", fmt)
    raw = chunks[b"data"]
    if audio_format == 3 and bit_depth == 32:
        values = array.array("f")
        values.frombytes(raw)
        return sample_rate, channels, bit_depth, "IEEE_FLOAT", values
    if audio_format == 1 and bit_depth == 16:
        source = array.array("h")
        source.frombytes(raw)
        values = array.array("f", (value / 32768.0 for value in source))
        return sample_rate, channels, bit_depth, "PCM", values
    raise ValueError(f"Unsupported WAV format={audio_format}, bits={bit_depth}: {path}")


def write_float_stereo(path: Path, sample_rate: int, left: array.array, right: array.array) -> None:
    if len(left) != len(right):
        raise ValueError("Stereo channel lengths differ")
    interleaved = array.array("f")
    interleaved.extend(value for frame in zip(left, right) for value in frame)
    data = interleaved.tobytes()
    fmt = struct.pack("<HHIIHH", 3, 2, sample_rate, sample_rate * 8, 8, 32)
    riff_size = 4 + (8 + len(fmt)) + (8 + len(data))
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as handle:
        handle.write(b"RIFF" + struct.pack("<I", riff_size) + b"WAVE")
        handle.write(b"fmt " + struct.pack("<I", len(fmt)) + fmt)
        handle.write(b"data" + struct.pack("<I", len(data)) + data)


def stereo_stats(left: array.array, right: array.array) -> dict:
    count = len(left) + len(right)
    peak = max(max((abs(value) for value in left), default=0.0), max((abs(value) for value in right), default=0.0))
    rms = math.sqrt(
        (sum(value * value for value in left) + sum(value * value for value in right)) / max(1, count)
    )
    return {
        "peak": round(peak, 9),
        "peakDbfs": round(20 * math.log10(peak), 3) if peak else None,
        "rms": round(rms, 9),
        "rmsDbfs": round(20 * math.log10(rms), 3) if rms else None,
    }


def to_stereo(values: array.array, channels: int, frames: int) -> tuple[array.array, array.array]:
    if channels == 1:
        mono = values[:frames]
    elif channels == 2:
        mono = array.array("f", ((values[index] + values[index + 1]) * 0.5 for index in range(0, min(len(values), frames * 2), 2)))
    else:
        raise ValueError(f"Unsupported channel count: {channels}")
    if len(mono) < frames:
        mono.extend([0.0] * (frames - len(mono)))
    elif len(mono) > frames:
        del mono[frames:]
    return mono, mono


def window_rms(left: array.array, right: array.array, sample_rate: int, start: float, duration: float) -> float:
    first = max(0, round(start * sample_rate))
    last = min(len(left), round((start + duration) * sample_rate))
    count = max(1, (last - first) * 2)
    energy = sum(left[index] ** 2 + right[index] ** 2 for index in range(first, last))
    return math.sqrt(energy / count)


def file_record(path: Path, sample_rate: int, channels: int, frames: int, stats: dict) -> dict:
    return {
        "path": str(path),
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
        "sampleRate": sample_rate,
        "channels": channels,
        "frames": frames,
        "durationSeconds": round(frames / sample_rate, 6),
        "encoding": "IEEE_FLOAT",
        "bitDepth": 32,
        "stats": stats,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("plan", type=Path)
    parser.add_argument("sfizz_render", type=Path)
    parser.add_argument("sfz_root", type=Path)
    parser.add_argument("output_root", type=Path)
    parser.add_argument("profile_root", type=Path)
    parser.add_argument("control_full_wav", type=Path)
    parser.add_argument("--sample-rate", type=int, default=44_100)
    parser.add_argument("--quality", type=int, default=10)
    parser.add_argument("--polyphony", type=int, default=128)
    parser.add_argument("--peak-ceiling-dbfs", type=float, default=-3.0)
    args = parser.parse_args()

    plan = json.loads(args.plan.read_text(encoding="utf-8"))
    control_rate, control_channels, _, _, control_values = read_wave(args.control_full_wav)
    if control_rate != args.sample_rate or control_channels != 2:
        raise ValueError("Control render format mismatch")
    control_frames = len(control_values) // 2
    control_left = array.array("f", control_values[0::2])
    control_right = array.array("f", control_values[1::2])
    control_stats = stereo_stats(control_left, control_right)

    for path in (
        args.profile_root,
        args.profile_root / "appdata",
        args.profile_root / "localappdata",
        args.profile_root / "temp",
        args.output_root / "raw",
        args.output_root / "logs",
        args.output_root / "renders",
        args.output_root / "analysis",
    ):
        path.mkdir(parents=True, exist_ok=True)
    environment = os.environ.copy()
    environment.update(
        {
            "HOME": str(args.profile_root),
            "USERPROFILE": str(args.profile_root),
            "APPDATA": str(args.profile_root / "appdata"),
            "LOCALAPPDATA": str(args.profile_root / "localappdata"),
            "TEMP": str(args.profile_root / "temp"),
            "TMP": str(args.profile_root / "temp"),
        }
    )

    full_left = array.array("d", [0.0]) * control_frames
    full_right = array.array("d", [0.0]) * control_frames
    solo_left = array.array("d", [0.0]) * control_frames
    solo_right = array.array("d", [0.0]) * control_frames
    accompaniment_left = array.array("d", [0.0]) * control_frames
    accompaniment_right = array.array("d", [0.0]) * control_frames
    rendered_jobs = []

    for job in plan["renderJobs"]:
        sfz_path = args.sfz_root / job["sfz"]
        midi_path = Path(job["midiPath"])
        wav_path = args.output_root / "raw" / f"{job['jobId']}.wav"
        log_path = args.output_root / "logs" / f"{job['jobId']}.log"
        command = [
            str(args.sfizz_render),
            "--sfz",
            str(sfz_path),
            "--midi",
            str(midi_path),
            "--wav",
            str(wav_path),
            "--samplerate",
            str(args.sample_rate),
            "--quality",
            str(args.quality),
            "--polyphony",
            str(args.polyphony),
            "--use-eot",
            "--verbose",
        ]
        completed = subprocess.run(command, env=environment, text=True, capture_output=True, check=False)
        log_path.write_text(completed.stdout + completed.stderr, encoding="utf-8")
        if completed.returncode != 0:
            raise RuntimeError(f"sfizz failed for {job['jobId']}; see {log_path}")
        sample_rate, channels, bit_depth, encoding, values = read_wave(wav_path)
        if sample_rate != args.sample_rate or (bit_depth, encoding) not in ((16, "PCM"), (32, "IEEE_FLOAT")):
            raise ValueError(f"Unexpected sfizz WAV format for {job['jobId']}")
        mono, _ = to_stereo(values, channels, control_frames)
        gain = 10 ** (job["gainDb"] / 20)
        angle = (job["pan"] + 1.0) * math.pi / 4.0
        left_gain = gain * math.cos(angle)
        right_gain = gain * math.sin(angle)
        destination_left = solo_left if job["featured"] else accompaniment_left
        destination_right = solo_right if job["featured"] else accompaniment_right
        for index, sample in enumerate(mono):
            left = sample * left_gain
            right = sample * right_gain
            destination_left[index] += left
            destination_right[index] += right
            full_left[index] += left
            full_right[index] += right
        rendered_jobs.append(
            {
                **{key: value for key, value in job.items() if key != "events"},
                "sfzPath": str(sfz_path),
                "sfzSha256": sha256(sfz_path),
                "rawWavPath": str(wav_path),
                "rawWavBytes": wav_path.stat().st_size,
                "rawWavSha256": sha256(wav_path),
                "rawChannels": channels,
                "rawBitDepth": bit_depth,
                "rawEncoding": encoding,
                "rawFrames": len(values) // channels,
                "logPath": str(log_path),
                "logSha256": sha256(log_path),
            }
        )

    pre_stats = stereo_stats(full_left, full_right)
    rms_scale = control_stats["rms"] / pre_stats["rms"]
    peak_ceiling = 10 ** (args.peak_ceiling_dbfs / 20)
    peak_scale = peak_ceiling / pre_stats["peak"]
    global_scale = min(rms_scale, peak_scale)
    scale_reason = "rms-match" if rms_scale <= peak_scale else "peak-ceiling"
    for channels in (
        (full_left, full_right),
        (solo_left, solo_right),
        (accompaniment_left, accompaniment_right),
    ):
        for channel in channels:
            for index in range(len(channel)):
                channel[index] *= global_scale

    outputs = {
        "full": args.output_root / "renders" / "beethoven-op67-bars131-148-vsco2ce-full.wav",
        "solo": args.output_root / "renders" / "beethoven-op67-bars131-148-vsco2ce-featured-solo.wav",
        "accompaniment": args.output_root / "renders" / "beethoven-op67-bars131-148-vsco2ce-accompaniment.wav",
    }
    write_float_stereo(outputs["full"], args.sample_rate, full_left, full_right)
    write_float_stereo(outputs["solo"], args.sample_rate, solo_left, solo_right)
    write_float_stereo(outputs["accompaniment"], args.sample_rate, accompaniment_left, accompaniment_right)

    output_samples = {}
    output_records = {}
    for role, path in outputs.items():
        rate, channels, _, _, values = read_wave(path)
        left = array.array("f", values[0::2])
        right = array.array("f", values[1::2])
        output_samples[role] = (left, right)
        output_records[role] = file_record(path, rate, channels, len(left), stereo_stats(left, right))

    full_out = output_samples["full"]
    solo_out = output_samples["solo"]
    accompaniment_out = output_samples["accompaniment"]
    residual_peak = 0.0
    residual_energy = 0.0
    for channel_index in (0, 1):
        for full, solo, accompaniment in zip(
            full_out[channel_index], solo_out[channel_index], accompaniment_out[channel_index]
        ):
            residual = full - solo - accompaniment
            residual_peak = max(residual_peak, abs(residual))
            residual_energy += residual * residual
    residual_rms = math.sqrt(residual_energy / (control_frames * 2))

    onset_checks = []
    for event in plan["featuredPart"]["events"]:
        duration = min(0.10, max(0.04, event["durationSeconds"]))
        rms = window_rms(solo_out[0], solo_out[1], args.sample_rate, event["relativeStartSeconds"], duration)
        onset_checks.append(
            {
                "relativeStartSeconds": event["relativeStartSeconds"],
                "midi": event["midi"],
                "note": event["note"],
                "articulation": event["articulation"],
                "windowSeconds": duration,
                "soloRmsDbfs": round(20 * math.log10(rms), 3) if rms else None,
                "present": rms > 10 ** (-70 / 20),
            }
        )

    report = {
        "packageId": plan["packageId"],
        "planPath": str(args.plan),
        "planSha256": sha256(args.plan),
        "renderer": {
            "path": str(args.sfizz_render),
            "sha256": sha256(args.sfizz_render),
            "sampleRate": args.sample_rate,
            "quality": args.quality,
            "polyphony": args.polyphony,
            "profileRoot": str(args.profile_root),
        },
        "control": {
            "path": str(args.control_full_wav),
            "sha256": sha256(args.control_full_wav),
            "frames": control_frames,
            "durationSeconds": round(control_frames / args.sample_rate, 6),
            "stats": control_stats,
        },
        "mix": {
            "method": "Real VSCO2 CE SFZ samples rendered per part/articulation by sfizz; fixed gain and equal-power pan; no limiter, normalization effect or synthetic reverb.",
            "preScaleStats": pre_stats,
            "requestedControlRmsDbfs": control_stats["rmsDbfs"],
            "peakCeilingDbfs": args.peak_ceiling_dbfs,
            "globalScale": round(global_scale, 9),
            "scaleReason": scale_reason,
            "fullEqualsSoloPlusAccompanimentResidualPeak": residual_peak,
            "fullEqualsSoloPlusAccompanimentResidualRms": residual_rms,
        },
        "outputs": output_records,
        "featuredPartValidation": {
            "expectedNoteOnCount": len(onset_checks),
            "presentNoteOnCount": sum(item["present"] for item in onset_checks),
            "allExpectedOnsetsPresent": all(item["present"] for item in onset_checks),
            "minimumOnsetWindowRmsDbfs": min(item["soloRmsDbfs"] for item in onset_checks if item["soloRmsDbfs"] is not None),
            "onsetChecks": onset_checks,
        },
        "renderJobs": rendered_jobs,
        "interpretationLimit": "Technical event, separation and level validation does not select musical taste; independent listening review remains required.",
    }
    report_path = args.output_root / "analysis" / "render-analysis.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {
                "report": str(report_path),
                "full": output_records["full"],
                "soloOnsets": report["featuredPartValidation"]["presentNoteOnCount"],
                "expectedSoloOnsets": report["featuredPartValidation"]["expectedNoteOnCount"],
                "mixScaleReason": scale_reason,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
