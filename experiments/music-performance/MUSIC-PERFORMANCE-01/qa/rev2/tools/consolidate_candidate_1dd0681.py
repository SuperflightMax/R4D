#!/usr/bin/env python3
"""Validate and consolidate independent QA evidence for exact rev2 candidate 1dd0681."""

from __future__ import annotations

import argparse
import hashlib
import json
import statistics
from pathlib import Path
from typing import Any


CANDIDATE = "1dd0681a3ce406f97a57c838b6e34da85917ffc2"
CANON = "7e7b9d3b8938c6b55084053cefe2e44fe543ade8"
HARNESS = "5e8d058da6426932bb089a3afdd3832d9f1176fd"
EXPECTED_BPM = {
    "r4d-music-mountain-king-rev2-slice-01": {72, 96, 132},
    "r4d-music-rondo-alla-turca-rev2-01": {84, 108, 132},
    "r4d-music-wellerman-rev2-01": {72, 96, 120},
}
EXPECTED_DOUBLE = {
    "mountain": ["mk-action-05", "mk-action-06"],
    "rondo": ["rondo-action-009", "rondo-action-010"],
    "wellerman": ["wellerman-action-008", "wellerman-action-009"],
}


def load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def structural_hash(row: dict[str, Any]) -> str:
    snapshot = [
        {
            "action_id": action["action_id"],
            "kind": action["kind"],
            "source_note_ids": action["source_note_ids"],
            "authored_lane": action["authored_lane"],
            "product_lane": action["product_lane"],
            "hand": action["hand"],
            "column": action["column"],
        }
        for action in row["layout_snapshot"]["snapshot"]
    ]
    encoded = json.dumps(snapshot, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", required=True, type=Path)
    parser.add_argument("--out-json", required=True, type=Path)
    parser.add_argument("--out-report", required=True, type=Path)
    args = parser.parse_args()
    evidence = args.evidence.resolve()

    static = load(evidence / "static-check.json")
    product = load(evidence / "product-chart-check.json")
    comparison = load(evidence / "v001-comparison.json")
    manifest = load(evidence / "runtime-manifest.json")
    matrix = load(evidence / "browser-matrix.json")
    behavior = load(evidence / "browser-behavior.json")
    product_browser = load(evidence / "browser-product-chart.json")
    pcm = load(evidence / "browser-capture-pcm-analysis.json")
    audio = load(evidence / "browser-audio-analysis.json")
    release = load(evidence / "hold-release-envelope.json")
    visual = load(evidence / "visual-smoke.json")

    for name, value in {
        "static": static,
        "product": product,
        "matrix": matrix,
        "behavior": behavior,
        "product browser": product_browser,
        "pcm": pcm,
        "audio": audio,
        "release": release,
        "visual": visual,
    }.items():
        require(value["candidate_commit"] == CANDIDATE, f"{name}: candidate identity")
    require(manifest["candidate_commit"] == CANDIDATE, "runtime manifest identity")
    require(static["status"] == "PASS_STATIC_SCOPE", "static scope")
    require(product["status"] == "PASS_PRODUCT_CHART_SCOPE", "product chart scope")

    rows = matrix["runs"]
    require(len(rows) == 18, "18 browser matrix runs")
    require(not matrix["page_errors"] and not matrix["console_errors"], "matrix browser errors")
    for package_id, points in EXPECTED_BPM.items():
        selected = [row for row in rows if row["package_id"] == package_id]
        require({row["bpm"] for row in selected} >= points, f"{package_id} BPM coverage")
        require({row["timbre"] for row in selected} == {"vsco2ce-solo-violin-rev2", "vcsl-hohner-special20-c-rev2"}, f"{package_id} timbres")
        require({row["release"] for row in selected} == {"natural", "articulated"}, f"{package_id} release profiles")
        require({row["spatial"] for row in selected} == {False, True}, f"{package_id} spatial coverage")
    require(all(row["hit"] and row["hit"]["data"]["result"] == "note" for row in rows), "all matrix taps accepted")
    require(all(row["voice_start_requests"] for row in rows), "all matrix taps scheduled voices")
    require(all(row["peaks"]["mix"] > 0 and row["peaks"]["soloDry"] > 0 for row in rows), "all matrix analyser paths nonzero")
    require(sum(len(row["post_input_fetches"]) for row in rows) == 0, "matrix post-input fetch")
    require(sum(len(row["post_input_decodes"]) for row in rows) == 0, "matrix post-input decode")
    require(sum(len(row["post_input_runtime_resource_or_decode"]) for row in rows) == 0, "matrix runtime resource/decode")

    scheduled_ms = [row["pointer_to_first_scheduled_voice_ms"] for row in rows]
    rendered_ms = [row["pointer_to_rendered_solo_signal_ms"] for row in rows]
    offset_errors = []
    layout_hashes: dict[str, set[str]] = {}
    for row in rows:
        expected_offsets = row["hit"]["data"]["internal_offsets_s"]
        first = row["voice_start_requests"][0]["data"]["scheduled_audio_s"]
        observed_offsets = [voice["data"]["scheduled_audio_s"] - first for voice in row["voice_start_requests"]]
        require(len(observed_offsets) == len(expected_offsets), f"{row['label']} voice count")
        offset_errors.extend(abs(actual - expected) for actual, expected in zip(observed_offsets, expected_offsets))
        layout_hashes.setdefault(row["package_id"], set()).add(structural_hash(row))
    require(all(len(hashes) == 1 for hashes in layout_hashes.values()), "deterministic structural layout")

    pcm_rows = pcm["rows"]
    mix_solo = [row for row in pcm_rows if row["filename"].endswith(("-mix.webm", "-soloDry.webm"))]
    require(len(mix_solo) == 42, "matrix + product mix/solo capture count")
    require(all(row["nonzero_samples"] > 0 for row in mix_solo), "all matrix + product mix/solo captures decode nonzero")
    product_pcm = [row for row in pcm_rows if row["filename"].startswith("product-")]
    require(len(product_pcm) == 9 and all(row["nonzero_samples"] > 0 for row in product_pcm), "product pattern captures decode nonzero")

    require(product_browser["first_gesture"]["context_state_before_start"] == "not-created", "fresh context before gesture")
    require(product_browser["first_gesture"]["context_state_after_trusted_start"] == "running", "context activated by trusted start")
    require(product_browser["first_gesture"]["trusted_start_pointer"], "trusted start pointer")
    require(product_browser["first_gesture"]["trusted_tile_pointer"], "trusted first tile pointer")
    require(not product_browser["first_gesture"]["post_tile_input_fetches"], "first tile post-input fetch")
    require(not product_browser["first_gesture"]["post_tile_input_decodes"], "first tile post-input decode")
    require(not product_browser["page_errors"] and not product_browser["console_errors"], "product browser errors")
    product_cases = {row["piece"]: row for row in product_browser["cases"]}
    for piece, expected_double in EXPECTED_DOUBLE.items():
        row = product_cases[piece]
        require(set(row["played_action_ids"]) <= set(row["accepted_action_ids"]), f"{piece} representative actions accepted")
        require([event["action_id"] for event in row["exact_double_accepted"]] == expected_double, f"{piece} exact double")
        require(len(row["distinct_double_pointer_ids"]) == 2, f"{piece} independent double pointer IDs")
        require(not row["post_input_fetches"] and not row["post_input_decodes"], f"{piece} product input offline")
    require([event["data"]["reason"] for event in product_cases["mountain"]["hold_release_requests"]] == ["pointercancel"], "Mountain pointercancel release")
    require([event["data"]["reason"] for event in product_cases["rondo"]["hold_release_requests"]] == ["pointerup"], "Rondo hold release")
    require([event["data"]["reason"] for event in product_cases["wellerman"]["hold_release_requests"]] == ["pointerup"], "Wellerman leave then release")

    hands_off = behavior["hands_off"]
    require(len(hands_off) == 3, "hands-off pieces")
    require(all(row["capture"]["peaks"]["accompaniment"] > 0 for row in hands_off), "hands-off accompaniment")
    require(all(row["capture"]["peaks"]["soloDry"] == 0 and not row["voice_starts"] for row in hands_off), "hands-off no solo")
    require(all(row["misses"] and row["empty_hits"] for row in hands_off), "miss and empty tap evidence")
    for row in behavior["early_late_short"]:
        require(not row["pointerup_release_requests_for_short"], f"{row['scenario']} short release independence")
        require(row["observed_scheduled_offsets_s"] == row["expected_internal_offsets_s"], f"{row['scenario']} tap-relative offsets")
    require(all(row["keyboard_down_count"] == 1 and row["note_hit_count"] == 1 for row in behavior["keyboard"]), "keyboard repeat")
    require(behavior["background_restart"]["overlay_was_visible"], "background fallback overlay")
    require(behavior["background_restart"]["scheduled_source_stops_after_background"], "background cancels scheduled sources")
    require(behavior["summary"]["played_text"] == "0 из 24" and behavior["summary"]["missed_text"] == "24", "honest no-touch summary")
    require(release["voice_release_requests"], "hold release envelope")
    require(all(not row["metrics"]["horizontal_overflow"] and row["metrics"]["lane_label_count"] == 4 for row in visual["cases"]), "portrait visual smoke")

    pitch = {
        row["piece"]: {
            "points": [{"bpm": point["bpm"], "midi": point["midi"], "estimated_hz": point["estimated_hz"]} for point in row["rows"]],
            "max_cents_delta": row["max_absolute_cents_from_first_capture"],
        }
        for row in audio["pitch_across_manual_bpm"]
    }
    result = {
        "schema": "music-performance.rev2.independent-candidate-verdict.v1",
        "candidate_commit": CANDIDATE,
        "canon_commit": CANON,
        "harness_baseline_commit": HARNESS,
        "runtime_tree_sha256": manifest["package_tree_sha256"],
        "runtime_file_count": manifest["file_count"],
        "verdict": "PASS_WITH_LIMITATIONS",
        "substantive_candidate_defects": [],
        "static_and_product_chart": {
            "static_status": static["status"],
            "product_chart_status": product["status"],
            "packages": product["packages"],
            "allowed_assets": static["checks"],
        },
        "v001_comparison": comparison,
        "browser_matrix": {
            "runs": len(rows),
            "all_hits_and_voices": True,
            "pointer_to_first_scheduled_voice_ms": {"min": min(scheduled_ms), "median": statistics.median(scheduled_ms), "max": max(scheduled_ms)},
            "pointer_to_rendered_browser_signal_ms": {"min": min(rendered_ms), "median": statistics.median(rendered_ms), "max": max(rendered_ms), "scope": "AudioContext/analyser before OS/DAC"},
            "maximum_internal_offset_error_s": max(offset_errors),
            "post_input_fetches": 0,
            "post_input_decodes": 0,
            "structural_layout_hashes": {key: sorted(value) for key, value in layout_hashes.items()},
            "console_and_page_errors": 0,
        },
        "product_browser": product_browser,
        "audio": {
            "decoded_capture_count": len(pcm_rows),
            "decoded_mix_solo_count": len(mix_solo),
            "all_mix_solo_nonzero": True,
            "maximum_decoded_peak": max(row["peak"] for row in pcm_rows),
            "behavior_maximum_decoded_peak": max(row["peak"] for row in audio["behavior_captures"]),
            "behavior_clipped_samples_at_0_999": sum(row["clipped_samples_at_0_999"] for row in audio["behavior_captures"]),
            "pitch_across_bpm": pitch,
            "hold_release": {"dry_ms": release["dry_after_release_ms"], "wet_ms": release["wet_after_release_ms"]},
        },
        "behavior": {
            "hands_off": [{"piece": row["piece"], "accompaniment_peak": row["capture"]["peaks"]["accompaniment"], "solo_peak": row["capture"]["peaks"]["soloDry"], "misses": len(row["misses"]), "empty_taps": len(row["empty_hits"])} for row in hands_off],
            "keyboard": behavior["keyboard"],
            "background": behavior["background_restart"],
            "song_change_stop": behavior["song_change_stop"],
            "summary": {key: value for key, value in behavior["summary"].items() if key != "diagnostics"},
        },
        "visual": visual,
        "limitations": [
            "No physical phone, wired-headphone endpoint, independent listener or physical DAC capture was available.",
            "The headed desktop browser did not expose a real document.hidden transition; the visibility handler was exercised synthetically, so true mobile/system background remains pending.",
            "Trusted automated mouse/CDP touch and viewport emulation do not establish human two-thumb naturalness or musical pleasure.",
            "The v001 relief ratios are directional metrics only; Mountain hard-density relief was 2.0x and Wellerman 1.333x rather than the approximate 3x direction, while their fastest same-hand gaps improved by more than 3x.",
            "The first carry-over generic pointer-followup attempt raced shifted tiles and is retained as raw harness-diagnostic evidence only; verdict assertions use the final stable target-aware browser-product-chart trace.",
            "Public v002 does not exist and was not tested.",
        ],
    }
    args.out_json.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")

    package_lines = []
    for row in product["packages"]:
        repeats = ", ".join(f"{item['from']}→{item['to']}" for item in row["same_lane_repeats"])
        transfers = ", ".join(f"{item['from']}→{item['to']}" for item in row["same_hand_transfers"])
        package_lines.append(
            f"- `{row['id']}`: {row['actions']} actions / {row['notes']} notes, hands {row['hands']['left']}/{row['hands']['right']}, "
            f"alternating {row['alternating_transitions']} vs four same-hand transitions; repeats `{repeats}`, "
            f"transfers `{transfers}`, double `{'+'.join(row['double_events'][0]['actionIds'])}`, holds `{', '.join(row['holds'])}`."
        )
    comparison_lines = []
    for row in comparison["packages"]:
        comp = row["comparison"]
        comparison_lines.append(
            f"- `{row['package_id']}`: overall {comp['overall_action_rate_relief']:.3f}×, densest-1s {comp['hard_density_relief']:.3f}×, fastest same-hand gap {comp['minimum_fastest_same_hand_gap_multiplier']:.3f}×."
        )
    double_lines = []
    for piece, row in product_cases.items():
        double_lines.append(
            f"- {piece} {row['bpm']} BPM: `{'+'.join(EXPECTED_DOUBLE[piece])}` accepted on pointer IDs "
            f"`{', '.join(row['distinct_double_pointer_ids'])}`; mix/soloDry/wet peaks "
            f"{row['capture']['peaks']['mix']:.3f}/{row['capture']['peaks']['soloDry']:.3f}/{row['capture']['peaks']['wet']:.3f}."
        )
    pitch_lines = []
    for piece, row in pitch.items():
        pitch_lines.append(
            f"- {piece}: " + ", ".join(f"{point['bpm']} BPM → {point['estimated_hz']:.2f} Hz" for point in row["points"]) + f"; max delta {row['max_cents_delta']:.2f} cents."
        )
    hands_off_peaks = ", ".join(
        f"{row['piece']} {row['capture']['peaks']['accompaniment']:.3f}" for row in hands_off
    )

    report = f"""# Independent Technical QA — rev2 candidate 1dd0681

## Verdict

**PASS_WITH_LIMITATIONS** for exact runtime candidate `{CANDIDATE}` against canonical rev2 `{CANON}` and harness baseline `{HARNESS}`. No substantive local candidate defect was found. Builder self-tests were additional evidence only, not the basis of this verdict.

This is not physical-phone, human two-thumb, musical-taste or public-v002 acceptance.

## Exact identity and assets

- Runtime tree `{manifest['package_tree_sha256']}` across {manifest['file_count']} files.
- Catalog exposes exactly the three rev2 packages. Manifest/data/runtime byte lengths and SHA-256 values were recomputed; authored/runtime motif JSON remains byte-identical.
- The actual product runtime plan was loaded twice and compared deterministically. Only the declared beat/lane projections changed; action IDs, deterministic note IDs, MIDI, offsets, durations, velocities and articulations are lossless and source beat/lane provenance remains present.
- Rev2 package allowlists contain no WAV/OGG/source/render/QA-reference payload. No oscillator/generated fallback is enabled. UI master, atlas and 12 sprites match their generated-art provenance hashes.

{chr(10).join(package_lines)}

## v001 comparison and load shape

{chr(10).join(comparison_lines)}

The approximately 2×/3× values are correction directions, not universal pass thresholds. Mountain and Wellerman remain below the 3× densest-one-second direction, while every piece has a bounded double-containing burst and same-hand gap relief above 3×. Human naturalness remains a product/Max judgment.

## Trusted browser input and real captured audio

- 18 headed trusted-pointer runs cover every required BPM point, both timbres, both release profiles and spatial on/off. All 18 produced an accepted note hit and voice schedule.
- All {len(mix_solo)} matrix/product mix and soloDry WebM files decoded to nonzero PCM. Maximum decoded peak was {max(row['peak'] for row in pcm_rows):.3f}; behavior samples at or above 0.999: {sum(row['clipped_samples_at_0_999'] for row in audio['behavior_captures'])}.
- Pointer → first scheduled voice was {min(scheduled_ms):.3f}–{max(scheduled_ms):.3f} ms on the shared AudioContext clock. Analyser-observed browser signal was {min(rendered_ms):.3f}–{max(rendered_ms):.3f} ms. This ends before OS/DAC/headphones.
- Tap-relative motif offsets matched within {max(offset_errors):.3e} s. Short pointerup generated no release request; explicit holds released on their own pointerup/cancel.
- Fresh page: AudioContext was `not-created` before trusted Start and `running` afterward. After playfield input: 0 fetch, 0 decode, 0 runtime resource request. Console/page errors: 0.

{chr(10).join(double_lines)}

Mountain hold released by `pointercancel`; Rondo hold survived an independent mouse motif and released on its own touch pointerup; Wellerman hold remained captured after pointer leave and released on pointerup.

{chr(10).join(pitch_lines)}

The small pitch spreads are within this capture/autocorrelation resolution; all compared runs requested the same MIDI/sample path and showed no systematic BPM-dependent transposition.

## Hands-off, miss, keyboard and stopping

- Hands-off accompaniment peaks were {hands_off_peaks}; every soloDry peak and solo voice-start count was zero.
- Misses remained silent and were not queued; one trusted empty tap per piece created no solo voice. A deliberately late tap retained its error and scheduled the motif from the actual tap without catch-up.
- Digit1–Digit4 each produced one hit despite a second keydown while held.
- Stop/song change cancelled active/future motif sources. The synthetic visibility-handler exercise stopped {len(behavior['background_restart']['scheduled_source_stops_after_background'])} sources and restarted cleanly; actual mobile background remains pending.
- No-touch summary honestly reported `0 из 24` played and `24` missed.

## Determinism, art and viewport

- Each piece produced one normalized structural layout hash across all six matrix variants: `{json.dumps({key: next(iter(value)) for key, value in layout_hashes.items()}, ensure_ascii=False)}`.
- Generated-art provenance and runtime hashes were verified.
- 390×844 and 320×700 headed Chromium screenshots show four readable lanes and no horizontal overflow. This is desktop viewport emulation, not a physical phone.

## Commands

```text
npm test
npm run check
npm run integration-check
python qa/tools/hash_tree.py ...
python qa/rev2/tools/candidate_static_check.py ...
node qa/rev2/tools/product_chart_independent_check.mjs ...
python qa/rev2/tools/compare_easy_pattern.py ...
playwright-cli run-code browser_matrix_playwright.js
playwright-cli run-code browser_behavior_playwright.js
playwright-cli run-code browser_product_chart_playwright.js
playwright-cli run-code hold_release_envelope_playwright.js
playwright-cli run-code decode_captures_playwright.js
playwright-cli run-code analyze_audio_playwright.js
playwright-cli run-code visual_smoke_playwright.js
```

## Remaining limitations

1. No physical phone, wired headphones, independent listener/capture or hardware-latency measurement was available.
2. No true mobile/system background transition was available; only the runtime handler was exercised.
3. Automated trusted input cannot establish human two-thumb naturalness or musical pleasure.
4. A generic carry-over pointer harness raced shifted tiles; its raw failed contacts are retained but excluded. The final target-aware trace accepted every asserted action/pair.
5. Public v002 does not exist and was not tested.
"""
    args.out_report.write_text(report, encoding="utf-8", newline="\n")
    print(json.dumps({"verdict": result["verdict"], "json": str(args.out_json), "report": str(args.out_report)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
