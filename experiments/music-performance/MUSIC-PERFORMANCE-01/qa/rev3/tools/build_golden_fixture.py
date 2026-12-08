#!/usr/bin/env python3
"""Rebuild the synthetic rev3 contract fixture used to self-test the QA checker."""

from __future__ import annotations

import copy
import json
from pathlib import Path

import rev3_contract_check as contract


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "fixtures" / "golden"


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")


def source_attacks(prefix: str) -> list[dict[str, object]]:
    beats = [0.0, 1.0, 2.0, 3.0, 4.0, 4.0, 6.0, 7.0]
    return [
        {
            "sourceAttackId": f"{prefix}-source-{index:02d}",
            "beat": beat,
            "midi": 59 + index,
            "durationBeats": 0.5 if index != 7 else 1.0,
            "velocity": round(0.62 + index * 0.025, 3),
            "articulation": "sustain" if index == 7 else "natural",
        }
        for index, beat in enumerate(beats, start=1)
    ]


def action(action_id: str, beat: float, hand: str, lane: int, source_ids: list[str], kind: str = "short", release: float | None = None) -> dict[str, object]:
    row: dict[str, object] = {
        "actionId": action_id,
        "attackBeat": beat,
        "hand": hand,
        "lane": lane,
        "kind": kind,
        "sourceAttackIds": source_ids,
        "hiddenSolo": False,
    }
    if release is not None:
        row["holdReleaseBeat"] = release
    return row


def settings(max_notes: int) -> dict[str, object]:
    return {
        "actionFrequencyTarget": 1.0 if max_notes == 1 else 0.8,
        "maxNotesPerGroup": max_notes,
        "maxGroupSpanBeats": 0.0 if max_notes == 1 else 1.0,
        "alternationPreference": 0.8,
        "maxSameHandRun": 2,
        "minRepeatMs": 300,
        "minTransferMs": 300,
        "allowedLanes": [0, 1, 2, 3],
        "laneStayPreference": 0.35 if max_notes == 1 else 0.7,
        "maxDoubleCount": 1,
        "maxHoldCount": 1,
        "holdEnabled": True,
    }


def dense_actions(prefix: str) -> list[dict[str, object]]:
    s = lambda number: f"{prefix}-source-{number:02d}"
    return [
        action(f"{prefix}-action-01", 0.0, "left", 0, [s(1)]),
        action(f"{prefix}-action-02", 1.0, "right", 2, [s(2)]),
        action(f"{prefix}-action-03", 2.0, "left", 1, [s(3)]),
        action(f"{prefix}-action-04", 3.0, "right", 3, [s(4)]),
        action(f"{prefix}-action-05", 4.0, "left", 0, [s(5)]),
        action(f"{prefix}-action-06", 4.0, "right", 2, [s(6)]),
        action(f"{prefix}-action-07", 6.0, "left", 1, [s(7)], "hold", 6.75),
        action(f"{prefix}-action-08", 7.0, "right", 3, [s(8)]),
    ]


def grouped_actions(prefix: str) -> list[dict[str, object]]:
    s = lambda number: f"{prefix}-source-{number:02d}"
    return [
        action(f"{prefix}-group-01", 0.0, "left", 0, [s(1), s(2)]),
        action(f"{prefix}-group-02", 2.0, "right", 2, [s(3)]),
        action(f"{prefix}-group-03", 3.0, "left", 1, [s(4)]),
        action(f"{prefix}-group-04", 4.0, "left", 0, [s(5)]),
        action(f"{prefix}-group-05", 4.0, "right", 2, [s(6)]),
        action(f"{prefix}-group-06", 6.0, "left", 1, [s(7)], "hold", 6.75),
        action(f"{prefix}-group-07", 7.0, "right", 3, [s(8)]),
    ]


def make_layout(run_id: str, package_id: str, prefix: str, pattern: str, bpm: int = 120, warning: float = 2.4, hit_line: float = 0.72) -> dict[str, object]:
    row: dict[str, object] = {
        "schema": "r4d.music-performance.rev3.layout-export.v1",
        "runId": run_id,
        "packageId": package_id,
        "algorithmVersion": "fixture-layout-v1",
        "seed": "contract-seed-01",
        "durationBeats": 8.0,
        "sourceAttacks": source_attacks(prefix),
        "settings": settings(1 if pattern == "dense" else 2),
        "environment": {
            "bpm": bpm,
            "visualWarningSeconds": warning,
            "hitLineRatio": hit_line,
            "evaluationWindowMs": 180,
        },
        "actions": dense_actions(prefix) if pattern == "dense" else grouped_actions(prefix),
    }
    row["identity"] = contract.layout_identity(row)
    row["achievedFacts"] = contract.compute_facts(row)
    return row


