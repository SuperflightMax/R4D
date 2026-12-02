#!/usr/bin/env python3
"""Validate mpqa JSONL traces and scenario-specific observable invariants."""

from __future__ import annotations

import argparse
import json
import math
import re
from collections import defaultdict
from pathlib import Path


SCENARIOS = (
    "no_touch",
    "timing",
    "transport",
    "holds",
    "multitouch",
    "cancel",
    "first_start",
    "lifecycle",
    "determinism",
    "public",
)
HEX40 = re.compile(r"^[0-9a-f]{40}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")


def load_trace(path: Path) -> list[dict]:
    events = []
    with path.open("r", encoding="utf-8-sig") as stream:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                event = json.loads(line)
            except json.JSONDecodeError as error:
                raise ValueError(f"Invalid JSON at line {line_number}: {error}") from error
            event["_line"] = line_number
            events.append(event)
    if not events:
        raise ValueError("Trace is empty")
    return events


def event_data(event: dict) -> dict:
    value = event.get("data", {})
    return value if isinstance(value, dict) else {}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trace", required=True, type=Path)
    parser.add_argument("--scenario", required=True, choices=SCENARIOS)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()

    events = load_trace(args.trace)
    errors: list[str] = []
    warnings: list[str] = []
    metrics: dict = {}
    names = defaultdict(list)

    common = ("schema", "run_id", "seq", "event", "perf_ms")
    previous_seq = None
    previous_perf = None
    audio_by_context: dict[str, float] = {}
    run_ids = set()

    for event in events:
        line = event["_line"]
        for key in common:
            if key not in event:
                errors.append(f"line {line}: missing {key}")
        if event.get("schema") != "mpqa.trace.v1":
            errors.append(f"line {line}: unsupported schema {event.get('schema')!r}")
        if not isinstance(event.get("data", {}), dict):
            errors.append(f"line {line}: data must be an object")
        run_ids.add(event.get("run_id"))
        seq = event.get("seq")
        if not isinstance(seq, int):
            errors.append(f"line {line}: seq must be an integer")
        elif previous_seq is not None and seq <= previous_seq:
            errors.append(f"line {line}: seq is not strictly increasing")
        if isinstance(seq, int):
            previous_seq = seq
        perf = event.get("perf_ms")
        if not isinstance(perf, (int, float)) or not math.isfinite(perf):
            errors.append(f"line {line}: perf_ms must be finite")
        elif previous_perf is not None and perf < previous_perf:
            errors.append(f"line {line}: perf_ms moved backwards")
        if isinstance(perf, (int, float)):
            previous_perf = perf
        if "audio_s" in event:
            audio = event["audio_s"]
            context = event.get("context_id")
            if not isinstance(audio, (int, float)) or not math.isfinite(audio):
                errors.append(f"line {line}: audio_s must be finite")
            elif not context:
                errors.append(f"line {line}: audio_s requires context_id")
            else:
                previous_audio = audio_by_context.get(context)
                if previous_audio is not None and audio + 1e-9 < previous_audio:
                    errors.append(f"line {line}: audio_s moved backwards in {context}")
                audio_by_context[context] = audio
        names[event.get("event")].append(event)

    if len(run_ids) != 1:
        errors.append(f"Trace must contain exactly one run_id, got {sorted(map(str, run_ids))}")
    if len(names["session_meta"]) != 1:
        errors.append("Trace must contain exactly one session_meta")
        meta = {}
    else:
        meta = event_data(names["session_meta"][0])
        commit = str(meta.get("candidate_commit", "")).lower()
        tree = str(meta.get("package_tree_sha256", "")).lower()
        if not HEX40.fullmatch(commit):
            errors.append("session_meta candidate_commit must be 40 lowercase hex characters")
        if not HEX64.fullmatch(tree):
            errors.append("session_meta package_tree_sha256 must be 64 lowercase hex characters")
        if not meta.get("package_id"):
            errors.append("session_meta package_id is missing")
        if meta.get("scenario") != args.scenario:
            errors.append(f"session_meta scenario {meta.get('scenario')!r} != {args.scenario!r}")

    required_by_scenario = {
        "no_touch": ("transport_start", "transport_sample", "run_end"),
        "timing": ("pointerdown", "hit_resolved", "voice_start_request", "solo_dry_onset", "run_end"),
        "transport": ("transport_start", "transport_sample", "note_missed", "hit_resolved", "run_end"),
        "holds": ("pointerdown", "pointerup", "voice_start_request", "solo_dry_onset", "voice_release_request", "solo_dry_below", "run_end"),
        "multitouch": ("pointerdown", "voice_start_request", "solo_dry_onset", "voice_release_request", "run_end"),
        "cancel": ("pointercancel", "voice_release_request", "voices_all_stopped", "run_end"),
        "first_start": ("audio_context_state", "resource_ready", "pointerdown", "solo_dry_onset", "run_end"),
        "lifecycle": ("visibility_change", "transport_stop", "voices_all_stopped", "run_end"),
        "determinism": ("layout_snapshot", "summary_snapshot", "run_end"),
        "public": ("session_meta", "resource_ready", "run_end"),
    }
    for name in required_by_scenario[args.scenario]:
        if not names[name]:
            errors.append(f"scenario {args.scenario}: missing event {name}")

    voice_events = {"voice_start_request", "solo_dry_onset", "voice_release_request", "solo_dry_below", "solo_wet_below"}
    if args.scenario == "no_touch":
        if names["pointerdown"]:
            errors.append("no_touch trace contains pointerdown")
        present = sorted(name for name in voice_events if names[name])
        if present:
            errors.append(f"no_touch trace contains solo voice events: {present}")

    note_hits = [event for event in names["hit_resolved"] if event_data(event).get("result") == "note"]
    empty_hits = [event for event in names["hit_resolved"] if event_data(event).get("result") == "empty"]
    start_by_voice = {}
    onset_by_voice = {}
    for event in names["voice_start_request"]:
        data = event_data(event)
        voice_id = data.get("voice_id")
        if not voice_id:
            errors.append(f"line {event['_line']}: voice_start_request lacks voice_id")
        elif voice_id in start_by_voice:
            errors.append(f"voice_id {voice_id!r} has multiple start requests")
        else:
            start_by_voice[voice_id] = event
        for key in ("pointer_id", "note_id", "scheduled_audio_s"):
            if key not in data:
                errors.append(f"line {event['_line']}: voice_start_request lacks {key}")
    for event in names["solo_dry_onset"]:
        data = event_data(event)
        voice_id = data.get("voice_id")
        if not voice_id:
            errors.append(f"line {event['_line']}: solo_dry_onset lacks voice_id")
        elif voice_id in onset_by_voice:
            errors.append(f"voice_id {voice_id!r} has multiple dry onsets")
        else:
            onset_by_voice[voice_id] = event
    for voice_id, start in start_by_voice.items():
        onset = onset_by_voice.get(voice_id)
        if onset is None:
            errors.append(f"voice_id {voice_id!r} has no solo_dry_onset")
            continue
        start_data = event_data(start)
        onset_data = event_data(onset)
        if start_data.get("note_id") != onset_data.get("note_id"):
            errors.append(f"voice_id {voice_id!r}: note_id differs between request and dry onset")
        if "audio_s" in onset and "audio_s" in start and onset["audio_s"] < start["audio_s"]:
            errors.append(f"voice_id {voice_id!r}: dry onset precedes start request")

    for event in empty_hits:
        data = event_data(event)
        if data.get("voice_id"):
            errors.append(f"line {event['_line']}: empty hit must not have voice_id")

    if args.scenario in {"timing", "holds", "first_start"} and not note_hits:
        errors.append(f"scenario {args.scenario}: no note hit_resolved event")

    if args.scenario == "multitouch":
        pointer_ids = {event_data(event).get("pointer_id") for event in names["pointerdown"]}
        pointer_ids.discard(None)
        voices = set(start_by_voice)
        if len(pointer_ids) < 2:
            errors.append("multitouch requires at least two pointer_id values")
        if len(voices) < 2:
            errors.append("multitouch requires at least two voice_id values")

    if args.scenario == "cancel":
        cancelled = {event_data(event).get("pointer_id") for event in names["pointercancel"]}
        released = {
            event_data(event).get("pointer_id")
            for event in names["voice_release_request"]
            if event_data(event).get("reason") == "pointercancel"
        }
        if not (cancelled & released):
            errors.append("pointercancel is not linked to a release with reason=pointercancel")

    transport = []
    for event in names["transport_sample"]:
        data = event_data(event)
        if "transport_s" not in data or "audio_s" not in event:
            errors.append(f"line {event['_line']}: transport_sample needs data.transport_s and audio_s")
            continue
        transport.append((float(event["audio_s"]), float(data["transport_s"]), data.get("tempo")))
    slopes = []
    for left, right in zip(transport, transport[1:]):
        da = right[0] - left[0]
        dt = right[1] - left[1]
        if da > 0:
            slopes.append(dt / da)
        if dt < -1e-9:
            errors.append("transport_s moved backwards within a continuous trace")
    if transport:
        metrics["transport_samples"] = len(transport)
        metrics["transport_slopes"] = slopes
        tempos = {item[2] for item in transport if item[2] is not None}
        metrics["transport_tempos"] = sorted(map(str, tempos))
        if args.scenario in {"no_touch", "transport"} and len(transport) < 3:
            errors.append(f"scenario {args.scenario}: at least three transport samples required")
        if len(tempos) > 1 and args.scenario in {"no_touch", "transport"}:
            errors.append(f"fixed-tempo scenario changed tempo: {sorted(map(str, tempos))}")
        if slopes:
            mean = sum(slopes) / len(slopes)
            spread = max(abs(value - mean) for value in slopes)
            metrics["transport_slope_mean"] = mean
            metrics["transport_slope_max_deviation"] = spread
            if abs(mean) > 1e-12 and spread / abs(mean) > 0.02:
                warnings.append("transport slope varies by more than 2%; inspect sampling/background boundaries")

    if args.scenario == "first_start":
        running = any(event_data(event).get("state") == "running" for event in names["audio_context_state"])
        if not running:
            errors.append("first_start has no audio_context_state=running")
        first_pointer = min((event["perf_ms"] for event in names["pointerdown"]), default=None)
        if first_pointer is not None:
            late_resource_events = [
                event for name in ("resource_request_start", "decode_start")
                for event in names[name] if event.get("perf_ms", -math.inf) >= first_pointer
            ]
            if late_resource_events:
                errors.append(
                    "resource request/decode begins at or after first pointerdown: "
                    + ", ".join(f"{event['event']}@line{event['_line']}" for event in late_resource_events)
                )

    if args.scenario == "public":
        if not meta.get("review_url"):
            errors.append("public scenario requires session_meta.review_url")
        if meta.get("build_mode") != "review":
            errors.append("public scenario requires build_mode=review")

    if args.scenario == "determinism":
        for kind in ("layout_snapshot", "summary_snapshot"):
            for event in names[kind]:
                if "snapshot" not in event_data(event):
                    errors.append(f"line {event['_line']}: {kind} lacks data.snapshot")

    report = {
        "schema": "mpqa.trace-check.v1",
        "status": "TRACE_CONTRACT_VALID" if not errors else "TRACE_CONTRACT_INVALID",
        "product_verdict": None,
        "trace": str(args.trace.resolve()),
        "scenario": args.scenario,
        "run_id": next(iter(run_ids)) if len(run_ids) == 1 else None,
        "event_count": len(events),
        "event_counts": {name: len(items) for name, items in sorted(names.items()) if items},
        "metrics": metrics,
        "errors": errors,
        "warnings": warnings,
        "limitations": [
            "Trace validation does not prove physical audio output.",
            "Transport slope and event order require correlation with external WAV and candidate reference data.",
        ],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write("\n")
    print(json.dumps({"status": report["status"], "errors": len(errors), "warnings": len(warnings), "out": str(args.out.resolve())}, ensure_ascii=False))
    return 0 if not errors else 2


if __name__ == "__main__":
    raise SystemExit(main())
