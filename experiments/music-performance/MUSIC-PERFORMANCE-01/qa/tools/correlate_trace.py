#!/usr/bin/env python3
"""Correlate trace voice events with manually observed physical WAV events."""

from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path


OBSERVATION_KINDS = {"captured_onset", "captured_direct_end", "captured_tail_end", "sync_edge"}


def load_trace(path: Path) -> list[dict]:
    events = []
    with path.open("r", encoding="utf-8-sig") as stream:
        for line_number, line in enumerate(stream, start=1):
            if line.strip():
                value = json.loads(line)
                value["_line"] = line_number
                events.append(value)
    if not events:
        raise ValueError("Trace is empty")
    return events


def data(event: dict) -> dict:
    return event.get("data", {}) if isinstance(event.get("data", {}), dict) else {}


def first(events: list[dict], name: str, *, voice_id=None, pointer_id=None):
    for event in events:
        if event.get("event") != name:
            continue
        payload = data(event)
        if voice_id is not None and payload.get("voice_id") != voice_id:
            continue
        if pointer_id is not None and payload.get("pointer_id") != pointer_id:
            continue
        return event
    return None


def audio_time(event: dict | None, fallback_key: str | None = None):
    if event is None:
        return None
    if isinstance(event.get("audio_s"), (int, float)):
        return float(event["audio_s"])
    if fallback_key and isinstance(data(event).get(fallback_key), (int, float)):
        return float(data(event)[fallback_key])
    return None


def milliseconds(later, earlier):
    return None if later is None or earlier is None else (later - earlier) * 1000.0


