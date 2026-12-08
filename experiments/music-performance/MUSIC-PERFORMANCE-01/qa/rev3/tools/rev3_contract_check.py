#!/usr/bin/env python3
"""Dependency-free semantic checker for MUSIC-PERFORMANCE-01 rev3 QA exports.

The checker validates evidence exported by a future Product candidate.  Its bundled
golden data is synthetic contract-test material, not a Product candidate and not a
technical or musical PASS.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any


CARD_COMMIT = "65f313726394d621d62d92b0ef4d05d478757695"
V002_CANDIDATE = "1dd0681a3ce406f97a57c838b6e34da85917ffc2"
V002_RUNTIME_TREE = "ce78e31c5b8d0d6712eb1631e74b7acb952acd2e788bbfe696360725a4be9e27"
HEX40 = re.compile(r"^[0-9a-f]{40}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")

CONTROL_PACKAGES = {
    "r4d-music-mountain-king-rev2-slice-01": {
        "manifestSha256": "5387a0245256729cd6de0ee5d0caebacc6947976f799616209a355496ca4bed9",
        "layoutIdentity": "cf2d9b04998ff55b54220d2119d62ecace7f2faf9ba3e65a1f6c1c4e52e9c779",
        "actions": 24,
        "sourceAttacks": 76,
    },
    "r4d-music-rondo-alla-turca-rev2-01": {
        "manifestSha256": "434a423471f148149487f5e49ddd1d2f4bc2244832c9c71c4a608daa5eafd750",
        "layoutIdentity": "ae63a3311fc8b6d93dbd2c350ee5cd9cbd030ffb00401e4c66fe1523cb911e3d",
        "actions": 53,
        "sourceAttacks": 128,
    },
    "r4d-music-wellerman-rev2-01": {
        "manifestSha256": "361014724cac29531098f622ab4fbcf6099ae2a2efd29f42a75662c8f47aadc8",
        "layoutIdentity": "d92ddd109468b3a9350bd9a5d73e66910811daed4cede5d40ff0ffcd65b31944",
        "actions": 23,
        "sourceAttacks": 51,
    },
}

REQUIRED_RECORDING_COVERAGE = {
    "early",
    "late",
    "miss",
    "double",
    "two-held-contacts",
    "hold-across-steps",
    "event-boundary",
    "reset",
    "replay",
}

ALLOWED_INPUT_KINDS = {
    "pointerDown",
    "pointerUp",
    "pointerCancel",
    "keyDown",
    "keyUp",
    "emptyTap",
    "reset",
    "replay",
}

LOGICAL_RESULT_TYPES = {
    "contactDown",
    "contactUp",
    "hit",
    "miss",
    "attack",
    "release",
    "reset",
    "replayStart",
    "summary",
}


class ContractError(ValueError):
    pass


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ContractError(message)


def canonical_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def identity(value: Any) -> str:
    return hashlib.sha256(canonical_bytes(value)).hexdigest()


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def resolve_file(bundle_path: Path, relative: str) -> Path:
    target = (bundle_path.parent / relative).resolve()
    root = bundle_path.parent.resolve()
    require(target == root or root in target.parents, f"bundle path escapes its directory: {relative}")
    require(target.is_file(), f"missing bundle file: {relative}")
    return target


def validate_control(control: dict[str, Any]) -> None:
    require(control.get("candidateCommit") == V002_CANDIDATE, "wrong v002 control candidate")
    require(control.get("runtimeTreeSha256") == V002_RUNTIME_TREE, "wrong v002 runtime tree")
    packages = {row.get("packageId"): row for row in control.get("packages", [])}
    require(set(packages) == set(CONTROL_PACKAGES), "v002 control package set mismatch")
    for package_id, expected in CONTROL_PACKAGES.items():
        row = packages[package_id]
        for key, value in expected.items():
            require(row.get(key) == value, f"v002 control {package_id} {key} mismatch")
        require(row.get("presetMode") == "frozen-exact", f"{package_id} control preset is not frozen")


def validate_recording(recording: dict[str, Any]) -> None:
    require(recording.get("schema") == "r4d.music-performance.rev3.input-recording.v1", "recording schema mismatch")
    require(recording.get("operator") == "manual", "recording must represent manual operator input")
    require(recording.get("autoTap") is False, "step recording must explicitly disable autotap")
    coverage = set(recording.get("coverage", []))
    require(REQUIRED_RECORDING_COVERAGE <= coverage, f"recording coverage missing {sorted(REQUIRED_RECORDING_COVERAGE - coverage)}")
    events = recording.get("events", [])
    require(events, "recording has no events")
    sequences = [row.get("seq") for row in events]
    require(sequences == list(range(1, len(events) + 1)), "recording seq must be contiguous from 1")
    active_pointers: dict[tuple[str, str], str] = {}
    active_keys: set[tuple[str, str]] = set()
    last_time: dict[str, float] = defaultdict(lambda: -math.inf)
    for row in events:
        run_id = str(row.get("runId", ""))
        kind = row.get("kind")
        logical_ms = row.get("logicalMs")
        require(run_id, "recording event missing runId")
        require(kind in ALLOWED_INPUT_KINDS, f"recording contains forbidden input kind {kind!r}")
        require(isinstance(logical_ms, (int, float)) and logical_ms >= 0, "recording logicalMs must be nonnegative")
        require(logical_ms >= last_time[run_id], f"recording time regressed in run {run_id}")
        last_time[run_id] = logical_ms
        if kind == "pointerDown":
            pointer = str(row.get("pointerId", ""))
            require(pointer, "pointerDown missing pointerId")
            key = (run_id, pointer)
            require(key not in active_pointers, f"pointer {pointer} pressed twice")
            active_pointers[key] = str(row.get("actionId", ""))
        elif kind in {"pointerUp", "pointerCancel"}:
            pointer = str(row.get("pointerId", ""))
            key = (run_id, pointer)
            require(key in active_pointers, f"pointer {pointer} released without down")
            del active_pointers[key]
        elif kind == "keyDown":
            code = str(row.get("code", ""))
            require(not row.get("repeat", False), "recording includes key-repeat as gameplay input")
            key = (run_id, code)
            require(key not in active_keys, f"key {code} pressed twice")
            active_keys.add(key)
        elif kind == "keyUp":
            key = (run_id, str(row.get("code", "")))
            require(key in active_keys, f"key {key[1]} released without down")
            active_keys.remove(key)
        elif kind in {"reset", "replay"}:
            active_pointers = {key: value for key, value in active_pointers.items() if key[0] != run_id}
            active_keys = {key for key in active_keys if key[0] != run_id}
    require(not active_pointers, f"recording leaves active pointers: {active_pointers}")
    require(not active_keys, f"recording leaves active keys: {active_keys}")


def validate_trace(trace: dict[str, Any], expected_mode: str) -> None:
    require(trace.get("schema") == "r4d.music-performance.rev3.logical-trace.v1", "trace schema mismatch")
    require(trace.get("clockMode") == expected_mode, f"trace clock mode is not {expected_mode}")
    events = trace.get("events", [])
    require(events, f"{expected_mode} trace has no events")
    sequences = [row.get("seq") for row in events]
    require(sequences == list(range(1, len(events) + 1)), f"{expected_mode} trace seq is not contiguous")
    for row in events:
        require(isinstance(row.get("logicalMs"), (int, float)), f"{expected_mode} trace event lacks logicalMs")
        require(row.get("type") != "autoTap", "step trace contains autotap")
        require(not row.get("inputSynthesized", False), "trace synthesized gameplay input")
    if expected_mode == "manual-step":
        require(trace.get("manualClock") is True, "step trace did not use a manual clock")
        require(
            isinstance(trace.get("wallDurationMs"), (int, float))
            and isinstance(trace.get("logicalSpanMs"), (int, float))
            and trace["wallDurationMs"] < trace["logicalSpanMs"],
            "manual-step evidence waited through realtime duration",
        )
        modes = {row.get("advanceMode") for row in events if row.get("type") == "clockAdvance"}
        require({"frame", "delta", "next-event"} <= modes, "step trace lacks required advance commands")


def normalized_logical_results(trace: dict[str, Any]) -> list[dict[str, Any]]:
    keep = ("runId", "logicalMs", "type", "actionId", "result", "pointerId", "reason", "played", "missed")
    return [
        {key: row[key] for key in keep if key in row}
        for row in trace["events"]
        if row.get("type") in LOGICAL_RESULT_TYPES
    ]


def validate_realtime_step_equivalence(recording: dict[str, Any], realtime: dict[str, Any], step: dict[str, Any]) -> None:
    validate_recording(recording)
    validate_trace(realtime, "realtime")
    validate_trace(step, "manual-step")
    require(realtime.get("recordingIdentity") == recording.get("identity"), "realtime trace recording identity mismatch")
    require(step.get("recordingIdentity") == recording.get("identity"), "step trace recording identity mismatch")
    require(
        normalized_logical_results(realtime) == normalized_logical_results(step),
        "realtime and manual-step logical results differ",
    )
    results = normalized_logical_results(realtime)
    hit_results = {row.get("result") for row in results if row.get("type") == "hit"}
    require({"early", "late", "boundary"} <= hit_results, "trace lacks early/late/event-boundary hits")
    require(any(row.get("type") == "miss" for row in results), "trace lacks a miss/empty result")
    attacks_by_time: dict[tuple[str, float], list[dict[str, Any]]] = defaultdict(list)
    for row in results:
        if row.get("type") == "attack":
            attacks_by_time[(str(row.get("runId")), float(row.get("logicalMs", 0)))].append(row)
    require(
        any(len({row.get("pointerId") for row in rows}) >= 2 for rows in attacks_by_time.values()),
        "trace lacks an independent two-pointer double",
    )
    intervals: list[tuple[str, float, float]] = []
    down: dict[tuple[str, str], float] = {}
    for row in recording["events"]:
        key = (str(row.get("runId")), str(row.get("pointerId")))
        if row.get("kind") == "pointerDown":
            down[key] = float(row["logicalMs"])
        elif row.get("kind") in {"pointerUp", "pointerCancel"} and key in down:
            intervals.append((key[1], down.pop(key), float(row["logicalMs"])))
    require(
        any(a_start < b_end and b_start < a_end for index, (_, a_start, a_end) in enumerate(intervals) for _, b_start, b_end in intervals[index + 1 :]),
        "recording lacks two independently overlapping held contacts",
    )
    step_advances = [row for row in step["events"] if row.get("type") == "clockAdvance"]
    require(
        any(sum(start < float(row["logicalMs"]) < end for row in step_advances) >= 2 for _, start, end in intervals),
        "no held contact spans multiple manual clock steps",
    )
    require(any(row.get("type") == "reset" for row in results), "trace lacks reset")
    require(any(row.get("type") == "replayStart" for row in results), "trace lacks replay")


def validate_pause(pause: dict[str, Any]) -> None:
    cases = pause.get("intentionalCases", [])
    require({row.get("kind") for row in cases} == {"motif", "hold"}, "intentional pause must cover motif and hold")
    for row in cases:
        before = row.get("before", {})
        waited = row.get("afterWallWait", {})
        continued = row.get("atContinue", {})
        for key in ("logicalMs", "musicBeat", "deadlineMs"):
            require(before.get(key) == waited.get(key) == continued.get(key), f"pause drifted {key} in {row.get('id')}")
        require(row.get("wallPauseMs", 0) > 0, "pause fixture must include nonzero wall time")
        preview = row.get("preview", {})
        require(preview.get("gameTransportState") == "paused", "preview resumed game transport")
        require(preview.get("transportId") != before.get("transportId"), "preview did not use a distinct transport")
        require(preview.get("gameLogicalDeltaMs") == 0, "preview advanced logical game time")
        require(preview.get("gameAttackCount") == 0, "preview emitted a gameplay attack")
        resume = row.get("resume", {})
        for key in ("backlogCount", "repeatedAttacks", "timeMisses", "stuckVoices", "stuckContacts"):
            require(resume.get(key) == 0, f"pause resume {key} is not zero in {row.get('id')}")
        require(resume.get("sameAttempt") is True, "continue did not preserve the attempt")
        require(resume.get("samePosition") is True, "continue did not preserve position")
        if row.get("kind") == "motif":
            require(resume.get("voiceContinuationCount", 0) >= 1, "motif pause lacks a continuation")
            require(resume.get("freshAttackCount") == 0, "motif resume repeated the attack")
        else:
            require(resume.get("holdOutcome") == "interrupted-by-pause", "hold pause outcome is not explicit")
            require(resume.get("holdMissDelta") == 0, "pause penalized the hold as a miss")
    background = pause.get("systemBackground", {})
    require(background.get("kind") == "system-background", "system background case is missing")
    require(background.get("reason") != "intentional-control-panel", "system background conflated with intentional pause")
    require(background.get("uiState") != "control-panel", "system background opened the control panel")


def snapshot_identity(snapshot: dict[str, Any]) -> str:
    body = {key: value for key, value in snapshot.items() if key != "identity"}
    return identity(body)


def validate_persistence(persistence: dict[str, Any]) -> None:
    require(persistence.get("autosave") == "automatic", "autosave is not automatic")
    require(persistence.get("saveButtonRequired") is False, "autosave wrongly requires a Save button")
    global_state = persistence.get("global", {})
    per_song = persistence.get("perSong", {})
    require(set(per_song) == set(CONTROL_PACKAGES), "per-song settings do not cover all songs")
    transitions = persistence.get("transitions", [])
    require([row.get("operation") for row in transitions] == ["A", "B", "A", "repeat", "reload"], "persistence transitions must cover A→B→A/repeat/reload")
    for row in transitions:
        require(row.get("observedGlobal") == global_state, f"global state changed during {row.get('operation')}")
        package_id = row.get("packageId")
        require(row.get("observedSong") == per_song[package_id], f"per-song state not restored for {package_id}")
    applied = persistence.get("appliedVsPending", {})
    require(applied.get("appliedLayoutIdentity") != applied.get("pendingSettingsIdentity"), "applied and pending state are conflated")
    require(applied.get("pendingRequiresRebuild") is True, "pending layout change does not require explicit rebuild")
    require(applied.get("currentAttemptUses") == applied.get("appliedLayoutIdentity"), "pending settings leaked into current attempt")
    reset_scopes = {row.get("scope") for row in persistence.get("resets", [])}
    require(reset_scopes == {"parameter", "set", "v002-control", "custom-named"}, "reset/control/custom coverage incomplete")
    snapshot = persistence.get("snapshot", {})
    require(snapshot.get("identity") == snapshot_identity(snapshot), "snapshot identity mismatch")
    require(snapshot.get("algorithmVersion") and snapshot.get("packageVersion"), "snapshot lacks version identity")
    require(snapshot.get("layoutIdentity") and snapshot.get("settings"), "snapshot lacks applied layout/settings")
    invalid = persistence.get("invalidImports", [])
    require(invalid and all(row.get("accepted") is False and row.get("reason") for row in invalid), "incompatible snapshot imports are not rejected")


def layout_identity(layout: dict[str, Any]) -> str:
    basis = {
        "packageId": layout["packageId"],
        "algorithmVersion": layout["algorithmVersion"],
        "seed": layout.get("seed"),
        "sourceAttacks": layout["sourceAttacks"],
        "settings": layout["settings"],
        "actions": layout["actions"],
    }
    return identity(basis)


def max_same_hand_run(actions: list[dict[str, Any]]) -> int:
    ordered = sorted(actions, key=lambda row: (row["attackBeat"], row["actionId"]))
    maximum = current = 0
    previous = None
    for _, rows in _group_by_beat(ordered):
        hands = {row["hand"] for row in rows}
        if len(hands) == 2:
            previous = None
            current = 0
            continue
        hand = next(iter(hands))
        current = current + 1 if hand == previous else 1
        previous = hand
        maximum = max(maximum, current)
    return maximum


def _group_by_beat(actions: list[dict[str, Any]]) -> list[tuple[float, list[dict[str, Any]]]]:
    groups: dict[float, list[dict[str, Any]]] = defaultdict(list)
    for row in actions:
        groups[float(row["attackBeat"])].append(row)
    return [(beat, groups[beat]) for beat in sorted(groups)]


def compute_facts(layout: dict[str, Any]) -> dict[str, Any]:
    actions = layout["actions"]
    bpm = float(layout["environment"]["bpm"])
    duration_beats = float(layout["durationBeats"])
    by_hand: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for action in actions:
        by_hand[action["hand"]].append(action)
    repeats: list[float] = []
    transfers: list[float] = []
    for rows in by_hand.values():
        rows.sort(key=lambda row: (row["attackBeat"], row["actionId"]))
        for previous, current in zip(rows, rows[1:]):
            origin_beat = float(previous.get("holdReleaseBeat", previous["attackBeat"]))
            gap_ms = (float(current["attackBeat"]) - origin_beat) * 60_000 / bpm
            (repeats if previous["lane"] == current["lane"] else transfers).append(gap_ms)
    doubles = sum(1 for _, rows in _group_by_beat(actions) if len(rows) == 2)
    return {
        "sourceAttackCount": len(layout["sourceAttacks"]),
        "actionCount": len(actions),
        "actionsPerSecond": len(actions) / (duration_beats * 60 / bpm),
        "leftActions": sum(row["hand"] == "left" for row in actions),
        "rightActions": sum(row["hand"] == "right" for row in actions),
        "maxSameHandRun": max_same_hand_run(actions),
        "repeatCount": len(repeats),
        "transferCount": len(transfers),
        "minRepeatMs": min(repeats) if repeats else None,
        "minTransferMs": min(transfers) if transfers else None,
        "doubleCount": doubles,
        "holdCount": sum(row["kind"] == "hold" for row in actions),
    }


def same_value(left: Any, right: Any) -> bool:
    if isinstance(left, float) or isinstance(right, float):
        if left is None or right is None:
            return left is right
        return math.isclose(float(left), float(right), rel_tol=1e-9, abs_tol=1e-6)
    return left == right


def validate_layout(layout: dict[str, Any], synthetic: bool) -> dict[str, Any]:
    require(layout.get("schema") == "r4d.music-performance.rev3.layout-export.v1", "layout schema mismatch")
    package_id = layout.get("packageId")
    require(package_id in CONTROL_PACKAGES, f"unknown package {package_id}")
    source = layout.get("sourceAttacks", [])
    actions = layout.get("actions", [])
    require(source and actions, f"layout {layout.get('runId')} is empty")
    source_ids = [row.get("sourceAttackId") for row in source]
    require(len(source_ids) == len(set(source_ids)), f"layout {layout.get('runId')} duplicates source IDs")
    if not synthetic:
        require(len(source) == CONTROL_PACKAGES[package_id]["sourceAttacks"], f"{package_id} source attack universe changed")
    source_by_id = {row["sourceAttackId"]: row for row in source}
    action_ids = [row.get("actionId") for row in actions]
    require(len(action_ids) == len(set(action_ids)), f"layout {layout.get('runId')} duplicates action IDs")
    ownership: list[str] = []
    active_until = {"left": -math.inf, "right": -math.inf}
    lane_hand = {0: "left", 1: "left", 2: "right", 3: "right"}
    for action in sorted(actions, key=lambda row: (row["attackBeat"], row["actionId"])):
        require(action.get("kind") in {"short", "hold"}, f"invalid action kind in {layout.get('runId')}")
        require(action.get("lane") in lane_hand, f"invalid lane in {layout.get('runId')}")
        require(action.get("hand") == lane_hand[action["lane"]], f"lane/hand mismatch in {layout.get('runId')}")
        require(action.get("hiddenSolo") is False, f"hidden solo in {layout.get('runId')}")
        require(float(action["attackBeat"]) >= active_until[action["hand"]], f"hold overlaps the same hand in {layout.get('runId')}")
        refs = action.get("sourceAttackIds", [])
        require(refs, f"action {action.get('actionId')} has no source attack")
        require(len(refs) <= layout["settings"]["maxNotesPerGroup"], "action exceeds maxNotesPerGroup")
        require(all(ref in source_by_id for ref in refs), "action references unknown source attack")
        beats = [float(source_by_id[ref]["beat"]) for ref in refs]
        require(beats == sorted(beats), "source attack order changed inside a motif")
        require(beats[-1] - beats[0] <= layout["settings"]["maxGroupSpanBeats"], "motif exceeds maxGroupSpanBeats")
        ownership.extend(refs)
        if action["kind"] == "hold":
            require(float(action.get("holdReleaseBeat", -1)) > float(action["attackBeat"]), "hold lacks a later release beat")
            active_until[action["hand"]] = float(action["holdReleaseBeat"])
    require(Counter(ownership) == Counter(source_ids), f"source attacks are missing/duplicated in {layout.get('runId')}")
    for beat, rows in _group_by_beat(actions):
        require(len(rows) <= 2, f"more than two simultaneous actions at beat {beat}")
        require(len({row["hand"] for row in rows}) == len(rows), f"two simultaneous actions use one hand at beat {beat}")
    settings = layout["settings"]
    allowed = set(settings["allowedLanes"])
    require(all(row["lane"] in allowed for row in actions), "layout used a disabled lane")
    require(max_same_hand_run(actions) <= settings["maxSameHandRun"], "maxSameHandRun violated")
    facts = compute_facts(layout)
    for key, actual in facts.items():
        require(same_value(layout["achievedFacts"].get(key), actual), f"achieved fact {key} is false in {layout.get('runId')}")
    if facts["repeatCount"]:
        require(facts["minRepeatMs"] + 1e-6 >= settings["minRepeatMs"], "minimum repeat interval violated")
    if facts["transferCount"]:
        require(facts["minTransferMs"] + 1e-6 >= settings["minTransferMs"], "minimum transfer interval violated")
    require(facts["doubleCount"] <= settings["maxDoubleCount"], "double limit violated")
    require(facts["holdCount"] <= settings["maxHoldCount"], "hold limit violated")
    require(layout.get("identity") == layout_identity(layout), f"layout identity mismatch in {layout.get('runId')}")
    return facts


def validate_layouts(layout_section: dict[str, Any], synthetic: bool) -> None:
    layouts = layout_section.get("runs", [])
    require(layouts, "layout evidence is empty")
    by_id = {row.get("runId"): row for row in layouts}
    require(len(by_id) == len(layouts), "duplicate layout runId")
    require({row.get("packageId") for row in layouts} == set(CONTROL_PACKAGES), "layouts do not cover all three songs")
    for layout in layouts:
        validate_layout(layout, synthetic)
    for pair in layout_section.get("deterministicPairs", []):
        left, right = by_id[pair[0]], by_id[pair[1]]
        require(left["identity"] == right["identity"] and left["actions"] == right["actions"], f"determinism failed for {pair}")
    for pair in layout_section.get("materialDifferencePairs", []):
        left, right = by_id[pair[0]], by_id[pair[1]]
        require(left["identity"] != right["identity"] and left["actions"] != right["actions"], f"material settings did not change layout for {pair}")
    for pair in layout_section.get("environmentIndependencePairs", []):
        left, right = by_id[pair[0]], by_id[pair[1]]
        require(left["identity"] == right["identity"] and left["actions"] == right["actions"], f"BPM/visual/hit-line changed layout for {pair}")
        require(left["environment"] != right["environment"], f"environment independence pair is not different: {pair}")
    valid_identities = {row["identity"] for row in layouts}
    attempts = layout_section.get("conflictAttempts", [])
    require(attempts, "layout conflicts are not exercised")
    for attempt in attempts:
        require(attempt.get("status") == "conflict" and attempt.get("applied") is False, "conflict was silently applied")
        require(attempt.get("conflicts"), "conflict lacks an explanation")
        require(attempt.get("lastValidLayoutIdentity") in valid_identities, "conflict did not preserve the last valid layout")
        require(attempt.get("pendingSettingsIdentity"), "conflict lacks pending settings identity")


def validate_audio(audio: dict[str, Any], candidate_present: bool) -> None:
    if not candidate_present:
        require(audio.get("status") == "pending-candidate", "preflight audio must remain pending-candidate")
        require(not audio.get("captures"), "synthetic preflight must not pretend to have actual PCM")
        return
    require(audio.get("status") == "complete", "candidate audio evidence is incomplete")
    captures = audio.get("captures", [])
    require({row.get("packageId") for row in captures} == set(CONTROL_PACKAGES), "actual PCM does not cover all songs")
    for row in captures:
        require(row.get("sha256") and HEX64.fullmatch(row["sha256"]), "PCM capture lacks SHA-256")
        require(row.get("bytes", 0) > 0 and row.get("nonzeroSamples", 0) > 0, "PCM capture is empty/silent")
        require(0 < row.get("peak", 0) < 0.999, "PCM capture is silent or clipped")
        require(row.get("clippedSamplesAt0999") == 0, "PCM capture contains clipped samples")
        require(row.get("postInputFetches") == 0 and row.get("postInputDecodes") == 0, "audio path fetched/decoded after input")
    bpm_checks = audio.get("bpmPitchChecks", [])
    require({row.get("packageId") for row in bpm_checks} == set(CONTROL_PACKAGES), "BPM/pitch checks do not cover all songs")
    require(
        all(row.get("pitchPreserved") and len(row.get("bpmPoints", [])) >= 3 for row in bpm_checks),
        "BPM/pitch evidence failed or has fewer than three points",
    )
    pause_checks = audio.get("pauseChecks", [])
    require({row.get("packageId") for row in pause_checks} == set(CONTROL_PACKAGES), "audio pause checks do not cover all songs")
    require(
        all(
            row.get("noDrift")
            and row.get("noRepeatedAttack")
            and {case.get("kind") for case in row.get("cases", [])} >= {"motif", "hold"}
            for row in pause_checks
        ),
        "audio pause evidence failed or lacks motif/hold coverage",
    )


def validate_bundle(bundle_path: Path, bundle: dict[str, Any]) -> dict[str, Any]:
    require(bundle.get("schema") == "r4d.music-performance.rev3.qa-evidence-bundle.v1", "bundle schema mismatch")
    require(bundle.get("cardCommit") == CARD_COMMIT, "bundle references the wrong card")
    candidate = bundle.get("candidate", {})
    present = candidate.get("present") is True
    if present:
        require(HEX40.fullmatch(candidate.get("commit", "")) is not None, "candidate commit is invalid")
        require(HEX64.fullmatch(candidate.get("runtimeTreeSha256", "")) is not None, "candidate runtime tree is invalid")
    else:
        require(candidate.get("commit") is None and candidate.get("runtimeTreeSha256") is None, "preflight invented candidate identity")
    validate_control(bundle.get("controlV002", {}))
    recording = load_json(resolve_file(bundle_path, bundle["files"]["recording"]))
    realtime = load_json(resolve_file(bundle_path, bundle["files"]["realtimeTrace"]))
    step = load_json(resolve_file(bundle_path, bundle["files"]["stepTrace"]))
    validate_realtime_step_equivalence(recording, realtime, step)
    validate_pause(bundle.get("pause", {}))
    validate_persistence(bundle.get("persistence", {}))
    validate_layouts(bundle.get("layouts", {}), synthetic=bundle.get("fixtureKind") == "synthetic-contract")
    validate_audio(bundle.get("audio", {}), present)
    require(bundle.get("verdict") == "PREFLIGHT_ONLY" if not present else bundle.get("verdict") != "PREFLIGHT_ONLY", "bundle verdict/candidate state mismatch")
    return {
        "status": "PREFLIGHT_FIXTURE_VALID" if not present else "CANDIDATE_CONTRACT_CHECKS_PASSED",
        "candidatePresent": present,
        "cardCommit": CARD_COMMIT,
        "recordingIdentity": recording["identity"],
        "layoutRuns": len(bundle["layouts"]["runs"]),
        "note": "This status is not a Product PASS, human playability finding, acoustic latency measurement, or Max music acceptance.",
    }


def expect_failure(bundle_path: Path, bundle: dict[str, Any], mutation: str) -> str:
    try:
        validate_bundle(bundle_path, bundle)
    except ContractError:
        return mutation
    raise AssertionError(f"negative selftest unexpectedly passed: {mutation}")


def run_selftest(bundle_path: Path) -> dict[str, Any]:
    pristine = load_json(bundle_path)
    positive = validate_bundle(bundle_path, pristine)
    negative = []

    drift = copy.deepcopy(pristine)
    drift["pause"]["intentionalCases"][0]["afterWallWait"]["logicalMs"] += 1
    negative.append(expect_failure(bundle_path, drift, "pause-logical-drift"))

    snapshot = copy.deepcopy(pristine)
    snapshot["persistence"]["snapshot"]["settings"]["bpm"] += 1
    negative.append(expect_failure(bundle_path, snapshot, "snapshot-identity-mismatch"))

    duplicate = copy.deepcopy(pristine)
    duplicate["layouts"]["runs"][0]["actions"][0]["sourceAttackIds"].append(
        duplicate["layouts"]["runs"][0]["actions"][0]["sourceAttackIds"][0]
    )
    negative.append(expect_failure(bundle_path, duplicate, "duplicate-source-attack"))

    hidden = copy.deepcopy(pristine)
    hidden["layouts"]["runs"][0]["actions"][0]["hiddenSolo"] = True
    negative.append(expect_failure(bundle_path, hidden, "hidden-auto-solo"))

    candidate_without_audio = copy.deepcopy(pristine)
    candidate_without_audio["fixtureKind"] = "candidate-evidence"
    candidate_without_audio["candidate"] = {
        "present": True,
        "commit": "a" * 40,
        "runtimeTreeSha256": "b" * 64,
    }
    candidate_without_audio["verdict"] = "NOT_EVALUATED"
    negative.append(expect_failure(bundle_path, candidate_without_audio, "candidate-without-actual-pcm"))

    # Trace data lives in separate files; exercise its semantic comparator directly.
    recording = load_json(resolve_file(bundle_path, pristine["files"]["recording"]))
    realtime = load_json(resolve_file(bundle_path, pristine["files"]["realtimeTrace"]))
    step = load_json(resolve_file(bundle_path, pristine["files"]["stepTrace"]))
    step["events"] = copy.deepcopy(step["events"])
    attack = next(row for row in step["events"] if row.get("type") == "attack")
    attack["logicalMs"] += 1
    try:
        validate_realtime_step_equivalence(recording, realtime, step)
    except ContractError:
        negative.append("realtime-step-divergence")
    else:
        raise AssertionError("negative selftest unexpectedly passed: realtime-step-divergence")

    return {"positive": positive, "negativeCasesRejected": negative, "selftest": "PASS"}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", type=Path, help="candidate or fixture evidence bundle JSON")
    parser.add_argument("--selftest", action="store_true", help="validate golden fixture and negative mutations")
    args = parser.parse_args()
    default_bundle = Path(__file__).resolve().parents[1] / "fixtures" / "golden" / "evidence-bundle.json"
    bundle_path = (args.bundle or default_bundle).resolve()
    try:
        result = run_selftest(bundle_path) if args.selftest else validate_bundle(bundle_path, load_json(bundle_path))
    except (ContractError, KeyError, TypeError, json.JSONDecodeError) as error:
        print(json.dumps({"status": "FAIL", "error": str(error), "bundle": str(bundle_path)}, ensure_ascii=False, indent=2))
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
