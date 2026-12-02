#!/usr/bin/env python3
"""Synthetic tool self-test. Never produces candidate evidence or a verdict."""

from __future__ import annotations

import csv
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path


TOOLS = Path(__file__).resolve().parent
PYTHON = sys.executable


def run(*arguments: str) -> None:
    environment = dict(os.environ)
    environment["PYTHONDONTWRITEBYTECODE"] = "1"
    completed = subprocess.run(
        [PYTHON, *map(str, arguments)],
        check=False,
        text=True,
        capture_output=True,
        env=environment,
    )
    if completed.returncode != 0:
        raise RuntimeError(
            f"Command failed ({completed.returncode}): {arguments}\n"
            f"stdout:\n{completed.stdout}\nstderr:\n{completed.stderr}"
        )


def write_jsonl(path: Path, events: list[dict]) -> None:
    with path.open("x", encoding="utf-8", newline="\n") as stream:
        for event in events:
            stream.write(json.dumps(event, separators=(",", ":")) + "\n")


def event(seq: int, name: str, perf_ms: float, *, audio_s=None, data=None, run_id="selftest-a") -> dict:
    value = {
        "schema": "mpqa.trace.v1",
        "run_id": run_id,
        "seq": seq,
        "event": name,
        "perf_ms": perf_ms,
        "data": data or {},
    }
    if audio_s is not None:
        value["audio_s"] = audio_s
        value["context_id"] = "ctx-1"
    return value


def make_trace(run_id: str) -> list[dict]:
    identity = {
        "scenario": "timing",
        "candidate_commit": "1" * 40,
        "package_id": "HARNESS-SELFTEST-NOT-CANDIDATE",
        "package_tree_sha256": "2" * 64,
        "build_mode": "local-exact",
        "review_url": None,
        "user_agent": "synthetic-selftest",
        "song_id": "synthetic",
        "song_data_sha256": "3" * 64,
        "layout_version": "selftest-v1",
        "settings": {"tempo": 1, "visual_speed": 1, "timbre": "x", "release": "x", "spatial_fx": False},
    }
    source = [
        event(1, "session_meta", 0.0, data=identity),
        event(2, "pointerdown", 1000.0, audio_s=1.0, data={"pointer_id": 7}),
        event(3, "hit_resolved", 1000.1, audio_s=1.0001, data={"pointer_id": 7, "result": "note", "note_id": "n1", "midi": 60, "expected_transport_s": 1.2, "voice_id": "v1"}),
        event(4, "voice_start_request", 1000.2, audio_s=1.0002, data={"pointer_id": 7, "voice_id": "v1", "note_id": "n1", "midi": 60, "scheduled_audio_s": 1.0002}),
        event(5, "solo_dry_onset", 1030.0, audio_s=1.03, data={"voice_id": "v1", "note_id": "n1", "block_start_audio_s": 1.03}),
        event(6, "pointerup", 1300.0, audio_s=1.3, data={"pointer_id": 7}),
        event(7, "voice_release_request", 1300.1, audio_s=1.3001, data={"pointer_id": 7, "voice_id": "v1", "reason": "pointerup", "release_audio_s": 1.3001}),
        event(8, "solo_dry_below", 1400.0, audio_s=1.4, data={"voice_id": "v1"}),
        event(9, "solo_wet_below", 1500.0, audio_s=1.5, data={"voice_id": "v1"}),
        event(10, "layout_snapshot", 1600.0, audio_s=1.6, data={"snapshot": [{"note_id": "n1", "column": 0, "time": 1.2, "duration": 0.3}]}),
        event(11, "summary_snapshot", 1700.0, audio_s=1.7, data={"snapshot": {"total": 1, "played": 1, "missed": 0, "offsets": [-0.2], "holds": [0.3]}}),
        event(12, "run_end", 1800.0, audio_s=1.8, data={"reason": "selftest"}),
    ]
    for item in source:
        item["run_id"] = run_id
    return source


