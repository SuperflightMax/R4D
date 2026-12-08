#!/usr/bin/env python3
"""Inspect a Standard MIDI file without third-party Python packages.

This is intentionally analysis-only: it does not synthesize or render audio.
"""

from __future__ import annotations

import argparse
import json
import struct
from collections import defaultdict
from pathlib import Path


def read_vlq(data: bytes, index: int) -> tuple[int, int]:
    value = 0
    while True:
        byte = data[index]
        index += 1
        value = (value << 7) | (byte & 0x7F)
        if byte < 0x80:
            return value, index


def midi_name(value: int) -> str:
    names = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
    return f"{names[value % 12]}{value // 12 - 1}"


def parse(path: Path) -> dict:
    data = path.read_bytes()
    if data[:4] != b"MThd":
        raise ValueError(f"Not a Standard MIDI file: {path}")
    header_length = struct.unpack(">I", data[4:8])[0]
    midi_format, track_count, division = struct.unpack(">HHH", data[8:14])
    if division & 0x8000:
        raise ValueError("SMPTE MIDI division is not supported")

    position = 8 + header_length
    tracks: list[dict] = []
    all_tempos: list[dict] = []
    for track_index in range(track_count):
        if data[position : position + 4] != b"MTrk":
            raise ValueError(f"Missing MTrk chunk {track_index}")
        length = struct.unpack(">I", data[position + 4 : position + 8])[0]
        track_data = data[position + 8 : position + 8 + length]
        position += 8 + length

        index = 0
        tick = 0
        running_status: int | None = None
        active: dict[tuple[int, int], list[tuple[int, int]]] = defaultdict(list)
        notes: list[dict] = []
        programs: list[dict] = []
        controls: list[dict] = []
        tempos: list[dict] = []
        time_signatures: list[dict] = []
        key_signatures: list[dict] = []
        name = f"track-{track_index}"
        instrument_name = ""
        while index < len(track_data):
            delta, index = read_vlq(track_data, index)
            tick += delta
            status = track_data[index]
            if status < 0x80:
                if running_status is None:
                    raise ValueError("MIDI running status without prior status")
                status = running_status
            else:
                index += 1
                if status < 0xF0:
                    running_status = status

            if status == 0xFF:
                meta_type = track_data[index]
                index += 1
                meta_length, index = read_vlq(track_data, index)
                payload = track_data[index : index + meta_length]
                index += meta_length
                if meta_type == 0x03:
                    name = payload.decode("utf-8", "replace")
                elif meta_type == 0x04:
                    instrument_name = payload.decode("utf-8", "replace")
                elif meta_type == 0x51:
                    item = {"tick": tick, "microsecondsPerQuarter": int.from_bytes(payload, "big")}
                    tempos.append(item)
                    all_tempos.append(item)
                elif meta_type == 0x58:
                    time_signatures.append(
                        {"tick": tick, "numerator": payload[0], "denominator": 2 ** payload[1]}
                    )
                elif meta_type == 0x59:
                    sf = int.from_bytes(payload[:1], "big", signed=True)
                    key_signatures.append({"tick": tick, "sharpsFlats": sf, "minor": bool(payload[1])})
                continue

            if status in (0xF0, 0xF7):
                sysex_length, index = read_vlq(track_data, index)
                index += sysex_length
                continue

            message_type = status & 0xF0
            channel = status & 0x0F
            if message_type in (0xC0, 0xD0):
                values = (track_data[index],)
                index += 1
            else:
                values = (track_data[index], track_data[index + 1])
                index += 2

            if message_type == 0x90 and values[1] > 0:
                active[(channel, values[0])].append((tick, values[1]))
            elif message_type == 0x80 or (message_type == 0x90 and values[1] == 0):
                key = (channel, values[0])
                if active[key]:
                    start, velocity = active[key].pop(0)
                    notes.append(
                        {
                            "startTick": start,
                            "endTick": tick,
                            "midi": values[0],
                            "note": midi_name(values[0]),
                            "velocity": velocity,
                            "channel": channel,
                        }
                    )
            elif message_type == 0xC0:
                programs.append({"tick": tick, "channel": channel, "programZeroBased": values[0]})
            elif message_type == 0xB0 and values[0] in (7, 10, 11, 64, 91):
                controls.append({"tick": tick, "channel": channel, "controller": values[0], "value": values[1]})

        tracks.append(
            {
                "index": track_index,
                "name": name,
                "instrumentName": instrument_name,
                "endTick": tick,
                "notes": sorted(notes, key=lambda n: (n["startTick"], n["midi"], n["channel"])),
                "programChanges": programs,
                "selectedControls": controls,
                "tempos": tempos,
                "timeSignatures": time_signatures,
                "keySignatures": key_signatures,
            }
        )

    tempo_map = sorted({(item["tick"], item["microsecondsPerQuarter"]) for item in all_tempos})
    if not tempo_map or tempo_map[0][0] != 0:
        tempo_map.insert(0, (0, 500_000))

    def seconds_at(target_tick: int) -> float:
        seconds = 0.0
        last_tick = 0
        tempo = 500_000
        for change_tick, new_tempo in tempo_map:
            if change_tick > target_tick:
                break
            seconds += (change_tick - last_tick) * tempo / (division * 1_000_000)
            last_tick = change_tick
            tempo = new_tempo
        seconds += (target_tick - last_tick) * tempo / (division * 1_000_000)
        return seconds

    summaries = []
    for track in tracks:
        notes = track["notes"]
        starts = sorted({note["startTick"] for note in notes})
        summaries.append(
            {
                "index": track["index"],
                "name": track["name"],
                "instrumentName": track["instrumentName"],
                "noteCount": len(notes),
                "noteOnCount": len(notes),
                "distinctOnsetCount": len(starts),
                "firstNoteSeconds": round(seconds_at(min((n["startTick"] for n in notes), default=0)), 6),
                "lastNoteOffSeconds": round(seconds_at(max((n["endTick"] for n in notes), default=0)), 6),
                "minMidi": min((n["midi"] for n in notes), default=None),
                "maxMidi": max((n["midi"] for n in notes), default=None),
                "channels": sorted({n["channel"] for n in notes}),
                "programChanges": track["programChanges"],
            }
        )

    return {
        "source": str(path),
        "format": midi_format,
        "declaredTrackCount": track_count,
        "ticksPerQuarter": division,
        "tempoMap": [
            {
                "tick": tick,
                "microsecondsPerQuarter": usec,
                "bpm": round(60_000_000 / usec, 6),
                "seconds": round(seconds_at(tick), 6),
            }
            for tick, usec in tempo_map
        ],
        "durationSeconds": round(seconds_at(max((t["endTick"] for t in tracks), default=0)), 6),
        "totalNoteOnCount": sum(len(t["notes"]) for t in tracks),
        "trackSummaries": summaries,
        "tracks": tracks,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("midi", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = parse(args.midi)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({key: result[key] for key in ("format", "declaredTrackCount", "ticksPerQuarter", "durationSeconds", "totalNoteOnCount")}, indent=2))
    for item in result["trackSummaries"]:
        print(json.dumps(item, ensure_ascii=False))


if __name__ == "__main__":
    main()
