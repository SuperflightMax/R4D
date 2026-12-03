#!/usr/bin/env python3
"""Validate MUSIC-PERFORMANCE-01 rev2 evidence without claiming human playability."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any


EXPECTED_PACKAGES = {
    "r4d-music-mountain-king-rev1",
    "r4d-music-rondo-alla-turca-rev1",
    "r4d-music-wellerman-rev1",
}
REQUIRED_ART_CATEGORIES = {"background", "lanes-frame", "short-tile", "hold-tile", "action-state"}
COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def cents(observed_hz: float, expected_hz: float) -> float:
    return 1200.0 * math.log2(observed_hz / expected_hz)


class Checker:
    def __init__(self, bundle: dict[str, Any], workspace: Path, allow_synthetic: bool = False) -> None:
        self.bundle = bundle
        self.workspace = workspace.resolve(strict=True)
        self.allow_synthetic = allow_synthetic
        self.checks: list[dict[str, Any]] = []
        self.tolerances = {
            "schedule_ms": 12.0,
            "analyser_onset_ms": 150.0,
            "short_duration_ms": 30.0,
            "release_tail_max_ms": 700.0,
            "bpm_timing_ms": 20.0,
            "pitch_cents": 20.0,
            **bundle.get("tolerances", {}),
        }

    def record(self, name: str, passed: bool, details: Any) -> None:
        self.checks.append({"name": name, "status": "PASS" if passed else "FAIL", "details": details})

    def safe_path(self, value: str) -> Path:
        path = (self.workspace / value).resolve()
        try:
            path.relative_to(self.workspace)
        except ValueError as error:
            raise ValueError(f"path escapes workspace: {value}") from error
        return path

    def events(self, run: dict[str, Any], name: str) -> list[dict[str, Any]]:
        return [event for event in run.get("events", []) if event.get("event") == name]

    def base_identity(self) -> None:
        schema_ok = self.bundle.get("schema") == "music-performance.rev2.qa-evidence.v1"
        commit = str(self.bundle.get("candidate_commit", ""))
        synthetic = bool(self.bundle.get("synthetic_fixture"))
        package_ids = set(self.bundle.get("packages", []))
        self.record("bundle-schema", schema_ok, self.bundle.get("schema"))
        self.record("candidate-commit", bool(COMMIT_RE.fullmatch(commit)), commit)
        self.record("three-required-packages", package_ids == EXPECTED_PACKAGES, sorted(package_ids))
        self.record("not-synthetic-candidate-evidence", not synthetic or self.allow_synthetic, {"synthetic": synthetic})

    def layout(self) -> None:
        rows = self.bundle.get("layouts", [])
        covered: set[str] = set()
        failures: list[str] = []
        for row in rows:
            package = row.get("package_id")
            if row.get("difficulty") != "easy" or package not in EXPECTED_PACKAGES:
                continue
            covered.add(package)
            snapshots = row.get("snapshots", [])
            if len(snapshots) < 2:
                failures.append(f"{package}: fewer than two snapshots")
                continue
            canonical = json.dumps(snapshots[0], sort_keys=True, separators=(",", ":"))
            if any(json.dumps(snapshot, sort_keys=True, separators=(",", ":")) != canonical for snapshot in snapshots[1:]):
                failures.append(f"{package}: snapshots differ")
            ids: set[str] = set()
            groups: dict[float, list[dict[str, Any]]] = defaultdict(list)
            for action in snapshots[0]:
                action_id = str(action.get("action_id", ""))
                lane = action.get("lane")
                hand = action.get("hand")
                if not action_id or action_id in ids:
                    failures.append(f"{package}: duplicate/empty action id {action_id!r}")
                ids.add(action_id)
                if lane not in (0, 1, 2, 3):
                    failures.append(f"{package}/{action_id}: invalid lane {lane}")
                    continue
                expected_hand = "left" if lane < 2 else "right"
                if hand != expected_hand:
                    failures.append(f"{package}/{action_id}: lane/hand mismatch")
                groups[float(action.get("beat", -1))].append(action)
            for beat, group in groups.items():
                hands = [action.get("hand") for action in group]
                if len(group) > 2 or len(hands) != len(set(hands)):
                    failures.append(f"{package}@{beat}: not a two-thumb group")
        self.record("deterministic-two-thumb-layout", covered == EXPECTED_PACKAGES and not failures, {"covered": sorted(covered), "failures": failures})

    def motif_timing(self) -> None:
        runs = self.bundle.get("runs", [])
        failures: list[str] = []
        covered: dict[str, set[str]] = defaultdict(set)
        accepted_gestures: set[tuple[str, str]] = set()
        for run in runs:
            run_id = str(run.get("id", ""))
            for event in run.get("events", []):
                if event.get("event") in {"pointerdown", "keyboard_down"} and event.get("accepted", True) and not event.get("repeat", False):
                    gesture = event.get("gesture_id") or event.get("input_event_id")
                    if gesture:
                        accepted_gestures.add((run_id, str(gesture)))
        for run in runs:
            scenario = run.get("scenario")
            if scenario not in {"motif_early", "motif_late"}:
                continue
            package = run.get("package_id")
            covered[package].add(str(scenario))
            bpm = float(run.get("bpm", 0))
            taps = self.events(run, "pointerdown")
            schedules = sorted(self.events(run, "motif_note_scheduled"), key=lambda event: int(event.get("note_index", -1)))
            onsets = self.events(run, "solo_signal_onset")
            if len(taps) != 1 or not schedules or bpm <= 0:
                failures.append(f"{run.get('id')}: missing tap/schedule/bpm")
                continue
            tap = taps[0]
            tap_audio = float(tap.get("audio_s", -1))
            expected_audio = float(tap.get("expected_audio_s", tap_audio))
            offset = tap_audio - expected_audio
            if scenario == "motif_early" and offset >= -0.001:
                failures.append(f"{run.get('id')}: early tap is not early")
            if scenario == "motif_late" and offset <= 0.001:
                failures.append(f"{run.get('id')}: late tap is not late")
            for note in schedules:
                expected = tap_audio + float(note.get("offset_beats", 0)) * 60.0 / bpm
                error_ms = abs(float(note.get("scheduled_audio_s", -1)) - expected) * 1000.0
                if error_ms > float(self.tolerances["schedule_ms"]):
                    failures.append(f"{run.get('id')}/note{note.get('note_index')}: schedule error {error_ms:.3f} ms")
                match = [
                    onset for onset in onsets
                    if onset.get("action_id") == note.get("action_id")
                    and onset.get("note_index") == note.get("note_index")
                    and onset.get("source") == "external-analyser"
                    and float(onset.get("peak", 0)) > 0
                ]
                if not match:
                    failures.append(f"{run.get('id')}/note{note.get('note_index')}: no external signal onset")
                else:
                    onset_error = (float(match[0].get("audio_s", -1)) - float(note.get("scheduled_audio_s", -1))) * 1000.0
                    if onset_error < -1 or onset_error > float(self.tolerances["analyser_onset_ms"]):
                        failures.append(f"{run.get('id')}/note{note.get('note_index')}: analyser onset error {onset_error:.3f} ms")
        for run in runs:
            run_id = str(run.get("id", ""))
            for onset in self.events(run, "solo_signal_onset"):
                gesture = str(onset.get("gesture_id", ""))
                if not gesture or (run_id, gesture) not in accepted_gestures:
                    failures.append(f"{run_id}: solo onset without accepted gesture")
        complete = all(covered[package] == {"motif_early", "motif_late"} for package in EXPECTED_PACKAGES)
        self.record("tap-relative-motif-timing-no-catch-up", complete and not failures, {"covered": {key: sorted(value) for key, value in covered.items()}, "failures": failures})

    def hands_off(self) -> None:
        covered: set[str] = set()
        failures: list[str] = []
        for run in self.bundle.get("runs", []):
            if run.get("scenario") != "hands_off":
                continue
            package = run.get("package_id")
            covered.add(package)
            if self.events(run, "solo_signal_onset"):
                failures.append(f"{package}: solo signal in hands-off run")
            accompaniment = self.events(run, "accompaniment_signal_onset")
            if not accompaniment or not any(float(event.get("peak", 0)) > 0 for event in accompaniment):
                failures.append(f"{package}: no captured accompaniment")
        self.record("no-auto-solo-hands-off", covered == EXPECTED_PACKAGES and not failures, {"covered": sorted(covered), "failures": failures})

    def short_duration(self) -> None:
        failures: list[str] = []
        covered: set[str] = set()
        for package in EXPECTED_PACKAGES:
            pair = [run for run in self.bundle.get("runs", []) if run.get("package_id") == package and run.get("scenario") in {"short_release_early", "short_release_late"}]
            if len(pair) != 2:
                failures.append(f"{package}: need early/late short pair")
                continue
            covered.add(package)
            action_ids = {run.get("action_id") for run in pair}
            if len(action_ids) != 1:
                failures.append(f"{package}: short pair uses different actions")
            durations = []
            release_delays = []
            for run in pair:
                downs = self.events(run, "pointerdown")
                ups = self.events(run, "pointerup")
                onsets = self.events(run, "solo_signal_onset")
                ends = self.events(run, "solo_signal_end")
                schedules = self.events(run, "motif_note_scheduled")
                if not (downs and ups and onsets and ends and schedules):
                    failures.append(f"{run.get('id')}: incomplete short evidence")
                    continue
                release_delays.append(float(ups[0]["audio_s"]) - float(downs[0]["audio_s"]))
                durations.append(float(ends[0]["audio_s"]) - float(onsets[0]["audio_s"]))
                if any(event.get("reason") in {"pointerup", "keyup"} for event in self.events(run, "voice_release_request")):
                    failures.append(f"{run.get('id')}: short voice coupled to input release")
                scheduled_duration = float(schedules[0].get("duration_s", -1))
                if abs(durations[-1] - scheduled_duration) * 1000.0 > float(self.tolerances["short_duration_ms"]):
                    failures.append(f"{run.get('id')}: rendered/scheduled short duration mismatch")
            if len(durations) == 2:
                if abs(durations[0] - durations[1]) * 1000.0 > float(self.tolerances["short_duration_ms"]):
                    failures.append(f"{package}: short duration changes with release")
                if abs(release_delays[0] - release_delays[1]) < 0.05:
                    failures.append(f"{package}: release timings are not meaningfully different")
        self.record("short-duration-independent-of-release", covered == EXPECTED_PACKAGES and not failures, {"covered": sorted(covered), "failures": failures})

    def hold_release(self) -> None:
        covered: set[str] = set()
        failures: list[str] = []
        for run in self.bundle.get("runs", []):
            if run.get("scenario") != "hold_release":
                continue
            package = run.get("package_id")
            covered.add(package)
            ups = self.events(run, "pointerup") + self.events(run, "pointercancel") + self.events(run, "keyboard_up")
            releases = self.events(run, "voice_release_request")
            ends = self.events(run, "solo_signal_end")
            if not (ups and releases and ends):
                failures.append(f"{run.get('id')}: incomplete hold release evidence")
                continue
            release_time = float(ups[0].get("audio_s", -1))
            request_time = float(releases[0].get("audio_s", -1))
            end_time = float(ends[-1].get("audio_s", -1))
            if abs(request_time - release_time) * 1000.0 > float(self.tolerances["schedule_ms"]):
                failures.append(f"{run.get('id')}: hold release request is delayed")
            tail_ms = (end_time - release_time) * 1000.0
            if tail_ms < 0 or tail_ms > float(self.tolerances["release_tail_max_ms"]):
                failures.append(f"{run.get('id')}: invalid direct release tail {tail_ms:.3f} ms")
        self.record("explicit-hold-release", covered == EXPECTED_PACKAGES and not failures, {"covered": sorted(covered), "failures": failures})

    def reset_cancels(self) -> None:
        covered: set[str] = set()
        failures: list[str] = []
        for run in self.bundle.get("runs", []):
            if run.get("scenario") != "motif_reset":
                continue
            package = run.get("package_id")
            covered.add(package)
            resets = self.events(run, "reset")
            if len(resets) != 1:
                failures.append(f"{run.get('id')}: need one reset")
                continue
            reset_time = float(resets[0].get("audio_s", -1))
            future = [event for event in self.events(run, "motif_note_scheduled") if float(event.get("scheduled_audio_s", -1)) > reset_time]
            cancelled = {(event.get("action_id"), event.get("note_index")) for event in self.events(run, "motif_note_cancelled")}
            if not future:
                failures.append(f"{run.get('id')}: reset has no future motif note to cancel")
            for note in future:
                key = (note.get("action_id"), note.get("note_index"))
                if key not in cancelled:
                    failures.append(f"{run.get('id')}: uncancelled future note {key}")
            future_onsets = [event for event in self.events(run, "solo_signal_onset") if float(event.get("audio_s", -1)) > reset_time]
            if future_onsets:
                failures.append(f"{run.get('id')}: old motif sounded after reset")
        self.record("reset-cancels-scheduled-motif-notes", covered == EXPECTED_PACKAGES and not failures, {"covered": sorted(covered), "failures": failures})

    def keyboard(self) -> None:
        runs = [run for run in self.bundle.get("runs", []) if run.get("scenario") == "keyboard"]
        failures: list[str] = []
        lanes: set[int] = set()
        for run in runs:
            triggers = {event.get("input_event_id") for event in self.events(run, "action_trigger")}
            for event in self.events(run, "keyboard_down"):
                key = str(event.get("key"))
                if key not in {"1", "2", "3", "4"}:
                    continue
                lanes.add(int(key) - 1)
                input_id = event.get("input_event_id")
                if event.get("repeat"):
                    if event.get("accepted") or input_id in triggers:
                        failures.append(f"{run.get('id')}/{key}: repeat triggered action")
                elif not event.get("accepted") or input_id not in triggers:
                    failures.append(f"{run.get('id')}/{key}: primary keydown did not trigger exactly once")
        self.record("keyboard-1-4-no-repeat", lanes == {0, 1, 2, 3} and not failures, {"lanes": sorted(lanes), "failures": failures})

    def resources_ready(self) -> None:
        failures: list[str] = []
        checked = 0
        for run in self.bundle.get("runs", []):
            inputs = [event for event in run.get("events", []) if event.get("event") in {"pointerdown", "keyboard_down"} and not event.get("repeat")]
            if not inputs:
                continue
            checked += 1
            first = min(float(event.get("audio_s", 1e30)) for event in inputs)
            ready = self.events(run, "resource_ready")
            if not ready or max(float(event.get("audio_s", -1)) for event in ready) >= first:
                failures.append(f"{run.get('id')}: resources not ready before input")
            late = [event for event in run.get("events", []) if event.get("event") in {"fetch_start", "decode_start"} and float(event.get("audio_s", -1)) >= first]
            if late:
                failures.append(f"{run.get('id')}: network/decode after input")
        self.record("no-network-or-decode-on-action", checked > 0 and not failures, {"runs_checked": checked, "failures": failures})

    def bpm_and_pitch(self) -> None:
        rows = self.bundle.get("bpm_measurements", [])
        failures: list[str] = []
        covered: dict[str, set[float]] = defaultdict(set)
        pitch_groups: dict[tuple[str, int], list[float]] = defaultdict(list)
        for row in rows:
            package = row.get("package_id")
            bpm = float(row.get("bpm", 0))
            covered[package].add(bpm)
            expected_seconds = float(row.get("interval_beats", 0)) * 60.0 / bpm if bpm > 0 else -1
            observed_seconds = float(row.get("observed_interval_s", -1))
            if abs(observed_seconds - expected_seconds) * 1000.0 > float(self.tolerances["bpm_timing_ms"]):
                failures.append(f"{package}@{bpm}: timing mismatch")
            observed_hz = float(row.get("detected_hz", 0))
            expected_hz = float(row.get("expected_hz", 0))
            if observed_hz <= 0 or expected_hz <= 0 or abs(cents(observed_hz, expected_hz)) > float(self.tolerances["pitch_cents"]):
                failures.append(f"{package}@{bpm}: pitch mismatch")
            else:
                pitch_groups[(package, int(row.get("midi", -1)))].append(observed_hz)
            try:
                capture = self.safe_path(str(row.get("capture_path", "")))
                if not capture.is_file() or sha256_file(capture) != row.get("capture_sha256"):
                    failures.append(f"{package}@{bpm}: capture hash mismatch")
            except (OSError, ValueError):
                failures.append(f"{package}@{bpm}: capture unavailable")
        for package in EXPECTED_PACKAGES:
            if len(covered[package]) < 3:
                failures.append(f"{package}: fewer than three BPM points")
        for key, frequencies in pitch_groups.items():
            if len(frequencies) >= 2:
                spread = abs(cents(max(frequencies), min(frequencies)))
                if spread > float(self.tolerances["pitch_cents"]):
                    failures.append(f"{key}: pitch changes across BPM ({spread:.3f} cents)")
        complete = all(len(covered[package]) >= 3 for package in EXPECTED_PACKAGES)
        self.record("manual-bpm-timing-and-pitch", complete and not failures, {"points": {key: sorted(value) for key, value in covered.items()}, "failures": failures})

    def art(self) -> None:
        assets = self.bundle.get("art", {}).get("assets", [])
        categories: set[str] = set()
        failures: list[str] = []
        for asset in assets:
            category = str(asset.get("category", ""))
            categories.add(category)
            media_type = str(asset.get("media_type", "")).lower()
            generation = asset.get("generation", {})
            provider = str(generation.get("provider", "")).lower()
            if media_type not in {"image/png", "image/webp"}:
                failures.append(f"{category}: generated art must be PNG/WebP")
            if "imagegen" not in provider or generation.get("source_type") != "generated-image" or not generation.get("artifact_id"):
                failures.append(f"{category}: missing real image-generation provenance")
            try:
                runtime = self.safe_path(str(asset.get("runtime_path", "")))
                prompt = self.safe_path(str(generation.get("prompt_record_path", "")))
                if not runtime.is_file() or sha256_file(runtime) != asset.get("sha256"):
                    failures.append(f"{category}: runtime asset hash mismatch")
                if not prompt.is_file() or sha256_file(prompt) != generation.get("prompt_record_sha256"):
                    failures.append(f"{category}: prompt record hash mismatch")
            except (OSError, ValueError):
                failures.append(f"{category}: provenance path unavailable")
        self.record("generated-art-provenance-and-runtime-resources", REQUIRED_ART_CATEGORIES.issubset(categories) and not failures, {"categories": sorted(categories), "failures": failures})

    def public(self) -> None:
        public = self.bundle.get("public", {})
        failures: list[str] = []
        url = str(public.get("url", ""))
        if public.get("version") != "v002" or not re.search(r"/v002/?$", url):
            failures.append("public URL is not immutable v002")
        if public.get("entry_status") != 200:
            failures.append("entry did not return 200")
        try:
            identity_path = self.safe_path(str(public.get("identity_path", "")))
            verify_path = self.safe_path(str(public.get("resource_verify_path", "")))
            if not identity_path.is_file() or sha256_file(identity_path) != public.get("identity_sha256"):
                failures.append("identity hash mismatch")
            else:
                identity = json.loads(identity_path.read_text(encoding="utf-8"))
                if identity.get("candidate_commit") != self.bundle.get("candidate_commit") or identity.get("public_url") != url:
                    failures.append("identity candidate/URL mismatch")
            if not verify_path.is_file():
                failures.append("resource verification missing")
            else:
                verify = json.loads(verify_path.read_text(encoding="utf-8"))
                if verify.get("status") != "MATCH" or verify.get("resource_count_declared") != verify.get("resource_count_downloaded") or int(verify.get("resource_count_declared", 0)) <= 0:
                    failures.append("public resources not fully matched")
        except (OSError, ValueError, json.JSONDecodeError):
            failures.append("public evidence paths invalid")
        self.record("public-v002-exact-package", not failures, {"url": url, "failures": failures})

    def run(self) -> dict[str, Any]:
        self.base_identity()
        self.layout()
        self.motif_timing()
        self.hands_off()
        self.short_duration()
        self.hold_release()
        self.reset_cancels()
        self.keyboard()
        self.resources_ready()
        self.bpm_and_pitch()
        self.art()
        self.public()
        failed = [check for check in self.checks if check["status"] == "FAIL"]
        return {
            "schema": "music-performance.rev2.qa-contract-report.v1",
            "status": "PASS" if not failed else "FAIL",
            "candidate_commit": self.bundle.get("candidate_commit"),
            "checks": self.checks,
            "failed_check_count": len(failed),
            "limitation": "Automated evidence checks do not establish human two-thumb playability, musical quality, generated-art beauty, physical audibility, or Max acceptance.",
        }


def check_bundle(bundle: dict[str, Any], workspace: Path, allow_synthetic: bool = False) -> dict[str, Any]:
    return Checker(bundle, workspace, allow_synthetic=allow_synthetic).run()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--workspace-root", required=True, type=Path)
    parser.add_argument("--report", required=True, type=Path)
    parser.add_argument("--allow-synthetic", action="store_true", help="selftest only; never use for candidate verdict")
    args = parser.parse_args()
    bundle = json.loads(args.bundle.read_text(encoding="utf-8"))
    report = check_bundle(bundle, args.workspace_root, allow_synthetic=args.allow_synthetic)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"status": report["status"], "failed_check_count": report["failed_check_count"], "report": str(args.report.resolve())}, ensure_ascii=False))
    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
