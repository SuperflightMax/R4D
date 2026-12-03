#!/usr/bin/env python3
"""Compare a rev2 easy layout with immutable v001 metrics; never issue a playability PASS."""

from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path
from typing import Any


EXPECTED_PACKAGES = {
    "r4d-music-mountain-king-rev1",
    "r4d-music-rondo-alla-turca-rev1",
    "r4d-music-wellerman-rev1",
}


def quantile(values: list[float], fraction: float) -> float | None:
    if not values:
        return None
    values = sorted(values)
    position = (len(values) - 1) * fraction
    lower = math.floor(position)
    upper = math.ceil(position)
    if lower == upper:
        return values[lower]
    return values[lower] + (values[upper] - values[lower]) * (position - lower)


def rounded(value: float | None) -> float | None:
    return None if value is None else round(value, 6)


def densest(actions: list[dict[str, Any]], bpm: float, hand: str | None = None) -> dict[str, Any]:
    selected = [action for action in actions if hand is None or action["hand"] == hand]
    selected.sort(key=lambda action: (float(action["beat"]), str(action["action_id"])))
    times = [float(action["beat"]) * 60.0 / bpm for action in selected]
    best = {"count": 0, "start_s": None, "end_s": None, "action_ids": []}
    for start in range(len(selected)):
        end = start
        while end < len(selected) and times[end] - times[start] <= 1.0 + 1e-9:
            end += 1
        if end - start > best["count"]:
            best = {
                "count": end - start,
                "start_s": rounded(times[start]),
                "end_s": rounded(times[end - 1]),
                "action_ids": [action["action_id"] for action in selected[start:end]],
            }
    return best


def candidate_metrics(layout: dict[str, Any]) -> dict[str, Any]:
    bpm = float(layout["bpm"])
    duration_beats = float(layout["duration_beats"])
    actions = sorted(layout["snapshots"][0], key=lambda action: (float(action["beat"]), str(action["action_id"])))
    if bpm <= 0 or duration_beats <= 0 or not actions:
        raise ValueError(f"{layout.get('package_id')}: invalid BPM/duration/actions")
    unique_beats = sorted({float(action["beat"]) for action in actions})
    intervals = [(right - left) * 60.0 / bpm for left, right in zip(unique_beats, unique_beats[1:])]
    hands: dict[str, Any] = {}
    for hand in ("left", "right"):
        selected = [action for action in actions if action["hand"] == hand]
        gaps = [(float(right["beat"]) - float(left["beat"])) * 60.0 / bpm for left, right in zip(selected, selected[1:])]
        repetitions = sum(left["lane"] == right["lane"] for left, right in zip(selected, selected[1:]))
        transfers = sum(left["lane"] != right["lane"] for left, right in zip(selected, selected[1:]))
        hands[hand] = {
            "action_count": len(selected),
            "min_gap_s": rounded(min(gaps) if gaps else None),
            "median_gap_s": rounded(quantile(gaps, 0.5)),
            "same_lane_repetition_count": repetitions,
            "adjacent_lane_transfer_count": transfers,
            "densest_1s": densest(actions, bpm, hand),
        }
    elapsed = duration_beats * 60.0 / bpm
    return {
        "bpm": bpm,
        "duration_beats": duration_beats,
        "duration_s": rounded(elapsed),
        "action_count": len(actions),
        "onset_group_count": len(unique_beats),
        "action_rate_per_s": rounded(len(actions) / elapsed),
        "onset_interval_s": {
            "min": rounded(min(intervals) if intervals else None),
            "median": rounded(quantile(intervals, 0.5)),
        },
        "simultaneous_group_count": sum(sum(float(action["beat"]) == beat for action in actions) > 1 for beat in unique_beats),
        "hold_count": sum(action.get("kind") == "hold" for action in actions),
        "hands": hands,
        "densest_1s_all_actions": densest(actions, bpm),
    }


def ratio(numerator: float | int | None, denominator: float | int | None) -> float | None:
    if numerator is None or denominator in (None, 0):
        return None
    return rounded(float(numerator) / float(denominator))


