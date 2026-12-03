#!/usr/bin/env python3
"""Exercise every rev2 contract checker branch with synthetic evidence only."""

from __future__ import annotations

import copy
import hashlib
import json
import tempfile
from pathlib import Path

from compare_easy_pattern import candidate_metrics, proximity
from rev2_contract_check import EXPECTED_PACKAGES, check_bundle


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def event(name: str, audio_s: float, **data: object) -> dict[str, object]:
    return {"event": name, "audio_s": audio_s, **data}


def interactive(run_id: str, package: str, scenario: str, events: list[dict[str, object]], **extra: object) -> dict[str, object]:
    return {
        "id": run_id,
        "package_id": package,
        "scenario": scenario,
        "events": [event("resource_ready", 0.1), *events],
        **extra,
    }


def build_bundle(root: Path) -> dict[str, object]:
    candidate = "a" * 40
    capture = root / "capture.wav"
    capture.write_bytes(b"synthetic-pcm-evidence")
    art = root / "generated.png"
    art.write_bytes(b"synthetic-imagegen-art")
    prompt = root / "prompt.json"
    prompt.write_text('{"synthetic":true}\n', encoding="utf-8")
    identity = root / "build-identity.json"
    identity.write_text(json.dumps({
        "schema": "mpqa.build-identity.v1",
        "candidate_commit": candidate,
        "public_url": "https://example.invalid/review/r4d/music-performance-01/v002/",
        "resources": [{"path": "index.html", "bytes": 1, "sha256": "0" * 64}],
    }, sort_keys=True) + "\n", encoding="utf-8")
    verify = root / "resource-verify.json"
    verify.write_text(json.dumps({
        "status": "MATCH",
        "resource_count_declared": 1,
        "resource_count_downloaded": 1,
    }, sort_keys=True) + "\n", encoding="utf-8")

    layouts = []
    runs = []
    bpm_measurements = []
    for package_index, package in enumerate(sorted(EXPECTED_PACKAGES)):
        snapshot = [
            {"action_id": f"{package}-a", "beat": 0, "lane": 0, "hand": "left", "kind": "short"},
            {"action_id": f"{package}-b", "beat": 1, "lane": 2, "hand": "right", "kind": "short"},
            {"action_id": f"{package}-h", "beat": 2, "lane": 1, "hand": "left", "kind": "hold"},
        ]
        layouts.append({
            "package_id": package,
            "difficulty": "easy",
            "bpm": 70,
            "v001_reference_bpm": 100,
            "duration_beats": 4,
            "snapshots": [snapshot, copy.deepcopy(snapshot)],
        })
        bpm = 100.0
        for scenario, tap_audio in (("motif_early", 9.8), ("motif_late", 10.2)):
            gesture = f"{package}-{scenario}"
            action = f"{package}-motif"
            runs.append(interactive(
                f"{package}-{scenario}",
                package,
                scenario,
                [
                    event("pointerdown", tap_audio, gesture_id=gesture, action_id=action, expected_audio_s=10.0, accepted=True),
                    event("motif_note_scheduled", tap_audio, gesture_id=gesture, action_id=action, note_index=0, offset_beats=0, scheduled_audio_s=tap_audio, duration_s=0.2, midi=60),
                    event("solo_signal_onset", tap_audio + 0.01, gesture_id=gesture, action_id=action, note_index=0, source="external-analyser", peak=0.1),
                    event("motif_note_scheduled", tap_audio, gesture_id=gesture, action_id=action, note_index=1, offset_beats=0.5, scheduled_audio_s=tap_audio + 0.3, duration_s=0.2, midi=62),
                    event("solo_signal_onset", tap_audio + 0.31, gesture_id=gesture, action_id=action, note_index=1, source="external-analyser", peak=0.1),
                ],
                bpm=bpm,
                action_id=action,
            ))
        runs.append({
            "id": f"{package}-hands-off",
            "package_id": package,
            "scenario": "hands_off",
            "events": [event("resource_ready", 0.1), event("accompaniment_signal_onset", 1.0, source="external-analyser", peak=0.2)],
        })
        for scenario, release in (("short_release_early", 1.05), ("short_release_late", 1.30)):
            gesture = f"{package}-{scenario}"
            action = f"{package}-short"
            runs.append(interactive(
                f"{package}-{scenario}", package, scenario,
                [
                    event("pointerdown", 1.0, gesture_id=gesture, action_id=action, accepted=True),
                    event("motif_note_scheduled", 1.0, gesture_id=gesture, action_id=action, note_index=0, offset_beats=0, scheduled_audio_s=1.0, duration_s=0.4, midi=64),
                    event("solo_signal_onset", 1.01, gesture_id=gesture, action_id=action, note_index=0, source="external-analyser", peak=0.1),
                    event("pointerup", release, gesture_id=gesture, action_id=action),
                    event("solo_signal_end", 1.41, gesture_id=gesture, action_id=action, note_index=0, source="external-analyser"),
                ], action_id=action,
            ))
        hold_gesture = f"{package}-hold"
        hold_action = f"{package}-hold"
        runs.append(interactive(
            f"{package}-hold-release", package, "hold_release",
            [
                event("pointerdown", 1.0, gesture_id=hold_gesture, action_id=hold_action, accepted=True),
                event("solo_signal_onset", 1.01, gesture_id=hold_gesture, action_id=hold_action, note_index=0, source="external-analyser", peak=0.1),
                event("pointerup", 1.5, gesture_id=hold_gesture, action_id=hold_action),
                event("voice_release_request", 1.5, gesture_id=hold_gesture, action_id=hold_action, reason="pointerup"),
                event("solo_signal_end", 1.7, gesture_id=hold_gesture, action_id=hold_action, note_index=0, source="external-analyser"),
            ], action_id=hold_action,
        ))
        reset_gesture = f"{package}-reset"
        reset_action = f"{package}-reset"
        runs.append(interactive(
            f"{package}-motif-reset", package, "motif_reset",
            [
                event("pointerdown", 1.0, gesture_id=reset_gesture, action_id=reset_action, accepted=True),
                event("motif_note_scheduled", 1.0, gesture_id=reset_gesture, action_id=reset_action, note_index=0, offset_beats=0, scheduled_audio_s=1.0, duration_s=0.2, midi=60),
                event("solo_signal_onset", 1.01, gesture_id=reset_gesture, action_id=reset_action, note_index=0, source="external-analyser", peak=0.1),
                event("motif_note_scheduled", 1.0, gesture_id=reset_gesture, action_id=reset_action, note_index=1, offset_beats=2, scheduled_audio_s=2.0, duration_s=0.2, midi=62),
                event("reset", 1.5, reason="manual"),
                event("motif_note_cancelled", 1.5, gesture_id=reset_gesture, action_id=reset_action, note_index=1),
            ], action_id=reset_action,
        ))
        for bpm_point in (70.0, 100.0, 130.0):
            bpm_measurements.append({
                "package_id": package,
                "bpm": bpm_point,
                "midi": 69,
                "interval_beats": 1.0,
                "observed_interval_s": 60.0 / bpm_point,
                "detected_hz": 440.0,
                "expected_hz": 440.0,
                "capture_path": capture.name,
                "capture_sha256": sha256(capture),
            })

    keyboard_events: list[dict[str, object]] = [event("resource_ready", 0.1)]
    for key_index, key in enumerate(("1", "2", "3", "4"), start=1):
        input_id = f"key-{key}"
        keyboard_events.extend([
            event("keyboard_down", 1.0 + key_index, key=key, repeat=False, accepted=True, input_event_id=input_id),
            event("action_trigger", 1.0 + key_index, input_event_id=input_id, action_id=f"keyboard-{key}"),
            event("keyboard_down", 1.01 + key_index, key=key, repeat=True, accepted=False, input_event_id=f"{input_id}-repeat"),
        ])
    runs.append({"id": "keyboard-all-lanes", "package_id": sorted(EXPECTED_PACKAGES)[0], "scenario": "keyboard", "events": keyboard_events})

    art_assets = []
    for category in sorted({"background", "lanes-frame", "short-tile", "hold-tile", "action-state"}):
        art_assets.append({
            "category": category,
            "runtime_path": art.name,
            "sha256": sha256(art),
            "media_type": "image/png",
            "generation": {
                "provider": "openai-imagegen",
                "source_type": "generated-image",
                "artifact_id": f"synthetic-{category}",
                "prompt_record_path": prompt.name,
                "prompt_record_sha256": sha256(prompt),
            },
        })

    return {
        "schema": "music-performance.rev2.qa-evidence.v1",
        "candidate_commit": candidate,
        "synthetic_fixture": True,
        "packages": sorted(EXPECTED_PACKAGES),
        "layouts": layouts,
        "runs": runs,
        "bpm_measurements": bpm_measurements,
        "art": {"assets": art_assets},
        "public": {
            "version": "v002",
            "url": "https://example.invalid/review/r4d/music-performance-01/v002/",
            "entry_status": 200,
            "identity_path": identity.name,
            "identity_sha256": sha256(identity),
            "resource_verify_path": verify.name,
        },
    }


