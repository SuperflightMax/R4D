#!/usr/bin/env python3
"""Machine-check the rev6 matrix/evidence export; never substitutes for browser QA."""

from __future__ import annotations

import argparse
import copy
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any


SCHEMA = "r4d.music-performance.qa.rev6-candidate-export.v1"
SONG_IDS = (
    "r4d-music-shchedryk-industrial-rev5-01",
    "r4d-music-jingle-western-rev5-01",
    "r4d-music-mozart-power-rev5-01",
    "r4d-music-mozart-orchestra-rev5-01",
    "r4d-music-jingle-swing-rev5-01",
    "r4d-music-dog-waltz-polka-rev5-01",
    "r4d-music-mountain-king-rev2-slice-01",
    "r4d-music-rondo-alla-turca-rev2-01",
    "r4d-music-wellerman-rev2-01",
)
AXES = ("frequency", "fingerWork", "tempo")
ALIGNMENT_TOLERANCE_SECONDS = 0.001


def issue(items: list[dict[str, Any]], code: str, message: str, path: str = "") -> None:
    items.append({"code": code, "path": path, "message": message})


def require_true(container: dict[str, Any], key: str, issues: list[dict[str, Any]], path: str) -> None:
    if container.get(key) is not True:
        issue(issues, "SCENARIO_NOT_PROVEN", f"{key} must be true", f"{path}.{key}")


def config_actions(config: dict[str, Any]) -> list[dict[str, Any]]:
    actions = config.get("actions")
    return actions if isinstance(actions, list) else []


def moment_signature(config: dict[str, Any]) -> tuple[tuple[str, float], ...]:
    moments: dict[str, float] = {}
    for action in config_actions(config):
        moments[str(action.get("momentId"))] = float(action.get("musicalBeat", 0.0))
    return tuple(sorted(moments.items()))


def moment_ids(config: dict[str, Any]) -> set[str]:
    return {str(item.get("momentId")) for item in config_actions(config)}


def finger_signature(config: dict[str, Any]) -> tuple[tuple[str, str, str, int], ...]:
    return tuple(sorted(
        (
            str(item.get("momentId")),
            "+".join(sorted(str(value) for value in item.get("sourceAttackIds", []))),
            str(item.get("hand")),
            int(item.get("lane", 0)),
        )
        for item in config_actions(config)
    ))


def musical_pattern_signature(config: dict[str, Any]) -> tuple[tuple[Any, ...], ...]:
    return tuple(sorted(
        (
            str(item.get("id")), str(item.get("momentId")), float(item.get("musicalBeat", 0.0)),
            str(item.get("hand")), int(item.get("lane", 0)), str(item.get("type")),
            tuple(item.get("sourceAttackIds", [])),
        )
        for item in config_actions(config)
    ))


def derive_coordination_facts(actions: list[dict[str, Any]], pair_count: int) -> dict[str, Any]:
    ordered = sorted(actions, key=lambda item: (float(item.get("expectedAttackSeconds", 0.0)), str(item.get("id"))))
    repeats = transfers = alternating = 0
    series = 1 if ordered else 0
    maximum_series = series
    for previous, current in zip(ordered, ordered[1:]):
        if previous.get("hand") == current.get("hand"):
            series += 1
            if previous.get("lane") == current.get("lane"):
                repeats += 1
            else:
                transfers += 1
        else:
            alternating += 1
            series = 1
        maximum_series = max(maximum_series, series)
    peak = 0
    times = [float(item.get("expectedAttackSeconds", 0.0)) for item in ordered]
    for index, start in enumerate(times):
        count = 0
        for value in times[index:]:
            if value - start >= 1.0 - 1e-9:
                break
            count += 1
        peak = max(peak, count)
    return {
        "sameLaneRepeats": repeats,
        "sameHandTransfers": transfers,
        "alternatingTransitions": alternating,
        "maxSameHandSeries": maximum_series,
        "peakActionsPerSecond": peak,
        "leftActions": sum(item.get("hand") == "left" for item in ordered),
        "rightActions": sum(item.get("hand") == "right" for item in ordered),
        "pairs": pair_count,
    }