def make_recording() -> dict[str, object]:
    events = [
        {"runId": "main", "logicalMs": 900, "kind": "pointerDown", "pointerId": "p-early", "actionId": "action-early"},
        {"runId": "main", "logicalMs": 940, "kind": "pointerUp", "pointerId": "p-early", "actionId": "action-early"},
        {"runId": "main", "logicalMs": 1200, "kind": "emptyTap"},
        {"runId": "main", "logicalMs": 2000, "kind": "pointerDown", "pointerId": "p-left", "actionId": "double-left"},
        {"runId": "main", "logicalMs": 2000, "kind": "pointerDown", "pointerId": "p-right", "actionId": "double-right"},
        {"runId": "main", "logicalMs": 2080, "kind": "pointerUp", "pointerId": "p-left", "actionId": "double-left"},
        {"runId": "main", "logicalMs": 2080, "kind": "pointerUp", "pointerId": "p-right", "actionId": "double-right"},
        {"runId": "main", "logicalMs": 3000, "kind": "pointerDown", "pointerId": "hold-left", "actionId": "hold-left"},
        {"runId": "main", "logicalMs": 3100, "kind": "pointerDown", "pointerId": "hold-right", "actionId": "hold-right"},
        {"runId": "main", "logicalMs": 3400, "kind": "pointerUp", "pointerId": "hold-right", "actionId": "hold-right"},
        {"runId": "main", "logicalMs": 4200, "kind": "pointerUp", "pointerId": "hold-left", "actionId": "hold-left"},
        {"runId": "main", "logicalMs": 5000, "kind": "pointerDown", "pointerId": "p-late", "actionId": "action-late"},
        {"runId": "main", "logicalMs": 5050, "kind": "pointerUp", "pointerId": "p-late", "actionId": "action-late"},
        {"runId": "reset-case", "logicalMs": 5500, "kind": "reset"},
        {"runId": "replay-case", "logicalMs": 0, "kind": "replay"},
        {"runId": "replay-case", "logicalMs": 1000, "kind": "keyDown", "code": "Digit1", "repeat": False, "actionId": "boundary-action"},
        {"runId": "replay-case", "logicalMs": 1060, "kind": "keyUp", "code": "Digit1", "actionId": "boundary-action"},
    ]
    for seq, row in enumerate(events, start=1):
        row["seq"] = seq
    body: dict[str, object] = {
        "schema": "r4d.music-performance.rev3.input-recording.v1",
        "id": "golden-manual-input-01",
        "operator": "manual",
        "autoTap": False,
        "layoutIdentity": "fixture-layout-reference",
        "settingsSnapshotIdentity": "fixture-settings-reference",
        "coverage": sorted(contract.REQUIRED_RECORDING_COVERAGE),
        "events": events,
    }
    body["identity"] = contract.identity(body)
    return body