def failed_names(report: dict[str, object]) -> set[str]:
    return {row["name"] for row in report["checks"] if row["status"] == "FAIL"}  # type: ignore[index]


def main() -> int:
    with tempfile.TemporaryDirectory(prefix="mpqa-rev2-") as directory:
        root = Path(directory)
        good = build_bundle(root)
        report = check_bundle(good, root, allow_synthetic=True)
        if report["status"] != "PASS":
            raise AssertionError(f"positive fixture failed: {json.dumps(report, indent=2)}")
        metrics = candidate_metrics(good["layouts"][0])
        if metrics["action_count"] != 3 or metrics["densest_1s_all_actions"]["count"] < 1:
            raise AssertionError(f"easy-pattern metrics failed: {metrics}")
        if proximity(2.0, 2.0) != "near-2x-reference" or proximity(3.0, 3.0) != "near-3x-reference":
            raise AssertionError("reference-only proximity labels failed")

        mutations = {
            "tap-relative-motif-timing-no-catch-up": lambda bundle: bundle["runs"][1]["events"].__setitem__(4, {**bundle["runs"][1]["events"][4], "scheduled_audio_s": 10.3}),
            "no-auto-solo-hands-off": lambda bundle: bundle["runs"][2]["events"].append(event("solo_signal_onset", 2.0, source="external-analyser", peak=0.1)),
            "short-duration-independent-of-release": lambda bundle: bundle["runs"][3]["events"].__setitem__(5, {**bundle["runs"][3]["events"][5], "audio_s": 1.20}),
            "explicit-hold-release": lambda bundle: bundle["runs"][5]["events"].pop(4),
            "reset-cancels-scheduled-motif-notes": lambda bundle: bundle["runs"][6]["events"].pop(),
            "deterministic-two-thumb-layout": lambda bundle: bundle["layouts"][0]["snapshots"][1][0].__setitem__("lane", 1),
            "keyboard-1-4-no-repeat": lambda bundle: bundle["runs"][-1]["events"][3].__setitem__("accepted", True),
            "manual-bpm-timing-and-pitch": lambda bundle: bundle["bpm_measurements"][0].__setitem__("detected_hz", 460.0),
            "generated-art-provenance-and-runtime-resources": lambda bundle: bundle["art"]["assets"][0]["generation"].__setitem__("provider", "python-css"),
            "public-v002-exact-package": lambda bundle: bundle["public"].update({"version": "v001", "url": "https://example.invalid/review/r4d/music-performance-01/v001/"}),
            "no-network-or-decode-on-action": lambda bundle: bundle["runs"][0]["events"].append(event("decode_start", 11.0)),
        }
        observed: dict[str, list[str]] = {}
        for expected, mutate in mutations.items():
            broken = copy.deepcopy(good)
            mutate(broken)
            broken_report = check_bundle(broken, root, allow_synthetic=True)
            names = failed_names(broken_report)
            observed[expected] = sorted(names)
            if expected not in names:
                raise AssertionError(f"mutation did not fail {expected}: {sorted(names)}")

        print(json.dumps({
            "status": "SELFTEST_PASS",
            "positive_checks": len(report["checks"]),
            "comparison_metrics": "PASS",
            "negative_mutations": len(mutations),
            "observed_failures": observed,
            "limitation": "synthetic fixtures test the checker only and are not candidate evidence",
        }, ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