def validate_config(config: dict[str, Any], issues: list[dict[str, Any]], path: str) -> dict[str, int]:
    actions = config_actions(config)
    if not actions:
        issue(issues, "EMPTY_CONFIG", "configuration has no actual actions", path)
        return {"moments": 0, "actions": 0, "pairs": 0}
    by_moment: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_attack_time: dict[int, list[dict[str, Any]]] = defaultdict(list)
    source_ids: set[str] = set()
    seen_action_ids: set[str] = set()
    holds_by_hand: dict[str, list[tuple[float, float, str]]] = defaultdict(list)
    for index, action in enumerate(actions):
        action_path = f"{path}.actions[{index}]"
        action_id = str(action.get("id", ""))
        if not action_id or action_id in seen_action_ids:
            issue(issues, "ACTION_ID_INVALID", "action id is absent or duplicated", action_path)
        seen_action_ids.add(action_id)
        moment_id = str(action.get("momentId", ""))
        hand = action.get("hand")
        lane = action.get("lane")
        if not moment_id:
            issue(issues, "MOMENT_ID_MISSING", "action must name its musical moment", action_path)
        if hand not in ("left", "right") or lane not in (1, 2, 3, 4) or (lane <= 2) != (hand == "left"):
            issue(issues, "HAND_LANE_INVALID", "lanes 1-2 are left and 3-4 are right", action_path)
        by_moment[moment_id].append(action)
        try:
            expected = float(action["expectedAttackSeconds"])
            source = float(action["sourceFirstAttackSeconds"])
            if abs(expected - source) > ALIGNMENT_TOLERANCE_SECONDS + 1e-12:
                issue(issues, "ATTACK_ALIGNMENT", f"expected/source first attack differ by {(expected-source)*1000:.3f} ms", action_path)
            by_attack_time[round(expected * 1_000_000)].append(action)
        except (KeyError, TypeError, ValueError):
            issue(issues, "ATTACK_TIME_MISSING", "expected and source first-attack seconds are required", action_path)
            expected = 0.0
        ids = action.get("sourceAttackIds")
        if not isinstance(ids, list) or not ids:
            issue(issues, "SOURCE_ATTACKS_MISSING", "source attack identities are required", action_path)
        else:
            for source_id in ids:
                source_id = str(source_id)
                if source_id in source_ids:
                    issue(issues, "SOURCE_ATTACK_DUPLICATED", f"{source_id} is assigned more than once", action_path)
                source_ids.add(source_id)
        if action.get("type") == "hold":
            release = action.get("holdReleaseSeconds")
            if not isinstance(release, (int, float)) or float(release) <= expected:
                issue(issues, "HOLD_RELEASE_INVALID", "hold release must be after its attack", action_path)
            elif hand in ("left", "right"):
                holds_by_hand[hand].append((expected, float(release), action_id))

    pairs = 0
    for moment_id, group in by_moment.items():
        times = {round(float(item.get("expectedAttackSeconds", 0.0)) * 1_000_000) for item in group}
        if len(times) != 1:
            issue(issues, "MOMENT_TIME_SPLIT", f"moment {moment_id} has more than one attack time", path)
        hands = [item.get("hand") for item in group]
        if len(hands) != len(set(hands)):
            issue(issues, "SAME_HAND_SIMULTANEOUS", f"moment {moment_id} needs two actions from one hand", path)
        if len(group) == 2 and set(hands) == {"left", "right"}:
            pairs += 1
        elif len(group) > 2:
            issue(issues, "MOMENT_OVER_CAPACITY", f"moment {moment_id} has more than two actions", path)

    for time_key, group in by_attack_time.items():
        ids = {str(item.get("momentId")) for item in group}
        if len(ids) > 1:
            issue(issues, "ATTACK_TIME_SPLIT", f"same attack time {time_key / 1_000_000:.6f}s is split across moment IDs", path)
        hands = [item.get("hand") for item in group]
        if len(hands) != len(set(hands)):
            issue(issues, "SAME_HAND_SIMULTANEOUS", f"same-hand actions share attack time {time_key / 1_000_000:.6f}s", path)

    for hand in ("left", "right"):
        hand_actions = sorted(
            (float(item.get("expectedAttackSeconds", 0.0)), str(item.get("id")))
            for item in actions if item.get("hand") == hand
        )
        for start, release, hold_id in holds_by_hand[hand]:
            for attack, action_id in hand_actions:
                if action_id != hold_id and start < attack < release - 1e-9:
                    issue(issues, "HOLD_HAND_CONFLICT", f"{hand} action {action_id} occurs before {hold_id} releases", path)

    declared = {
        "moments": config.get("momentCount"),
        "actions": config.get("actionCount"),
        "pairs": config.get("pairCount"),
    }
    actual = {"moments": len(by_moment), "actions": len(actions), "pairs": pairs}
    for key in actual:
        if declared[key] != actual[key]:
            issue(issues, "FACT_MISMATCH", f"declared {key}={declared[key]!r}, actual={actual[key]}", path)
    derived_facts = derive_coordination_facts(actions, pairs)
    declared_facts = config.get("facts")
    if not isinstance(declared_facts, dict):
        issue(issues, "COORDINATION_FACTS_MISSING", "actual repeat/transfer/series/peak/hand facts are required", path)
    else:
        for key, value in derived_facts.items():
            if declared_facts.get(key) != value:
                issue(issues, "COORDINATION_FACT_MISMATCH", f"declared {key}={declared_facts.get(key)!r}, actual={value}", path)
    if config.get("pitchPreserved") is not True or float(config.get("playbackRate", 0.0)) != 1.0:
        issue(issues, "PITCH_CONTRACT", "pitchPreserved=true and playbackRate=1 are required", path)
    if not config.get("layoutIdentity") or not config.get("calibrationIdentity"):
        issue(issues, "IDENTITY_MISSING", "layout and calibration identities are required", path)
    return actual


