#!/usr/bin/env python3
"""Semantic checker for MUSIC-PERFORMANCE-01 rev5 candidate exports.

Bundled fixtures are synthetic preflight material. Passing --selftest proves only
that the harness accepts/rejects its declared contracts; it is never a Product,
audio, phone, playability, public-delivery or Max acceptance result.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
import re
from collections import Counter
from pathlib import Path
from typing import Any


CARD_COMMIT = "d482da3d2231d2e5290461fda63c54274d04535f"
V008_IDENTITY = "ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4"
HEX40 = re.compile(r"^[0-9a-f]{40}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")
CONTROL_IDS = {
    "control-mountain-king": "r4d-music-mountain-king-rev2-slice-01",
    "control-rondo": "r4d-music-rondo-alla-turca-rev2-01",
    "control-wellerman": "r4d-music-wellerman-rev2-01",
}
REQUIRED_ANCHORS = {
    "exact", "early", "late", "miss", "empty", "grouped-interval", "hold",
    "two-hand-double", "hard-burst", "pause-motive", "pause-hold",
    "tempo-transition", "ending",
}
REQUIRED_RECORDING_COVERAGE = {
    "exact", "early", "late", "miss", "empty", "double", "two-held-contacts",
    "hold-across-steps", "frame", "delta", "next-event", "event-boundary",
    "tempo-boundary", "pause", "reset", "replay",
}
ALLOWED_INPUT_KINDS = {
    "pointerDown", "pointerUp", "pointerCancel", "keyDown", "keyUp", "emptyTap",
    "miss", "pause", "continue", "reset", "replay",
}


class ContractError(ValueError):
    pass


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ContractError(message)


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def canonical_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def identity(value: Any) -> str:
    return hashlib.sha256(canonical_bytes(value)).hexdigest()


def is_close(left: float, right: float, tolerance: float = 1e-6) -> bool:
    return math.isclose(float(left), float(right), rel_tol=1e-9, abs_tol=tolerance)


def expectations_path() -> Path:
    return Path(__file__).resolve().parents[1] / "fixtures" / "level-expectations.json"


def validate_candidate_identity(document: dict[str, Any], synthetic: bool) -> None:
    candidate = document.get("candidate", {})
    if synthetic:
        require(candidate.get("present") is False, "synthetic preflight invented a candidate")
        require(candidate.get("commit") is None and candidate.get("runtimeTreeSha256") is None, "synthetic candidate identity must be null")
    else:
        require(candidate.get("present") is True, "candidate export does not mark candidate present")
        require(HEX40.fullmatch(str(candidate.get("commit", ""))) is not None, "invalid candidate commit")
        require(HEX64.fullmatch(str(candidate.get("runtimeTreeSha256", ""))) is not None, "invalid runtime tree SHA-256")


def validate_inventory(contract: dict[str, Any], expected: dict[str, Any]) -> None:
    rows = contract.get("inventory", [])
    require(rows, "inventory is empty")
    ids = [row.get("resourceId") for row in rows]
    require(len(ids) == len(set(ids)), "inventory resource IDs are not unique")
    for row in rows:
        require(row.get("scope") in {"private-source", "build-only", "review-browser"}, f"invalid inventory scope: {row.get('resourceId')}")
        require(HEX64.fullmatch(str(row.get("sha256", ""))) is not None, f"inventory SHA missing: {row.get('resourceId')}")
        require(isinstance(row.get("bytes"), int) and row["bytes"] > 0, f"inventory byte size missing: {row.get('resourceId')}")
        require(row.get("provenance") and row.get("rightsEvidence"), f"inventory provenance/rights missing: {row.get('resourceId')}")
        if row["scope"] == "review-browser":
            require(row.get("publicAllowed") is True, f"browser resource lacks public decision: {row.get('resourceId')}")
            require(row.get("mime") and row.get("webPath"), f"browser resource lacks MIME/path: {row.get('resourceId')}")
        else:
            require(row.get("publicAllowed") is False, f"private/build resource marked public: {row.get('resourceId')}")
    webroot = contract.get("webroot", {})
    require(set(webroot.get("forbiddenExtensions", [])) >= set(expected["forbiddenPublicExtensions"]), "webroot extension exclusions incomplete")
    require(set(webroot.get("forbiddenFragments", [])) >= set(expected["forbiddenPublicFragments"]), "webroot path exclusions incomplete")
    public_ids = {row["resourceId"] for row in rows if row["scope"] == "review-browser"}
    require(set(webroot.get("allowlistResourceIds", [])) == public_ids, "webroot allowlist does not equal review-browser inventory")


def validate_tempo_map(level: dict[str, Any]) -> None:
    tempo = level.get("tempoMap", {})
    require(HEX64.fullmatch(str(tempo.get("identity", ""))) is not None, "tempo map identity missing")
    points = tempo.get("points", [])
    require(points and points[0].get("sourceSeconds") == 0, "tempo map must begin at source time zero")
    times = [row.get("sourceSeconds") for row in points]
    require(times == sorted(times) and len(times) == len(set(times)), "tempo map points are unordered/duplicated")
    require(all(isinstance(row.get("bpm"), (int, float)) and row["bpm"] > 0 for row in points), "tempo map contains invalid BPM")
    require(tempo.get("authorial") is True and tempo.get("preservesInternalChanges") is True, "authorial tempo map is not preserved")
    checks = {float(row.get("scale")): row for row in tempo.get("scaleChecks", [])}
    require(set(checks) >= {0.75, 1.0, 1.25}, "tempo scaling lacks 75/100/125% points")
    for scale, row in checks.items():
        require(abs(float(row.get("pitchCentsDelta", 999))) <= 1.0, "tempo scaling changed pitch")
        require(is_close(float(row.get("timingScale")), 1.0 / scale, 1e-6), "tempo timing scale is inconsistent")


def validate_player_role(level: dict[str, Any]) -> None:
    role = level.get("playerRole", {})
    attacks = role.get("sourceAttackIds", [])
    require(attacks and len(attacks) == len(set(attacks)), "player-role source attacks missing/duplicated")
    ownership: list[str] = []
    for group in role.get("groups", []):
        refs = group.get("sourceAttackIds", [])
        offsets = group.get("offsetsMs", [])
        require(refs and len(refs) == len(offsets), "group source/offset length mismatch")
        require(offsets[0] == 0 and offsets == sorted(offsets), "group offsets must be ordered from tap zero")
        require(group.get("authorialBoundaryId"), "group lacks authorial boundary identity")
        ownership.extend(refs)
    require(Counter(ownership) == Counter(attacks), "player source attacks are missing or owned more than once")
    require(role.get("backingExcludesAllPlayerAttacks") is True, "backing does not exclude the player role")
    require(role.get("hiddenDuplicateSolo") is False, "hidden duplicate solo declared")
    require(role.get("boundedShortMotifs") is True, "player groups are not declared bounded short motifs")


def validate_contract(contract: dict[str, Any], expected: dict[str, Any]) -> dict[str, Any]:
    require(contract.get("schema") == "r4d.music-performance.rev5.candidate-contract.v1", "candidate contract schema mismatch")
    require(contract.get("cardCommit") == CARD_COMMIT, "candidate contract references the wrong card")
    synthetic = contract.get("fixtureKind") == "synthetic-preflight"
    require(synthetic or contract.get("fixtureKind") == "candidate-contract", "unknown contract fixture kind")
    validate_candidate_identity(contract, synthetic)
    levels = contract.get("levels", [])
    require(len(levels) == 9, "candidate must expose exactly nine levels")
    by_key = {row.get("canonicalKey"): row for row in levels}
    require(len(by_key) == 9, "canonical level keys are not unique")
    expected_new = {row["canonicalKey"]: row for row in expected["newLevels"]}
    require(set(by_key) == set(CONTROL_IDS) | set(expected_new), "nine-level canonical set mismatch")
    runtime_ids = [row.get("runtimeId") for row in levels]
    require(all(runtime_ids) and len(runtime_ids) == len(set(runtime_ids)), "runtime level IDs are empty or duplicated")
    selection = contract.get("selection", {})
    require(selection.get("levelCount") == 9, "selection level count is not nine")
    require(selection.get("defaultCanonicalKey") == "shchedryk-industrial", "first-open default is not Shchedryk")
    require(selection.get("defaultRuntimeId") == by_key["shchedryk-industrial"]["runtimeId"], "default runtime ID does not resolve to Shchedryk")
    require(selection.get("restoreLastSelection") is True, "last selection is not restored")
    for key, runtime_id in CONTROL_IDS.items():
        row = by_key[key]
        require(row.get("runtimeId") == runtime_id and row.get("kind") == "v008-control", f"frozen control mismatch: {key}")
        require(row.get("frozenControlPreset") is True, f"control preset not frozen: {key}")
    for key, exp in expected_new.items():
        row = by_key[key]
        require(row.get("kind") == "astra-new", f"new level kind mismatch: {key}")
        require(row.get("title") and row.get("reference", {}).get("file") == exp["referenceFile"], f"reference identity mismatch: {key}")
        source = row.get("source", {})
        require(source.get("archive") == exp["archive"] and source.get("project") == exp["sourceProject"], f"source project mismatch: {key}")
        reference = row.get("reference", {})
        require(reference.get("durationSeconds", 0) > 0 and HEX64.fullmatch(str(reference.get("sha256", ""))), f"reference duration/hash missing: {key}")
        full = row.get("fullLevel", {})
        require(abs(float(full.get("startSeconds", -1))) <= 0.05, f"full level does not start at source start: {key}")
        require(is_close(full.get("endSeconds"), reference["durationSeconds"], 0.05), f"full level ending is shortened/misaligned: {key}")
        require(full.get("fullEndingIncluded") is True and full.get("endingEventId") and full.get("fastRepeatReady") is True, f"full ending/repeat missing: {key}")
        validate_tempo_map(row)
        validate_player_role(row)
        anchors = row.get("scenarioAnchors", {})
        require(set(anchors) >= REQUIRED_ANCHORS, f"scenario anchors incomplete: {key}")
        require(set(row.get("cardSpecificAnchors", {})) == set(exp["cardAnchors"]), f"card-specific anchors mismatch: {key}")
        layout = row.get("layoutContract", {})
        require(layout.get("deterministic") and layout.get("sourceOwnershipExact") and layout.get("conflictsPreserveLastValid"), f"layout contract incomplete: {key}")
    validate_inventory(contract, expected)
    return {"synthetic": synthetic, "runtimeIds": runtime_ids, "newKeys": sorted(expected_new)}


def validate_recording(recording: dict[str, Any]) -> None:
    require(recording.get("schema") == "r4d.music-performance.rev5.manual-input-recording.v1", "recording schema mismatch")
    require(recording.get("operator") == "manual" and recording.get("autoTap") is False, "recording must be manual without autotap")
    require(set(recording.get("coverage", [])) >= REQUIRED_RECORDING_COVERAGE, "manual recording coverage incomplete")
    body = {key: value for key, value in recording.items() if key != "identity"}
    require(recording.get("identity") == identity(body), "manual recording identity mismatch")
    events = recording.get("events", [])
    require([row.get("seq") for row in events] == list(range(1, len(events) + 1)), "recording sequence is not contiguous")
    active: set[str] = set()
    last_ms = -math.inf
    for row in events:
        require(row.get("kind") in ALLOWED_INPUT_KINDS, f"forbidden input kind: {row.get('kind')}")
        logical_ms = row.get("logicalMs")
        require(isinstance(logical_ms, (int, float)) and logical_ms >= last_ms, "recording logical time regressed")
        last_ms = logical_ms
        if row["kind"] == "pointerDown":
            pointer = str(row.get("pointerId", ""))
            require(pointer and pointer not in active, "pointer pressed twice")
            active.add(pointer)
        elif row["kind"] in {"pointerUp", "pointerCancel"}:
            pointer = str(row.get("pointerId", ""))
            require(pointer in active, "pointer released without down")
            active.remove(pointer)
        elif row["kind"] in {"reset", "replay"}:
            active.clear()
    require(not active, "recording leaves active pointers")


def validate_level_evidence(row: dict[str, Any], contract_level: dict[str, Any], synthetic: bool) -> None:
    key = contract_level["canonicalKey"]
    require(row.get("canonicalKey") == key and row.get("runtimeId") == contract_level["runtimeId"], f"evidence identity mismatch: {key}")
    full = row.get("fullLevel", {})
    require(is_close(full.get("observedStartSeconds"), 0, 0.05), f"observed level start is cropped: {key}")
    require(is_close(full.get("observedEndSeconds"), contract_level["reference"]["durationSeconds"], 0.05), f"observed ending is incomplete: {key}")
    require(full.get("endingEventObserved") == contract_level["fullLevel"]["endingEventId"] and full.get("fastRepeatReady"), f"ending/repeat evidence missing: {key}")
    onset = row.get("onset", {})
    require(onset.get("trusted") is True and onset.get("pointerType") == "touch", f"onset is not trusted touch: {key}")
    require(onset.get("logOnly") is False and onset.get("clockScope") == "same-browser-performance-clock", f"onset is log-only/wrong clock: {key}")
    require(onset.get("sourceStartMs") >= onset.get("pointerdownMs") and onset.get("pcmOnsetMs") >= onset.get("pointerdownMs"), f"onset timestamps are inconsistent: {key}")
    require(onset.get("uncertaintyMs", -1) >= 0 and onset.get("pcmPeak", 0) > 0 and onset.get("nonzeroSamples", 0) > 0, f"onset lacks PCM evidence: {key}")
    if synthetic:
        require(onset.get("fixtureOnly") is True and onset.get("actualCapture") is False, "synthetic onset pretends to be an actual capture")
    else:
        require(onset.get("actualCapture") is True and onset.get("captureSha256") and HEX64.fullmatch(onset["captureSha256"]), f"candidate onset lacks capture: {key}")
    group = row.get("groupIntervals", {})
    expected_offsets = contract_level["playerRole"]["groups"][0]["offsetsMs"]
    require(group.get("expectedOffsetsMs") == expected_offsets, f"group expected offsets do not match contract: {key}")
    observed = group.get("observedOffsetsMs", [])
    tolerance = float(group.get("toleranceMs", -1))
    require(len(observed) == len(expected_offsets) and tolerance >= 0, f"group interval evidence incomplete: {key}")
    require(max(abs(float(a) - float(b)) for a, b in zip(observed, expected_offsets)) <= tolerance, f"group intervals drifted: {key}")
    timing = row.get("timingInputs", {})
    require(timing.get("earlyOffsetMs", 0) < 0 < timing.get("lateOffsetMs", 0), f"early/late signs lost: {key}")
    require(timing.get("earlyActionId") == contract_level["scenarioAnchors"]["early"] and timing.get("lateActionId") == contract_level["scenarioAnchors"]["late"], f"early/late selected wrong action: {key}")
    require(timing.get("catchUpCount") == 0 and timing.get("queuedOldMisses") == 0, f"input catch-up/queue detected: {key}")
    for case_name in ("miss", "handsOff"):
        case = row.get(case_name, {})
        require(case.get("playerRolePeak", 1) <= 1e-7, f"{case_name} contains player-role audio: {key}")
        require(case.get("backingPeak", 0) > 0 and case.get("transportAdvancedMs", 0) > 0, f"{case_name} stopped backing: {key}")
        require(case.get("queuedPlayerGroups") == 0 and case.get("hiddenDuplicateSolo") is False, f"{case_name} queued/duplicated solo: {key}")
    pause = row.get("pause", {})
    require(set(pause.get("cases", [])) >= {"motive", "hold", "tempo-transition"}, f"pause coverage incomplete: {key}")
    for metric in ("logicalDriftMs", "musicDriftMs", "deadlineDriftMs", "backlogCount", "repeatedAttacks", "newMisses", "stuckVoices", "stuckContacts"):
        require(pause.get(metric) == 0, f"pause metric {metric} is not zero: {key}")
    require(pause.get("previewIsolated") and pause.get("continueSamePosition") and pause.get("systemBackgroundDistinct"), f"pause/preview/background contract failed: {key}")
    hands = row.get("twoHand", {})
    require(hands.get("maxSimultaneousLeft") <= 1 and hands.get("maxSimultaneousRight") <= 1, f"same-hand concurrency exceeded: {key}")
    require(hands.get("independentPointers") and hands.get("shortReleaseIndependentOfSound") and hands.get("holdOwnsUntilRelease") and hands.get("keyboardRepeatIgnored"), f"two-hand/input contract failed: {key}")
    layout = row.get("layout", {})
    require(layout.get("sameInputIdentityA") == layout.get("sameInputIdentityB") and layout.get("sameInputActionsEqual"), f"layout is not deterministic: {key}")
    require(layout.get("differentSettingsIdentity") != layout.get("sameInputIdentityA") and layout.get("differentSettingsActionsDiffer"), f"layout settings are not material: {key}")
    require(layout.get("sourceOwnershipExact") and layout.get("sameHandLimitsObserved") and layout.get("localTempoIntervalsUsed"), f"layout semantic facts failed: {key}")
    require(layout.get("conflictStatus") == "conflict" and layout.get("lastValidPreserved") and layout.get("snapshotTamperRejected"), f"layout conflict/snapshot failed: {key}")
    preview = row.get("preview", {})
    require(set(preview.get("variants", [])) == {"reference", "player-role", "backing", "together"}, f"preview variants incomplete: {key}")
    require(preview.get("phraseIdentityMatch") and preview.get("maxStartAlignmentErrorMs", 999) <= 10 and preview.get("maxEndAlignmentErrorMs", 999) <= 10, f"preview alignment failed: {key}")
    network = row.get("postInputWork", {})
    require(network.get("requestEventsAnyScheme") == 0 and network.get("httpResponses") == 0 and network.get("fetchStarts") == 0 and network.get("decodeStarts") == 0, f"post-input work detected: {key}")


def validate_evidence(evidence: dict[str, Any], contract: dict[str, Any], recording: dict[str, Any], contract_result: dict[str, Any]) -> dict[str, Any]:
    require(evidence.get("schema") == "r4d.music-performance.rev5.evidence.v1", "evidence schema mismatch")
    synthetic = evidence.get("fixtureKind") == "synthetic-preflight"
    require(synthetic == contract_result["synthetic"], "contract/evidence fixture kind mismatch")
    validate_candidate_identity(evidence, synthetic)
    require(evidence.get("candidate") == contract.get("candidate"), "contract/evidence candidate identity mismatch")
    new_contract = {row["canonicalKey"]: row for row in contract["levels"] if row["kind"] == "astra-new"}
    level_rows = evidence.get("levels", [])
    require({row.get("canonicalKey") for row in level_rows} == set(new_contract), "evidence does not cover exactly six new levels")
    for row in level_rows:
        validate_level_evidence(row, new_contract[row["canonicalKey"]], synthetic)
    selection = evidence.get("selection", {})
    require(selection.get("firstOpenCanonicalKey") == "shchedryk-industrial", "evidence first-open default is wrong")
    require([row.get("operation") for row in selection.get("transitions", [])] == ["A", "B", "A", "reload"], "selection evidence lacks A→B→A/reload")
    require(all(row.get("restored") for row in selection.get("transitions", [])), "selection/settings restore failed")
    require(selection.get("distinctNineRuntimeIds") is True and selection.get("nameCollisionCount") == 0, "nine IDs collide")
    manual = evidence.get("manualStep", {})
    require(manual.get("recordingIdentity") == recording["identity"], "manual-step recording identity mismatch")
    require(manual.get("realtimeLogicalResultIdentity") == manual.get("stepLogicalResultIdentity"), "realtime/manual-step logical results differ")
    require(set(manual.get("advanceModes", [])) >= {"frame", "delta", "next-event"}, "manual-step advance modes incomplete")
    require(manual.get("synthesizedGameplayInputs") == 0 and manual.get("stuckVoices") == 0 and manual.get("stuckContacts") == 0, "manual-step synthesized/stuck state")
    require(manual.get("wallDurationMs", 0) < manual.get("logicalSpanMs", 0), "manual-step waited through realtime")
    regression = evidence.get("regression", {})
    require(set(regression.get("controlRuntimeIds", [])) == set(CONTROL_IDS.values()), "old-three regression ID mismatch")
    require(regression.get("v008BuildIdentitySha256") == V008_IDENTITY, "v008 regression identity mismatch")
    require(regression.get("frozenLayouts") and regression.get("pultContinue") and regression.get("currentMusic") and regression.get("preloadNoStore"), "old-three/Pult/v008 regression incomplete")
    require(regression.get("postInputRequests") == 0 and regression.get("postInputDecodeStarts") == 0, "old regression reintroduced post-input work")
    public = evidence.get("public", {})
    if synthetic:
        require(public.get("status") == "pending-exact-release" and evidence.get("verdict") == "PREFLIGHT_ONLY", "preflight pretends public/candidate PASS")
    else:
        require(evidence.get("verdict") != "PREFLIGHT_ONLY", "candidate evidence still has preflight verdict")
    return {
        "status": "PREFLIGHT_FIXTURE_VALID" if synthetic else "CANDIDATE_CONTRACT_CHECKS_PASSED",
        "candidatePresent": not synthetic,
        "newLevels": len(level_rows),
        "runtimeIds": len(contract_result["runtimeIds"]),
        "cardCommit": CARD_COMMIT,
        "note": "Not an overall PASS, acoustic/phone proof, human playability finding, public postcheck or Max musical acceptance.",
    }


def validate_bundle(contract_path: Path, evidence_path: Path, recording_path: Path) -> dict[str, Any]:
    expected = load_json(expectations_path())
    contract = load_json(contract_path)
    evidence = load_json(evidence_path)
    recording = load_json(recording_path)
    contract_result = validate_contract(contract, expected)
    validate_recording(recording)
    return validate_evidence(evidence, contract, recording, contract_result)


def expect_failure(contract: dict[str, Any], evidence: dict[str, Any], recording: dict[str, Any], expected: dict[str, Any], label: str) -> str:
    try:
        result = validate_contract(contract, expected)
        validate_recording(recording)
        validate_evidence(evidence, contract, recording, result)
    except (ContractError, KeyError, TypeError, ValueError):
        return label
    raise AssertionError(f"negative selftest unexpectedly passed: {label}")


def run_selftest(contract_path: Path, evidence_path: Path, recording_path: Path) -> dict[str, Any]:
    expected = load_json(expectations_path())
    contract = load_json(contract_path)
    evidence = load_json(evidence_path)
    recording = load_json(recording_path)
    positive = validate_bundle(contract_path, evidence_path, recording_path)
    rejected: list[str] = []

    bad = copy.deepcopy(contract)
    bad["levels"].pop()
    rejected.append(expect_failure(bad, evidence, recording, expected, "missing-ninth-level"))

    bad = copy.deepcopy(contract)
    bad["selection"]["defaultCanonicalKey"] = "mozart-power-metal"
    rejected.append(expect_failure(bad, evidence, recording, expected, "wrong-first-open-default"))

    bad = copy.deepcopy(contract)
    first_new = next(row for row in bad["levels"] if row["kind"] == "astra-new")
    first_new["fullLevel"]["endSeconds"] -= 4
    rejected.append(expect_failure(bad, evidence, recording, expected, "shortened-full-ending"))

    bad = copy.deepcopy(contract)
    first_new = next(row for row in bad["levels"] if row["kind"] == "astra-new")
    first_new["playerRole"]["groups"][0]["sourceAttackIds"].append(first_new["playerRole"]["groups"][0]["sourceAttackIds"][0])
    first_new["playerRole"]["groups"][0]["offsetsMs"].append(100)
    rejected.append(expect_failure(bad, evidence, recording, expected, "duplicate-player-attack-ownership"))

    bad_evidence = copy.deepcopy(evidence)
    bad_evidence["levels"][0]["miss"]["playerRolePeak"] = 0.1
    rejected.append(expect_failure(contract, bad_evidence, recording, expected, "miss-contains-player-role"))

    bad_evidence = copy.deepcopy(evidence)
    bad_evidence["levels"][0]["postInputWork"]["requestEventsAnyScheme"] = 1
    rejected.append(expect_failure(contract, bad_evidence, recording, expected, "post-input-request"))

    bad_evidence = copy.deepcopy(evidence)
    bad_evidence["manualStep"]["stepLogicalResultIdentity"] = "0" * 64
    rejected.append(expect_failure(contract, bad_evidence, recording, expected, "realtime-step-divergence"))

    bad = copy.deepcopy(contract)
    private_row = next(row for row in bad["inventory"] if row["scope"] == "private-source")
    private_row["publicAllowed"] = True
    rejected.append(expect_failure(bad, evidence, recording, expected, "private-resource-public"))

    bad_evidence = copy.deepcopy(evidence)
    bad_evidence["levels"][0]["onset"]["logOnly"] = True
    rejected.append(expect_failure(contract, bad_evidence, recording, expected, "log-only-onset"))

    bad = copy.deepcopy(contract)
    first_new = next(row for row in bad["levels"] if row["kind"] == "astra-new")
    first_new["playerRole"]["hiddenDuplicateSolo"] = True
    rejected.append(expect_failure(bad, evidence, recording, expected, "hidden-duplicate-solo"))

    candidate_contract = copy.deepcopy(contract)
    candidate_evidence = copy.deepcopy(evidence)
    candidate_identity = {"present": True, "commit": "a" * 40, "runtimeTreeSha256": "b" * 64}
    candidate_contract["fixtureKind"] = "candidate-contract"
    candidate_contract["candidate"] = candidate_identity
    candidate_evidence["fixtureKind"] = "candidate-evidence"
    candidate_evidence["candidate"] = candidate_identity
    candidate_evidence["verdict"] = "NOT_EVALUATED"
    rejected.append(expect_failure(candidate_contract, candidate_evidence, recording, expected, "candidate-without-actual-pcm"))

    return {"selftest": "PASS", "positive": positive, "negativeCasesRejected": rejected}


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--contract", type=Path, default=root / "fixtures" / "golden" / "candidate-contract.json")
    parser.add_argument("--evidence", type=Path, default=root / "fixtures" / "golden" / "evidence.json")
    parser.add_argument("--recording", type=Path, default=root / "fixtures" / "golden" / "manual-step-recording.json")
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args()
    try:
        result = run_selftest(args.contract, args.evidence, args.recording) if args.selftest else validate_bundle(args.contract, args.evidence, args.recording)
    except (ContractError, KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
        print(json.dumps({"status": "FAIL", "error": str(error)}, ensure_ascii=False, indent=2))
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
