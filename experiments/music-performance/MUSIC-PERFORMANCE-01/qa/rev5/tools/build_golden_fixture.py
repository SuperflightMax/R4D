#!/usr/bin/env python3
"""Build deterministic synthetic rev5 QA fixtures.

The generated values exercise checker semantics only. They are not Product charts,
source reconstructions, audio captures or claims about the six Astra arrangements.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
EXPECTATIONS = ROOT / "fixtures" / "level-expectations.json"
GOLDEN = ROOT / "fixtures" / "golden"
CARD_COMMIT = "d482da3d2231d2e5290461fda63c54274d04535f"
V008_IDENTITY = "ac82dcf8b0d685ec577e5c0d7dd04b1aad71ae74f8af14696911d3e6418503e4"


def canonical_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def identity(value: Any) -> str:
    return hashlib.sha256(canonical_bytes(value)).hexdigest()


def fake_sha(label: str) -> str:
    return hashlib.sha256(f"synthetic-preflight:{label}".encode()).hexdigest()


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def runtime_id(key: str) -> str:
    return f"fixture-astra-{key}-01"


def build_level(row: dict[str, Any], index: int) -> dict[str, Any]:
    key = row["canonicalKey"]
    duration = float(row["approxDurationSeconds"])
    attack_ids = [f"{key}-attack-{number:02d}" for number in range(1, 5)]
    groups = [
        {
            "groupId": f"{key}-group-a",
            "sourceAttackIds": attack_ids[:2],
            "offsetsMs": [0, 80],
            "authorialBoundaryId": f"{key}-boundary-a",
        },
        {
            "groupId": f"{key}-group-b",
            "sourceAttackIds": attack_ids[2:],
            "offsetsMs": [0, 97],
            "authorialBoundaryId": f"{key}-boundary-b",
        },
    ]
    required = json.loads(EXPECTATIONS.read_text(encoding="utf-8"))["requiredScenarioAnchors"]
    scenario_anchors = {name: f"{key}-action-{name}" for name in required}
    return {
        "kind": "astra-new",
        "canonicalKey": key,
        "runtimeId": runtime_id(key),
        "title": row["title"],
        "reference": {
            "file": row["referenceFile"],
            "sha256": fake_sha(f"reference:{key}"),
            "bytes": 1000000 + index * 1000,
            "durationSeconds": duration,
        },
        "source": {
            "archive": row["archive"],
            "project": row["sourceProject"],
            "projectSha256": fake_sha(f"project:{key}"),
        },
        "fullLevel": {
            "startSeconds": 0,
            "endSeconds": duration,
            "fullEndingIncluded": True,
            "endingEventId": f"{key}-musical-ending",
            "fastRepeatReady": True,
        },
        "tempoMap": {
            "identity": fake_sha(f"tempo:{key}"),
            "authorial": True,
            "preservesInternalChanges": True,
            "points": [
                {"sourceSeconds": 0, "bpm": 96 + index},
                {"sourceSeconds": round(duration * 0.4, 3), "bpm": 104 + index},
                {"sourceSeconds": round(duration * 0.72, 3), "bpm": 112 + index},
            ],
            "scaleChecks": [
                {"scale": 0.75, "timingScale": 1 / 0.75, "pitchCentsDelta": 0},
                {"scale": 1.0, "timingScale": 1.0, "pitchCentsDelta": 0},
                {"scale": 1.25, "timingScale": 1 / 1.25, "pitchCentsDelta": 0},
            ],
        },
        "playerRole": {
            "sourceAttackIds": attack_ids,
            "groups": groups,
            "backingExcludesAllPlayerAttacks": True,
            "hiddenDuplicateSolo": False,
            "boundedShortMotifs": True,
        },
        "scenarioAnchors": scenario_anchors,
        "cardSpecificAnchors": {name: f"{key}-card-anchor-{offset}" for offset, name in enumerate(row["cardAnchors"], 1)},
        "layoutContract": {
            "deterministic": True,
            "sourceOwnershipExact": True,
            "conflictsPreserveLastValid": True,
            "twoHand": {"leftLanes": [0, 1], "rightLanes": [2, 3], "maxSimultaneousPerHand": 1},
        },
    }


def build_recording() -> dict[str, Any]:
    recording = {
        "schema": "r4d.music-performance.rev5.manual-input-recording.v1",
        "fixtureOnly": True,
        "operator": "manual",
        "autoTap": False,
        "coverage": [
            "exact", "early", "late", "miss", "empty", "double", "two-held-contacts",
            "hold-across-steps", "frame", "delta", "next-event", "event-boundary",
            "tempo-boundary", "pause", "reset", "replay",
        ],
        "events": [
            {"seq": 1, "logicalMs": 100, "kind": "pointerDown", "pointerId": "p-left", "actionToken": "exact-left"},
            {"seq": 2, "logicalMs": 100, "kind": "pointerDown", "pointerId": "p-right", "actionToken": "double-right"},
            {"seq": 3, "logicalMs": 180, "kind": "pointerUp", "pointerId": "p-left"},
            {"seq": 4, "logicalMs": 240, "kind": "pointerUp", "pointerId": "p-right"},
            {"seq": 5, "logicalMs": 300, "kind": "pointerDown", "pointerId": "p-hold", "actionToken": "hold"},
            {"seq": 6, "logicalMs": 420, "kind": "pause"},
            {"seq": 7, "logicalMs": 420, "kind": "continue"},
            {"seq": 8, "logicalMs": 800, "kind": "pointerUp", "pointerId": "p-hold"},
            {"seq": 9, "logicalMs": 900, "kind": "emptyTap"},
            {"seq": 10, "logicalMs": 1000, "kind": "miss"},
            {"seq": 11, "logicalMs": 1100, "kind": "reset"},
            {"seq": 12, "logicalMs": 1200, "kind": "replay"},
        ],
    }
    recording["identity"] = identity(recording)
    return recording


def build_contract(expected: dict[str, Any], levels: list[dict[str, Any]]) -> dict[str, Any]:
    inventory: list[dict[str, Any]] = []
    for archive in expected["archives"]:
        inventory.append({
            "resourceId": f"archive:{archive['name']}", "scope": "private-source", "sha256": archive["sha256"],
            "bytes": archive["bytes"], "provenance": "exact card archive identity", "rightsEvidence": "private internal source only",
            "publicAllowed": False,
        })
    for level in levels:
        key = level["canonicalKey"]
        inventory.extend([
            {
                "resourceId": f"reference:{key}", "scope": "private-source", "sha256": level["reference"]["sha256"],
                "bytes": level["reference"]["bytes"], "provenance": level["reference"]["file"],
                "rightsEvidence": "fixture requires internal reference decision", "publicAllowed": False,
            },
            {
                "resourceId": f"project:{key}", "scope": "build-only", "sha256": level["source"]["projectSha256"],
                "bytes": 1000, "provenance": level["source"]["project"],
                "rightsEvidence": "fixture requires build-input decision", "publicAllowed": False,
            },
            {
                "resourceId": f"browser:{key}", "scope": "review-browser", "sha256": fake_sha(f"browser:{key}"),
                "bytes": 500000, "mime": "audio/mpeg", "webPath": f"assets/audio/rev5/{key}/player.mp3",
                "provenance": f"prepared render for {key}", "rightsEvidence": "synthetic browser-delivery approval fixture",
                "publicAllowed": True,
            },
        ])
    controls = [
        {"kind": "v008-control", "canonicalKey": row["canonicalKey"], "runtimeId": row["runtimeId"], "frozenControlPreset": True}
        for row in expected["frozenControlLevels"]
    ]
    return {
        "schema": "r4d.music-performance.rev5.candidate-contract.v1",
        "cardCommit": CARD_COMMIT,
        "fixtureKind": "synthetic-preflight",
        "candidate": {"present": False, "commit": None, "runtimeTreeSha256": None},
        "selection": {
            "levelCount": 9,
            "defaultCanonicalKey": "shchedryk-industrial",
            "defaultRuntimeId": runtime_id("shchedryk-industrial"),
            "restoreLastSelection": True,
        },
        "levels": controls + levels,
        "inventory": inventory,
        "webroot": {
            "forbiddenExtensions": expected["forbiddenPublicExtensions"],
            "forbiddenFragments": expected["forbiddenPublicFragments"],
            "allowlistResourceIds": sorted(row["resourceId"] for row in inventory if row["scope"] == "review-browser"),
        },
    }


def build_level_evidence(level: dict[str, Any]) -> dict[str, Any]:
    key = level["canonicalKey"]
    return {
        "canonicalKey": key,
        "runtimeId": level["runtimeId"],
        "fixtureOnly": True,
        "fullLevel": {
            "observedStartSeconds": 0,
            "observedEndSeconds": level["reference"]["durationSeconds"],
            "endingEventObserved": level["fullLevel"]["endingEventId"],
            "fastRepeatReady": True,
        },
        "onset": {
            "trusted": True, "pointerType": "touch", "pointerdownMs": 1000, "sourceStartMs": 1041,
            "pcmOnsetMs": 1045, "uncertaintyMs": 5, "pcmPeak": 0.2, "nonzeroSamples": 1000,
            "clockScope": "same-browser-performance-clock", "logOnly": False,
            "actualCapture": False, "fixtureOnly": True,
        },
        "groupIntervals": {
            "expectedOffsetsMs": level["playerRole"]["groups"][0]["offsetsMs"],
            "observedOffsetsMs": level["playerRole"]["groups"][0]["offsetsMs"],
            "toleranceMs": 5,
        },
        "timingInputs": {
            "earlyOffsetMs": -120, "lateOffsetMs": 180,
            "earlyActionId": level["scenarioAnchors"]["early"],
            "lateActionId": level["scenarioAnchors"]["late"],
            "catchUpCount": 0, "queuedOldMisses": 0,
        },
        "miss": {"playerRolePeak": 0, "backingPeak": 0.25, "transportAdvancedMs": 500, "queuedPlayerGroups": 0, "hiddenDuplicateSolo": False},
        "handsOff": {"playerRolePeak": 0, "backingPeak": 0.25, "transportAdvancedMs": 1000, "queuedPlayerGroups": 0, "hiddenDuplicateSolo": False},
        "pause": {
            "cases": ["motive", "hold", "tempo-transition"],
            "logicalDriftMs": 0, "musicDriftMs": 0, "deadlineDriftMs": 0,
            "backlogCount": 0, "repeatedAttacks": 0, "newMisses": 0,
            "stuckVoices": 0, "stuckContacts": 0, "previewIsolated": True,
            "continueSamePosition": True, "systemBackgroundDistinct": True,
        },
        "twoHand": {
            "maxSimultaneousLeft": 1, "maxSimultaneousRight": 1, "independentPointers": True,
            "shortReleaseIndependentOfSound": True, "holdOwnsUntilRelease": True, "keyboardRepeatIgnored": True,
        },
        "layout": {
            "sameInputIdentityA": fake_sha(f"layout:{key}:same"),
            "sameInputIdentityB": fake_sha(f"layout:{key}:same"),
            "sameInputActionsEqual": True,
            "differentSettingsIdentity": fake_sha(f"layout:{key}:different"),
            "differentSettingsActionsDiffer": True,
            "sourceOwnershipExact": True, "sameHandLimitsObserved": True, "localTempoIntervalsUsed": True,
            "conflictStatus": "conflict", "lastValidPreserved": True, "snapshotTamperRejected": True,
        },
        "preview": {
            "variants": ["reference", "player-role", "backing", "together"],
            "phraseIdentityMatch": True, "maxStartAlignmentErrorMs": 0, "maxEndAlignmentErrorMs": 0,
        },
        "postInputWork": {"requestEventsAnyScheme": 0, "httpResponses": 0, "fetchStarts": 0, "decodeStarts": 0},
    }


def build_evidence(contract: dict[str, Any], recording: dict[str, Any]) -> dict[str, Any]:
    new_levels = [row for row in contract["levels"] if row["kind"] == "astra-new"]
    result_identity = fake_sha("normalized-logical-results")
    return {
        "schema": "r4d.music-performance.rev5.evidence.v1",
        "fixtureKind": "synthetic-preflight",
        "candidate": contract["candidate"],
        "selection": {
            "firstOpenCanonicalKey": "shchedryk-industrial",
            "distinctNineRuntimeIds": True,
            "nameCollisionCount": 0,
            "transitions": [
                {"operation": "A", "canonicalKey": "shchedryk-industrial", "restored": True},
                {"operation": "B", "canonicalKey": "mozart-power-metal", "restored": True},
                {"operation": "A", "canonicalKey": "shchedryk-industrial", "restored": True},
                {"operation": "reload", "canonicalKey": "shchedryk-industrial", "restored": True},
            ],
        },
        "levels": [build_level_evidence(level) for level in new_levels],
        "manualStep": {
            "recordingIdentity": recording["identity"],
            "realtimeLogicalResultIdentity": result_identity,
            "stepLogicalResultIdentity": result_identity,
            "advanceModes": ["frame", "delta", "next-event"],
            "synthesizedGameplayInputs": 0, "stuckVoices": 0, "stuckContacts": 0,
            "wallDurationMs": 250, "logicalSpanMs": 1200,
        },
        "regression": {
            "controlRuntimeIds": [row["runtimeId"] for row in contract["levels"] if row["kind"] == "v008-control"],
            "v008BuildIdentitySha256": V008_IDENTITY,
            "frozenLayouts": True, "pultContinue": True, "currentMusic": True, "preloadNoStore": True,
            "postInputRequests": 0, "postInputDecodeStarts": 0,
        },
        "public": {"status": "pending-exact-release", "url": None},
        "verdict": "PREFLIGHT_ONLY",
        "note": "Synthetic checker fixture; no Product candidate, actual PCM, phone or public Review was tested.",
    }


def main() -> int:
    expected = json.loads(EXPECTATIONS.read_text(encoding="utf-8"))
    levels = [build_level(row, index) for index, row in enumerate(expected["newLevels"], 1)]
    recording = build_recording()
    contract = build_contract(expected, levels)
    evidence = build_evidence(contract, recording)
    write_json(GOLDEN / "candidate-contract.json", contract)
    write_json(GOLDEN / "manual-step-recording.json", recording)
    write_json(GOLDEN / "evidence.json", evidence)
    print(json.dumps({
        "status": "GOLDEN_FIXTURE_BUILT",
        "fixtureOnly": True,
        "levels": len(levels),
        "runtimeIds": len(contract["levels"]),
        "output": str(GOLDEN),
    }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