def validate_axis(song: dict[str, Any], axis: str, issues: list[dict[str, Any]], path: str) -> int:
    configs = song.get("independentAxes", {}).get(axis, [])
    axis_path = f"{path}.independentAxes.{axis}"
    if not isinstance(configs, list) or len(configs) != 10:
        issue(issues, "AXIS_CONFIG_COUNT", f"{axis} must have 10 configurations", axis_path)
        return len(configs) if isinstance(configs, list) else 0
    configs = sorted(configs, key=lambda item: item.get("axisLevel", -1))
    if [item.get("axisLevel") for item in configs] != list(range(1, 11)):
        issue(issues, "AXIS_LEVELS", f"{axis} levels must be exactly 1..10", axis_path)
    for index, config in enumerate(configs):
        validate_config(config, issues, f"{axis_path}[{index}]")

    level_keys = {"frequency": "frequencyLevel", "fingerWork": "fingerWorkLevel", "tempo": "tempoLevel"}
    for other_axis, key in level_keys.items():
        if other_axis == axis:
            continue
        if len({item.get(key) for item in configs}) != 1:
            issue(issues, "AXIS_NOT_INDEPENDENT", f"{key} changes during {axis} sweep", axis_path)
    for left, right in zip(configs, configs[1:]):
        if axis == "frequency":
            if int(right.get("momentCount", -1)) <= int(left.get("momentCount", -1)):
                issue(issues, "FREQUENCY_NO_DELTA", "adjacent frequency step must add actual moments", axis_path)
            if not moment_ids(left) < moment_ids(right):
                issue(issues, "FREQUENCY_NOT_ADDITIVE", "higher frequency must retain prior moments and add at least one", axis_path)
            if float(right.get("tempoScale", 0)) != float(left.get("tempoScale", 0)):
                issue(issues, "FREQUENCY_CHANGED_TEMPO", "frequency step changed tempo", axis_path)
        elif axis == "fingerWork":
            if moment_signature(left) != moment_signature(right):
                issue(issues, "FINGER_CHANGED_MOMENTS", "finger step must preserve moment beats", axis_path)
            if finger_signature(left) == finger_signature(right):
                issue(issues, "FINGER_NO_DELTA", "adjacent finger step has no coordination delta", axis_path)
            if float(right.get("tempoScale", 0)) != float(left.get("tempoScale", 0)):
                issue(issues, "FINGER_CHANGED_TEMPO", "finger step changed tempo", axis_path)
        else:
            if musical_pattern_signature(left) != musical_pattern_signature(right):
                issue(issues, "TEMPO_CHANGED_PATTERN", "tempo step changed the musical/hand/lane pattern", axis_path)
            if float(right.get("tempoScale", 0)) <= float(left.get("tempoScale", 0)):
                issue(issues, "TEMPO_NO_DELTA", "adjacent tempo step must increase authored-map scale", axis_path)
    return len(configs)


