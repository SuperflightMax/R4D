#!/usr/bin/env python3
"""Build the rev6 nine-level musical difficulty calibration handoff.

The six Astra packages reuse the exact rev5 player-role audio. New WAV files
are emitted only for phrases that expose more than one playable attack moment.
The three rev2 pieces remain event-scheduled and need metadata only.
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
FFT_SIZE = 2048
HOP = 512
RENDER_SHIFT_SECONDS = 0.12
SIMULTANEOUS_SECONDS = 0.0025
MIN_SEPARATE_TAP_SECONDS = 0.14
MAX_INTERNAL_MOTIF_SPAN_SECONDS = 0.32
OUTPUT_SUBTYPE = "PCM_24"
PRIVATE_AGGREGATE_SHA256 = "dadc3c72eec8245106b66b4e718233b261453ed573458f6a2d806e653fa49311"
PUBLIC_ALLOWLIST_SHA256 = "19859654bee6fdc29034d8d3869a3577b0105c73a1911bc2842d7ba1d3857504"
ZIP_LOCKS = {
    "Astra-Sessions.zip": (64_018_937, "7728011bc57aaf74dbf16b51f8c560017257c2abf0234e7388622879f265822b"),
    "Guitar-Sessions.zip": (36_102_150, "4bb117426cab3c827dee428f038085b1d95ec9ab1eb163088bd72d3e5d49477c"),
}

TRACK_PROFILES = {
    "Steel": {"width": 0.046, "harmonics": 38, "release": 0.34},
    "Red": {"width": 0.046, "harmonics": 38, "release": 0.32},
    "Blue": {"width": 0.046, "harmonics": 38, "release": 0.32},
    "Twang": {"width": 0.036, "harmonics": 34, "release": 0.42},
    "Keys": {"width": 0.028, "harmonics": 22, "release": 0.24},
    "Bells": {"width": 0.022, "harmonics": 34, "release": 0.82},
    "Mallet": {"width": 0.021, "harmonics": 32, "release": 0.64},
    "Violin": {"width": 0.024, "harmonics": 32, "release": 0.42},
}
DEFAULT_PROFILE = {"width": 0.027, "harmonics": 28, "release": 0.38}

ASTRA_LEVELS = [
    {
        "privateId": "astra-shchedryk-industrial-full-v001",
        "publicId": "r4d-music-shchedryk-industrial-rev5-01",
        "calibrationId": "rev6-shchedryk-industrial-difficulty-v003",
        "roleTracks": ["Steel", "Keys", "Bells"],
        "title": "Shchedryk — Industrial Metal",
    },
    {
        "privateId": "astra-jingle-western-surf-full-v001",
        "publicId": "r4d-music-jingle-western-rev5-01",
        "calibrationId": "rev6-jingle-western-difficulty-v003",
        "roleTracks": ["Twang", "Trumpet", "Harmonica", "Organ"],
        "title": "Jingle Bells — Western to Surf Rock",
    },
    {
        "privateId": "astra-mozart-power-full-v001",
        "publicId": "r4d-music-mozart-power-rev5-01",
        "calibrationId": "rev6-mozart-power-difficulty-v003",
        "roleTracks": ["Red", "Blue"],
        "title": "Rondo alla turca — Power Metal",
    },
    {
        "privateId": "astra-mozart-orchestra-full-v001",
        "publicId": "r4d-music-mozart-orchestra-rev5-01",
        "calibrationId": "rev6-mozart-orchestra-difficulty-v003",
        "roleTracks": ["Oboe", "Clarinet", "Flute", "Trumpet", "Violin"],
        "title": "Rondo alla turca — Janissary Orchestra",
    },
    {
        "privateId": "astra-jingle-swing-full-v001",
        "publicId": "r4d-music-jingle-swing-rev5-01",
        "calibrationId": "rev6-jingle-swing-difficulty-v003",
        "roleTracks": ["Alto", "Muted"],
        "title": "Jingle Bells — Last Train Swing",
    },
    {
        "privateId": "astra-dog-polka-full-v001",
        "publicId": "r4d-music-dog-waltz-polka-rev5-01",
        "calibrationId": "rev6-dog-polka-difficulty-v003",
        "roleTracks": ["Reed", "Mallet", "Bassoon"],
        "title": "Flohwalzer — Circus Escape Polka",
    },
]

OLD_LEVELS = [
    ("mountain-king-slice", "rev6-mountain-king-difficulty-v003"),
    ("rondo-slice", "rev6-rondo-alla-turca-difficulty-v003"),
    ("wellerman-slice", "rev6-wellerman-difficulty-v003"),
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def stable_id(prefix: str, value: object) -> str:
    payload = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return f"{prefix}-{hashlib.sha256(payload).hexdigest()[:16]}"


def write_json(path: Path, value: object) -> dict:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"relativePath": path.name, "bytes": path.stat().st_size, "sha256": sha256(path)}


def stats(samples: np.ndarray) -> dict:
    peak = float(np.max(np.abs(samples))) if samples.size else 0.0
    rms = float(np.sqrt(np.mean(np.square(samples, dtype=np.float64)))) if samples.size else 0.0
    return {
        "peak": peak,
        "peakDbfs": round(20.0 * math.log10(peak), 3) if peak else None,
        "rms": rms,
        "rmsDbfs": round(20.0 * math.log10(rms), 3) if rms else None,
    }


def audio_record(path: Path, root: Path) -> dict:
    samples, rate = sf.read(path, dtype="float32", always_2d=True)
    info = sf.info(path)
    return {
        "relativePath": path.relative_to(root).as_posix(),
        "bytes": path.stat().st_size,
        "sha256": sha256(path),
        "sampleRate": rate,
        "channels": info.channels,
        "frames": info.frames,
        "durationSeconds": round(info.duration, 6),
        "format": info.format,
        "subtype": info.subtype,
        "stats": stats(samples),
    }


def normalize_tempos(items: list) -> list[tuple[float, float]]:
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


def role_events(score: dict, role_tracks: list[str], tempos: list[tuple[float, float]]) -> list[dict]:
    tracks = {track["name"]: track for track in score["tracks"]}
    events = []
    for track_name in role_tracks:
        profile = TRACK_PROFILES.get(track_name, DEFAULT_PROFILE)
        for beat, duration, midi, velocity in tracks[track_name].get("notes", []):
            start = beat_to_seconds(float(beat), tempos)
            end = beat_to_seconds(float(beat) + float(duration), tempos)
            record = {
                "track": track_name,
                "beat": float(beat),
                "durationBeats": float(duration),
                "startSeconds": start,
                "endSeconds": end,
                "durationSeconds": end - start,
                "releaseSeconds": profile["release"],
                "midi": int(midi),
                "velocity": int(velocity),
            }
            record["id"] = stable_id("attack", record)
            events.append(record)
    return sorted(events, key=lambda item: (item["startSeconds"], item["track"], item["midi"]))


def cluster_events(events: list[dict]) -> list[list[dict]]:
    clusters: list[list[dict]] = []
    for event in events:
        if not clusters or event["startSeconds"] - clusters[-1][0]["startSeconds"] > SIMULTANEOUS_SECONDS:
            clusters.append([event])
        else:
            clusters[-1].append(event)
    return clusters


def meaningful_moments(events: list[dict]) -> list[dict]:
    clusters = cluster_events(events)
    grouped: list[list[list[dict]]] = []
    for cluster in clusters:
        if not grouped:
            grouped.append([cluster])
            continue
        previous_start = grouped[-1][-1][0]["startSeconds"]
        group_start = grouped[-1][0][0]["startSeconds"]
        current_start = cluster[0]["startSeconds"]
        if current_start - previous_start < MIN_SEPARATE_TAP_SECONDS and current_start - group_start <= MAX_INTERNAL_MOTIF_SPAN_SECONDS:
            grouped[-1].append(cluster)
        else:
            grouped.append([cluster])

    moments = []
    for clusters_in_moment in grouped:
        flat = [event for cluster in clusters_in_moment for event in cluster]
        first = min(event["startSeconds"] for event in flat)
        last_release = max(event["endSeconds"] + event["releaseSeconds"] for event in flat)
        value = {
            "firstAttackSeconds": first,
            "lastAttackSeconds": max(event["startSeconds"] for event in flat),
            "lastReleaseSeconds": last_release,
            "events": flat,
            "rawAttackCount": len(clusters_in_moment),
        }
        value["id"] = stable_id("moment", {"attacks": [event["id"] for event in flat]})
        moments.append(value)
    return moments


def harmonic_template(frequencies: np.ndarray, event: dict) -> np.ndarray:
    profile = TRACK_PROFILES.get(event["track"], DEFAULT_PROFILE)
    fundamental = 440.0 * 2.0 ** ((event["midi"] - 69) / 12.0)
    result = np.zeros_like(frequencies, dtype=np.float32)
    for harmonic in range(1, profile["harmonics"] + 1):
        center = fundamental * harmonic
        if center >= SAMPLE_RATE / 2:
            break
        width = max(SAMPLE_RATE / FFT_SIZE * 1.35, center * profile["width"])
        result = np.maximum(result, np.exp(-0.5 * ((frequencies - center) / width) ** 2) / harmonic**0.12)
    return np.clip(result, 0.0, 1.0)


def temporal_envelope(center: float, event: dict, local_origin: float) -> float:
    start = event["startSeconds"] - local_origin
    end = event["endSeconds"] - local_origin
    release = event["releaseSeconds"]
    if center < start - 0.035 or center > end + release:
        return 0.0
    if center < start:
        return max(0.0, (center - (start - 0.035)) / 0.035)
    if center > end:
        return max(0.0, 1.0 - (center - end) / release)
    return 1.0


def decompose_phrase(samples: np.ndarray, local_origin: float, moments: list[dict]) -> tuple[list[np.ndarray], dict]:
    window = np.sqrt(np.hanning(FFT_SIZE).astype(np.float32))
    frequencies = np.fft.rfftfreq(FFT_SIZE, 1.0 / SAMPLE_RATE).astype(np.float32)
    pad = FFT_SIZE
    padded = np.pad(samples, ((pad, pad + FFT_SIZE), (0, 0)))
    outputs = [np.zeros_like(padded, dtype=np.float64) for _ in moments]
    norm = np.zeros(len(padded), dtype=np.float64)
    frame_count = 1 + (len(padded) - FFT_SIZE) // HOP
    cached = {event["id"]: harmonic_template(frequencies, event) for moment in moments for event in moment["events"]}

    for frame_index in range(frame_count):
        offset = frame_index * HOP
        center = (offset + FFT_SIZE / 2 - pad) / SAMPLE_RATE
        frame = padded[offset : offset + FFT_SIZE] * window[:, None]
        spectrum = np.fft.rfft(frame, axis=0)
        raw = []
        temporal_strengths = []
        for moment in moments:
            mask = np.zeros(len(frequencies), dtype=np.float32)
            temporal = 0.0
            for event in moment["events"]:
                envelope = temporal_envelope(center, event, local_origin)
                temporal = max(temporal, envelope)
                if envelope > 0:
                    mask = np.maximum(mask, cached[event["id"]] * envelope)
            raw.append(mask + temporal * 0.025)
            temporal_strengths.append(temporal)
        total = np.sum(raw, axis=0)
        uncovered = total < 1.0e-8
        if np.any(uncovered):
            centers = [
                (moment["firstAttackSeconds"] + moment["lastReleaseSeconds"]) / 2.0 - local_origin
                for moment in moments
            ]
            nearest = int(np.argmin([abs(center - value) for value in centers]))
            raw[nearest][uncovered] = 1.0
            total[uncovered] = 1.0
        for index, mask in enumerate(raw):
            component = np.fft.irfft(spectrum * (mask / total)[:, None], n=FFT_SIZE, axis=0) * window[:, None]
            outputs[index][offset : offset + FFT_SIZE] += component
        norm[offset : offset + FFT_SIZE] += window * window

    valid = norm > 1.0e-8
    for output in outputs:
        output[valid] /= norm[valid, None]
    components = [output[pad : pad + len(samples)].astype(np.float32) for output in outputs]
    residual = samples - np.sum(components, axis=0)
    source_rms = max(float(np.sqrt(np.mean(samples.astype(np.float64) ** 2))), 1.0e-20)
    residual_rms = max(float(np.sqrt(np.mean(residual.astype(np.float64) ** 2))), 1.0e-20)
    return components, {
        "partitionResidualPeak": float(np.max(np.abs(residual))),
        "partitionSnrDb": round(20.0 * math.log10(source_rms / residual_rms), 3),
    }


def split_pair(samples: np.ndarray, events: list[dict]) -> tuple[np.ndarray, np.ndarray, dict]:
    pitches = sorted({event["midi"] for event in events})
    boundary = (pitches[(len(pitches) - 1) // 2] + pitches[len(pitches) // 2]) / 2.0
    left_events = [event for event in events if event["midi"] <= boundary]
    right_events = [event for event in events if event["midi"] > boundary]
    if not left_events or not right_events:
        raise ValueError("Pair split requires two distinct pitch sides")
    window = np.sqrt(np.hanning(FFT_SIZE).astype(np.float32))
    frequencies = np.fft.rfftfreq(FFT_SIZE, 1.0 / SAMPLE_RATE).astype(np.float32)
    left_mask = np.maximum.reduce([harmonic_template(frequencies, event) for event in left_events]) + 0.015
    right_mask = np.maximum.reduce([harmonic_template(frequencies, event) for event in right_events]) + 0.015
    total = left_mask + right_mask
    pad = FFT_SIZE
    padded = np.pad(samples, ((pad, pad + FFT_SIZE), (0, 0)))
    left = np.zeros_like(padded, dtype=np.float64)
    right = np.zeros_like(padded, dtype=np.float64)
    norm = np.zeros(len(padded), dtype=np.float64)
    for offset in range(0, len(padded) - FFT_SIZE + 1, HOP):
        frame = padded[offset : offset + FFT_SIZE] * window[:, None]
        spectrum = np.fft.rfft(frame, axis=0)
        for destination, mask in ((left, left_mask), (right, right_mask)):
            component = np.fft.irfft(spectrum * (mask / total)[:, None], n=FFT_SIZE, axis=0) * window[:, None]
            destination[offset : offset + FFT_SIZE] += component
        norm[offset : offset + FFT_SIZE] += window * window
    valid = norm > 1.0e-8
    left[valid] /= norm[valid, None]
    right[valid] /= norm[valid, None]
    left = left[pad : pad + len(samples)].astype(np.float32)
    right = right[pad : pad + len(samples)].astype(np.float32)
    residual = samples - left - right
    return left, right, {
        "leftEventIds": [event["id"] for event in left_events],
        "rightEventIds": [event["id"] for event in right_events],
        "residualPeak": float(np.max(np.abs(residual))),
    }


def onset_ms(samples: np.ndarray) -> float | None:
    if not samples.size:
        return None
    envelope = np.max(np.abs(samples), axis=1)
    threshold = max(float(np.max(envelope)) * 0.01, 1.0e-5)
    indices = np.flatnonzero(envelope >= threshold)
    return round(float(indices[0]) * 1000.0 / SAMPLE_RATE, 3) if len(indices) else None


def frequency_ladder(coarse_records: list[dict]) -> list[dict]:
    splittable = [record for record in coarse_records if len(record["momentIds"]) > 1]
    splittable.sort(key=lambda item: (-(len(item["momentIds"]) - 1), item["id"]))
    result = []
    previous_actions = -1
    for level in range(1, 11):
        selected_count = round((level - 1) * len(splittable) / 9.0)
        selected = {item["id"] for item in splittable[:selected_count]}
        action_plan = []
        for record in coarse_records:
            ids = record["momentIds"] if record["id"] in selected else [record["id"]]
            action_plan.append({"sourceGroupId": record["id"], "actionIds": ids})
        count = sum(len(item["actionIds"]) for item in action_plan)
        if level > 1 and count <= previous_actions:
            raise ValueError("Frequency ladder failed to change on adjacent level")
        previous_actions = count
        result.append(
            {
                "level": level,
                "actionMomentCount": count,
                "splitSourceGroupCount": selected_count,
                "actionPlan": action_plan,
            }
        )
    return result


def coordination_profiles(pair_ids: list[str]) -> list[dict]:
    result = []
    for level in range(1, 11):
        pair_count = round((level - 1) * len(pair_ids) / 9.0)
        result.append(
            {
                "level": level,
                "sameHandRunLimit": 1 if level <= 3 else 2 if level <= 6 else 3 if level <= 8 else 4,
                "laneTransferIntensity": round((level - 1) / 9.0, 3),
                "enabledPairCandidateIds": pair_ids[:pair_count],
                "pairCandidateCount": pair_count,
                "pairFallback": "use authored repeats/transfers; never invent a second note",
            }
        )
    return result


def astra_tempo_levels() -> list[dict]:
    values = [70, 75, 80, 85, 90, 95, 100, 105, 110, 115]
    return [{"level": index + 1, "authorTempoPercent": value} for index, value in enumerate(values)]


def old_tempo_levels(minimum: int, maximum: int, default: int) -> list[dict]:
    values = sorted({round(minimum + index * (maximum - minimum) / 9.0) for index in range(10)} | {default})
    while len(values) > 10:
        removable = min((value for value in values if value not in (minimum, maximum, default)), key=lambda v: min(abs(v - x) for x in (minimum, maximum, default)))
        values.remove(removable)
    while len(values) < 10:
        for value in range(minimum, maximum + 1):
            if value not in values:
                values.append(value)
                break
        values.sort()
    return [{"level": index + 1, "bpm": value, "isOriginalDefault": value == default} for index, value in enumerate(values)]


def build_astra_level(config: dict, private_root: Path, source_locks: Path, public_root: Path, output_root: Path) -> dict:
    package_root = private_root / config["privateId"]
    package_path = package_root / "package.json"
    package = json.loads(package_path.read_text(encoding="utf-8"))
    score_path = source_locks / package["source"]["scoreRelativePath"]
    if sha256(score_path) != package["source"]["scoreSha256"]:
        raise ValueError(f"Score identity mismatch: {config['privateId']}")
    payload = json.loads(score_path.read_text(encoding="utf-8"))
    score = payload.get("score", payload)
    tempos = normalize_tempos(score["tempos"])
    events = role_events(score, config["roleTracks"], tempos)
    if len(events) != package["role"]["eventCount"]:
        raise ValueError(f"Role event count mismatch: {config['privateId']}")

    public_manifest_path = public_root / "assets" / "audio" / config["publicId"] / "manifest.json"
    public_manifest = json.loads(public_manifest_path.read_text(encoding="utf-8"))
    public_phrases = {item["id"]: item for item in public_manifest["phrases"]}
    level_root = output_root / "levels" / config["calibrationId"]
    subdivision_root = level_root / "subdivisions"
    pair_root = level_root / "pairs"
    coarse_records = []
    moment_records = []
    pair_records = []
    phrase_validation = []

    for group in package["tapRelativeGroups"]["groups"]:
        selected = [event for event in events if group["startBeat"] - 1.0e-7 <= event["beat"] < group["endBeat"] - 1.0e-7]
        moments = meaningful_moments(selected)
        public_phrase = public_phrases[group["id"]]
        source_audio = package_root / group["audio"]["relativePath"]
        if sha256(source_audio) != group["audio"]["sha256"]:
            raise ValueError(f"Private phrase identity mismatch: {config['privateId']} {group['id']}")
        local_origin = group["sourceFirstAttackSeconds"] - group["assetLeadingSecondsBeforeFirstAttack"]
        audio, rate = sf.read(source_audio, dtype="float32", always_2d=True)
        if rate != SAMPLE_RATE:
            raise ValueError("Unexpected phrase sample rate")
        components, partition = decompose_phrase(audio, local_origin, moments) if len(moments) > 1 else ([audio], {"partitionResidualPeak": 0.0, "partitionSnrDb": None})
        ids = []
        for index, (moment, component) in enumerate(zip(moments, components), 1):
            ids.append(moment["id"])
            first = max(0, round((moment["firstAttackSeconds"] - local_origin) * SAMPLE_RATE))
            last = min(len(component), max(first + 1, round((moment["lastReleaseSeconds"] - local_origin) * SAMPLE_RATE)))
            clip = component[first:last]
            if len(moments) > 1:
                path = subdivision_root / f"{group['id']}-moment-{index:02d}.wav"
                path.parent.mkdir(parents=True, exist_ok=True)
                sf.write(path, clip, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)
                audio_info = audio_record(path, output_root)
                mode = "new-subdivision-from-exact-player-role"
            else:
                audio_info = {
                    "mode": "reuse-public-v009-phrase",
                    "path": public_phrase["audio"]["path"],
                    "sha256": public_phrase["audio"]["sha256"],
                    "bytes": public_phrase["audio"]["bytes"],
                    "mime": public_phrase["audio"]["mime"],
                }
                mode = "reuse-public-v009-phrase"
            event_payload = [
                {
                    "id": event["id"],
                    "track": event["track"],
                    "beat": round(event["beat"], 6),
                    "attackSeconds": round(event["startSeconds"], 6),
                    "offsetSeconds": round(event["startSeconds"] - moment["firstAttackSeconds"], 6),
                    "durationSeconds": round(event["durationSeconds"], 6),
                    "midi": event["midi"],
                    "velocity": event["velocity"],
                }
                for event in moment["events"]
            ]
            authored_duration = max(event["durationSeconds"] for event in moment["events"])
            record = {
                "id": moment["id"],
                "sourceGroupId": group["id"],
                "firstAttackBeat": round(min(event["beat"] for event in moment["events"]), 6),
                "firstAttackSeconds": round(moment["firstAttackSeconds"], 6),
                "lastAttackSeconds": round(moment["lastAttackSeconds"], 6),
                "lastReleaseSeconds": round(moment["lastReleaseSeconds"], 6),
                "rawAttackCount": moment["rawAttackCount"],
                "eventCount": len(moment["events"]),
                "events": event_payload,
                "audioMode": mode,
                "audio": audio_info,
                "measuredAssetOnsetMilliseconds": onset_ms(clip),
                "holdEligibility": "candidate" if moment["rawAttackCount"] == 1 and authored_duration >= 0.75 else "ordinary-tap",
            }
            moment_records.append(record)

            first_cluster = cluster_events(moment["events"])[0]
            distinct_pitch_classes = sorted({event["midi"] % 12 for event in first_cluster})
            if moment["rawAttackCount"] == 1 and len(distinct_pitch_classes) >= 2:
                left, right, pair_check = split_pair(clip, first_cluster)
                left_path = pair_root / f"{group['id']}-moment-{index:02d}-left.wav"
                right_path = pair_root / f"{group['id']}-moment-{index:02d}-right.wav"
                left_path.parent.mkdir(parents=True, exist_ok=True)
                sf.write(left_path, left, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)
                sf.write(right_path, right, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)
                pair = {
                    "id": stable_id("pair", {"moment": moment["id"], "left": pair_check["leftEventIds"], "right": pair_check["rightEventIds"]}),
                    "momentId": moment["id"],
                    "attackSeconds": round(moment["firstAttackSeconds"], 6),
                    "left": {"eventIds": pair_check["leftEventIds"], "audio": audio_record(left_path, output_root)},
                    "right": {"eventIds": pair_check["rightEventIds"], "audio": audio_record(right_path, output_root)},
                    "sumResidualPeak": pair_check["residualPeak"],
                    "missingSideBehavior": "silent; the other side plays only its own part",
                }
                pair_records.append(pair)

        coarse_records.append(
            {
                "id": group["id"],
                "startBeat": group["startBeat"],
                "windowStartSeconds": round(beat_to_seconds(group["startBeat"], tempos), 6),
                "firstAttackSeconds": group["sourceFirstAttackSeconds"],
                "firstAttackOffsetFromWindowMilliseconds": round((group["sourceFirstAttackSeconds"] - beat_to_seconds(group["startBeat"], tempos)) * 1000.0, 3),
                "coarsePublicAudio": public_phrase["audio"],
                "momentIds": ids,
            }
        )
        phrase_validation.append({"sourceGroupId": group["id"], **partition, "momentCount": len(moments)})

    pair_ids = [item["id"] for item in pair_records]
    level = {
        "schema": "r4d.music-performance.rev6-difficulty-level.v1",
        "calibrationId": config["calibrationId"],
        "sourcePackageId": config["privateId"],
        "publicRuntimePackageId": config["publicId"],
        "title": config["title"],
        "sourcePackageSha256": sha256(package_path),
        "sourceScoreSha256": package["source"]["scoreSha256"],
        "sourcePlayerRoleSha256": package["browserDelivery"]["outputs"]["playerRole"]["sha256"],
        "tempoMap": package["tempoMap"],
        "tempoLevels": astra_tempo_levels(),
        "sourceGroups": coarse_records,
        "moments": moment_records,
        "pairCandidates": pair_records,
        "frequencyLevels": frequency_ladder(coarse_records),
        "coordinationLevels": coordination_profiles(pair_ids),
        "validation": {
            "roleEventCount": len(events),
            "coarseGroupCount": len(coarse_records),
            "playableMomentCount": len(moment_records),
            "pairCandidateCount": len(pair_records),
            "holdCandidateCount": sum(item["holdEligibility"] == "candidate" for item in moment_records),
            "maxPartitionResidualPeak": max(item["partitionResidualPeak"] for item in phrase_validation),
            "minPartitionSnrDb": min((item["partitionSnrDb"] for item in phrase_validation if item["partitionSnrDb"] is not None), default=None),
            "listeningPass": "NOT_CLAIMED",
        },
        "limitations": [
            "Subdivision audio is a complementary STFT partition of the exact rev5 player-role derivative, not recovered premaster stems.",
            "Pair sides are pitch-partition candidates and require independent listening before runtime publication.",
            "Human two-thumb reachability and phone latency are not claimed.",
        ],
    }
    manifest_path = level_root / "manifest.json"
    write_json(manifest_path, level)
    return {
        "calibrationId": config["calibrationId"],
        "manifestRelativePath": manifest_path.relative_to(output_root).as_posix(),
        "manifestSha256": sha256(manifest_path),
        "sourceGroupCount": len(coarse_records),
        "playableMomentCount": len(moment_records),
        "pairCandidateCount": len(pair_records),
        "holdCandidateCount": level["validation"]["holdCandidateCount"],
        "frequencyCounts": [item["actionMomentCount"] for item in level["frequencyLevels"]],
    }


def build_old_level(folder: str, calibration_id: str, rev2_root: Path, output_root: Path) -> dict:
    source_path = rev2_root / folder / "motif-events.json"
    source = json.loads(source_path.read_text(encoding="utf-8"))
    default_bpm = source["manualTempoBpm"]["default"]
    coarse = []
    moments = []
    hold_ids = []
    for action in source["actions"]:
        note_groups = []
        for note in action["notes"]:
            seconds = float(note["offsetBeats"]) * 60.0 / default_bpm
            if not note_groups or seconds - note_groups[-1][0]["offsetSeconds"] >= MIN_SEPARATE_TAP_SECONDS:
                note_groups.append([])
            item = {
                "midi": note["midi"],
                "note": note["note"],
                "offsetBeats": note["offsetBeats"],
                "offsetSeconds": round(seconds, 6),
                "durationBeats": note["durationBeats"],
                "velocity": note["velocity"],
                "articulation": note["articulation"],
            }
            note_groups[-1].append(item)
        ids = []
        for group in note_groups:
            moment_id = stable_id("moment", {"sourceAction": action["id"], "notes": group})
            ids.append(moment_id)
            record = {
                "id": moment_id,
                "sourceActionId": action["id"],
                "expectedBeat": round(action["expectedBeat"] + group[0]["offsetBeats"], 6),
                "expectedSecondsAtDefaultTempo": round((action["expectedBeat"] + group[0]["offsetBeats"]) * 60.0 / default_bpm, 6),
                "notes": group,
                "audioMode": "reuse-existing-event-scheduled-real-sampled-instrument",
                "holdEligibility": "explicit-hold" if action["type"] == "hold" else "ordinary-tap",
            }
            if action["type"] == "hold":
                hold_ids.append(moment_id)
            moments.append(record)
        coarse.append({"id": action["id"], "expectedBeat": action["expectedBeat"], "momentIds": ids})

    level = {
        "schema": "r4d.music-performance.rev6-difficulty-level.v1",
        "calibrationId": calibration_id,
        "sourcePackageId": source["packageId"],
        "title": source["piece"],
        "sourceMotifEventsSha256": sha256(source_path),
        "tempoMap": [{"beat": 0.0, "bpm": default_bpm, "sourceSeconds": 0.0}],
        "tempoLevels": old_tempo_levels(source["manualTempoBpm"]["minimum"], source["manualTempoBpm"]["maximum"], default_bpm),
        "sourceGroups": coarse,
        "moments": moments,
        "pairCandidates": [],
        "frequencyLevels": frequency_ladder(coarse),
        "coordinationLevels": coordination_profiles([]),
        "explicitHoldMomentIds": hold_ids,
        "validation": {
            "sourceEventCount": source["sourceSoloEventCount"],
            "coarseGroupCount": len(coarse),
            "playableMomentCount": len(moments),
            "pairCandidateCount": 0,
            "holdCandidateCount": len(hold_ids),
            "audioPath": "existing event-scheduled sampled instrument; no new render",
            "listeningPass": "NOT_CLAIMED",
        },
        "limitations": [
            "The authored solo line is monophonic; no fake pair is introduced.",
            "Coordination difficulty therefore uses hand repeats and lane transfers.",
            "Human two-thumb reachability and phone latency are not claimed.",
        ],
    }
    level_root = output_root / "levels" / calibration_id
    manifest_path = level_root / "manifest.json"
    write_json(manifest_path, level)
    return {
        "calibrationId": calibration_id,
        "manifestRelativePath": manifest_path.relative_to(output_root).as_posix(),
        "manifestSha256": sha256(manifest_path),
        "sourceGroupCount": len(coarse),
        "playableMomentCount": len(moments),
        "pairCandidateCount": 0,
        "holdCandidateCount": len(hold_ids),
        "frequencyCounts": [item["actionMomentCount"] for item in level["frequencyLevels"]],
    }


def build_risk_report(output_root: Path, level_records: list[dict]) -> dict:
    manifests = {}
    for record in level_records:
        path = output_root / record["manifestRelativePath"]
        manifests[record["calibrationId"]] = json.loads(path.read_text(encoding="utf-8"))

    shchedryk = manifests["rev6-shchedryk-industrial-difficulty-v003"]
    theme = [moment for moment in shchedryk["moments"] if 8.5 <= moment["firstAttackSeconds"] <= 10.13]
    swing = manifests["rev6-jingle-swing-difficulty-v003"]
    shifted = [group for group in swing["sourceGroups"] if group["firstAttackOffsetFromWindowMilliseconds"] >= 100.0]
    polka = manifests["rev6-dog-polka-difficulty-v003"]
    pickup = min(polka["sourceGroups"], key=lambda item: item["startBeat"])
    mozart = manifests["rev6-mozart-orchestra-difficulty-v003"]
    transition = [
        moment
        for moment in mozart["moments"]
        if 7.5 <= moment["firstAttackSeconds"] <= 9.2
    ]
    western = manifests["rev6-jingle-western-difficulty-v003"]
    western_transition = [moment for moment in western["moments"] if 31.0 <= moment["firstAttackSeconds"] <= 34.5]

    report = {
        "schema": "r4d.music-performance.rev6-risk-slice.v1",
        "riskSliceId": "music-rev6-difficulty-risk-v003",
        "shchedrykTheme": {
            "expectedRecognizableMomentCount": 4,
            "moments": theme,
            "pass": len(theme) == 4,
            "doublingDecision": "same-pitch Steel/Keys/Bells is one action, not a pair",
        },
        "jingleSwingAttackAlignment": {
            "shiftedSourceGroupCountAtLeast100ms": len(shifted),
            "groups": shifted,
            "expectedFromProductBrief": 24,
            "pass": len(shifted) == 24,
        },
        "polkaPickup": {
            "sourceGroup": pickup,
            "pass": abs(pickup["startBeat"] - 6.0) < 1.0e-6 and pickup["firstAttackOffsetFromWindowMilliseconds"] > 700.0,
            "runtimeExpectedMoment": "firstAttackSeconds/first authored attack beat, never window start beat",
        },
        "instrumentRoleTransition": {
            "mozartOrchestra": transition,
            "jingleWestern": western_transition,
            "pass": len({event["track"] for moment in transition for event in moment["events"]}) >= 2,
        },
        "audioMethod": "new subdivisions are STFT partitions of exact rev5 player-role phrase WAVs; no new instruments or master transcode",
        "listeningPass": "NOT_CLAIMED",
        "phonePass": "NOT_CLAIMED",
    }
    risk_root = output_root.parent / "risk-slice-v003"
    risk_path = risk_root / "risk-slice.json"
    write_json(risk_path, report)
    return {
        "riskSliceId": report["riskSliceId"],
        "manifestRelativeToRev6Root": risk_path.relative_to(output_root.parent).as_posix(),
        "manifestSha256": sha256(risk_path),
        "checks": {
            "shchedryk": report["shchedrykTheme"]["pass"],
            "jingleSwing": report["jingleSwingAttackAlignment"]["pass"],
            "polka": report["polkaPickup"]["pass"],
            "roleTransition": report["instrumentRoleTransition"]["pass"],
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("astra_source_zip_root", type=Path)
    parser.add_argument("astra_source_locks", type=Path)
    parser.add_argument("private_full_six_root", type=Path)
    parser.add_argument("public_v009_collection_root", type=Path)
    parser.add_argument("rev2_repo_root", type=Path)
    parser.add_argument("rev6_output_root", type=Path)
    args = parser.parse_args()

    for name, (size, expected_hash) in ZIP_LOCKS.items():
        path = args.astra_source_zip_root / name
        if path.stat().st_size != size or sha256(path) != expected_hash:
            raise ValueError(f"ZIP identity mismatch: {name}")
    aggregate_path = args.private_full_six_root / "full-six-manifest.json"
    if sha256(aggregate_path) != PRIVATE_AGGREGATE_SHA256:
        raise ValueError("Private full-six aggregate identity mismatch")
    allowlist_path = args.public_v009_collection_root / "PUBLIC-ASSET-ALLOWLIST.json"
    if sha256(allowlist_path) != PUBLIC_ALLOWLIST_SHA256:
        raise ValueError("Public v009 collection identity mismatch")

    calibration_root = args.rev6_output_root / "calibration-v003"
    risk_root = args.rev6_output_root / "risk-slice-v003"
    if calibration_root.exists() or risk_root.exists():
        raise ValueError("Refusing to overwrite an existing rev6 calibration/risk package")
    calibration_root.mkdir(parents=True)

    records = []
    for config in ASTRA_LEVELS:
        records.append(build_astra_level(config, args.private_full_six_root, args.astra_source_locks, args.public_v009_collection_root, calibration_root))
    for folder, calibration_id in OLD_LEVELS:
        records.append(build_old_level(folder, calibration_id, args.rev2_repo_root, calibration_root))
    risk = build_risk_report(calibration_root, records)

    audio_files = list(calibration_root.rglob("*.wav"))
    aggregate = {
        "schema": "r4d.music-performance.rev6-difficulty-collection.v1",
        "collectionId": "music-rev6-nine-level-difficulty-v003",
        "cardCommit": "c6f9bc0f006efb2260196a164cd6c7cb75fee6c2",
        "productBriefCommit": "2ee3dccc61075a0c1639ccd25ced227d60094974",
        "inputLocks": {
            "sourceZips": {name: {"bytes": size, "sha256": digest} for name, (size, digest) in ZIP_LOCKS.items()},
            "privateFullSixAggregateSha256": PRIVATE_AGGREGATE_SHA256,
            "publicV009AllowlistSha256": PUBLIC_ALLOWLIST_SHA256,
        },
        "levelCount": len(records),
        "levels": records,
        "riskSlice": risk,
        "newAudioFileCount": len(audio_files),
        "newAudioBytes": sum(path.stat().st_size for path in audio_files),
        "audioPolicy": "Only new Astra subdivisions/pair sides; coarse v009 assets and rev2 sampled instruments are reused by identity.",
        "listeningPass": "NOT_CLAIMED",
        "phonePass": "NOT_CLAIMED",
    }
    aggregate_path = calibration_root / "collection.json"
    write_json(aggregate_path, aggregate)
    print(
        json.dumps(
            {
                "collectionId": aggregate["collectionId"],
                "collectionManifestSha256": sha256(aggregate_path),
                "riskSliceSha256": risk["manifestSha256"],
                "levelCount": len(records),
                "newAudioFileCount": aggregate["newAudioFileCount"],
                "newAudioBytes": aggregate["newAudioBytes"],
                "levels": records,
                "riskChecks": risk["checks"],
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