def result_events() -> list[dict[str, object]]:
    return [
        {"runId": "main", "logicalMs": 900, "type": "contactDown", "pointerId": "p-early", "actionId": "action-early"},
        {"runId": "main", "logicalMs": 900, "type": "hit", "pointerId": "p-early", "actionId": "action-early", "result": "early"},
        {"runId": "main", "logicalMs": 900, "type": "attack", "pointerId": "p-early", "actionId": "action-early"},
        {"runId": "main", "logicalMs": 940, "type": "contactUp", "pointerId": "p-early", "actionId": "action-early"},
        {"runId": "main", "logicalMs": 1200, "type": "miss", "result": "empty"},
        {"runId": "main", "logicalMs": 2000, "type": "contactDown", "pointerId": "p-left", "actionId": "double-left"},
        {"runId": "main", "logicalMs": 2000, "type": "hit", "pointerId": "p-left", "actionId": "double-left", "result": "on-time"},
        {"runId": "main", "logicalMs": 2000, "type": "attack", "pointerId": "p-left", "actionId": "double-left"},
        {"runId": "main", "logicalMs": 2000, "type": "contactDown", "pointerId": "p-right", "actionId": "double-right"},
        {"runId": "main", "logicalMs": 2000, "type": "hit", "pointerId": "p-right", "actionId": "double-right", "result": "on-time"},
        {"runId": "main", "logicalMs": 2000, "type": "attack", "pointerId": "p-right", "actionId": "double-right"},
        {"runId": "main", "logicalMs": 2080, "type": "contactUp", "pointerId": "p-left", "actionId": "double-left"},
        {"runId": "main", "logicalMs": 2080, "type": "contactUp", "pointerId": "p-right", "actionId": "double-right"},
        {"runId": "main", "logicalMs": 3000, "type": "contactDown", "pointerId": "hold-left", "actionId": "hold-left"},
        {"runId": "main", "logicalMs": 3000, "type": "hit", "pointerId": "hold-left", "actionId": "hold-left", "result": "hold-start"},
        {"runId": "main", "logicalMs": 3000, "type": "attack", "pointerId": "hold-left", "actionId": "hold-left"},
        {"runId": "main", "logicalMs": 3100, "type": "contactDown", "pointerId": "hold-right", "actionId": "hold-right"},
        {"runId": "main", "logicalMs": 3100, "type": "hit", "pointerId": "hold-right", "actionId": "hold-right", "result": "hold-start"},
        {"runId": "main", "logicalMs": 3100, "type": "attack", "pointerId": "hold-right", "actionId": "hold-right"},
        {"runId": "main", "logicalMs": 3400, "type": "contactUp", "pointerId": "hold-right", "actionId": "hold-right"},
        {"runId": "main", "logicalMs": 3400, "type": "release", "pointerId": "hold-right", "actionId": "hold-right", "reason": "pointerup"},
        {"runId": "main", "logicalMs": 4200, "type": "contactUp", "pointerId": "hold-left", "actionId": "hold-left"},
        {"runId": "main", "logicalMs": 4200, "type": "release", "pointerId": "hold-left", "actionId": "hold-left", "reason": "pointerup"},
        {"runId": "main", "logicalMs": 5000, "type": "contactDown", "pointerId": "p-late", "actionId": "action-late"},
        {"runId": "main", "logicalMs": 5000, "type": "hit", "pointerId": "p-late", "actionId": "action-late", "result": "late"},
        {"runId": "main", "logicalMs": 5000, "type": "attack", "pointerId": "p-late", "actionId": "action-late"},
        {"runId": "main", "logicalMs": 5050, "type": "contactUp", "pointerId": "p-late", "actionId": "action-late"},
        {"runId": "reset-case", "logicalMs": 5500, "type": "reset", "reason": "operator"},
        {"runId": "replay-case", "logicalMs": 0, "type": "replayStart"},
        {"runId": "replay-case", "logicalMs": 1000, "type": "hit", "pointerId": "key:Digit1", "actionId": "boundary-action", "result": "boundary"},
        {"runId": "replay-case", "logicalMs": 1000, "type": "attack", "pointerId": "key:Digit1", "actionId": "boundary-action"},
        {"runId": "replay-case", "logicalMs": 1200, "type": "summary", "played": 1, "missed": 0},
    ]


def make_trace(recording_identity: str, mode: str) -> dict[str, object]:
    logical = result_events()
    events: list[dict[str, object]] = []
    if mode == "realtime":
        events = copy.deepcopy(logical)
    else:
        advance_modes = ["frame", "delta", "next-event"]
        for index, event in enumerate(logical):
            events.append({
                "runId": event["runId"],
                "logicalMs": event["logicalMs"],
                "type": "clockAdvance",
                "advanceMode": advance_modes[index % len(advance_modes)],
                "inputSynthesized": False,
            })
            events.append(copy.deepcopy(event))
    for seq, row in enumerate(events, start=1):
        row["seq"] = seq
    return {
        "schema": "r4d.music-performance.rev3.logical-trace.v1",
        "clockMode": mode,
        "recordingIdentity": recording_identity,
        "manualClock": mode == "manual-step",
        "logicalSpanMs": 5500,
        "wallDurationMs": 6000 if mode == "realtime" else 210,
        "events": events,
    }