def finite_float(value: str, field: str) -> float:
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{field} must be finite")
    return number


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trace", required=True, type=Path)
    parser.add_argument("--observations", required=True, type=Path)
    parser.add_argument("--clock-map", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    events = load_trace(args.trace)
    run_ids = {event.get("run_id") for event in events}
    if len(run_ids) != 1:
        raise ValueError("Trace must contain exactly one run_id")
    run_id = next(iter(run_ids))

    clock_doc = json.loads(args.clock_map.read_text(encoding="utf-8-sig"))
    if clock_doc.get("schema") != "mpqa.clock-map.v1":
        raise ValueError("Unsupported clock-map schema")
    maps = [item for item in clock_doc.get("runs", []) if item.get("run_id") == run_id]
    if len(maps) != 1:
        raise ValueError(f"clock-map must contain exactly one entry for {run_id!r}")
    mapping = maps[0]
    offset = float(mapping["capture_minus_audio_s"])
    clock_uncertainty = float(mapping["uncertainty_ms"])
    if not math.isfinite(offset) or not math.isfinite(clock_uncertainty) or clock_uncertainty < 0:
        raise ValueError("Invalid clock-map offset/uncertainty")
    if not mapping.get("anchor") or not mapping.get("method"):
        raise ValueError("clock-map entry requires anchor and method")

    observations = []
    with args.observations.open("r", encoding="utf-8-sig", newline="") as stream:
        for row_number, row in enumerate(csv.DictReader(stream), start=2):
            if not any((value or "").strip() for value in row.values()):
                continue
            if row.get("run_id") != run_id:
                continue
            kind = row.get("kind")
            if kind not in OBSERVATION_KINDS:
                raise ValueError(f"observations line {row_number}: unsupported kind {kind!r}")
            if not row.get("method"):
                raise ValueError(f"observations line {row_number}: method is required")
            observations.append({
                **row,
                "capture_s": finite_float(row["capture_s"], "capture_s"),
                "uncertainty_ms": finite_float(row["uncertainty_ms"], "uncertainty_ms"),
                "_row": row_number,
            })
    if not observations:
        raise ValueError(f"No observations found for run_id {run_id!r}")

    errors = []
    by_voice = defaultdict(dict)
    for observation in observations:
        voice_id = observation.get("voice_id")
        if observation["kind"] != "sync_edge" and not voice_id:
            errors.append(f"observations line {observation['_row']}: voice_id is required")
            continue
        if voice_id and observation["kind"] in by_voice[voice_id]:
            errors.append(f"duplicate {observation['kind']} for voice {voice_id}")
        if voice_id:
            by_voice[voice_id][observation["kind"]] = observation

    correlations = []
    for voice_id, observed in sorted(by_voice.items()):
        start = first(events, "voice_start_request", voice_id=voice_id)
        dry_onset = first(events, "solo_dry_onset", voice_id=voice_id)
        release = first(events, "voice_release_request", voice_id=voice_id)
        dry_below = first(events, "solo_dry_below", voice_id=voice_id)
        wet_below = first(events, "solo_wet_below", voice_id=voice_id)
        if start is None:
            errors.append(f"voice {voice_id}: no voice_start_request in trace")
            continue
        start_data = data(start)
        pointer_id = start_data.get("pointer_id")
        pointer = first(events, "pointerdown", pointer_id=pointer_id)
        pointer_up = first(events, "pointerup", pointer_id=pointer_id) or first(events, "pointercancel", pointer_id=pointer_id)
        if pointer is None:
            errors.append(f"voice {voice_id}: no pointerdown for pointer {pointer_id!r}")

        captured_onset = observed.get("captured_onset")
        captured_direct_end = observed.get("captured_direct_end")
        captured_tail_end = observed.get("captured_tail_end")
        if captured_onset is None:
            errors.append(f"voice {voice_id}: missing captured_onset observation")

        def mapped_audio(observation):
            return None if observation is None else observation["capture_s"] - offset

        pointer_audio = audio_time(pointer)
        start_audio = audio_time(start, "scheduled_audio_s")
        dry_audio = audio_time(dry_onset, "block_start_audio_s")
        release_audio = audio_time(release, "release_audio_s")
        pointer_up_audio = audio_time(pointer_up)
        physical_onset_audio = mapped_audio(captured_onset)
        physical_direct_end_audio = mapped_audio(captured_direct_end)
        physical_tail_end_audio = mapped_audio(captured_tail_end)

        trace_note = start_data.get("note_id")
        trace_midi = start_data.get("midi")
        if captured_onset:
            if captured_onset.get("note_id") and captured_onset.get("note_id") != str(trace_note):
                errors.append(f"voice {voice_id}: observed note_id differs from trace")
            if captured_onset.get("midi") and trace_midi is not None and float(captured_onset["midi"]) != float(trace_midi):
                errors.append(f"voice {voice_id}: observed MIDI differs from trace")

        uncertainty = None if captured_onset is None else math.hypot(clock_uncertainty, captured_onset["uncertainty_ms"])
        correlations.append({
            "voice_id": voice_id,
            "pointer_id": pointer_id,
            "note_id": trace_note,
            "midi": trace_midi,
            "pointer_audio_s": pointer_audio,
            "start_request_audio_s": start_audio,
            "dry_onset_audio_s": dry_audio,
            "captured_onset_audio_s": physical_onset_audio,
            "pointer_to_start_request_ms": milliseconds(start_audio, pointer_audio),
            "pointer_to_dry_onset_ms": milliseconds(dry_audio, pointer_audio),
            "pointer_to_captured_onset_ms": milliseconds(physical_onset_audio, pointer_audio),
            "captured_onset_uncertainty_ms": uncertainty,
            "pointer_release_audio_s": pointer_up_audio,
            "release_request_audio_s": release_audio,
            "dry_below_audio_s": audio_time(dry_below),
            "wet_below_audio_s": audio_time(wet_below),
            "captured_direct_end_audio_s": physical_direct_end_audio,
            "captured_tail_end_audio_s": physical_tail_end_audio,
            "release_to_captured_direct_end_ms": milliseconds(physical_direct_end_audio, release_audio),
            "captured_direct_to_tail_end_ms": milliseconds(physical_tail_end_audio, physical_direct_end_audio),
            "observation_methods": {kind: item["method"] for kind, item in observed.items()},
        })

    report = {
        "schema": "mpqa.correlation.v1",
        "status": "CORRELATED" if correlations and not errors else "INCOMPLETE_OR_INVALID",
        "product_verdict": None,
        "run_id": run_id,
        "trace": str(args.trace.resolve()),
        "observations": str(args.observations.resolve()),
        "clock_map": {
            "capture_minus_audio_s": offset,
            "uncertainty_ms": clock_uncertainty,
            "anchor": mapping["anchor"],
            "method": mapping["method"],
            "absolute_pointer_latency_supported": bool(mapping.get("absolute_pointer_latency_supported", False)),
        },
        "correlations": correlations,
        "errors": errors,
        "limitations": [
            "A mapped capture without common hardware timebase may not support absolute pointer-to-output latency.",
            "Correlation does not by itself prove musical correctness; compare note data and captured pitch/reference.",
        ],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
    print(json.dumps({"status": report["status"], "voices": len(correlations), "errors": len(errors), "out": str(args.out.resolve())}, ensure_ascii=False))
    return 0 if correlations and not errors else 2


if __name__ == "__main__":
    raise SystemExit(main())