def proximity(value: float | None, target: float) -> str:
    if value is None:
        return "not-computable"
    lower, upper = target * 0.8, target * 1.2
    if lower <= value <= upper:
        return f"near-{target:g}x-reference"
    if value < lower:
        return f"less-relief-than-{target:g}x-reference"
    return f"more-relief-than-{target:g}x-reference"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", required=True, type=Path)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    baseline = json.loads(args.baseline.read_text(encoding="utf-8"))
    bundle = json.loads(args.bundle.read_text(encoding="utf-8"))
    baseline_by_id = {package["id"]: package for package in baseline["packages"]}
    layouts = {
        layout["package_id"]: layout
        for layout in bundle.get("layouts", [])
        if layout.get("difficulty") == "easy"
    }
    if set(layouts) != EXPECTED_PACKAGES:
        raise ValueError(f"candidate must contain one easy layout for every package: {sorted(layouts)}")

    rows = []
    for package_id in sorted(EXPECTED_PACKAGES):
        layout = layouts[package_id]
        reference_bpm = float(layout["v001_reference_bpm"])
        reference_options = [row for row in baseline_by_id[package_id]["tempo_metrics"] if float(row["bpm"]) == reference_bpm]
        if len(reference_options) != 1:
            raise ValueError(f"{package_id}: v001_reference_bpm {reference_bpm:g} is not an exact v001 option")
        reference = reference_options[0]
        candidate = candidate_metrics(layout)
        overall_rate_relief = ratio(reference["action_rate_per_s"], candidate["action_rate_per_s"])
        median_interval_multiplier = ratio(candidate["onset_interval_s"]["median"], reference["onset_interval_s"]["median"])
        hard_density_relief = ratio(reference["densest_1s_all_actions"]["count"], candidate["densest_1s_all_actions"]["count"])
        hand_rows = {}
        fastest_gap_multipliers = []
        for hand in ("left", "right"):
            reference_min = reference["hands"][hand]["gap_s"]["min"]
            candidate_min = candidate["hands"][hand]["min_gap_s"]
            multiplier = ratio(candidate_min, reference_min)
            if multiplier is not None:
                fastest_gap_multipliers.append(multiplier)
            hand_rows[hand] = {
                "v001_min_gap_s": reference_min,
                "candidate_min_gap_s": candidate_min,
                "fastest_gap_multiplier": multiplier,
                "v001_densest_1s": reference["hands"][hand]["densest_1s"]["count"],
                "candidate_densest_1s": candidate["hands"][hand]["densest_1s"]["count"],
                "same_lane_repetitions": {
                    "v001": reference["hands"][hand]["same_lane_repetition_count"],
                    "candidate": candidate["hands"][hand]["same_lane_repetition_count"],
                },
                "transfers": {
                    "v001": reference["hands"][hand]["adjacent_lane_transfer_count"],
                    "candidate": candidate["hands"][hand]["adjacent_lane_transfer_count"],
                },
            }
        fastest_gap_relief = min(fastest_gap_multipliers) if fastest_gap_multipliers else None
        rows.append({
            "package_id": package_id,
            "candidate": candidate,
            "v001_reference": {
                "bpm": reference_bpm,
                "action_count": reference["action_count"],
                "action_rate_per_s": reference["action_rate_per_s"],
                "median_onset_interval_s": reference["onset_interval_s"]["median"],
                "densest_1s_all_actions": reference["densest_1s_all_actions"],
            },
            "comparison": {
                "overall_action_rate_relief": overall_rate_relief,
                "median_interval_multiplier": median_interval_multiplier,
                "hard_density_relief": hard_density_relief,
                "minimum_fastest_same_hand_gap_multiplier": fastest_gap_relief,
                "overall_2x_reference": proximity(overall_rate_relief, 2.0),
                "hard_3x_density_reference": proximity(hard_density_relief, 3.0),
                "hard_3x_fastest_gap_reference": proximity(fastest_gap_relief, 3.0),
                "hands": hand_rows,
            },
        })

    result = {
        "schema": "music-performance.rev2.easy-pattern-comparison.v1",
        "status": "COMPARISON_ONLY_NOT_A_PLAYABILITY_VERDICT",
        "candidate_commit": bundle.get("candidate_commit"),
        "baseline_commit": baseline["source"]["candidate_commit"],
        "baseline_runtime_tree_sha256": baseline["source"]["runtime_tree_sha256"],
        "ratios_are_reference_only": True,
        "automatic_pass": False,
        "packages": rows,
        "limitations": [
            "approximately 2x overall and 3x in hard places are rev2 correction directions, not universal human limits",
            "automated layout metrics and simulated inputs do not establish two-thumb mobile playability",
            "human observation must consider hand posture, transfers, holds, visibility, recovery and musical phrasing",
        ],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"status": result["status"], "packages": len(rows), "out": str(args.out.resolve())}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
