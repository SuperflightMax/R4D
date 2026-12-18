#!/usr/bin/env python3
"""Independent transient audit for one rendered tap-relative group per private Astra package.

The output contains identities and numerical PCM observations only. It never copies audio bytes,
source paths, or private links into the QA evidence tree.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import wave
from pathlib import Path

import numpy as np


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def decode_wave(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as source:
        channels = source.getnchannels()
        sample_rate = source.getframerate()
        width = source.getsampwidth()
        frames = source.getnframes()
        payload = source.readframes(frames)
    if width == 3:
        octets = np.frombuffer(payload, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        values = octets[:, 0] | (octets[:, 1] << 8) | (octets[:, 2] << 16)
        values = np.where(values & 0x800000, values - 0x1000000, values).astype(np.float64) / 8388608.0
    elif width == 2:
        values = np.frombuffer(payload, dtype="<i2").astype(np.float64) / 32768.0
    elif width == 4:
        values = np.frombuffer(payload, dtype="<i4").astype(np.float64) / 2147483648.0
    else:
        raise ValueError(f"unsupported PCM width {width}")
    return values.reshape(-1, channels).mean(axis=1), sample_rate


def moving_rms(values: np.ndarray, window: int) -> np.ndarray:
    squared = np.square(values, dtype=np.float64)
    kernel = np.ones(window, dtype=np.float64) / window
    return np.sqrt(np.convolve(squared, kernel, mode="same"))


def select_group(groups: list[dict]) -> dict:
    candidates = []
    for group in groups:
        onsets = sorted({round(float(event["relativeAttackSeconds"]), 6) for event in group["events"]})
        if len(onsets) < 2:
            continue
        candidates.append((min(len(onsets), 8), onsets[-1] - onsets[0], group))
    if not candidates:
        raise ValueError("package has no multi-onset tap-relative group")
    return max(candidates, key=lambda item: (item[0], item[1]))[2]


def analyze_group(package_root: Path, group: dict) -> dict:
    audio = group["audio"]
    path = package_root / audio["relativePath"]
    if path.stat().st_size != audio["bytes"] or sha256(path) != audio["sha256"]:
        raise ValueError(f"audio identity mismatch for {group['id']}")
    mono, sample_rate = decode_wave(path)
    derivative = np.diff(mono, prepend=mono[0])
    novelty = moving_rms(derivative, max(32, round(sample_rate * 0.004)))
    lead = float(group["assetLeadingSecondsBeforeFirstAttack"])
    relative = sorted({round(float(event["relativeAttackSeconds"]), 6) for event in group["events"]})
    expected = [lead + value for value in relative]
    observations = []
    for index, expected_seconds in enumerate(expected):
        neighbor_gaps = []
        if index:
            neighbor_gaps.append(expected_seconds - expected[index - 1])
        if index + 1 < len(expected):
            neighbor_gaps.append(expected[index + 1] - expected_seconds)
        radius_seconds = min(0.04, min(neighbor_gaps) / 3 if neighbor_gaps else 0.04)
        lo = max(0, round((expected_seconds - radius_seconds) * sample_rate))
        hi = min(novelty.size, round((expected_seconds + radius_seconds) * sample_rate) + 1)
        local = novelty[lo:hi]
        peak_index = lo + int(np.argmax(local))
        observed_seconds = peak_index / sample_rate
        signal_lo = max(0, round((expected_seconds - 0.01) * sample_rate))
        signal_hi = min(mono.size, round((expected_seconds + 0.03) * sample_rate))
        signal_rms = float(np.sqrt(np.mean(np.square(mono[signal_lo:signal_hi], dtype=np.float64))))
        observations.append(
            {
                "expected_ms": round(expected_seconds * 1000, 3),
                "observed_transient_ms": round(observed_seconds * 1000, 3),
                "error_ms": round((observed_seconds - expected_seconds) * 1000, 3),
                "novelty_peak": round(float(novelty[peak_index]), 8),
                "local_signal_rms": round(signal_rms, 8),
            }
        )
    intervals = []
    for left, right in zip(observations, observations[1:]):
        expected_delta = right["expected_ms"] - left["expected_ms"]
        observed_delta = right["observed_transient_ms"] - left["observed_transient_ms"]
        intervals.append(
            {
                "expected_ms": round(expected_delta, 3),
                "observed_ms": round(observed_delta, 3),
                "error_ms": round(observed_delta - expected_delta, 3),
            }
        )
    return {
        "group_id": group["id"],
        "audio_sha256": audio["sha256"],
        "audio_bytes": audio["bytes"],
        "sample_rate_hz": sample_rate,
        "event_count": group["eventCount"],
        "unique_onset_count": len(observations),
        "onsets": observations,
        "intervals": intervals,
        "all_local_signal_nonzero": all(item["local_signal_rms"] > 1e-5 for item in observations),
        "all_transients_within_40ms": all(abs(item["error_ms"]) <= 40 for item in observations),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("aggregate_manifest", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    aggregate_path = args.aggregate_manifest.resolve()
    aggregate = json.loads(aggregate_path.read_text(encoding="utf-8"))
    packages = []
    for descriptor in aggregate["packages"]:
        package_path = Path(descriptor["packagePath"]).resolve()
        if package_path.stat().st_size <= 0 or sha256(package_path) != descriptor["packageSha256"]:
            raise ValueError(f"package identity mismatch for {descriptor['packageId']}")
        package = json.loads(package_path.read_text(encoding="utf-8"))
        group = select_group(package["tapRelativeGroups"]["groups"])
        analysis = analyze_group(package_path.parent, group)
        packages.append(
            {
                "package_id": package["packageId"],
                "package_sha256": descriptor["packageSha256"],
                **analysis,
            }
        )
    output = {
        "schema": "r4d.music-performance.rev5.private-group-pcm.v1",
        "collection_id": aggregate["collectionId"],
        "aggregate_manifest_sha256": sha256(aggregate_path),
        "package_count": len(packages),
        "packages": packages,
        "assertions": {
            "six_packages": len(packages) == 6,
            "pcm_nonzero_at_authored_onsets": all(item["all_local_signal_nonzero"] for item in packages),
            "transients_bounded_to_authored_onsets": all(item["all_transients_within_40ms"] for item in packages),
        },
        "limitations": [
            "Transient localisation is an independent PCM measurement, not a human listening or musical-quality verdict.",
            "The 40 ms search bound describes this diagnostic and is not a universal gameplay latency requirement.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
