#!/usr/bin/env python3
"""Build private, full-length Astra player/backing packages from locked masters.

The builder keeps each exact supplied master as the sole audible source. Authored
score events define a time/frequency ownership mask for the player's changing
role. The backing is the complementary signal, not a rerender through GM. Full
PCM WAV derivatives, tap-relative player phrases, tempo maps, anchors, hashes,
and measured limitations stay under the private K: package root.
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
OUTPUT_SUBTYPE = "PCM_24"
GROUP_BEATS = 2.0


LEVELS = [
    {
        "id": "astra-shchedryk-industrial-full-v001",
        "title": "Shchedryk — Industrial Metal",
        "source": "guitar/FLAC/Shchedryk-Industrial.flac",
        "score": "guitar/Project/heavy/built/panzer.json",
        "roleTracks": ["Steel", "Keys", "Bells"],
        "roleSpotlights": [
            [2.2, 8.5, ["Bells"], "bell introduction"],
            [8.5, 34.8, ["Steel", "Keys", "Bells"], "heavy theme and doubling"],
            [34.8, 53.25, ["Keys", "Bells"], "keyboard/bell role while Steel is silent"],
            [53.25, 84.9, ["Steel", "Keys", "Bells"], "heavy return and ending"],
        ],
        "anchors": [
            {"id": "doubling-09s", "range": [8.5, 12.0], "required": ["Steel", "Keys", "Bells"], "minEvents": 8},
            {"id": "role-transfer-34-53s", "range": [34.0, 53.25], "required": ["Keys", "Bells"], "forbidden": ["Steel"], "minEvents": 30},
            {"id": "heavy-return", "range": [53.25, 57.0], "required": ["Steel", "Keys"], "minEvents": 6},
        ],
        "rhythmStem": "guitar/Guitars/Shchedryk-Industrial-gtrs.flac",
        "rhythmRanges": [[7.5, 34.8], [44.0, 84.0]],
    },
    {
        "id": "astra-jingle-western-surf-full-v001",
        "title": "Jingle Bells — Western to Surf Rock",
        "source": "guitar/FLAC/Jingle-Western.flac",
        "score": "guitar/Project/heavy/built/surf.json",
        "roleTracks": ["Twang", "Trumpet", "Harmonica", "Organ"],
        "roleSpotlights": [
            [0.0, 31.8, ["Twang", "Harmonica", "Trumpet"], "western lead exchange"],
            [31.8, 52.0, ["Twang", "Organ", "Trumpet"], "surf transition"],
            [52.0, 57.5, ["Twang"], "grouped surf tremolo"],
            [57.5, 64.4, ["Twang"], "surf ending"],
        ],
        "anchors": [
            {"id": "western-to-surf-32s", "range": [31.0, 39.0], "required": ["Twang", "Organ"], "minEvents": 30},
            {"id": "grouped-tremolo-52-57s", "range": [52.0, 57.5], "required": ["Twang"], "minEvents": 45, "maxMinGapMs": 100.0},
        ],
    },
    {
        "id": "astra-mozart-power-full-v001",
        "title": "Rondo alla turca — Power Metal",
        "source": "guitar/FLAC/Mozart-Power.flac",
        "score": "guitar/Project/heavy/built/gallop.json",
        "roleTracks": ["Red", "Blue"],
        "roleSpotlights": [
            [0.0, 101.2, ["Red", "Blue"], "continuous Red/Blue lead handoff"],
        ],
        "anchors": [
            {"id": "rapid-opening", "range": [0.4, 4.0], "required": ["Red"], "minEvents": 20, "maxMinGapMs": 110.0},
            {"id": "red-blue-transfer", "range": [0.4, 12.0], "required": ["Red", "Blue"], "minEvents": 60},
        ],
    },
    {
        "id": "astra-mozart-orchestra-full-v001",
        "title": "Rondo alla turca — Janissary Orchestra",
        "source": "astra/FLAC/01-Mozart-Orchestra.flac",
        "score": "astra/Project/build/mozart-a.json",
        "roleTracks": ["Oboe", "Clarinet", "Flute", "Trumpet", "Violin"],
        "roleSpotlights": [
            [0.0, 8.1, ["Oboe"], "march introduction on oboe"],
            [8.1, 15.6, ["Clarinet"], "clarinet handoff"],
            [15.6, 23.5, ["Flute"], "flute handoff"],
            [23.5, 31.5, ["Trumpet", "Oboe"], "trumpet march handoff"],
            [31.5, 124.5, ["Violin", "Clarinet", "Flute", "Trumpet", "Oboe"], "orchestral lead exchanges and ending"],
        ],
        "anchors": [
            {"id": "oboe-introduction", "range": [0.0, 8.1], "required": ["Oboe"], "minEvents": 30},
            {"id": "clarinet-08s", "range": [8.1, 15.7], "required": ["Clarinet"], "minEvents": 30},
            {"id": "flute-16s", "range": [15.6, 23.6], "required": ["Flute"], "minEvents": 30},
            {"id": "trumpet-24s", "range": [23.5, 31.6], "required": ["Trumpet"], "minEvents": 25},
        ],
    },
    {
        "id": "astra-jingle-swing-full-v001",
        "title": "Jingle Bells — Last Train Swing",
        "source": "astra/FLAC/03-Jingle-Swing.flac",
        "score": "astra/Project/build/jingle-a.json",
        "roleTracks": ["Alto", "Muted"],
        "roleSpotlights": [
            [5.5, 17.0, ["Alto"], "alto saxophone phrase"],
            [17.0, 28.5, ["Muted"], "muted trumpet phrase"],
            [28.5, 40.0, ["Alto"], "alto return"],
            [40.0, 48.5, ["Muted"], "muted trumpet return"],
            [48.5, 59.9, ["Alto", "Muted"], "shared ending"],
        ],
        "anchors": [
            {"id": "alto-06s", "range": [5.5, 17.0], "required": ["Alto"], "minEvents": 20, "minDistinctGaps": 3},
            {"id": "muted-17s", "range": [17.0, 28.5], "required": ["Muted"], "minEvents": 25, "minDistinctGaps": 3},
        ],
    },
    {
        "id": "astra-dog-polka-full-v001",
        "title": "Flohwalzer — Circus Escape Polka",
        "source": "astra/FLAC/05-Polka.flac",
        "score": "astra/Project/build/dog-a.json",
        "roleTracks": ["Reed", "Mallet", "Bassoon"],
        "roleSpotlights": [
            [4.0, 12.4, ["Reed", "Bassoon"], "reed/bassoon entrance"],
            [12.4, 28.0, ["Mallet", "Bassoon"], "xylophone feature"],
            [28.0, 38.0, ["Reed", "Bassoon"], "reed return"],
            [38.0, 51.7, ["Reed", "Mallet"], "accelerando, rests, and final point"],
        ],
        "anchors": [
            {"id": "xylophone-12s", "range": [12.0, 28.0], "required": ["Mallet"], "minEvents": 80},
            {"id": "accelerando-38-49s", "range": [38.0, 49.0], "required": ["Reed", "Mallet"], "minEvents": 60, "minDistinctGaps": 3},
            {"id": "final-point", "range": [47.0, 51.7], "required": ["Reed", "Mallet"], "minEvents": 4},
        ],
    },
]


TRACK_PROFILES = {
    "Steel": {"width": 0.046, "harmonics": 38, "strength": 0.995, "release": 0.34},
    "Red": {"width": 0.046, "harmonics": 38, "strength": 0.995, "release": 0.32},
    "Blue": {"width": 0.046, "harmonics": 38, "strength": 0.995, "release": 0.32},
    "Twang": {"width": 0.036, "harmonics": 34, "strength": 0.985, "release": 0.42},
    "Keys": {"width": 0.028, "harmonics": 22, "strength": 0.96, "release": 0.24},
    "Bells": {"width": 0.022, "harmonics": 34, "strength": 0.975, "release": 0.82},
    "Mallet": {"width": 0.021, "harmonics": 32, "strength": 0.975, "release": 0.64},
    "Violin": {"width": 0.024, "harmonics": 32, "strength": 0.975, "release": 0.42},
}

DEFAULT_PROFILE = {"width": 0.027, "harmonics": 28, "strength": 0.975, "release": 0.38}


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
    peak = float(np.max(np.abs(samples))) if len(samples) else 0.0
    rms = float(np.sqrt(np.mean(np.square(samples, dtype=np.float64)))) if len(samples) else 0.0
    return {"peak": peak, "peakDbfs": dbfs(peak), "rms": rms, "rmsDbfs": dbfs(rms)}


def file_record(path: Path) -> dict:
    info = sf.info(path)
    data, rate = sf.read(path, dtype="float32", always_2d=True)
    return {
        "relativePath": path.name if path.parent.name != "player-motifs" else f"player-motifs/{path.name}",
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


def role_events(score: dict, role_tracks: list[str], tempos: list[tuple[float, float]]) -> list[dict]:
    tracks = {track["name"]: track for track in score["tracks"]}
    events = []
    for track_name in role_tracks:
        if track_name not in tracks:
            raise ValueError(f"Missing authored role track: {track_name}")
        profile = TRACK_PROFILES.get(track_name, DEFAULT_PROFILE)
        for beat, duration, midi, velocity in tracks[track_name].get("notes", []):
            start = beat_to_seconds(float(beat), tempos)
            end = beat_to_seconds(float(beat) + float(duration), tempos)
            events.append(
                {
                    "track": track_name,
                    "beat": float(beat),
                    "durationBeats": float(duration),
                    "startSeconds": start,
                    "endSeconds": end,
                    "durationSeconds": end - start,
                    "midi": int(midi),
                    "velocity": int(velocity),
                    "releaseSeconds": profile["release"],
                }
            )
    events.sort(key=lambda item: (item["startSeconds"], item["track"], item["midi"]))
    return events


def build_groups(events: list[dict]) -> list[dict]:
    grouped: dict[float, list[dict]] = {}
    for event in events:
        start_beat = math.floor((event["beat"] + 1.0e-7) / GROUP_BEATS) * GROUP_BEATS
        grouped.setdefault(start_beat, []).append(event)
    groups = []
    for index, start_beat in enumerate(sorted(grouped), 1):
        items = grouped[start_beat]
        first_attack = min(item["startSeconds"] for item in items)
        last_release = max(item["endSeconds"] + item["releaseSeconds"] for item in items)
        groups.append(
            {
                "id": f"phrase-{index:03d}",
                "startBeat": start_beat,
                "endBeat": start_beat + GROUP_BEATS,
                "sourceFirstAttackSeconds": first_attack,
                "sourceLastReleaseSeconds": last_release,
                "tracks": sorted({item["track"] for item in items}),
                "events": items,
            }
        )
    return groups


def anchor_report(anchor: dict, events: list[dict], groups: list[dict], audio: dict[str, np.ndarray]) -> dict:
    start, end = anchor["range"]
    selected = [event for event in events if start <= event["startSeconds"] < end]
    counts = {track: sum(event["track"] == track for event in selected) for track in sorted({event["track"] for event in selected})}
    onsets = sorted({round(event["startSeconds"], 6) for event in selected})
    gaps_ms = [round((right - left) * 1000.0, 3) for left, right in zip(onsets, onsets[1:])]
    distinct_gaps = len({round(gap, 1) for gap in gaps_ms})
    first = max(0, round(start * SAMPLE_RATE))
    last = min(len(audio["full"]), round(end * SAMPLE_RATE))
    required_ok = all(counts.get(track, 0) > 0 for track in anchor.get("required", []))
    forbidden_ok = all(counts.get(track, 0) == 0 for track in anchor.get("forbidden", []))
    event_ok = len(selected) >= anchor.get("minEvents", 0)
    gap_ok = not anchor.get("maxMinGapMs") or (gaps_ms and min(gaps_ms) <= anchor["maxMinGapMs"])
    distinct_ok = distinct_gaps >= anchor.get("minDistinctGaps", 0)
    return {
        "id": anchor["id"],
        "rangeSeconds": anchor["range"],
        "requiredTracks": anchor.get("required", []),
        "forbiddenTracks": anchor.get("forbidden", []),
        "eventCount": len(selected),
        "trackEventCounts": counts,
        "uniqueOnsetCount": len(onsets),
        "minInterOnsetMs": min(gaps_ms) if gaps_ms else None,
        "medianInterOnsetMs": round(float(np.median(gaps_ms)), 3) if gaps_ms else None,
        "distinctInterOnsetGapCountAt0_1ms": distinct_gaps,
        "groups": [group["id"] for group in groups if start <= group["sourceFirstAttackSeconds"] < end],
        "fullStats": stats(audio["full"][first:last]),
        "playerStats": stats(audio["player"][first:last]),
        "backingStats": stats(audio["backing"][first:last]),
        "structuralPass": bool(required_ok and forbidden_ok and event_ok and gap_ok and distinct_ok),
        "listeningPass": "NOT_CLAIMED",
    }


def build_level(config: dict, source_root: Path, output_root: Path) -> dict:
    package_root = output_root / config["id"]
    package_root.mkdir(parents=True, exist_ok=True)
    source_path = source_root / config["source"]
    score_path = source_root / config["score"]
    payload = json.loads(score_path.read_text(encoding="utf-8"))
    score = payload.get("score", payload)
    tempos = normalize_tempos(score["tempos"])
    events = role_events(score, config["roleTracks"], tempos)
    groups = build_groups(events)

    source, rate = sf.read(source_path, dtype="float32", always_2d=True)
    if rate != SAMPLE_RATE or source.shape[1] != 2:
        raise ValueError(f"Expected 44.1 kHz stereo source: {source_path}")
    rhythm = None
    rhythm_path = source_root / config["rhythmStem"] if config.get("rhythmStem") else None
    if rhythm_path:
        rhythm, rhythm_rate = sf.read(rhythm_path, dtype="float32", always_2d=True)
        if rhythm_rate != SAMPLE_RATE or rhythm.shape != source.shape:
            raise ValueError("Rhythm stem must be exactly aligned with the source master")

    window = np.sqrt(np.hanning(FFT_SIZE).astype(np.float32))
    frequencies = np.fft.rfftfreq(FFT_SIZE, 1.0 / SAMPLE_RATE).astype(np.float32)

    @lru_cache(maxsize=None)
    def harmonic_template(track_name: str, midi: int) -> np.ndarray:
        profile = TRACK_PROFILES.get(track_name, DEFAULT_PROFILE)
        fundamental = 440.0 * 2.0 ** ((midi - 69) / 12.0)
        mask = np.zeros_like(frequencies)
        for harmonic in range(1, profile["harmonics"] + 1):
            center = fundamental * harmonic
            if center >= SAMPLE_RATE / 2:
                break
            width = max(SAMPLE_RATE / FFT_SIZE * 1.35, center * profile["width"])
            exponent = 0.055 if track_name in ("Steel", "Red", "Blue") else 0.16
            weight = profile["strength"] / harmonic**exponent
            mask = np.maximum(mask, weight * np.exp(-0.5 * ((frequencies - center) / width) ** 2))
        return np.clip(mask, 0.0, 1.0).astype(np.float32)

    pad = FFT_SIZE
    padded = np.pad(source, ((pad, pad + FFT_SIZE), (0, 0)))
    player_ola = np.zeros_like(padded, dtype=np.float64)
    norm = np.zeros(len(padded), dtype=np.float64)
    frame_count = 1 + (len(padded) - FFT_SIZE) // HOP
    active_by_frame: list[list[int]] = [[] for _ in range(frame_count)]
    for event_index, event in enumerate(events):
        first_time = event["startSeconds"] - 0.035
        last_time = event["endSeconds"] + event["releaseSeconds"]
        first_frame = max(0, math.floor((first_time * SAMPLE_RATE + pad - FFT_SIZE / 2) / HOP) - 1)
        last_frame = min(frame_count - 1, math.ceil((last_time * SAMPLE_RATE + pad - FFT_SIZE / 2) / HOP) + 1)
        for frame_index in range(first_frame, last_frame + 1):
            active_by_frame[frame_index].append(event_index)

    owned_full_energy = 0.0
    owned_backing_energy = 0.0
    mask_coverages = []
    for frame_index in range(frame_count):
        offset = frame_index * HOP
        center_seconds = (offset + FFT_SIZE / 2 - pad) / SAMPLE_RATE
        mask = np.zeros(len(frequencies), dtype=np.float32)
        for event_index in active_by_frame[frame_index]:
            event = events[event_index]
            if center_seconds < event["startSeconds"]:
                envelope = (center_seconds - (event["startSeconds"] - 0.035)) / 0.035
            elif center_seconds > event["endSeconds"]:
                envelope = 1.0 - (center_seconds - event["endSeconds"]) / event["releaseSeconds"]
            else:
                envelope = 1.0
            if envelope <= 0:
                continue
            mask = np.maximum(mask, harmonic_template(event["track"], event["midi"]) * min(1.0, envelope))

        frame = padded[offset : offset + FFT_SIZE] * window[:, None]
        spectrum = np.fft.rfft(frame, axis=0)
        player_spectrum = spectrum * mask[:, None]
        backing_spectrum = spectrum * (1.0 - mask[:, None])
        player_frame = np.fft.irfft(player_spectrum, n=FFT_SIZE, axis=0) * window[:, None]
        player_ola[offset : offset + FFT_SIZE] += player_frame
        norm[offset : offset + FFT_SIZE] += window * window
        owned = mask >= 0.5
        if np.any(owned):
            owned_full_energy += float(np.sum(np.abs(spectrum[owned]) ** 2))
            owned_backing_energy += float(np.sum(np.abs(backing_spectrum[owned]) ** 2))
        mask_coverages.append(float(np.mean(mask)))

    valid = norm > 1.0e-8
    player_ola[valid] /= norm[valid, None]
    player = player_ola[pad : pad + len(source)].astype(np.float32)
    backing = (source - player).astype(np.float32)

    rhythm_evidence = None
    if rhythm is not None:
        indices = np.concatenate(
            [np.arange(round(start * SAMPLE_RATE), round(end * SAMPLE_RATE)) for start, end in config["rhythmRanges"]]
        )
        player_region = player[indices].astype(np.float64).ravel()
        rhythm_region = rhythm[indices].astype(np.float64).ravel()
        alpha = float(np.dot(player_region, rhythm_region) / np.dot(rhythm_region, rhythm_region))
        projection = rhythm * alpha
        player = (player - projection).astype(np.float32)
        backing = (backing + projection).astype(np.float32)

        def corr(left: np.ndarray, right: np.ndarray) -> float:
            left = left.astype(np.float64).ravel()
            right = right.astype(np.float64).ravel()
            return float(np.dot(left, right) / math.sqrt(np.dot(left, left) * np.dot(right, right)))

        full_projection = float(np.dot(source[indices].astype(np.float64).ravel(), rhythm_region))
        backing_projection = float(np.dot(backing[indices].astype(np.float64).ravel(), rhythm_region))
        player_projection = float(np.dot(player[indices].astype(np.float64).ravel(), rhythm_region))
        rhythm_evidence = {
            "sourceSha256": sha256(rhythm_path),
            "rangesSeconds": config["rhythmRanges"],
            "transferAlpha": alpha,
            "fullCorrelation": round(corr(source[indices], rhythm[indices]), 6),
            "backingCorrelation": round(corr(backing[indices], rhythm[indices]), 6),
            "playerCorrelation": round(corr(player[indices], rhythm[indices]), 6),
            "backingProjectionRetentionRatio": round(backing_projection / full_projection, 6),
            "playerProjectionShareRatio": round(player_projection / full_projection, 6),
        }

    in_memory_residual = source - player - backing
    outputs = {
        "fullReference": package_root / "full-reference.wav",
        "playerRole": package_root / "player-role.wav",
        "backing": package_root / "backing.wav",
    }
    sf.write(outputs["fullReference"], source, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)
    sf.write(outputs["playerRole"], player, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)
    sf.write(outputs["backing"], backing, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)

    motif_root = package_root / "player-motifs"
    motif_root.mkdir(parents=True, exist_ok=True)
    motif_records = []
    for group in groups:
        clip_start = max(0.0, group["sourceFirstAttackSeconds"] - 0.005)
        clip_end = min(len(player) / SAMPLE_RATE, group["sourceLastReleaseSeconds"])
        if len(player) / SAMPLE_RATE - group["sourceFirstAttackSeconds"] < 5.0:
            clip_end = len(player) / SAMPLE_RATE
        first_sample = round(clip_start * SAMPLE_RATE)
        last_sample = max(first_sample + 1, round(clip_end * SAMPLE_RATE))
        clip = player[first_sample:last_sample]
        motif_path = motif_root / f"{group['id']}.wav"
        sf.write(motif_path, clip, SAMPLE_RATE, subtype=OUTPUT_SUBTYPE)
        motif_records.append(
            {
                "id": group["id"],
                "startBeat": group["startBeat"],
                "endBeat": group["endBeat"],
                "sourceFirstAttackSeconds": round(group["sourceFirstAttackSeconds"], 6),
                "sourceLastReleaseSeconds": round(group["sourceLastReleaseSeconds"], 6),
                "assetLeadingSecondsBeforeFirstAttack": round(group["sourceFirstAttackSeconds"] - clip_start, 6),
                "tracks": group["tracks"],
                "eventCount": len(group["events"]),
                "events": [
                    {
                        "track": event["track"],
                        "relativeAttackSeconds": round(event["startSeconds"] - group["sourceFirstAttackSeconds"], 6),
                        "durationSeconds": round(event["durationSeconds"], 6),
                        "midi": event["midi"],
                        "velocity": event["velocity"],
                    }
                    for event in group["events"]
                ],
                "audio": file_record(motif_path),
            }
        )

    written_full, _ = sf.read(outputs["fullReference"], dtype="float32", always_2d=True)
    written_player, _ = sf.read(outputs["playerRole"], dtype="float32", always_2d=True)
    written_backing, _ = sf.read(outputs["backing"], dtype="float32", always_2d=True)
    written_residual = written_full - written_player - written_backing
    audio = {"full": written_full, "player": written_player, "backing": written_backing}
    anchors = [anchor_report(anchor, events, groups, audio) for anchor in config["anchors"]]
    long_notes = sorted((event for event in events if event["durationSeconds"] >= 0.75), key=lambda item: item["durationSeconds"], reverse=True)
    tempo_map = [
        {"beat": beat, "bpm": bpm, "sourceSeconds": round(beat_to_seconds(beat, tempos), 6)}
        for beat, bpm in tempos
    ]
    group_durations = [record["audio"]["durationSeconds"] for record in motif_records]
    group_internal_spans = [
        max((event["relativeAttackSeconds"] for event in record["events"]), default=0.0)
        for record in motif_records
    ]
    role_active = np.zeros(len(source), dtype=bool)
    for event in events:
        first = max(0, round(event["startSeconds"] * SAMPLE_RATE))
        last = min(len(source), round((event["endSeconds"] + event["releaseSeconds"]) * SAMPLE_RATE))
        role_active[first:last] = True
    active_full = stats(source[role_active])
    active_player = stats(player[role_active])
    active_backing = stats(backing[role_active])
    package = {
        "schemaVersion": 1,
        "packageId": config["id"],
        "title": config["title"],
        "cardCommit": "d482da3d2231d2e5290461fda63c54274d04535f",
        "publicationRights": "BLOCKED_PENDING_WRITTEN_PERMISSION",
        "privatePackage": True,
        "runtimeIntegrated": False,
        "source": {
            "masterRelativePath": config["source"],
            "masterSha256": sha256(source_path),
            "scoreRelativePath": config["score"],
            "scoreSha256": sha256(score_path),
            "durationSeconds": round(len(source) / SAMPLE_RATE, 6),
            "sampleRate": SAMPLE_RATE,
            "channels": 2,
        },
        "browserDelivery": {
            "format": "RIFF/WAVE PCM 24-bit stereo 44.1 kHz",
            "webAudioDecodeCompatible": True,
            "networkFreeAfterPreload": True,
            "outputs": {name: file_record(path) for name, path in outputs.items()},
        },
        "tempoMap": tempo_map,
        "role": {
            "tracks": config["roleTracks"],
            "spotlights": [
                {"startSeconds": start, "endSeconds": end, "tracks": tracks, "label": label}
                for start, end, tracks, label in config["roleSpotlights"]
            ],
            "eventCount": len(events),
            "firstAttackSeconds": round(min(event["startSeconds"] for event in events), 6),
            "lastAttackSeconds": round(max(event["startSeconds"] for event in events), 6),
            "lastReleaseSeconds": round(max(event["endSeconds"] + event["releaseSeconds"] for event in events), 6),
            "tailAfterLastAttackSeconds": round(len(source) / SAMPLE_RATE - max(event["startSeconds"] for event in events), 6),
            "longNoteThresholdSeconds": 0.75,
            "longNoteCount": len(long_notes),
            "longestNotes": [
                {
                    "track": event["track"],
                    "startSeconds": round(event["startSeconds"], 6),
                    "durationSeconds": round(event["durationSeconds"], 6),
                    "midi": event["midi"],
                }
                for event in long_notes[:12]
            ],
        },
        "tapRelativeGroups": {
            "groupBeatSpan": GROUP_BEATS,
            "count": len(motif_records),
            "maxAssetDurationSeconds": round(max(group_durations), 6),
            "maxInternalAttackSpanSeconds": round(max(group_internal_spans), 6),
            "missBehavior": "silent; never queued or caught up by the next tap",
            "attackTiming": "asset is started by the actual tap; internal attacks retain authored source offsets",
            "isolationMethod": "source-time slices of the complementary player-role stem; adjacent release/bleed is measured but no complete solo remains in backing",
            "groups": motif_records,
        },
        "anchors": anchors,
        "validation": {
            "allAnchorsStructuralPass": all(anchor["structuralPass"] for anchor in anchors),
            "listeningPass": "NOT_CLAIMED",
            "inMemoryComplementResidualPeak": float(np.max(np.abs(in_memory_residual))),
            "inMemoryComplementResidualRms": float(np.sqrt(np.mean(in_memory_residual.astype(np.float64) ** 2))),
            "writtenPcm24ComplementResidualPeak": float(np.max(np.abs(written_residual))),
            "writtenPcm24ComplementResidualRms": float(np.sqrt(np.mean(written_residual.astype(np.float64) ** 2))),
            "ownedBandSuppressionDbBeforeRhythmProjectionTransfer": round(10.0 * math.log10(owned_full_energy / max(owned_backing_energy, 1.0e-30)), 3),
            "meanMaskCoverage": round(float(np.mean(mask_coverages)), 6),
            "fullStats": stats(source),
            "playerStats": stats(player),
            "backingStats": stats(backing),
            "roleActiveFullStats": active_full,
            "roleActivePlayerStats": active_player,
            "roleActiveBackingStats": active_backing,
            "roleActivePlayerToFullRmsDb": round(active_player["rmsDbfs"] - active_full["rmsDbfs"], 3),
            "rhythmStemEvidence": rhythm_evidence,
            "bleedAssessment": "MEASURED_COMPLEMENTARY_SEPARATION_LISTENING_REQUIRED",
        },
        "limitations": [
            "The outputs are an exact-master spectral complement, not recovered premaster multitracks.",
            "Player assets can retain time/frequency-coincident accompaniment bleed; arithmetic reconstruction is not a listening PASS.",
            "PCM24 player + backing reconstructs the PCM24 reference within the reported quantization residual.",
            "Pitch-invariant manual tempo and pause/resume require the runtime to time-scale/schedule these decoded resources against the authored tempo map; this package does not claim runtime integration.",
            "The supplied ZIP has no standalone arrangement/master publication license; public browser or Review delivery is blocked pending written permission.",
        ],
    }
    package_path = package_root / "package.json"
    package_path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    record = {
        "packageId": config["id"],
        "packagePath": str(package_path),
        "packageSha256": sha256(package_path),
        "durationSeconds": package["source"]["durationSeconds"],
        "roleEventCount": len(events),
        "phraseCount": len(motif_records),
        "anchorCount": len(anchors),
        "anchorsStructuralPass": package["validation"]["allAnchorsStructuralPass"],
        "outputs": package["browserDelivery"]["outputs"],
        "publicationRights": package["publicationRights"],
    }
    print(json.dumps(record, ensure_ascii=False))
    return record


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source_lock_root", type=Path)
    parser.add_argument("output_root", type=Path)
    parser.add_argument("--level", default="all", help="package ID or 'all'")
    parser.add_argument("--aggregate", type=Path, help="write a private full-six aggregate manifest")
    args = parser.parse_args()
    selected = LEVELS if args.level == "all" else [item for item in LEVELS if item["id"] == args.level]
    if not selected:
        raise SystemExit(f"Unknown level: {args.level}")
    records = [build_level(config, args.source_lock_root, args.output_root) for config in selected]
    if args.aggregate:
        aggregate = {
            "schemaVersion": 1,
            "collectionId": "music-rev5-astra-full-six-v001",
            "cardCommit": "d482da3d2231d2e5290461fda63c54274d04535f",
            "publicationRights": "BLOCKED_PENDING_WRITTEN_PERMISSION",
            "packageCount": len(records),
            "packages": records,
        }
        args.aggregate.parent.mkdir(parents=True, exist_ok=True)
        args.aggregate.write_text(json.dumps(aggregate, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps({"aggregate": str(args.aggregate), "sha256": sha256(args.aggregate)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