def pause_fixture() -> dict[str, object]:
    common_resume = {
        "sameAttempt": True,
        "samePosition": True,
        "backlogCount": 0,
        "repeatedAttacks": 0,
        "timeMisses": 0,
        "stuckVoices": 0,
        "stuckContacts": 0,
    }
    return {
        "intentionalCases": [
            {
                "id": "pause-during-motif",
                "kind": "motif",
                "wallPauseMs": 4200,
                "before": {"logicalMs": 2400, "musicBeat": 3.84, "deadlineMs": 2720, "transportId": "game"},
                "afterWallWait": {"logicalMs": 2400, "musicBeat": 3.84, "deadlineMs": 2720},
                "atContinue": {"logicalMs": 2400, "musicBeat": 3.84, "deadlineMs": 2720},
                "preview": {"transportId": "preview-1", "gameTransportState": "paused", "gameLogicalDeltaMs": 0, "gameAttackCount": 0},
                "resume": {**common_resume, "voiceContinuationCount": 1, "freshAttackCount": 0},
            },
            {
                "id": "pause-during-hold",
                "kind": "hold",
                "wallPauseMs": 3600,
                "before": {"logicalMs": 5100, "musicBeat": 8.16, "deadlineMs": 5600, "transportId": "game"},
                "afterWallWait": {"logicalMs": 5100, "musicBeat": 8.16, "deadlineMs": 5600},
                "atContinue": {"logicalMs": 5100, "musicBeat": 8.16, "deadlineMs": 5600},
                "preview": {"transportId": "preview-2", "gameTransportState": "paused", "gameLogicalDeltaMs": 0, "gameAttackCount": 0},
                "resume": {**common_resume, "holdOutcome": "interrupted-by-pause", "holdMissDelta": 0},
            },
        ],
        "systemBackground": {
            "kind": "system-background",
            "reason": "document-hidden",
            "uiState": "interrupted-overlay",
            "sharesIntentionalPauseCommand": False,
        },
    }


def persistence_fixture(layout_identity: str) -> dict[str, object]:
    mountain, rondo, wellerman = contract.CONTROL_PACKAGES
    global_state = {"hitLineRatio": 0.72, "visualWarningSeconds": 2.4, "masterGain": 0.86, "effectsLevel": 0.5}
    per_song = {
        mountain: {"bpm": 96, "layoutSet": "custom-a", "timbre": "violin", "soloGain": 0.9, "accompanimentGain": 0.78},
        rondo: {"bpm": 108, "layoutSet": "v002-control", "timbre": "harmonica", "soloGain": 0.82, "accompanimentGain": 0.74},
        wellerman: {"bpm": 96, "layoutSet": "custom-b", "timbre": "violin", "soloGain": 0.88, "accompanimentGain": 0.76},
    }
    snapshot: dict[str, object] = {
        "schema": "r4d.music-performance.rev3.settings-snapshot.v1",
        "name": "qa-custom-a",
        "packageId": mountain,
        "packageVersion": "rev3-fixture",
        "algorithmVersion": "fixture-layout-v1",
        "layoutIdentity": layout_identity,
        "seed": "contract-seed-01",
        "settings": per_song[mountain],
        "global": global_state,
    }
    snapshot["identity"] = contract.snapshot_identity(snapshot)
    return {
        "autosave": "automatic",
        "saveButtonRequired": False,
        "global": global_state,
        "perSong": per_song,
        "transitions": [
            {"operation": "A", "packageId": mountain, "observedGlobal": global_state, "observedSong": per_song[mountain]},
            {"operation": "B", "packageId": rondo, "observedGlobal": global_state, "observedSong": per_song[rondo]},
            {"operation": "A", "packageId": mountain, "observedGlobal": global_state, "observedSong": per_song[mountain]},
            {"operation": "repeat", "packageId": mountain, "observedGlobal": global_state, "observedSong": per_song[mountain]},
            {"operation": "reload", "packageId": mountain, "observedGlobal": global_state, "observedSong": per_song[mountain]},
        ],
        "appliedVsPending": {
            "appliedLayoutIdentity": layout_identity,
            "pendingSettingsIdentity": contract.identity({"density": 0.4, "maxNotes": 2}),
            "pendingRequiresRebuild": True,
            "currentAttemptUses": layout_identity,
        },
        "resets": [
            {"scope": "parameter", "target": "bpm", "result": 96},
            {"scope": "set", "target": "custom-a", "result": "defaults"},
            {"scope": "v002-control", "target": mountain, "result": "frozen-exact"},
            {"scope": "custom-named", "target": "qa-custom-a", "result": "restored"},
        ],
        "snapshot": snapshot,
        "invalidImports": [
            {"case": "wrong-package-version", "accepted": False, "reason": "package-version-mismatch"},
            {"case": "wrong-algorithm-version", "accepted": False, "reason": "algorithm-version-mismatch"},
            {"case": "tampered-identity", "accepted": False, "reason": "snapshot-identity-mismatch"},
        ],
    }