def main() -> int:
    with tempfile.TemporaryDirectory(prefix="mpqa-harness-selftest-") as temporary:
        root = Path(temporary)
        package = root / "package"
        package.mkdir()
        (package / "fixture.txt").write_text("synthetic harness fixture\n", encoding="utf-8")
        manifest = root / "manifest.json"
        verify = root / "verify.json"
        run(TOOLS / "hash_tree.py", "--root", package, "--candidate-commit", "1" * 40,
            "--package-id", "HARNESS-SELFTEST-NOT-CANDIDATE", "--out", manifest)
        run(TOOLS / "verify_tree.py", "--root", package, "--manifest", manifest, "--out", verify)

        wav_path = root / "synthetic.wav"
        rate = 8000
        with wave.open(str(wav_path), "wb") as sink:
            sink.setnchannels(1)
            sink.setsampwidth(2)
            sink.setframerate(rate)
            samples = []
            for index in range(rate):
                time_s = index / rate
                value = 0 if time_s < 0.2 or time_s >= 0.6 else round(10000 * math.sin(2 * math.pi * 440 * time_s))
                samples.append(struct.pack("<h", value))
            sink.writeframes(b"".join(samples))
        run(TOOLS / "analyze_wav.py", "--wav", wav_path, "--channel", "0", "--out-dir", root / "wav-analysis")

        left_trace = root / "left.jsonl"
        right_trace = root / "right.jsonl"
        write_jsonl(left_trace, make_trace("selftest-a"))
        write_jsonl(right_trace, make_trace("selftest-b"))
        run(TOOLS / "trace_check.py", "--trace", left_trace, "--scenario", "timing", "--out", root / "trace-check.json")
        run(TOOLS / "compare_runs.py", "--left", left_trace, "--right", right_trace, "--out", root / "compare.json")

        clock_map = root / "clock-map.json"
        clock_map.write_text(json.dumps({
            "schema": "mpqa.clock-map.v1",
            "runs": [{
                "run_id": "selftest-a",
                "capture_minus_audio_s": 10.0,
                "uncertainty_ms": 1.0,
                "anchor": "synthetic common clock",
                "method": "selftest only",
                "absolute_pointer_latency_supported": True,
            }],
        }), encoding="utf-8")
        observations = root / "observations.csv"
        with observations.open("x", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=[
                "run_id", "voice_id", "kind", "capture_s", "method", "uncertainty_ms", "note_id", "midi", "channel", "comment"
            ])
            writer.writeheader()
            writer.writerows([
                {"run_id": "selftest-a", "voice_id": "v1", "kind": "captured_onset", "capture_s": 11.035, "method": "synthetic", "uncertainty_ms": 1, "note_id": "n1", "midi": 60, "channel": 0, "comment": ""},
                {"run_id": "selftest-a", "voice_id": "v1", "kind": "captured_direct_end", "capture_s": 11.405, "method": "synthetic", "uncertainty_ms": 1, "note_id": "n1", "midi": 60, "channel": 0, "comment": ""},
                {"run_id": "selftest-a", "voice_id": "v1", "kind": "captured_tail_end", "capture_s": 11.505, "method": "synthetic", "uncertainty_ms": 1, "note_id": "n1", "midi": 60, "channel": 0, "comment": ""},
            ])
        run(TOOLS / "correlate_trace.py", "--trace", left_trace, "--observations", observations,
            "--clock-map", clock_map, "--out", root / "correlation.json")

        results = {
            "manifest": json.loads(manifest.read_text(encoding="utf-8"))["schema"],
            "verify": json.loads(verify.read_text(encoding="utf-8"))["status"],
            "wav": json.loads((root / "wav-analysis" / "summary.json").read_text(encoding="utf-8"))["status"],
            "trace": json.loads((root / "trace-check.json").read_text(encoding="utf-8"))["status"],
            "compare": json.loads((root / "compare.json").read_text(encoding="utf-8"))["status"],
            "correlation": json.loads((root / "correlation.json").read_text(encoding="utf-8"))["status"],
        }
        expected = {
            "manifest": "mpqa.package-manifest.v1",
            "verify": "MATCH",
            "wav": "ANALYZED_NOT_A_PRODUCT_VERDICT",
            "trace": "TRACE_CONTRACT_VALID",
            "compare": "EQUAL",
            "correlation": "CORRELATED",
        }
        if results != expected:
            raise RuntimeError(f"Unexpected self-test results: {results!r}")

    print(json.dumps({
        "status": "HARNESS_SELFTEST_OK",
        "product_verdict": None,
        "note": "Synthetic temporary data only; no candidate was tested.",
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
