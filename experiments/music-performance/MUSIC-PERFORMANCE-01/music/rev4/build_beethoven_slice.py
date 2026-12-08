#!/usr/bin/env python3
"""Build the rev4 Beethoven render slice as three Standard MIDI files.

The source event JSON is produced by inspect_midi.py. This builder only
re-times existing note events, corrects the known horn/trumpet GM mappings,
and applies documented render-balance velocity scales. It does not synthesize
audio; MuseScore Studio performs the offline render with its bundled MS Basic.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
from pathlib import Path


TICKS_PER_QUARTER = 384
MICROSECONDS_PER_QUARTER = 312_500
START_TICK = 99_840
END_TICK = 113_664
SOLO_TRACK_INDEX = 8
SOLO_VELOCITY_SCALE = 1.10
ACCOMP_VELOCITY_SCALE = 0.72

PART_NAMES = {
    1: "Flutes",
    2: "Oboes",
    3: "Clarinets in B-flat",
    4: "Bassoons",
    5: "Horns in E-flat",
    6: "Trumpets",
    7: "Timpani",
    8: "Violin I (featured part)",
    9: "Violin II",
    10: "Viola",
    11: "Cello",
    12: "Double bass",
}

# Zero-based General MIDI programs. Tracks 5 and 6 deliberately correct the
# source's erroneous duplicate English Horn program (69).
PROGRAMS = {
    1: 73,
    2: 68,
    3: 71,
    4: 70,
    5: 60,
    6: 56,
    7: 47,
    8: 40,
    9: 40,
    10: 41,
    11: 42,
    12: 43,
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def vlq(value: int) -> bytes:
    if value < 0:
        raise ValueError(value)
    encoded = [value & 0x7F]
    value >>= 7
    while value:
        encoded.append(0x80 | (value & 0x7F))
        value >>= 7
    return bytes(reversed(encoded))


def meta(kind: int, payload: bytes) -> bytes:
    return bytes((0xFF, kind)) + vlq(len(payload)) + payload


def midi_track(events: list[tuple[int, int, bytes]], end_tick: int) -> bytes:
    payload = bytearray()
    previous_tick = 0
    for tick, priority, message in sorted(events, key=lambda item: (item[0], item[1], item[2])):
        del priority
        payload.extend(vlq(tick - previous_tick))
        payload.extend(message)
        previous_tick = tick
    payload.extend(vlq(max(0, end_tick - previous_tick)))
    payload.extend(meta(0x2F, b""))
    return b"MTrk" + struct.pack(">I", len(payload)) + payload


def write_midi(path: Path, tracks: list[bytes]) -> None:
    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), TICKS_PER_QUARTER)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + b"".join(tracks))


def clamp_velocity(value: int, scale: float) -> int:
    return max(1, min(127, round(value * scale)))


def control_track(duration_ticks: int) -> bytes:
    events = [
        (0, 0, meta(0x03, b"control track")),
        (0, 1, meta(0x51, MICROSECONDS_PER_QUARTER.to_bytes(3, "big"))),
        (0, 2, meta(0x58, bytes((2, 2, 24, 8)))),
        (0, 3, meta(0x59, bytes((0xFD, 0)))),  # C minor: three flats
    ]
    return midi_track(events, duration_ticks)


def musical_track(track: dict, duration_ticks: int, velocity_scale: float) -> tuple[bytes, list[dict]]:
    index = track["index"]
    channels = sorted({note["channel"] for note in track["notes"]})
    if len(channels) != 1:
        raise ValueError(f"Track {index} has unexpected channels: {channels}")
    channel = channels[0]
    events: list[tuple[int, int, bytes]] = [
        (0, 0, meta(0x03, PART_NAMES[index].encode("utf-8"))),
        (0, 1, meta(0x04, PART_NAMES[index].encode("utf-8"))),
        (0, 2, bytes((0xC0 | channel, PROGRAMS[index]))),
        (0, 3, bytes((0xB0 | channel, 7, 100))),
        (0, 4, bytes((0xB0 | channel, 10, 64))),
    ]
    selected: list[dict] = []
    for note in track["notes"]:
        if note["endTick"] <= START_TICK or note["startTick"] >= END_TICK:
            continue
        start = max(note["startTick"], START_TICK) - START_TICK
        end = min(note["endTick"], END_TICK) - START_TICK
        velocity = clamp_velocity(note["velocity"], velocity_scale)
        events.append((start, 10, bytes((0x90 | channel, note["midi"], velocity))))
        events.append((end, 9, bytes((0x80 | channel, note["midi"], 0))))
        selected.append(
            {
                "sourceStartTick": note["startTick"],
                "sourceEndTick": note["endTick"],
                "relativeStartTick": start,
                "relativeEndTick": end,
                "relativeStartSeconds": round(start * MICROSECONDS_PER_QUARTER / (TICKS_PER_QUARTER * 1_000_000), 6),
                "durationSeconds": round((end - start) * MICROSECONDS_PER_QUARTER / (TICKS_PER_QUARTER * 1_000_000), 6),
                "midi": note["midi"],
                "note": note["note"],
                "sourceVelocity": note["velocity"],
                "renderVelocity": velocity,
                "channel": channel,
            }
        )
    return midi_track(events, duration_ticks), selected


def build_variant(source: dict, included: set[int], velocity_scales: dict[int, float], output: Path) -> dict[int, list[dict]]:
    duration_ticks = END_TICK - START_TICK
    tracks = [control_track(duration_ticks)]
    selected_by_track: dict[int, list[dict]] = {}
    for index in sorted(included):
        track = source["tracks"][index]
        encoded, selected = musical_track(track, duration_ticks, velocity_scales[index])
        tracks.append(encoded)
        selected_by_track[index] = selected
    write_midi(output, tracks)
    return selected_by_track


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("analysis_json", type=Path)
    parser.add_argument("output_dir", type=Path)
    args = parser.parse_args()

    source = json.loads(args.analysis_json.read_text(encoding="utf-8"))
    if source["ticksPerQuarter"] != TICKS_PER_QUARTER:
        raise ValueError("Unexpected source MIDI division")
    if source["tempoMap"] != [
        {"tick": 0, "microsecondsPerQuarter": MICROSECONDS_PER_QUARTER, "bpm": 192.0, "seconds": 0.0}
    ]:
        raise ValueError("Unexpected source tempo map")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    all_tracks = set(range(1, 13))
    full_path = args.output_dir / "beethoven-op67-mvt1-bars131-148-full.mid"
    solo_path = args.output_dir / "beethoven-op67-mvt1-bars131-148-violin1-solo.mid"
    accompaniment_path = args.output_dir / "beethoven-op67-mvt1-bars131-148-accompaniment.mid"

    full_events = build_variant(
        source,
        all_tracks,
        {index: SOLO_VELOCITY_SCALE if index == SOLO_TRACK_INDEX else ACCOMP_VELOCITY_SCALE for index in all_tracks},
        full_path,
    )
    build_variant(source, {SOLO_TRACK_INDEX}, {SOLO_TRACK_INDEX: SOLO_VELOCITY_SCALE}, solo_path)
    build_variant(
        source,
        all_tracks - {SOLO_TRACK_INDEX},
        {index: ACCOMP_VELOCITY_SCALE for index in all_tracks - {SOLO_TRACK_INDEX}},
        accompaniment_path,
    )

    solo_events = full_events[SOLO_TRACK_INDEX]
    other_onsets = {
        (event["sourceStartTick"], event["midi"])
        for index, events in full_events.items()
        if index != SOLO_TRACK_INDEX
        for event in events
    }
    exact_duplicates = sum(
        (event["sourceStartTick"], event["midi"]) in other_onsets for event in solo_events
    )
    evidence = {
        "packageId": "music-rev4-beethoven-op67-mvt1-ms-basic-slice-v001",
        "sourceAnalysis": str(args.analysis_json),
        "sourceAnalysisSha256": sha256(args.analysis_json),
        "window": {
            "startTick": START_TICK,
            "endTick": END_TICK,
            "sourceStartSeconds": 81.25,
            "sourceEndSeconds": 92.5,
            "durationSeconds": 11.25,
            "bars": "131-148 (1-based, assuming source bar 1 starts at tick 0)",
            "tempoBpm": 192.0,
            "timeSignature": "2/4",
        },
        "featuredPart": {
            "sourceTrackIndex": SOLO_TRACK_INDEX,
            "name": PART_NAMES[SOLO_TRACK_INDEX],
            "eventCount": len(solo_events),
            "exactSamePitchAndTickEventsInAccompaniment": exact_duplicates,
            "velocityScale": SOLO_VELOCITY_SCALE,
            "events": solo_events,
        },
        "accompaniment": {
            "sourceTrackIndexes": sorted(all_tracks - {SOLO_TRACK_INDEX}),
            "velocityScale": ACCOMP_VELOCITY_SCALE,
        },
        "mappingCorrections": [
            {"trackIndex": 5, "part": PART_NAMES[5], "sourceProgram": 69, "renderProgram": 60},
            {"trackIndex": 6, "part": PART_NAMES[6], "sourceProgram": 69, "renderProgram": 56},
        ],
        "files": [
            {"role": "full", "path": str(full_path), "sha256": sha256(full_path)},
            {"role": "solo", "path": str(solo_path), "sha256": sha256(solo_path)},
            {"role": "accompaniment", "path": str(accompaniment_path), "sha256": sha256(accompaniment_path)},
        ],
    }
    evidence_path = args.output_dir / "slice-events.json"
    evidence_path.write_text(json.dumps(evidence, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"evidence": str(evidence_path), "soloEventCount": len(solo_events), "exactDuplicates": exact_duplicates}, indent=2))


if __name__ == "__main__":
    main()
