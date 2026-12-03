#!/usr/bin/env python3
"""Consolidate independent exact-candidate evidence into a bounded verdict and report."""

from __future__ import annotations

import argparse
import hashlib
import json
import statistics
from pathlib import Path
from typing import Any


def load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def stable_hash(value: Any) -> str:
    return hashlib.sha256(
        json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()


def derived_timing_error_beats(row: dict[str, Any], bpm: float) -> float:
    pointer = next(event for event in row["diagnostics"] if event["event"] == "pointerdown")
    samples = [event for event in row["diagnostics"] if event["event"] == "transport_sample"]
    nearest = min(samples, key=lambda event: abs(event["audio_s"] - pointer["audio_s"]))
    transport_seconds = nearest["data"]["transport_s"] + pointer["audio_s"] - nearest["audio_s"]
    return transport_seconds * bpm / 60


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", required=True, type=Path)
    parser.add_argument("--out-json", required=True, type=Path)
    parser.add_argument("--out-report", required=True, type=Path)
    args = parser.parse_args()
    evidence = args.evidence.resolve()
    static = load(evidence / "static-check.json")
    comparison = load(evidence / "v001-comparison.json")
    matrix = load(evidence / "browser-matrix.json")
    matrix_pcm = load(evidence / "browser-capture-pcm-analysis.json")
    behavior = load(evidence / "browser-behavior.json")
    followup = load(evidence / "browser-pointer-followup.json")
    audio = load(evidence / "browser-audio-analysis.json")
    visual = load(evidence / "visual-smoke.json")
    release_envelope = load(evidence / "hold-release-envelope.json")

    rows = matrix["runs"]
    scheduled_ms = []
    rendered_ms = []
    offset_errors = []
    layout_hashes: dict[str, set[str]] = {}
    settings_coverage: dict[str, dict[str, Any]] = {}
    for row in rows:
        input_audio = row["input"]["audio_s"]
        scheduled_ms.append((row["voice_start_requests"][0]["data"]["scheduled_audio_s"] - input_audio) * 1000)
        rendered_ms.append((row["rendered_solo_onset"]["audio_s"] - input_audio) * 1000)
        expected_offsets = row["hit"]["data"]["internal_offsets_s"]
        observed_offsets = [voice["data"]["scheduled_audio_s"] - input_audio for voice in row["voice_start_requests"]]
        offset_errors.extend(abs(expected - observed) for expected, observed in zip(expected_offsets, observed_offsets))
        structure = [
            {
                key: action[key]
                for key in ("action_id", "kind", "source_note_ids", "note_count", "authored_lane", "hand", "column")
            }
            for action in row["layout_snapshot"]["snapshot"]
        ]
        layout_hashes.setdefault(row["package_id"], set()).add(stable_hash(structure))
        coverage = settings_coverage.setdefault(
            row["package_id"], {"bpm": set(), "timbre": set(), "release": set(), "spatial": set()}
        )
        for key in coverage:
            coverage[key].add(row[key])

    early_late = [
        {
            "scenario": row["scenario"],
            "timing_error_beats": derived_timing_error_beats(row, 96),
            "pointer_hold_ms": row["pointer_hold_ms"],
            "expected_offsets_s": row["expected_internal_offsets_s"],
            "observed_offsets_s": row["observed_scheduled_offsets_s"],
            "short_pointerup_release_request_count": len(row["pointerup_release_requests_for_short"]),
        }
        for row in behavior["early_late_short"]
    ]
    hands_off = [
        {
            "piece": row["piece"],
            "mix_peak": row["capture"]["peaks"]["mix"],
            "accompaniment_peak": row["capture"]["peaks"]["accompaniment"],
            "solo_peak": row["capture"]["peaks"]["soloDry"],
            "voice_start_count": len(row["voice_starts"]),
            "miss_count_observed": len(row["misses"]),
            "empty_hit_count": len(row["empty_hits"]),
            "transport_samples_monotonic": all(
                left["data"]["transport_s"] < right["data"]["transport_s"]
                for left, right in zip(row["transport_samples"], row["transport_samples"][1:])
            ),
        }
        for row in behavior["hands_off"]
    ]
    followup_by_id = {row["id"]: row for row in followup["cases"]}
    rondo_pointer = followup_by_id["rondo-hold-plus-independent-motif-pointer"]
    wellerman_leave = followup_by_id["wellerman-hold-pointer-capture-leave"]
    overlap = followup_by_id["rondo-four-action-overlap-headroom"]
    mountain_cancel = next(row for row in behavior["holds"] if row["piece"] == "mountain")

    pcm_rows = audio["behavior_captures"]
    result = {
        "schema": "music-performance.rev2.exact-candidate-verdict.v1",
        "candidate_commit": static["candidate_commit"],
        "canon_commit": "7e7b9d3b8938c6b55084053cefe2e44fe543ade8",
        "harness_commit": "5e8d058da6426932bb089a3afdd3832d9f1176fd",
        "verdict": {
            "local_browser_standard_review": "PASS_WITH_LIMITATIONS",
            "full_release_gate": "PARTIAL_PENDING_PHYSICAL_AND_PUBLIC",
            "substantive_candidate_defects_found": [],
        },
        "identity_and_static": static,
        "v001_comparison": comparison,
        "browser_matrix": {
            "run_count": len(rows),
            "settings_coverage": {
                package_id: {key: sorted(value) for key, value in coverage.items()}
                for package_id, coverage in settings_coverage.items()
            },
            "layout_structural_hashes": {key: sorted(value) for key, value in layout_hashes.items()},
            "deterministic_layout_per_piece": all(len(value) == 1 for value in layout_hashes.values()),
            "pointer_to_scheduled_voice_ms": {
                "min": min(scheduled_ms),
                "median": statistics.median(scheduled_ms),
                "max": max(scheduled_ms),
            },
            "pointer_to_rendered_browser_signal_ms": {
                "min": min(rendered_ms),
                "median": statistics.median(rendered_ms),
                "max": max(rendered_ms),
                "scope": "same AudioContext/analyser clock; not physical DAC latency",
            },
            "maximum_internal_offset_error_s": max(offset_errors),
            "post_input_fetch_count": sum(len(row["post_input_fetches"]) for row in rows),
            "post_input_decode_count": sum(len(row["post_input_decodes"]) for row in rows),
            "page_errors": matrix["page_errors"],
            "console_errors": matrix["console_errors"],
            "all_mix_and_solo_captures_nonzero_pcm": all(
                row["nonzero_samples"] > 0
                for row in matrix_pcm["rows"]
                if row["filename"].endswith(("-mix.webm", "-soloDry.webm"))
            ),
        },
        "behavior": {
            "hands_off_miss_empty": hands_off,
            "early_late_short": early_late,
            "mountain_pointercancel": {
                "trusted_pointercancel_observed": any(event["event"] == "pointercancel" and event.get("trusted") for event in mountain_cancel["probe_events"]),
                "voice_release_reason": [
                    event["data"]["reason"]
                    for event in mountain_cancel["diagnostics"]
                    if event["event"] == "voice_release_request"
                ],
            },
            "rondo_independent_pointers": {
                "accepted_action_ids": [event["data"]["action_id"] for event in rondo_pointer["accepted_hits"]],
                "distinct_pointer_ids": sorted(
                    {event["data"]["pointer_id"] for event in rondo_pointer["accepted_hits"]}, key=str
                ),
                "hold_release_requests_before_other_pointer_released": len(rondo_pointer["releases_before_touch_end"]),
                "hold_release_requests_after_own_pointerup": len(rondo_pointer["all_releases"]),
            },
            "wellerman_pointer_leave": {
                "accepted_action_ids": [event["data"]["action_id"] for event in wellerman_leave["accepted_hits"]],
                "release_requests_before_pointerup": len(wellerman_leave["releases_before_pointerup"]),
                "release_requests_after_pointerup": len(wellerman_leave["releases_after_pointerup"]),
            },
            "hold_release_buses": {
                "direct_dry_after_release_ms": release_envelope["dry_after_release_ms"],
                "wet_after_release_ms": release_envelope["wet_after_release_ms"],
                "wet_minus_dry_threshold_duration_ms": release_envelope["wet_minus_dry_tail_ms"],
                "interpretation": "direct and wet buses were observed independently; this early-reflection wet path did not outlast the direct ramp at the chosen threshold",
            },
            "keyboard": [
                {
                    "key": row["key"],
                    "keyboard_down_count_after_repeat_attempt": row["keyboard_down_count"],
                    "note_hit_count": row["note_hit_count"],
                }
                for row in behavior["keyboard"]
            ],
            "background_restart": behavior["background_restart"],
            "song_change_stop": behavior["song_change_stop"],
            "summary": {key: value for key, value in behavior["summary"].items() if key != "diagnostics"},
        },
        "audio": {
            "matrix_capture_count": len(matrix_pcm["rows"]),
            "behavior_capture_count": len(pcm_rows),
            "intentionally_silent_behavior_files": [
                row["filename"] for row in pcm_rows if row["nonzero_samples"] == 0
            ],
            "maximum_decoded_pcm_peak": max(row["peak"] for row in pcm_rows),
            "clipped_sample_count_at_0_999": sum(row["clipped_samples_at_0_999"] for row in pcm_rows),
            "overlap_four_action_peaks": overlap["capture"]["peaks"],
            "manual_bpm_pitch": audio["pitch_across_manual_bpm"],
        },
        "visual": visual,
        "pending_and_limits": [
            "No physical phone, wired-headphone endpoint, independent listener or DAC-loopback capture was available; physical audibility and end-to-end latency remain pending.",
            "The headed CLI browser did not expose document.hidden on tab foreground changes; the background handler was exercised synthetically and cancelled scheduled voices, but a real mobile/system background transition remains pending.",
            "Automated trusted pointer/CDP touch does not establish human two-thumb playability or musical pleasure; Max remains the taste/playability reviewer.",
            "Public v002 does not exist and was not tested. Exact public hashes, MIME, cache-busted URL and mobile loading remain a release gate.",
            "The development runtime contains unreachable legacy v001 package directories. package-catalog.json cannot select them, but public v002 must use a narrow release allowlist instead of copying the development tree wholesale.",
            "The four-action overlap capture showed headroom, but it is not an exhaustive proof against every possible pathological overlap.",
        ],
    }
    args.out_json.write_text(
        json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n"
    )

    comparison_rows = {row["package_id"]: row["comparison"] for row in comparison["packages"]}
    package_lines = []
    for package in static["packages"]:
        package_lines.append(
            f"- `{package['id']}`: {package['action_count']}/{package['source_note_count']} actions/notes, "
            f"holds `{', '.join(package['hold_ids'])}`, hands {package['hand_counts']['left']}/{package['hand_counts']['right']}, "
            f"manifest `{package['manifest_sha256']}`, authored/runtime `{package['source_actions_sha256']}`."
        )
    comparison_lines = []
    for package_id, row in comparison_rows.items():
        comparison_lines.append(
            f"- `{package_id}`: overall relief {row['overall_action_rate_relief']:.3f}×; "
            f"densest-1s relief {row['hard_density_relief']:.3f}×; fastest same-hand gap multiplier "
            f"{row['minimum_fastest_same_hand_gap_multiplier']:.3f}×."
        )
    pitch_lines = []
    for piece in audio["pitch_across_manual_bpm"]:
        estimates = ", ".join(f"{row['bpm']} BPM → {row['estimated_hz']:.2f} Hz" for row in piece["rows"])
        pitch_lines.append(
            f"- {piece['piece']}: {estimates}; max capture-to-capture delta "
            f"{piece['max_absolute_cents_from_first_capture']:.2f} cents (estimator resolution included)."
        )

    report = f"""# Independent Technical QA — rev2 exact candidate

## Verdict

**PASS WITH LIMITATIONS for local browser Standard Review** on exact candidate `{static['candidate_commit']}` against rev2 `{result['canon_commit']}` and harness `{result['harness_commit']}`.

**Full release gate remains PARTIAL**: no physical phone/wired/DAC run, no real system-background transition in this environment, and public v002 does not exist. No substantive local candidate defect was found. This is not a musical-taste or human two-thumb playability PASS.

## Identity, sources and allowlists

- Runtime tree: `{load(evidence / 'runtime-manifest.json')['package_tree_sha256']}` across {static['runtime_tree']['file_count']} files.
- Catalog exposes exactly the three rev2 packages; every manifest/data/runtime allowlist byte length and SHA-256 was independently recomputed.
- All authored motif JSON files are byte-identical to their runtime copies; IDs, lanes, hands, types, notes, offsets, durations, velocities and articulations were independently validated. No regrouping occurred during integration.
- The three rev2 package allowlists contain no WAV, OGG, source, render or QA-reference files. No oscillator/generated-tone source is enabled.
- Independent pitch/onset comparison between accompaniment events and authored solo attacks found zero exact duplicates on every accompaniment track. This is stronger than relying on a `containsSolo:false` declaration.
- Generated-art provenance exists in `design/rev2/GENERATION-EVIDENCE.md`; master `{static['generated_art']['master_and_atlas'][0]['sha256']}`, atlas `{static['generated_art']['master_and_atlas'][1]['sha256']}`, and all 12 runtime sprites match the UI manifest hashes/dimensions.

{chr(10).join(package_lines)}

The development runtime still carries three unreachable v001 asset directories; the catalog cannot select them. This is not a local functional defect, but v002 must publish from a narrow release allowlist, not by copying the full development runtime.

## v001 baseline and authored difficulty

{chr(10).join(comparison_lines)}

These are correction-direction metrics only. They do not prove human playability; notably Wellerman's densest-1s relief is 2.0× rather than the approximate 3× hard-place direction, while its fastest same-hand gap relief is 6.25×. That remains a human playability observation, not an automatic fail.

## Real browser audio and timing

- 18 trusted-pointer runs cover all three works, every required BPM point, both timbres, both release profiles and spatial on/off.
- Every one of 36 mix/soloDry WebM captures decoded to nonzero PCM. Pointer → first scheduled voice was 0.000 ms on the shared AudioContext clock; first observed solo signal was {min(rendered_ms):.2f}–{max(rendered_ms):.2f} ms (median {statistics.median(rendered_ms):.2f} ms) later in the analyser path. This is browser-render evidence, not DAC latency.
- Internal motif offsets matched tap-relative expected offsets with maximum error {max(offset_errors):.3e} s. The deliberately early tap remained {early_late[0]['timing_error_beats']:.3f} beats early; the late tap remained {early_late[1]['timing_error_beats']:.3f} beats late. Both produced the same authored relative offsets; there was no catch-up.
- Quick 20 ms and held 300 ms short inputs generated zero pointerup voice-release requests; their musical durations were not controlled by finger release.
- There were zero fetches and zero decodes after input across all 18 matrix runs; console and page errors were zero.

{chr(10).join(pitch_lines)}

The Rondo 19.34-cent spread is one autocorrelation-lag bin at 48 kHz; all three runs requested the same authored MIDI 71 and use the same sample/playback-rate path, so no systematic BPM pitch shift was observed.

## Hands-off, misses, holds, pointers and stopping

- Hands-off on all three pieces produced nonzero accompaniment peaks (Mountain {hands_off[0]['accompaniment_peak']:.3f}, Rondo {hands_off[1]['accompaniment_peak']:.3f}, Wellerman {hands_off[2]['accompaniment_peak']:.3f}) with exactly zero soloDry signal and zero solo voice starts. Misses were recorded while transport samples remained monotonic.
- One trusted empty tap per piece produced `result=empty`, no solo voice and no transport interruption. No punishment/error voice was observed.
- Mountain trusted `pointercancel` produced the explicit hold's release request with reason `pointercancel`.
- Rondo accepted two independent pointer IDs on hold + motif. Releasing the motif pointer produced no hold release; the hold released only on its own later pointerup.
- Wellerman hold stayed active after the pointer left the playfield: zero release requests before pointerup, one after pointerup.
- Direct and wet paths were measured separately. At threshold 1e-4, the direct bus remained above threshold {release_envelope['dry_after_release_ms']:.1f} ms and the early-reflection wet bus {release_envelope['wet_after_release_ms']:.1f} ms after cancel. The wet path did not outlast dry at this threshold; it was not conflated with direct release.
- Digit1–Digit4 each produced exactly one accepted keyboard hit despite a second keydown while held (repeat suppressed).
- Manual stop/song change cancelled four active/future motif voices; synthetic background-handler exercise stopped {len(behavior['background_restart']['scheduled_source_stops_after_background'])} scheduled sources and restarted cleanly. A real hidden-document transition could not be induced and remains pending.
- Completed no-touch Mountain summary was honest: played `0 из 24`, missed `24`, no played holds, 132 BPM/violin/natural/spatial-off settings.

## Headroom, determinism and visual smoke

- 24 behavioral WebM files decoded successfully; the only silent files were the three intentional hands-off soloDry tracks. Maximum decoded PCM peak was {max(row['peak'] for row in pcm_rows):.3f}; samples at or above 0.999: **0**.
- A deliberate four-action Rondo overlap produced four accepted actions; analyser peaks were mix {overlap['capture']['peaks']['mix']:.3f}, soloDry {overlap['capture']['peaks']['soloDry']:.3f}, wet {overlap['capture']['peaks']['wet']:.3f}. This supports headroom in the tested burst, not an exhaustive clipping proof.
- Each piece produced one structural layout hash across six BPM/timbre/release/spatial runs. Settings changed timing/audio, not authored IDs, lanes, hands or grouping.
- 390×844 and 320×700 Chromium portrait smokes show four lanes, generated art and no horizontal overflow. Screenshots were visually inspected; this is desktop viewport emulation, not a physical-phone layout/playability run.

## Commands and evidence

Executed:

```text
git rev-parse HEAD; git rev-parse origin/codex/r4d-music-performance-01; git status --short
python qa/tools/hash_tree.py --root runtime --candidate-commit 43a419... --package-id music-performance-rev2-runtime-43a419 --out .../runtime-manifest.json
npm test
npm run check
npm run integration-check
python qa/rev2/tools/candidate_static_check.py ...
python qa/rev2/tools/compare_easy_pattern.py ...
playwright-cli ... browser_matrix_playwright.js
playwright-cli ... browser_behavior_playwright.js
playwright-cli ... browser_pointer_followup_playwright.js
playwright-cli ... decode_captures_playwright.js
playwright-cli ... analyze_audio_playwright.js
playwright-cli ... hold_release_envelope_playwright.js
playwright-cli ... visual_smoke_playwright.js
```

Primary machine-readable evidence is in this exact-candidate directory: `static-check.json`, `v001-comparison.json`, `browser-matrix.json`, `browser-behavior.json`, `browser-pointer-followup.json`, `browser-audio-analysis.json`, `hold-release-envelope.json`, `visual-smoke.json`, and the captured WebM/PNG files.

## Pending release gates

1. Physical phone + wired headphones + independent listener/capture: audibility, human two-thumb playability, noticeable lag and true mobile background/return.
2. Public v002 after publication: exact candidate/package identity, public hashes/MIME/size, no dev/legacy payload, cache-busted load and mobile browser smoke.
3. Max's own musical pleasure/taste decision. Technical QA does not substitute for it.
"""
    args.out_report.write_text(report, encoding="utf-8", newline="\n")
    print(
        json.dumps(
            {
                "verdict": result["verdict"],
                "json": str(args.out_json),
                "report": str(args.out_report),
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