def control_fixture() -> dict[str, object]:
    return {
        "candidateCommit": contract.V002_CANDIDATE,
        "runtimeTreeSha256": contract.V002_RUNTIME_TREE,
        "reviewUrl": "https://superflight.space/review/r4d/music-performance-01/v002/",
        "packages": [
            {"packageId": package_id, "presetMode": "frozen-exact", **values}
            for package_id, values in contract.CONTROL_PACKAGES.items()
        ],
    }


def main() -> int:
    packages = [
        ("mountain", "r4d-music-mountain-king-rev2-slice-01"),
        ("rondo", "r4d-music-rondo-alla-turca-rev2-01"),
        ("wellerman", "r4d-music-wellerman-rev2-01"),
    ]
    runs = []
    deterministic = []
    material = []
    environment = []
    conflicts = []
    for prefix, package_id in packages:
        dense = make_layout(f"{prefix}-dense", package_id, prefix, "dense")
        repeat = copy.deepcopy(dense)
        repeat["runId"] = f"{prefix}-dense-repeat"
        grouped = make_layout(f"{prefix}-grouped", package_id, prefix, "grouped")
        environment_variant = copy.deepcopy(dense)
        environment_variant["runId"] = f"{prefix}-dense-env-variant"
        environment_variant["environment"] = {"bpm": 90, "visualWarningSeconds": 3.1, "hitLineRatio": 0.58, "evaluationWindowMs": 180}
        environment_variant["achievedFacts"] = contract.compute_facts(environment_variant)
        runs.extend([dense, repeat, grouped, environment_variant])
        deterministic.append([dense["runId"], repeat["runId"]])
        material.append([dense["runId"], grouped["runId"]])
        environment.append([dense["runId"], environment_variant["runId"]])
        conflicts.append({
            "id": f"{prefix}-impossible-one-hand-alternation",
            "status": "conflict",
            "applied": False,
            "conflicts": ["strict-alternation-requires-both-hands", "allowed-lanes-only-left"],
            "lastValidLayoutIdentity": dense["identity"],
            "pendingSettingsIdentity": contract.identity({"allowedLanes": [0, 1], "alternationPreference": 1.0}),
        })

    recording = make_recording()
    realtime = make_trace(recording["identity"], "realtime")
    step = make_trace(recording["identity"], "manual-step")
    write_json(OUT / "input-recording.json", recording)
    write_json(OUT / "realtime-trace.json", realtime)
    write_json(OUT / "step-trace.json", step)

    bundle = {
        "schema": "r4d.music-performance.rev3.qa-evidence-bundle.v1",
        "cardCommit": contract.CARD_COMMIT,
        "fixtureKind": "synthetic-contract",
        "verdict": "PREFLIGHT_ONLY",
        "candidate": {"present": False, "commit": None, "runtimeTreeSha256": None},
        "files": {
            "recording": "input-recording.json",
            "realtimeTrace": "realtime-trace.json",
            "stepTrace": "step-trace.json",
        },
        "controlV002": control_fixture(),
        "pause": pause_fixture(),
        "persistence": persistence_fixture(runs[0]["identity"]),
        "layouts": {
            "runs": runs,
            "deterministicPairs": deterministic,
            "materialDifferencePairs": material,
            "environmentIndependencePairs": environment,
            "conflictAttempts": conflicts,
        },
        "audio": {
            "status": "pending-candidate",
            "captures": [],
            "requiredWhenCandidateExists": [
                "actual browser PCM for all three songs",
                "zero post-input audio fetch/decode",
                "BPM without pitch shift",
                "intentional pause/resume audio contract",
            ],
        },
        "limitations": [
            "Synthetic fixtures exercise the checker, not a Product implementation.",
            "Step mode is manual deterministic input replay, not autotap or a human simulator.",
            "No actual PCM or Product candidate exists at preflight time.",
        ],
    }
    write_json(OUT / "evidence-bundle.json", bundle)
    print(json.dumps({"status": "BUILT", "bundle": str((OUT / 'evidence-bundle.json').resolve()), "layouts": len(runs)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