def validate_song(song: dict[str, Any], issues: list[dict[str, Any]], index: int) -> tuple[int, int]:
    path = f"songs[{index}]"
    linked = song.get("linkedConfigs", [])
    if not isinstance(linked, list) or len(linked) != 10:
        issue(issues, "LINKED_CONFIG_COUNT", "song must have 10 linked configurations", f"{path}.linkedConfigs")
        linked_count = len(linked) if isinstance(linked, list) else 0
    else:
        linked_count = len(linked)
        linked = sorted(linked, key=lambda item: item.get("level", -1))
        if [item.get("level") for item in linked] != list(range(1, 11)):
            issue(issues, "LINKED_LEVELS", "linked levels must be exactly 1..10", f"{path}.linkedConfigs")
        for position, config in enumerate(linked):
            level = config.get("level")
            if (config.get("frequencyLevel"), config.get("fingerWorkLevel"), config.get("tempoLevel")) != (level, level, level):
                issue(issues, "LINKED_VALUES", "linked configuration must apply level/level/level", f"{path}.linkedConfigs[{position}]")
            validate_config(config, issues, f"{path}.linkedConfigs[{position}]")
        for left, right in zip(linked, linked[1:]):
            if int(right.get("momentCount", -1)) <= int(left.get("momentCount", -1)):
                issue(issues, "LINKED_FREQUENCY_NO_DELTA", "linked neighbor did not add moments", path)
            if not moment_ids(left) < moment_ids(right):
                issue(issues, "LINKED_FREQUENCY_NOT_ADDITIVE", "linked neighbor replaced rather than added moments", path)
            if finger_signature(left) == finger_signature(right):
                issue(issues, "LINKED_FINGER_NO_DELTA", "linked neighbor did not change coordination", path)
            if float(right.get("tempoScale", 0)) <= float(left.get("tempoScale", 0)):
                issue(issues, "LINKED_TEMPO_NO_DELTA", "linked neighbor did not increase tempo", path)
    independent_count = sum(validate_axis(song, axis, issues, path) for axis in AXES)
    return linked_count, independent_count


