#!/usr/bin/env python3
"""Extract the immutable v009 package/layout limits as a rev6 negative control."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import subprocess
from collections import defaultdict
from pathlib import Path
from typing import Any


PRODUCT = "2cfdf335889b07c7814dffc3e98f1f91025d9929"
RUNTIME = "51db4716924e9acd316dc2eea348d7037d729a85"
PUBLIC_QA = "def47451620dccc988abc29507e73682860df703"
BUILD_IDENTITY = "79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a"
ASTRA_IDS = (
    "r4d-music-shchedryk-industrial-rev5-01",
    "r4d-music-jingle-western-rev5-01",
    "r4d-music-mozart-power-rev5-01",
    "r4d-music-mozart-orchestra-rev5-01",
    "r4d-music-jingle-swing-rev5-01",
    "r4d-music-dog-waltz-polka-rev5-01",
)
CONTROL_IDS = (
    "r4d-music-mountain-king-rev2-slice-01",
    "r4d-music-rondo-alla-turca-rev2-01",
    "r4d-music-wellerman-rev2-01",
)
DENSITIES = (0.75, 1.0, 1.5, 2.0, 2.5)
EPSILON = 1e-9


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def source_seconds_at_beat(tempo_map: list[dict[str, Any]], beat: float) -> float:
    point = tempo_map[0]
    for candidate in tempo_map:
        if float(candidate["beat"]) <= beat + EPSILON:
            point = candidate
        else:
            break
    return float(point["sourceSeconds"]) + (beat - float(point["beat"])) * 60.0 / float(point["bpm"])


def duration_beats(package: dict[str, Any]) -> float:
    point = package["tempoMap"][-1]
    return float(point["beat"]) + (
        (float(package["durationSeconds"]) - float(point["sourceSeconds"])) * float(point["bpm"]) / 60.0
    )


def current_group_count(beats: list[float], desired_actions: int) -> int:
    """Mirror the relevant v009 grouping limits for one atomic clip per phrase."""
    ideal = max(1, min(4, math.ceil(len(beats) / max(1, desired_actions))))
    groups = 0
    group: list[float] = []
    for beat in beats:
        first = group[0] if group else None
        previous = group[-1] if group else None
        span = beat - first if first is not None else 0.0
        same_onset = previous is not None and abs(beat - previous) <= EPSILON
        if group and (len(group) >= ideal or len(group) >= 4 or span > 1.5 + EPSILON or same_onset):
            groups += 1
            group = []
        group.append(beat)
    return groups + (1 if group else 0)


def simultaneous_source_moments(package: dict[str, Any]) -> tuple[int, int]:
    moments: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for phrase in package["phrases"]:
        first = float(phrase["timelineFirstAttackSeconds"])
        for event in phrase["events"]:
            absolute = first + float(event["relativeAttackSeconds"])
            moments[round(absolute * 1_000_000)].append(event)
    multi = [events for events in moments.values() if len(events) >= 2]
    return len(moments), len(multi)


def analyze_astra(public_root: Path, package_id: str) -> dict[str, Any]:
    path = public_root / "assets" / "audio" / package_id / "manifest.json"
    package = load_json(path)
    phrases = package["phrases"]
    beats = [float(item["startBeat"]) for item in phrases]
    beat_duration = duration_beats(package)
    density_results = []
    for density in DENSITIES:
        desired = max(1, round(beat_duration * density))
        density_results.append(
            {
                "targetActionsPerBeat": density,
                "desiredActions": desired,
                "actualActions": current_group_count(beats, desired),
            }
        )

    offsets_ms = []
    offset_rows = []
    for phrase in phrases:
        expected = source_seconds_at_beat(package["tempoMap"], float(phrase["startBeat"]))
        actual = float(phrase["timelineFirstAttackSeconds"])
        offset = (actual - expected) * 1000.0
        offsets_ms.append(offset)
        offset_rows.append({"phraseId": phrase["id"], "startBeat": phrase["startBeat"], "offsetMilliseconds": round(offset, 6)})

    actual_pair_groups = sum(1 for group in _groups(beats).values() if len(group) == 2)
    source_moment_count, potential_multi_source_moments = simultaneous_source_moments(package)
    return {
        "id": package_id,
        "kind": "astra-v009",
        "manifest": str(path),
        "manifestSha256": sha256(path),
        "phraseWindows": len(phrases),
        "sourceRoleEvents": sum(int(item["eventCount"]) for item in phrases),
        "sourceAttackMoments": source_moment_count,
        "potentialMultiSourceAttackMoments": potential_multi_source_moments,
        "adapterActions": len(phrases),
        "adapterActualPairs": actual_pair_groups,
        "densitySweep": density_results,
        "frequencyCeilingActions": max(row["actualActions"] for row in density_results),
        "frequencyCeilingEqualsPhraseWindows": max(row["actualActions"] for row in density_results) == len(phrases),
        "attackAlignment": {
            "mismatchOver1ms": sum(abs(value) > 1.0 for value in offsets_ms),
            "mismatchAtLeast100ms": sum(abs(value) >= 100.0 for value in offsets_ms),
            "minimumOffsetMilliseconds": round(min(offsets_ms), 6),
            "maximumOffsetMilliseconds": round(max(offsets_ms), 6),
            "largest": sorted(offset_rows, key=lambda row: abs(row["offsetMilliseconds"]), reverse=True)[:5],
        },
        "linkedConfigs": [],
        "independentAxes": {"frequency": [], "fingerWork": [], "tempo": []},
    }


def _groups(values: list[float]) -> dict[str, list[float]]:
    result: dict[str, list[float]] = defaultdict(list)
    for value in values:
        result[f"{value:.9f}"].append(value)
    return result


def analyze_control(public_root: Path, package_id: str) -> dict[str, Any]:
    package_root = public_root / "assets" / "audio" / package_id
    manifest_path = package_root / "manifest.json"
    manifest = load_json(manifest_path)
    action_url = manifest["data"]["actions"]["url"].removeprefix("./")
    action_path = package_root / action_url
    chart = load_json(action_path)
    actions = chart["actions"]
    pairs = 0
    for group in _action_groups(actions).values():
        if len(group) == 2 and {item["hand"] for item in group} == {"left", "right"}:
            pairs += 1
    first_offset_zero = all(abs(float(item["notes"][0]["offsetBeats"])) <= EPSILON for item in actions)
    return {
        "id": package_id,
        "kind": "v002-control",
        "manifestSha256": sha256(manifest_path),
        "chartSha256": sha256(action_path),
        "adapterActions": len(actions),
        "sourceRoleEvents": int(chart["sourceSoloEventCount"]),
        "adapterActualPairs": pairs,
        "firstNoteOffsetZero": first_offset_zero,
        "linkedConfigs": [],
        "independentAxes": {"frequency": [], "fingerWork": [], "tempo": []},
    }


def _action_groups(actions: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    result: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for action in actions:
        result[f"{float(action['expectedBeat']):.9f}"].append(action)
    return result


def verify_identity(public_root: Path) -> dict[str, Any]:
    path = public_root / "build-identity.json"
    identity = load_json(path)
    observed = {
        "productCommit": identity.get("product", {}).get("commit"),
        "runtimeSubtree": identity.get("product", {}).get("runtime_git_subtree"),
        "buildIdentity": identity.get("build_identity_sha256") or identity.get("buildIdentitySha256"),
    }
    # The identity value is non-self-referential and may be supplied by the release manifest rather than embedded.
    observed["expectedBuildIdentity"] = BUILD_IDENTITY
    if observed["productCommit"] != PRODUCT or observed["runtimeSubtree"] != RUNTIME:
        raise SystemExit(f"v009 identity mismatch: {observed}")
    return {"path": str(path), "sha256": sha256(path), **observed}


def git_bytes(repo_root: Path, spec: str) -> bytes:
    result = subprocess.run(
        ["git", "show", spec], cwd=repo_root, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    return result.stdout


def runtime_source_proofs(repo_root: Path) -> dict[str, Any]:
    base = "experiments/music-performance/MUSIC-PERFORMANCE-01/runtime/src/core"
    adapter_spec = f"{PRODUCT}:{base}/public-astra-package.js"
    layout_spec = f"{PRODUCT}:{base}/configurable-layout.js"
    adapter_bytes = git_bytes(repo_root, adapter_spec)
    layout_bytes = git_bytes(repo_root, layout_spec)
    adapter = adapter_bytes.decode("utf-8")
    layout = layout_bytes.decode("utf-8")
    return {
        "publicAstraPackage": {
            "gitSpec": adapter_spec,
            "sha256": hashlib.sha256(adapter_bytes).hexdigest(),
            "oneActionPerPhraseMap": "publicPackage.phrases.map((phrase, index)" in adapter,
            "expectedBeatUsesWindowStart": "expectedBeat: phrase.startBeat" in adapter,
            "singlePhraseClipNote": "id: `${phrase.id}-clip`" in adapter and "phraseClip: true" in adapter,
            "internalEventsMetadataPresent": "internalEvents:" in adapter,
        },
        "configurableLayout": {
            "gitSpec": layout_spec,
            "sha256": hashlib.sha256(layout_bytes).hexdigest(),
            "doubleTargetOnlyWarns": "targetDoubleShare > achievedDoubleShare" in layout and "warnings.push" in layout,
            "sameOnsetForcesGroupFlush": "sameOnset" in layout and "if (exceeds) flush()" in layout,
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--public-root", required=True, type=Path)
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=Path(__file__).resolve().parents[6],
        help="Git repository containing exact Product 2cfdf335",
    )
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    root = args.public_root.resolve()
    if not (root / "build-identity.json").is_file():
        raise SystemExit(f"not a v009 public root: {root}")

    identity = verify_identity(root)
    songs = [analyze_astra(root, item) for item in ASTRA_IDS]
    songs.extend(analyze_control(root, item) for item in CONTROL_IDS)
    astra = songs[: len(ASTRA_IDS)]
    output = {
        "schema": "r4d.music-performance.qa.rev6-candidate-export.v1",
        "candidateKind": "baseline-v009",
        "identity": {
            "productCommit": PRODUCT,
            "runtimeSubtree": RUNTIME,
            "publicQaCommit": PUBLIC_QA,
            "buildIdentity": BUILD_IDENTITY,
            "calibrationVersion": None,
            "observedBuildIdentityFile": identity,
        },
        "songs": songs,
        "baselineSummary": {
            "songCount": len(songs),
            "astraPhraseWindows": sum(item["phraseWindows"] for item in astra),
            "astraSourceRoleEvents": sum(item["sourceRoleEvents"] for item in astra),
            "astraAdapterActions": sum(item["adapterActions"] for item in astra),
            "astraActualPairs": sum(item["adapterActualPairs"] for item in astra),
            "astraPotentialMultiSourceAttackMoments": sum(item["potentialMultiSourceAttackMoments"] for item in astra),
            "attackMismatchesOver1ms": sum(item["attackAlignment"]["mismatchOver1ms"] for item in astra),
            "attackMismatchesAtLeast100ms": sum(item["attackAlignment"]["mismatchAtLeast100ms"] for item in astra),
            "linkedConfigsPresent": 0,
            "independentAxisConfigsPresent": 0,
            "expectedVerdict": "NOT_REV6",
        },
        "runtimeSourceProofs": runtime_source_proofs(args.repo_root.resolve()),
        "stateScenarios": {},
        "interactionScenarios": {},
        "musicScenarios": {},
        "regression": {
            "v009IdentityOnly": True,
            "note": "Functional v009 evidence remains valid only as regression control; it is not rev6 evidence.",
        },
        "humanFeasibility": "OPEN_PHYSICAL_PHONE_TWO_THUMBS_10_10_10",
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(output["baselineSummary"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
