#!/usr/bin/env python3
"""Reproducible technical checks for mountain-king-v1."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import soundfile as sf


def digest(path: Path) -> str:
    value = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("package_dir", type=Path)
    args = parser.parse_args()
    package_dir = args.package_dir.resolve()

    manifest = json.loads((package_dir / "manifest.json").read_text(encoding="utf-8"))
    solo = json.loads((package_dir / "solo-events.json").read_text(encoding="utf-8"))
    accompaniment = json.loads(
        (package_dir / "accompaniment-events.json").read_text(encoding="utf-8")
    )
    instrument = json.loads((package_dir / "instrument.json").read_text(encoding="utf-8"))

    assert len(solo["events"]) == 76
    attacks = [event["expectedAttackSeconds"] for event in solo["events"]]
    assert attacks == sorted(attacks)
    assert solo["arrangement"]["automaticPlaybackAllowedInRuntime"] is False
    assert accompaniment["arrangement"]["containsSoloMelody"] is False
    assert set(accompaniment["tracks"]) == {"pianoBass", "pianoInner", "timpani"}
    assert "solo" not in accompaniment["tracks"]
    assert instrument["playback"]["engine"].endswith("no oscillator")
    assert instrument["zones"]["short"] and instrument["zones"]["hold"]

    missing: list[str] = []
    bad_hashes: list[str] = []
    audio_rows: list[dict] = []
    for item in manifest["files"]:
        path = Path(item["localPath"])
        if not path.is_file():
            missing.append(str(path))
            continue
        if digest(path) != item["sha256"]:
            bad_hashes.append(str(path))
        if path.suffix.lower() in {".mp3", ".wav"}:
            info = sf.info(path)
            audio, _ = sf.read(path, dtype="float32", always_2d=True)
            peak = float(np.max(np.abs(audio)))
            rms = float(np.sqrt(np.mean(np.square(audio))))
            assert info.channels == 2
            assert info.samplerate == 44_100
            assert peak > 0.01 and peak <= 1.0
            assert rms > 0.0005
            audio_rows.append(
                {
                    "file": path.name,
                    "seconds": round(info.duration, 6),
                    "peak": round(peak, 6),
                    "rms": round(rms, 6),
                }
            )

    assert not missing, f"Missing files: {missing}"
    assert not bad_hashes, f"Hash mismatches: {bad_hashes}"

    accompaniment_audio = [
        row for row in audio_rows if row["file"] == "mountain-king-accompaniment-v1.mp3"
    ]
    assert len(accompaniment_audio) == 1
    assert 29.0 < accompaniment_audio[0]["seconds"] < 30.0

    print(
        json.dumps(
            {
                "status": "PASS",
                "manifestFilesVerified": len(manifest["files"]),
                "audioFilesDecoded": len(audio_rows),
                "soloEvents": len(solo["events"]),
                "accompanimentTracks": sorted(accompaniment["tracks"]),
                "accompanimentAudio": accompaniment_audio[0],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