def validate_scenarios(document: dict[str, Any], issues: list[dict[str, Any]]) -> None:
    state = document.get("stateScenarios", {})
    state_flags = (
        "linkSyncEveryStep", "unlinkRetainsValues", "relinkUsesLastManual", "relinkPreviewShown",
        "draftDoesNotApply", "cancelRestoresAppliedAndPosition", "tempoOnlyContinuesSamePosition",
        "rebuildRestartsOnce", "rebuildAtomic", "packageScopedPersistence", "aToBToA",
        "reloadRestoresManual", "manualValuesNotRounded", "invalidConflictExplained",
        "invalidNearestProposed", "invalidOtherValuesUnchanged", "invalidCancelKeepsLastValid",
    )
    for key in state_flags:
        require_true(state, key, issues, "stateScenarios")
    if state.get("relinkAppliedValue") != state.get("lastManualValue"):
        issue(issues, "RELINK_WRONG_VALUE", "relink must use the last manually changed slider", "stateScenarios")
    if state.get("rebuildRestartCount") != 1:
        issue(issues, "REBUILD_RESTART_COUNT", "frequency/finger apply must restart exactly once", "stateScenarios")
    for key in ("tempoOnlyPositionDeltaSeconds", "cancelPositionDeltaSeconds"):
        try:
            if abs(float(state[key])) > 0.001:
                issue(issues, "POSITION_DRIFT", f"{key} exceeds 1 ms", "stateScenarios")
        except (KeyError, TypeError, ValueError):
            issue(issues, "POSITION_EVIDENCE_MISSING", f"{key} is required", "stateScenarios")

    interaction = document.get("interactionScenarios", {})
    for key in ("twoHeldContactsIndependent", "stepDoesNotTapOrRelease", "pauseCancelsHolds", "resetClearsQueue", "noOldQueueAfterReplay"):
        require_true(interaction, key, issues, "interactionScenarios")
    if not interaction.get("realtimeLogicalHash") or interaction.get("realtimeLogicalHash") != interaction.get("manualStepLogicalHash"):
        issue(issues, "STEP_EQUIVALENCE", "realtime/manual-step logical hashes must match", "interactionScenarios")

    music = document.get("musicScenarios", {})
    for key in (
        "trustedTapStartsFirstSourceAttack", "groupIntervalsRelativeToTap", "pairSidesIndependent",
        "missSoloSilent", "backingContinuesOnMiss", "tailsNotCutOrDuplicated",
        "authoredTempoMapScaled", "pitchPreserved",
    ):
        require_true(music, key, issues, "musicScenarios")
    for key in ("postInputRequests", "postInputFetches", "postInputDecodes", "postInputStretches"):
        if music.get(key) != 0:
            issue(issues, "POST_INPUT_WORK", f"{key} must be zero", f"musicScenarios.{key}")

    regression = document.get("regression", {})
    for key in ("trustedInputAudio", "pausePreviewContinue", "mix", "fullEndingRepeat", "allNinePackages", "mobileGeometry"):
        require_true(regression, key, issues, "regression")
    if set(regression.get("viewports", [])) != {"320x700", "390x844"}:
        issue(issues, "VIEWPORT_EVIDENCE", "both 320x700 and 390x844 are required", "regression.viewports")


def baseline_issues(document: dict[str, Any], issues: list[dict[str, Any]]) -> tuple[int, int]:
    linked = sum(len(item.get("linkedConfigs", [])) for item in document.get("songs", []))
    independent = sum(
        len(item.get("independentAxes", {}).get(axis, []))
        for item in document.get("songs", []) for axis in AXES
    )
    issue(issues, "REV6_CONTROLS_ABSENT", "v009 has no three linked/independent 1-10 controls")
    issue(issues, "LINKED_MATRIX_MISSING", f"observed {linked}/90 linked configurations")
    issue(issues, "INDEPENDENT_MATRIX_MISSING", f"observed {independent}/270 independent-axis configurations")
    for song in document.get("songs", []):
        if song.get("kind") != "astra-v009":
            continue
        path = f"songs[{song.get('id')}]"
        if song.get("frequencyCeilingEqualsPhraseWindows") and song.get("sourceRoleEvents", 0) > song.get("frequencyCeilingActions", 0):
            issue(issues, "PHRASE_WINDOW_CEILING", f"{song['frequencyCeilingActions']} actions cap {song['sourceRoleEvents']} source events", path)
        if song.get("adapterActualPairs") == 0:
            candidates = song.get("potentialMultiSourceAttackMoments", 0)
            detail = (
                f"{candidates} raw simultaneous source moments require musical classification"
                if candidates
                else "current phrase-window granularity exposes no separate same-time actions"
            )
            issue(issues, "PAIRS_NOT_BUILT", f"0 actual pairs; {detail}", path)
        mismatch = song.get("attackAlignment", {}).get("mismatchOver1ms", 0)
        if mismatch:
            issue(issues, "ATTACK_ALIGNMENT_MISMATCH", f"{mismatch} phrase windows differ from first source attack by >1 ms", path)
    return linked, independent


