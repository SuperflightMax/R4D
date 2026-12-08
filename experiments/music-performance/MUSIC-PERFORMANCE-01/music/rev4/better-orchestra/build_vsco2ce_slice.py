#!/usr/bin/env python3
"""Build the comparable Beethoven bars 131-148 VSCO2 CE render project.

The builder keeps the rev4 control slice's source ticks and pitches, assigns
each active orchestral part to a pinned CC0 VSCO2 CE SFZ instrument, and
splits short versus sustained notes so the renderer can use real articulation
samples. It writes MIDI/event data only; sfizz performs sample playback.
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
MUSIC_TICKS = END_TICK - START_TICK
TAIL_SECONDS = 3.0
TAIL_TICKS = round(TAIL_SECONDS * TICKS_PER_QUARTER * 1_000_000 / MICROSECONDS_PER_QUARTER)
END_OF_TRACK_TICK = MUSIC_TICKS + TAIL_TICKS
SHORT_MAX_TICKS = 384

PARTS = {
    3: {
        "id": "clarinet",
        "name": "Clarinet in B-flat",
        "shortSfz": "ClarinetStac.sfz",
        "sustainSfz": "ClarinetSus.sfz",
        "pan": -0.08,
        "gainDb": -2.5,
        "velocityScale": 0.92,
    },
    4: {
        "id": "bassoon",
        "name": "Bassoon",
        "shortSfz": "BassoonStac.sfz",
        "sustainSfz": "BassoonSus.sfz",
        "pan": 0.12,
        "gainDb": -3.5,
        "velocityScale": 0.90,
    },
    5: {
        "id": "horn",
        "name": "Horn in E-flat",
        "shortSfz": "FHornStac.sfz",
        "sustainSfz": "FHornSus.sfz",
        "pan": 0.52,
        "gainDb": -4.0,
        "velocityScale": 0.92,
    },
    8: {
        "id": "violin1-featured",
        "name": "Violin I (featured solo)",
        "shortSfz": "SViolinSpic.sfz",
        "sustainSfz": "SViolinVib.sfz",
        "pan": -0.42,
        "gainDb": 3.0,
        "velocityScale": 1.10,
        "featured": True,
    },
    9: {
        "id": "violin2-section",
        "name": "Violin II section",
        "shortSfz": "ViolinEnsSpic.sfz",
        "sustainSfz": "ViolinEnsSusVib.sfz",
        "pan": -0.18,
        "gainDb": -3.0,
        "velocityScale": 0.92,
    },
    10: {
        "id": "viola-section",
        "name": "Viola section",
        "shortSfz": "ViolaEnsSpic.sfz",
        "sustainSfz": "ViolaEnsSusVib.sfz",
        "pan": 0.10,
        "gainDb": -3.5,
        "velocityScale": 0.90,
    },
    11: {
        "id": "cello-section",
        "name": "Cello section",
        "shortSfz": "CelloEnsSpic.sfz",
        "sustainSfz": "CelloEnsSusVib.sfz",
        "pan": 0.34,
        "gainDb": -3.5,
        "velocityScale": 0.92,
    },
    12: {
        "id": "double-bass",
        "name": "Double bass",
        "shortSfz": "ContrabassSpic.sfz",
        "sustainSfz": "ContrabassSusVB.sfz",
        "pan": 0.48,
        "gainDb": -4.5,
        "velocityScale": 0.92,
    },
}

EXPRESSION_CURVE = [
    (0, 82),
    (3_072, 88),
    (6_144, 98),
    (9_216, 110),
    (12_288, 100),
    (13_824, 90),
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def vlq(value: int) -> bytes:
    encoded = [value & 0x7F]
    value >>= 7
    while value:
        encoded.append(0x80 | (value & 0x7F))
        value >>= 7
    return bytes(reversed(encoded))


def meta(kind: int, payload: bytes) -> bytes:
    return bytes((0xFF, kind)) + vlq(len(payload)) + payload


def encode_track(events: list[tuple[int, int, bytes]], end_tick: int) -> bytes:
    payload = bytearray()
    previous = 0
    for tick, priority, message in sorted(events, key=lambda item: (item[0], item[1], item[2])):
        del priority
        payload.extend(vlq(tick - previous))
        payload.extend(message)
        previous = tick
    payload.extend(vlq(end_tick - previous))
    payload.extend(meta(0x2F, b""))
    return b"MTrk" + struct.pack(">I", len(payload)) + payload


def control_track() -> bytes:
    events = [
        (0, 0, meta(0x03, b"control")),
        (0, 1, meta(0x51, MICROSECONDS_PER_QUARTER.to_bytes(3, "big"))),
        (0, 2, meta(0x58, bytes((2, 2, 24, 8)))),
        (0, 3, meta(0x59, bytes((0xFD, 0)))),
    ]
    return encode_track(events, END_OF_TRACK_TICK)


def write_part_midi(path: Path, name: str, events_data: list[dict]) -> None:
    events: list[tuple[int, int, bytes]] = [
        (0, 0, meta(0x03, name.encode("utf-8"))),
        (0, 1, bytes((0xB0, 7, 100))),
        (0, 2, bytes((0xB0, 10, 64))),
    ]
    for tick, value in EXPRESSION_CURVE:
        events.append((tick, 3, bytes((0xB0, 11, value))))
    for item in events_data:
        events.append((item["relativeStartTick"], 10, bytes((0x90, item["midi"], item["renderVelocity"]))))
        events.append((item["relativeEndTick"], 9, bytes((0x80, item["midi"], 0))))
    tracks = [control_track(), encode_track(events, END_OF_TRACK_TICK)]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), TICKS_PER_QUARTER) + b"".join(tracks))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source_analysis", type=Path)
    parser.add_argument("output_root", type=Path)
    args = parser.parse_args()

    source = json.loads(args.source_analysis.read_text(encoding="utf-8"))
    if source["ticksPerQuarter"] != TICKS_PER_QUARTER:
        raise ValueError("Unexpected MIDI division")
    if source["tempoMap"] != [
        {"tick": 0, "microsecondsPerQuarter": MICROSECONDS_PER_QUARTER, "bpm": 192.0, "seconds": 0.0}
    ]:
        raise ValueError("Unexpected source tempo map")

    midi_root = args.output_root / "midi"
    render_jobs = []
    featured_events = []
    part_summary = []
    for track_index, spec in PARTS.items():
        source_notes = source["tracks"][track_index]["notes"]
        articulation_events = {"short": [], "sustain": []}
        for note in source_notes:
            if note["endTick"] <= START_TICK or note["startTick"] >= END_TICK:
                continue
            start = max(note["startTick"], START_TICK) - START_TICK
            end = min(note["endTick"], END_TICK) - START_TICK
            articulation = "short" if note["endTick"] - note["startTick"] <= SHORT_MAX_TICKS else "sustain"
            event = {
                "sourceStartTick": note["startTick"],
                "sourceEndTick": note["endTick"],
                "relativeStartTick": start,
                "relativeEndTick": end,
                "relativeStartSeconds": round(start * MICROSECONDS_PER_QUARTER / (TICKS_PER_QUARTER * 1_000_000), 6),
                "durationSeconds": round((end - start) * MICROSECONDS_PER_QUARTER / (TICKS_PER_QUARTER * 1_000_000), 6),
                "midi": note["midi"],
                "note": note["note"],
                "sourceVelocity": note["velocity"],
                "renderVelocity": max(1, min(127, round(note["velocity"] * spec["velocityScale"]))),
                "articulation": articulation,
            }
            articulation_events[articulation].append(event)
            if spec.get("featured"):
                featured_events.append(event)

        part_summary.append(
            {
                "sourceTrackIndex": track_index,
                "partId": spec["id"],
                "name": spec["name"],
                "featured": bool(spec.get("featured")),
                "noteOnCount": sum(len(events) for events in articulation_events.values()),
                "shortNoteOnCount": len(articulation_events["short"]),
                "sustainNoteOnCount": len(articulation_events["sustain"]),
                "pan": spec["pan"],
                "gainDb": spec["gainDb"],
                "velocityScale": spec["velocityScale"],
            }
        )
        for articulation in ("short", "sustain"):
            events_data = articulation_events[articulation]
            if not events_data:
                continue
            job_id = f"{spec['id']}-{articulation}"
            midi_path = midi_root / f"{job_id}.mid"
            write_part_midi(midi_path, f"{spec['name']} {articulation}", events_data)
            sfz = spec["shortSfz"] if articulation == "short" else spec["sustainSfz"]
            render_jobs.append(
                {
                    "jobId": job_id,
                    "sourceTrackIndex": track_index,
                    "partId": spec["id"],
                    "name": spec["name"],
                    "featured": bool(spec.get("featured")),
                    "articulation": articulation,
                    "sfz": sfz,
                    "midiPath": str(midi_path),
                    "midiBytes": midi_path.stat().st_size,
                    "midiSha256": sha256(midi_path),
                    "noteOnCount": len(events_data),
                    "pan": spec["pan"],
                    "gainDb": spec["gainDb"],
                    "events": events_data,
                }
            )

    plan = {
        "packageId": "music-rev4-beethoven-op67-mvt1-vsco2ce-sfizz-v001",
        "sourceAnalysis": str(args.source_analysis),
        "sourceAnalysisSha256": sha256(args.source_analysis),
        "sourceWindow": {
            "startTick": START_TICK,
            "endTick": END_TICK,
            "sourceStartSeconds": 81.25,
            "sourceEndSeconds": 92.5,
            "musicDurationSeconds": 11.25,
            "renderDurationSeconds": round(END_OF_TRACK_TICK * MICROSECONDS_PER_QUARTER / (TICKS_PER_QUARTER * 1_000_000), 6),
            "bars": "131-148 (same assumption as rev4 control)",
            "tempoBpm": 192.0,
            "timeSignature": "2/4",
        },
        "articulationRule": {
            "shortMaximumTicks": SHORT_MAX_TICKS,
            "shortMaximumSeconds": SHORT_MAX_TICKS * MICROSECONDS_PER_QUARTER / (TICKS_PER_QUARTER * 1_000_000),
            "short": "staccato/spiccato real samples",
            "sustain": "sustain/vibrato real samples",
        },
        "expressionCurve": [{"tick": tick, "cc11": value} for tick, value in EXPRESSION_CURVE],
        "parts": part_summary,
        "featuredPart": {
            "sourceTrackIndex": 8,
            "name": "Violin I (featured solo)",
            "expectedNoteOnCount": len(featured_events),
            "events": sorted(featured_events, key=lambda item: (item["relativeStartTick"], item["midi"])),
        },
        "renderJobs": render_jobs,
    }
    args.output_root.mkdir(parents=True, exist_ok=True)
    plan_path = args.output_root / "render-plan.json"
    plan_path.write_text(json.dumps(plan, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({
        "plan": str(plan_path),
        "jobs": len(render_jobs),
        "parts": len(part_summary),
        "featuredNoteOns": len(featured_events),
        "renderDurationSeconds": plan["sourceWindow"]["renderDurationSeconds"],
    }, indent=2))


if __name__ == "__main__":
    main()
