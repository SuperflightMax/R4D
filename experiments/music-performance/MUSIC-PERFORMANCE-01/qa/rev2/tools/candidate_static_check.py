#!/usr/bin/env python3
"""Independent static identity/content check for the exact MUSIC-PERFORMANCE-01 rev2 candidate."""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
import subprocess
from collections import Counter
from pathlib import Path, PurePosixPath
from typing import Any


EXPECTED_COMMIT = "1dd0681a3ce406f97a57c838b6e34da85917ffc2"
EXPECTED = {
    "r4d-music-mountain-king-rev2-slice-01": {
        "slug": "mountain-king-slice",
        "v001": "r4d-music-mountain-king-rev1",
        "actions": 24,
        "notes": 76,
        "holds": ["mk-action-08", "mk-action-16", "mk-action-24"],
        "hands": {"left": 12, "right": 12},
        "tempo": [72, 96, 132],
        "v001_bpm": 104,
    },
    "r4d-music-rondo-alla-turca-rev2-01": {
        "slug": "rondo-slice",
        "v001": "r4d-music-rondo-alla-turca-rev1",
        "actions": 53,
        "notes": 128,
        "holds": ["rondo-action-016", "rondo-action-032", "rondo-action-048"],
        "hands": {"left": 27, "right": 26},
        "tempo": [84, 108, 132],
        "v001_bpm": 120,
    },
    "r4d-music-wellerman-rev2-01": {
        "slug": "wellerman-slice",
        "v001": "r4d-music-wellerman-rev1",
        "actions": 23,
        "notes": 51,
        "holds": ["wellerman-action-016", "wellerman-action-017"],
        "hands": {"left": 12, "right": 11},
        "tempo": [72, 96, 120],
        "v001_bpm": 100,
    },
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def png_dimensions(path: Path) -> tuple[int, int]:
    with path.open("rb") as stream:
        header = stream.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n" or header[12:16] != b"IHDR":
        raise AssertionError(f"not a PNG: {path}")
    return struct.unpack(">II", header[16:24])


def canonical_hash(value: Any) -> str:
    encoded = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def assert_equal(actual: Any, expected: Any, label: str) -> None:
    if actual != expected:
        raise AssertionError(f"{label}: expected {expected!r}, got {actual!r}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--bundle", required=True, type=Path)
    args = parser.parse_args()
    repo = args.repo.resolve()
    root = repo / "experiments/music-performance/MUSIC-PERFORMANCE-01"
    runtime = root / "runtime"
    music = root / "music/rev2"
    design = root / "design/rev2"

    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    assert_equal(head, EXPECTED_COMMIT, "candidate commit")

    catalog = load(runtime / "package-catalog.json")
    entries = {entry["id"]: entry for entry in catalog["packages"]}
    assert_equal(set(entries), set(EXPECTED), "catalog package ids")

    checks: list[dict[str, Any]] = []
    package_rows: list[dict[str, Any]] = []
    layouts: list[dict[str, Any]] = []
    for package_id, spec in EXPECTED.items():
        entry = entries[package_id]
        package_dir = runtime / "assets/audio" / package_id
        manifest_path = package_dir / "manifest.json"
        manifest = load(manifest_path)
        manifest_hash = sha256(manifest_path)
        assert_equal(manifest_hash, entry["manifestSha256"], f"{package_id} catalog manifest hash")
        assert_equal(manifest["id"], package_id, f"{package_id} manifest id")
        assert_equal(manifest["contractVersion"], 3, f"{package_id} contractVersion")
        assert_equal(
            [manifest["manualTempo"][key] for key in ("minBpm", "defaultBpm", "maxBpm")],
            spec["tempo"],
            f"{package_id} manual BPM",
        )
        assert manifest["manualTempo"]["preservesPitch"] is True
        assert manifest["manualTempo"]["accompanimentFollowsBpm"] is True
        assert manifest["manualTempo"]["soloFollowsBpm"] is True
        assert_equal(
            [row["id"] for row in manifest["timbres"]],
            ["vsco2ce-solo-violin-rev2", "vcsl-hohner-special20-c-rev2"],
            f"{package_id} timbres",
        )

        listed = {row["path"]: row for row in manifest["runtimeFiles"]}
        actual = {
            path.relative_to(package_dir).as_posix(): path
            for path in package_dir.rglob("*")
            if path.is_file() and path.name != "manifest.json"
        }
        assert_equal(set(actual), set(listed), f"{package_id} exact runtime allowlist")
        forbidden = []
        for relative, row in listed.items():
            path = actual[relative]
            assert_equal(path.stat().st_size, row["bytes"], f"{package_id}:{relative} bytes")
            assert_equal(sha256(path), row["sha256"], f"{package_id}:{relative} sha256")
            parts = [part.lower() for part in PurePosixPath(relative).parts]
            if path.suffix.lower() in {".wav", ".ogg"} or any(
                token in {"qa", "qa-reference", "source", "sources", "render", "renders"}
                for token in parts
            ):
                forbidden.append(relative)
        assert_equal(forbidden, [], f"{package_id} forbidden allowlist files")

        for name, reference in manifest["data"].items():
            relative = PurePosixPath(reference["url"].removeprefix("./"))
            data_path = package_dir.joinpath(*relative.parts)
            assert_equal(sha256(data_path), reference["sha256"], f"{package_id} data hash {name}")

        source_actions_path = music / spec["slug"] / "motif-events.json"
        runtime_actions_path = package_dir / "data/motif-events.json"
        source_package_manifest_path = music / spec["slug"] / "package-manifest.json"
        shared_timbre_manifest_path = music / "shared-timbres/harmonica-package-manifest.json"
        assert_equal(
            sha256(source_package_manifest_path),
            manifest["source"]["packageManifestSha256"],
            f"{package_id} source package manifest hash",
        )
        assert_equal(
            sha256(shared_timbre_manifest_path),
            manifest["source"]["sharedTimbreManifestSha256"],
            f"{package_id} shared timbre manifest hash",
        )
        source_bytes = source_actions_path.read_bytes()
        runtime_bytes = runtime_actions_path.read_bytes()
        assert_equal(runtime_bytes, source_bytes, f"{package_id} authored/runtime byte identity")
        actions_doc = json.loads(source_bytes)
        actions = actions_doc["actions"]
        assert_equal(actions_doc["packageId"], package_id, f"{package_id} actions packageId")
        assert_equal(actions_doc["gameActionCount"], spec["actions"], f"{package_id} declared actions")
        assert_equal(len(actions), spec["actions"], f"{package_id} action count")
        assert_equal(actions_doc["sourceSoloEventCount"], spec["notes"], f"{package_id} declared source notes")
        assert_equal(sum(len(action["notes"]) for action in actions), spec["notes"], f"{package_id} note count")
        assert actions_doc["normalTapReleaseControlsDuration"] is False
        assert actions_doc["specialHoldReleaseControlsDuration"] is True
        assert actions_doc["automaticSoloPlaybackAllowedInRuntime"] is False
        assert_equal(
            [actions_doc["manualTempoBpm"][key] for key in ("minimum", "default", "maximum")],
            spec["tempo"],
            f"{package_id} authored BPM",
        )
        ids = [action["id"] for action in actions]
        assert_equal(len(ids), len(set(ids)), f"{package_id} unique authored ids")
        holds = [action["id"] for action in actions if action["type"] == "hold"]
        assert_equal(holds, spec["holds"], f"{package_id} hold ids")
        hand_counts = Counter(action["hand"] for action in actions)
        assert_equal(dict(hand_counts), spec["hands"], f"{package_id} hand counts")

        source_attacks: set[tuple[float, int]] = set()
        snapshots = []
        for action in actions:
            assert action["type"] in {"motif", "hold"}
            assert action["lane"] in {1, 2, 3, 4}
            assert_equal(action["hand"], "left" if action["lane"] <= 2 else "right", f"{package_id}:{action['id']} lane/hand")
            assert action["triggerTiming"].startswith("first attack at actual input timestamp")
            assert action["missBehavior"].startswith("silent; do not queue or catch up")
            assert isinstance(action["scoreUnits"], int) and action["scoreUnits"] > 0
            for note in action["notes"]:
                assert_equal(
                    set(note),
                    {"midi", "note", "offsetBeats", "durationBeats", "velocity", "articulation"},
                    f"{package_id}:{action['id']} note fields",
                )
                assert isinstance(note["midi"], int) and 0 <= note["midi"] <= 127
                assert isinstance(note["note"], str) and note["note"]
                assert note["offsetBeats"] >= 0 and note["durationBeats"] > 0
                assert 0 < note["velocity"] <= 1
                assert note["articulation"] in {"short", "hold"}
                source_attacks.add((round(float(action["expectedBeat"] + note["offsetBeats"]), 9), int(note["midi"])))
            snapshots.append(
                {
                    "action_id": action["id"],
                    "beat": action["expectedBeat"],
                    "lane": action["lane"] - 1,
                    "hand": action["hand"],
                    "kind": "hold" if action["type"] == "hold" else "short",
                }
            )

        accompaniment_path = package_dir / "data/accompaniment-events.json"
        accompaniment = load(accompaniment_path)
        matching_by_track: dict[str, list[dict[str, Any]]] = {}
        for track_name, notes in accompaniment["tracks"].items():
            matches = [
                {"attackBeat": note["attackBeat"], "midi": note["midi"]}
                for note in notes
                if (round(float(note["attackBeat"]), 9), int(note["midi"])) in source_attacks
            ]
            matching_by_track[track_name] = matches
        assert all(not matches for matches in matching_by_track.values()), f"{package_id} accompaniment duplicates solo attacks"
        instrument_map = load(package_dir / "data/instrument-map.json")
        assert instrument_map["oscillatorsOrGeneratedTones"] is False

        layouts.append(
            {
                "package_id": spec["v001"],
                "rev2_package_id": package_id,
                "difficulty": "easy",
                "bpm": spec["tempo"][1],
                "duration_beats": actions_doc["musicalBeats"],
                "v001_reference_bpm": spec["v001_bpm"],
                "snapshots": [snapshots, snapshots],
            }
        )
        package_rows.append(
            {
                "id": package_id,
                "manifest_sha256": manifest_hash,
                "source_music_commit": manifest["source"]["musicCommit"],
                "source_package_manifest_sha256": manifest["source"]["packageManifestSha256"],
                "shared_timbre_manifest_sha256": manifest["source"]["sharedTimbreManifestSha256"],
                "source_actions_sha256": sha256(source_actions_path),
                "runtime_actions_sha256": sha256(runtime_actions_path),
                "runtime_file_count": len(actual),
                "runtime_audio_file_count": sum(row["kind"] == "audio" for row in listed.values()),
                "authored_runtime_bytes_identical": True,
                "authored_trace_sha256": canonical_hash(actions),
                "action_count": len(actions),
                "source_note_count": sum(len(action["notes"]) for action in actions),
                "hold_ids": holds,
                "hand_counts": dict(hand_counts),
                "manual_bpm_points": spec["tempo"],
                "accompaniment_exact_solo_attack_matches_by_track": matching_by_track,
                "automatic_solo_playback_allowed": actions_doc["automaticSoloPlaybackAllowedInRuntime"],
                "oscillators_or_generated_tones": instrument_map["oscillatorsOrGeneratedTones"],
            }
        )

    ui_manifest_path = runtime / "assets/ui/rev2/ui-manifest.json"
    ui_manifest = load(ui_manifest_path)
    ui_root = ui_manifest_path.parent
    design_master = design / "masters/observatory-screen-master.png"
    design_atlas = design / "assets/observatory-state-atlas.png"
    art_rows = []
    for name, source_path in (("master", design_master), ("atlas", design_atlas)):
        row = ui_manifest[name]
        runtime_path = ui_root / row["file"]
        assert_equal(sha256(source_path), row["sha256"], f"design {name} sha256")
        assert_equal(sha256(runtime_path), row["sha256"], f"runtime {name} sha256")
        assert_equal(png_dimensions(source_path), (row["width"], row["height"]), f"{name} dimensions")
        art_rows.append({"id": name, "sha256": row["sha256"], "dimensions": [row["width"], row["height"]]})
    for sprite in ui_manifest["sprites"]:
        path = ui_root / sprite["file"]
        assert_equal(sha256(path), sprite["sha256"], f"sprite {sprite['id']} sha256")
        assert_equal(png_dimensions(path), (sprite["width"], sprite["height"]), f"sprite {sprite['id']} dimensions")
    generation_evidence = (design / "GENERATION-EVIDENCE.md").read_text(encoding="utf-8")
    assert "built-in image generation" in generation_evidence
    assert ui_manifest["master"]["sha256"] in generation_evidence
    assert ui_manifest["atlas"]["sha256"] in generation_evidence

    runtime_forbidden_extensions = sorted(
        path.relative_to(runtime).as_posix()
        for path in runtime.rglob("*")
        if path.is_file() and path.suffix.lower() in {".wav", ".ogg"}
    )
    assert_equal(runtime_forbidden_extensions, [], "runtime WAV/OGG files")
    reachable_packages = set(entries)
    packaged_dirs = {
        path.name for path in (runtime / "assets/audio").iterdir() if path.is_dir() and (path / "manifest.json").is_file()
    }
    unused_package_dirs = sorted(packaged_dirs - reachable_packages)

    bundle = {
        "schema": "music-performance.rev2.candidate-layout-bundle.v1",
        "candidate_commit": head,
        "layouts": layouts,
    }
    args.bundle.parent.mkdir(parents=True, exist_ok=True)
    args.bundle.write_text(json.dumps(bundle, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")

    result = {
        "schema": "music-performance.rev2.independent-static-check.v1",
        "status": "PASS_STATIC_SCOPE",
        "candidate_commit": head,
        "catalog_package_ids": sorted(entries),
        "packages": package_rows,
        "runtime_tree": {
            "file_count": sum(path.is_file() for path in runtime.rglob("*")),
            "wav_ogg_files": runtime_forbidden_extensions,
            "unreachable_legacy_package_directories": unused_package_dirs,
            "note": "The exact development runtime contains legacy v001 package directories, but package-catalog.json cannot select them. Public v002 packaging is a separate pending gate.",
        },
        "generated_art": {
            "design_commit": ui_manifest["designCommit"],
            "provenance_file": "design/rev2/GENERATION-EVIDENCE.md",
            "master_and_atlas": art_rows,
            "sprite_count": len(ui_manifest["sprites"]),
            "all_runtime_hashes_and_dimensions_verified": True,
        },
        "checks": {
            "catalog_exactly_three_rev2_packages": True,
            "package_allowlists_exact_and_hashed": True,
            "no_wav_or_ogg_in_runtime": True,
            "no_source_render_or_qa_files_in_rev2_package_allowlists": True,
            "authored_action_json_byte_identical_in_runtime": True,
            "all_authored_ids_lanes_hands_types_notes_offsets_durations_velocities_articulations_validated": True,
            "independent_exact_pitch_onset_comparison_found_no_accompaniment_solo_duplicates": True,
            "generated_art_provenance_and_runtime_hashes_verified": True,
        },
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"status": result["status"], "packages": len(package_rows), "out": str(args.out)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