def verify(document: dict[str, Any]) -> dict[str, Any]:
    issues: list[dict[str, Any]] = []
    if document.get("schema") != SCHEMA:
        issue(issues, "SCHEMA", f"expected {SCHEMA}", "schema")
    kind = document.get("candidateKind")
    songs = document.get("songs", [])
    actual_ids = [item.get("id") for item in songs] if isinstance(songs, list) else []
    if set(actual_ids) != set(SONG_IDS) or len(actual_ids) != len(SONG_IDS):
        issue(issues, "SONG_SET", "exact nine stable package IDs are required", "songs")
    if kind == "baseline-v009":
        linked_count, independent_count = baseline_issues(document, issues)
        verdict = "NOT_REV6"
    elif kind == "rev6-candidate":
        if not document.get("identity", {}).get("calibrationVersion"):
            issue(issues, "CALIBRATION_IDENTITY", "candidate calibration version is required", "identity")
        linked_count = 0
        independent_count = 0
        for index, song in enumerate(songs if isinstance(songs, list) else []):
            linked, independent = validate_song(song, issues, index)
            linked_count += linked
            independent_count += independent
        validate_scenarios(document, issues)
        verdict = "STRUCTURAL_READY" if not issues else "NOT_READY"
    else:
        issue(issues, "CANDIDATE_KIND", "candidateKind must be rev6-candidate or baseline-v009", "candidateKind")
        linked_count = independent_count = 0
        verdict = "NOT_READY"
    return {
        "schema": "r4d.music-performance.qa.rev6-verification.v1",
        "verdict": verdict,
        "candidateKind": kind,
        "identity": document.get("identity"),
        "counts": {
            "songs": len(songs) if isinstance(songs, list) else 0,
            "linkedConfigs": linked_count,
            "independentAxisConfigs": independent_count,
            "issues": len(issues),
        },
        "issues": issues,
        "limitations": [
            "Structural export is not headed browser/audio evidence.",
            "Physical phone, wired headphones, DAC latency and acoustic audibility are not proven.",
            "Human two-thumb feasibility at 10/10/10 remains OPEN until live physical-phone play.",
            "Musical taste remains Max's decision.",
        ],
    }


def make_actions(moment_count: int, finger_level: int, tempo_scale: float) -> list[dict[str, Any]]:
    actions = []
    for index in range(moment_count):
        lane_cycle = ((index + finger_level - 1) % 4) + 1
        hand = "left" if lane_cycle <= 2 else "right"
        beat = float(index * 2)
        seconds = beat * 0.6 / tempo_scale
        actions.append({
            "id": f"a{index+1}", "momentId": f"m{index+1}", "musicalBeat": beat,
            "expectedAttackSeconds": seconds, "sourceFirstAttackSeconds": seconds,
            "hand": hand, "lane": lane_cycle, "type": "short",
            "sourceAttackIds": [f"s{index+1}"],
        })
    return actions


def make_config(level: int, frequency: int, finger: int, tempo: int, moment_count: int | None = None) -> dict[str, Any]:
    moment_count = frequency if moment_count is None else moment_count
    scale = 0.55 + tempo * 0.09
    actions = make_actions(moment_count, finger, scale)
    result = {
        "level": level, "axisLevel": level,
        "frequencyLevel": frequency, "fingerWorkLevel": finger, "tempoLevel": tempo,
        "tempoScale": scale, "pitchPreserved": True, "playbackRate": 1,
        "calibrationIdentity": "selftest-cal-v1", "layoutIdentity": f"selftest:{frequency}:{finger}:{tempo}",
        "momentCount": moment_count, "actionCount": len(actions), "pairCount": 0, "actions": actions,
    }
    result["facts"] = derive_coordination_facts(actions, 0)
    return result


def selftest_document() -> dict[str, Any]:
    songs = []
    for song_id in SONG_IDS:
        linked = [make_config(level, level, level, level) for level in range(1, 11)]
        frequency = [make_config(level, level, 5, 5) for level in range(1, 11)]
        finger = [make_config(level, 5, level, 5, moment_count=10) for level in range(1, 11)]
        tempo = [make_config(level, 5, 5, level, moment_count=10) for level in range(1, 11)]
        songs.append({"id": song_id, "linkedConfigs": linked, "independentAxes": {"frequency": frequency, "fingerWork": finger, "tempo": tempo}})
    state = {key: True for key in (
        "linkSyncEveryStep", "unlinkRetainsValues", "relinkUsesLastManual", "relinkPreviewShown",
        "draftDoesNotApply", "cancelRestoresAppliedAndPosition", "tempoOnlyContinuesSamePosition",
        "rebuildRestartsOnce", "rebuildAtomic", "packageScopedPersistence", "aToBToA",
        "reloadRestoresManual", "manualValuesNotRounded", "invalidConflictExplained",
        "invalidNearestProposed", "invalidOtherValuesUnchanged", "invalidCancelKeepsLastValid",
    )}
    state.update({"lastManualValue": 4, "relinkAppliedValue": 4, "rebuildRestartCount": 1, "tempoOnlyPositionDeltaSeconds": 0, "cancelPositionDeltaSeconds": 0})
    return {
        "schema": SCHEMA, "candidateKind": "rev6-candidate",
        "identity": {"productCommit": "1" * 40, "runtimeSubtree": "2" * 40, "calibrationVersion": "selftest-cal-v1"},
        "songs": songs, "stateScenarios": state,
        "interactionScenarios": {
            "twoHeldContactsIndependent": True, "stepDoesNotTapOrRelease": True,
            "pauseCancelsHolds": True, "resetClearsQueue": True, "noOldQueueAfterReplay": True,
            "realtimeLogicalHash": "same", "manualStepLogicalHash": "same",
        },
        "musicScenarios": {
            "trustedTapStartsFirstSourceAttack": True, "groupIntervalsRelativeToTap": True,
            "pairSidesIndependent": True, "missSoloSilent": True, "backingContinuesOnMiss": True,
            "tailsNotCutOrDuplicated": True, "authoredTempoMapScaled": True, "pitchPreserved": True,
            "postInputRequests": 0, "postInputFetches": 0, "postInputDecodes": 0, "postInputStretches": 0,
        },
        "regression": {
            "trustedInputAudio": True, "pausePreviewContinue": True, "mix": True,
            "fullEndingRepeat": True, "allNinePackages": True, "mobileGeometry": True,
            "viewports": ["320x700", "390x844"],
        },
    }


def run_self_test() -> int:
    valid = selftest_document()
    result = verify(valid)
    if result["verdict"] != "STRUCTURAL_READY":
        print(json.dumps(result, indent=2), file=sys.stderr)
        return 1
    broken = copy.deepcopy(valid)
    broken["songs"][0]["linkedConfigs"][0]["actions"][0]["sourceFirstAttackSeconds"] += 0.050
    broken_result = verify(broken)
    codes = {item["code"] for item in broken_result["issues"]}
    if "ATTACK_ALIGNMENT" not in codes or broken_result["verdict"] != "NOT_READY":
        print(json.dumps(broken_result, indent=2), file=sys.stderr)
        return 1
    print(json.dumps({"selfTest": "PASS", "positive": result["verdict"], "negativeCaught": "ATTACK_ALIGNMENT"}, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--expect", choices=("NOT_REV6", "NOT_READY", "STRUCTURAL_READY"))
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return run_self_test()
    if not args.input:
        parser.error("--input is required unless --self-test is used")
    document = json.loads(args.input.read_text(encoding="utf-8"))
    result = verify(document)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if args.expect:
        return 0 if result["verdict"] == args.expect else 1
    return 0 if result["verdict"] == "STRUCTURAL_READY" else 2


if __name__ == "__main__":
    raise SystemExit(main())
