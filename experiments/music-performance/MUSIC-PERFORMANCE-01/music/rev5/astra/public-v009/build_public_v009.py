#!/usr/bin/env python3
"""Encode the exact private Astra full-six collection into a public MP3 allowlist.

The generated staging tree contains only JSON manifests and audio/mpeg assets.
It intentionally omits private paths, source hashes, WAV/FLAC, archives, banks,
stems, source locks, and project data.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import stat
from pathlib import Path

import numpy as np
import soundfile as sf


COLLECTION_ID = "r4d-music-astra-v009-audio-01"
MIME = "audio/mpeg"
MP3_COMPRESSION_LEVEL = 0.4  # libsndfile/lame constant mode: nominal 192 kb/s
MP3_BITRATE_MODE = "CONSTANT"
PERMISSION = {
    "scope": "open-review-exact-six-astra-masters-and-runtime-derivatives-only",
    "confirmationSentinel": "Sentinel_1eca83e9bd7c8191a633985dab7412d1",
    "rightsQuestionSentinel": "Sentinel_a7c2f20173508191b7a8b3308a7b1836",
    "publicGoSentinel": "Sentinel_ae4c1dfbe8e0819195b0c6fc030e28e0",
}
EXCLUDED = [
    "source ZIP archives",
    "source FLAC/WAV masters",
    "stems",
    "source locks",
    "sample banks and soundfonts",
    "project/source JSON and code",
    "unrelated materials",
]
TOLERANCES = {
    "decodedDurationDeltaSamplesAbsMax": 0,
    "onsetDeltaSamplesAbsMax": 1152,
    "tailDeltaSamplesAbsMax": 2304,
    "assetSnrDbMin": 15.0,
    "assetPeakDeltaDbAbsMax": 2.0,
    "decodedPeakLinearMax": 1.0,
    "recombinationSnrDbMin": 15.0,
    "recombinationResidualPeakMax": 0.25,
    "relativeLevelDeltaDbAbsMax": 1.0,
}
LEVELS = [
    ("astra-shchedryk-industrial-full-v001", "r4d-music-shchedryk-industrial-rev5-01", "Щедрик · индастриал-метал"),
    ("astra-jingle-western-surf-full-v001", "r4d-music-jingle-western-rev5-01", "Jingle Bells · вестерн → сёрф-рок"),
    ("astra-mozart-power-full-v001", "r4d-music-mozart-power-rev5-01", "Моцарт · Турецкий марш · пауэр-метал"),
    ("astra-mozart-orchestra-full-v001", "r4d-music-mozart-orchestra-rev5-01", "Моцарт · Янычарский оркестр · Шествие"),
    ("astra-jingle-swing-full-v001", "r4d-music-jingle-swing-rev5-01", "Jingle Bells · Последний поезд"),
    ("astra-dog-polka-full-v001", "r4d-music-dog-waltz-polka-rev5-01", "Собачий вальс · Побег из цирка"),
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def db(value: float) -> float | None:
    return round(20.0 * math.log10(value), 6) if value > 0 else None


def rms(value: np.ndarray) -> float:
    return float(np.sqrt(np.mean(value.astype(np.float64) ** 2))) if value.size else 0.0


def boundary_index(value: np.ndarray, threshold: float, reverse: bool = False) -> int:
    envelope = np.max(np.abs(value), axis=1)
    indices = np.flatnonzero(envelope >= threshold)
    if not len(indices):
        return len(value) - 1 if reverse else 0
    return int(indices[-1] if reverse else indices[0])


def encode_asset(source: Path, output: Path, public_path: str, asset_id: str) -> dict:
    audio, rate = sf.read(source, dtype="float32", always_2d=True)
    if rate != 44_100 or audio.shape[1] != 2:
        raise ValueError(f"Expected 44.1 kHz stereo input: {source}")
    output.parent.mkdir(parents=True, exist_ok=True)
    sf.write(
        output,
        audio,
        rate,
        format="MP3",
        subtype="MPEG_LAYER_III",
        compression_level=MP3_COMPRESSION_LEVEL,
        bitrate_mode=MP3_BITRATE_MODE,
    )
    decoded, decoded_rate = sf.read(output, dtype="float32", always_2d=True)
    info = sf.info(output)
    if decoded_rate != rate or decoded.shape[1] != audio.shape[1]:
        raise ValueError(f"Decoded format changed: {output}")
    duration_delta = len(decoded) - len(audio)
    common = min(len(audio), len(decoded))
    reference = audio[:common]
    actual = decoded[:common]
    error = reference - actual
    reference_peak = float(np.max(np.abs(reference)))
    decoded_peak = float(np.max(np.abs(actual)))
    threshold = max(1.0e-4, reference_peak * 0.01)
    source_onset = boundary_index(reference, threshold)
    decoded_onset = boundary_index(actual, threshold)
    source_tail = boundary_index(reference, threshold, reverse=True)
    decoded_tail = boundary_index(actual, threshold, reverse=True)
    quality = {
        "decodedDurationDeltaSamples": duration_delta,
        "onsetDeltaSamples": decoded_onset - source_onset,
        "onsetDeltaMilliseconds": round((decoded_onset - source_onset) * 1000.0 / rate, 6),
        "tailDeltaSamples": decoded_tail - source_tail,
        "tailDeltaMilliseconds": round((decoded_tail - source_tail) * 1000.0 / rate, 6),
        "inputPeakDbfs": db(reference_peak),
        "decodedPeakDbfs": db(decoded_peak),
        "peakDeltaDb": round((db(decoded_peak) or -999.0) - (db(reference_peak) or -999.0), 6),
        "inputRmsDbfs": db(rms(reference)),
        "decodedRmsDbfs": db(rms(actual)),
        "snrDb": db(rms(reference) / max(rms(error), 1.0e-20)),
    }
    checks = {
        "duration": abs(duration_delta) <= TOLERANCES["decodedDurationDeltaSamplesAbsMax"],
        "onset": abs(quality["onsetDeltaSamples"]) <= TOLERANCES["onsetDeltaSamplesAbsMax"],
        "tail": abs(quality["tailDeltaSamples"]) <= TOLERANCES["tailDeltaSamplesAbsMax"],
        "snr": quality["snrDb"] >= TOLERANCES["assetSnrDbMin"],
        "peakDelta": abs(quality["peakDeltaDb"]) <= TOLERANCES["assetPeakDeltaDbAbsMax"],
        "decodedPeak": decoded_peak <= TOLERANCES["decodedPeakLinearMax"],
    }
    if not all(checks.values()):
        raise ValueError(f"Lossy tolerance failed for {asset_id}: {checks} / {quality}")
    seconds = len(decoded) / decoded_rate
    return {
        "id": asset_id,
        "path": public_path,
        "mime": MIME,
        "bytes": output.stat().st_size,
        "sha256": sha256(output),
        "sampleRate": decoded_rate,
        "channels": decoded.shape[1],
        "decodedFrames": len(decoded),
        "decodedDurationSeconds": round(seconds, 6),
        "nominalBitrateKbps": round(output.stat().st_size * 8.0 / seconds / 1000.0, 3),
        "quality": quality,
        "checks": checks,
    }


def level_recombination(package_root: Path, assets: dict[str, dict], public_root: Path) -> dict:
    decoded = {}
    for key in ("reference", "player-role-reference", "backing"):
        decoded[key], rate = sf.read(public_root / assets[key]["path"], dtype="float32", always_2d=True)
        if rate != 44_100:
            raise ValueError("Unexpected decoded rate")
    common = min(map(len, decoded.values()))
    reference = decoded["reference"][:common]
    player = decoded["player-role-reference"][:common]
    backing = decoded["backing"][:common]
    residual = reference - player - backing

    input_reference, _ = sf.read(package_root / "full-reference.wav", dtype="float32", always_2d=True)
    input_player, _ = sf.read(package_root / "player-role.wav", dtype="float32", always_2d=True)
    input_backing, _ = sf.read(package_root / "backing.wav", dtype="float32", always_2d=True)
    input_common = min(map(len, (input_reference, input_player, input_backing)))
    input_reference = input_reference[:input_common]
    input_player = input_player[:input_common]
    input_backing = input_backing[:input_common]

    result = {
        "decodedRecombinationResidualPeak": float(np.max(np.abs(residual))),
        "decodedRecombinationResidualRms": rms(residual),
        "decodedRecombinationSnrDb": db(rms(reference) / max(rms(residual), 1.0e-20)),
        "inputPlayerToReferenceRmsDb": round((db(rms(input_player)) or -999.0) - (db(rms(input_reference)) or -999.0), 6),
        "decodedPlayerToReferenceRmsDb": round((db(rms(player)) or -999.0) - (db(rms(reference)) or -999.0), 6),
        "inputBackingToReferenceRmsDb": round((db(rms(input_backing)) or -999.0) - (db(rms(input_reference)) or -999.0), 6),
        "decodedBackingToReferenceRmsDb": round((db(rms(backing)) or -999.0) - (db(rms(reference)) or -999.0), 6),
    }
    result["playerRelativeLevelDeltaDb"] = round(
        result["decodedPlayerToReferenceRmsDb"] - result["inputPlayerToReferenceRmsDb"], 6
    )
    result["backingRelativeLevelDeltaDb"] = round(
        result["decodedBackingToReferenceRmsDb"] - result["inputBackingToReferenceRmsDb"], 6
    )
    result["checks"] = {
        "snr": result["decodedRecombinationSnrDb"] >= TOLERANCES["recombinationSnrDbMin"],
        "residualPeak": result["decodedRecombinationResidualPeak"] <= TOLERANCES["recombinationResidualPeakMax"],
        "playerRelativeLevel": abs(result["playerRelativeLevelDeltaDb"]) <= TOLERANCES["relativeLevelDeltaDbAbsMax"],
        "backingRelativeLevel": abs(result["backingRelativeLevelDeltaDb"]) <= TOLERANCES["relativeLevelDeltaDbAbsMax"],
    }
    if not all(result["checks"].values()):
        raise ValueError(f"Decoded recombination tolerance failed: {result}")
    return result


def write_json(path: Path, value: dict) -> dict:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"path": path.as_posix(), "bytes": path.stat().st_size, "sha256": sha256(path), "mime": "application/json"}


def public_notices() -> dict:
    return {
        "schema": "r4d.music-performance.public-notices.v009",
        "permission": PERMISSION,
        "scopeExclusions": EXCLUDED,
        "credits": [
            {
                "id": "astra-arrangements",
                "credit": "Instrumental arrangements: GPT-6.3 Astra for R4D Music Performance; open Review use by Max permission.",
            },
            {
                "id": "tonejs-guitar-bass",
                "credit": "Recorded electric guitar and bass samples by Karoryfer; edited by Nicholaus P. Brosowsky.",
                "license": "CC BY 3.0",
                "url": "https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/622c2f1c32c8cfce4158ddc3eb26e518ddef37e5/LICENSE.md",
            },
            {
                "id": "gmrockkit",
                "credit": "GMRockKit by Glen MacArthur and Sebastian Moors.",
                "license": "GPL-3.0-or-later",
                "url": "https://raw.githubusercontent.com/hydrogen-music/hydrogen/3c7f44560c6157280afddf630fe74757c9616890/data/drumkits/GMRockKit/drumkit.xml",
            },
            {
                "id": "guitarml",
                "credit": "Amplifier models and cabinet responses: GuitarML ToneLibrary, Proteus and NeuralPi.",
                "license": "GPL-3.0",
                "url": "https://raw.githubusercontent.com/GuitarML/ToneLibrary/d32a73f59501713923a6e28cca3343db3470a9b8/LICENSE",
            },
            {
                "id": "timgm6mb",
                "credit": "Other sampled instruments: TimGM6mb by Tim Brechbill.",
                "license": "GPL-2.0",
                "url": "https://musescore.org/en/handbook/2/soundfonts-and-sfz-files",
            },
            {
                "id": "mozart-notation",
                "credit": "Mozart K.331 III notation: Mutopia 108, Rune Zedeler and Chris Sawer, CC0.",
                "url": "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108",
            },
            {
                "id": "composition-sources",
                "credit": "Jingle Bells by James Pierpont; Flohwalzer traditional; Shchedryk by Mykola Leontovych.",
            },
        ],
        "notice": "Only encoded runtime derivatives in the exact allowlist are cleared for open Review. No source archive, master, stem, bank, source lock, project file, or unrelated material is included.",
    }


def safe_scan_json(root: Path) -> None:
    forbidden = [
        # A drive path begins at a JSON string boundary. This deliberately
        # does not mistake the "s:/" inside an https:// license URL for one.
        re.compile(rb"(?:^|[\"'])[A-Za-z]:[\\/]", re.M),
        re.compile(rb"\.(?:wav|flac|zip|sf2)\b", re.I),
        re.compile(rb"source-lock", re.I),
        re.compile(rb"packagePath", re.I),
    ]
    for path in root.rglob("*.json"):
        payload = path.read_bytes()
        for pattern in forbidden:
            if pattern.search(payload):
                raise ValueError(f"Public JSON contains private/source material: {path}: {pattern.pattern!r}")


def remove_tree(path: Path) -> None:
    def clear_readonly(function, filename, _error) -> None:
        os.chmod(filename, stat.S_IWRITE)
        function(filename)

    shutil.rmtree(path, onerror=clear_readonly)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("private_collection_root", type=Path)
    parser.add_argument("staging_audio_root", type=Path)
    parser.add_argument("--expected-input-sha256", required=True)
    args = parser.parse_args()
    aggregate_path = args.private_collection_root / "full-six-manifest.json"
    if sha256(aggregate_path) != args.expected_input_sha256.lower():
        raise ValueError("Private full-six collection identity mismatch")
    aggregate = json.loads(aggregate_path.read_text(encoding="utf-8"))
    if aggregate.get("packageCount") != 6:
        raise ValueError("Expected exact six-package input collection")
    by_id = {item["packageId"]: item for item in aggregate["packages"]}

    # Remove only this builder's bounded encoder preflight output. Never clean
    # the staging root wholesale because another release worker may share it.
    codec_test = args.staging_audio_root / "_codec-test"
    if codec_test.exists():
        if codec_test.resolve().parent != args.staging_audio_root.resolve():
            raise ValueError("Refusing codec-test cleanup outside the staging root")
        codec_test.chmod(0o700)
        remove_tree(codec_test)

    public_root = args.staging_audio_root / COLLECTION_ID
    if public_root.exists():
        remove_tree(public_root)
    public_root.mkdir(parents=True)
    notices_record = write_json(public_root / "NOTICES.json", public_notices())
    notices_record["path"] = "NOTICES.json"

    package_records = []
    validation_packages = []
    all_audio_records = []
    for private_id, runtime_id, title in LEVELS:
        descriptor = by_id.get(private_id)
        if not descriptor:
            raise ValueError(f"Missing private package {private_id}")
        package_path = Path(descriptor["packagePath"])
        if sha256(package_path) != descriptor["packageSha256"]:
            raise ValueError(f"Private package manifest mismatch: {private_id}")
        package = json.loads(package_path.read_text(encoding="utf-8"))
        package_root = package_path.parent
        output_root = public_root / "assets" / "audio" / runtime_id
        public_prefix = f"assets/audio/{runtime_id}"

        inputs = {
            "reference": package["browserDelivery"]["outputs"]["fullReference"],
            "player-role-reference": package["browserDelivery"]["outputs"]["playerRole"],
            "backing": package["browserDelivery"]["outputs"]["backing"],
        }
        core_assets = {}
        for asset_id, source_record in inputs.items():
            public_name = f"{asset_id}.mp3"
            record = encode_asset(
                package_root / source_record["relativePath"],
                output_root / public_name,
                f"{public_prefix}/{public_name}",
                asset_id,
            )
            core_assets[asset_id] = record
            all_audio_records.append(record)

        phrases = []
        for group in package["tapRelativeGroups"]["groups"]:
            public_name = f"motifs/{group['id']}.mp3"
            asset_id = f"motif:{group['id']}"
            record = encode_asset(
                package_root / group["audio"]["relativePath"],
                output_root / public_name,
                f"{public_prefix}/{public_name}",
                asset_id,
            )
            all_audio_records.append(record)
            phrases.append(
                {
                    "id": group["id"],
                    "assetId": asset_id,
                    "startBeat": group["startBeat"],
                    "endBeat": group["endBeat"],
                    "timelineFirstAttackSeconds": group["sourceFirstAttackSeconds"],
                    "timelineLastReleaseSeconds": group["sourceLastReleaseSeconds"],
                    "assetLeadingSecondsBeforeFirstAttack": group["assetLeadingSecondsBeforeFirstAttack"],
                    "tracks": group["tracks"],
                    "eventCount": group["eventCount"],
                    "events": group["events"],
                    "audio": record,
                }
            )

        assets_by_id = {item["id"]: item for item in [*core_assets.values(), *(phrase["audio"] for phrase in phrases)]}
        recombination = level_recombination(package_root, assets_by_id, public_root)
        public_manifest = {
            "schema": "r4d.music-performance.public-audio-package.v009",
            "packageId": runtime_id,
            "title": title,
            "rightsScope": PERMISSION["scope"],
            "notices": "NOTICES.json",
            "format": {
                "mime": MIME,
                "container": "MP3",
                "codec": "MPEG Layer III",
                "sampleRate": 44_100,
                "channels": 2,
                "nominalBitrateKbps": 192,
                "normalizationApplied": False,
                "limiterApplied": False,
            },
            "durationSeconds": package["source"]["durationSeconds"],
            "tempoMap": package["tempoMap"],
            "roles": {
                "player": package["role"]["tracks"],
                "backingContainsPlayerRole": False,
                "automaticPlayerRole": False,
            },
            "coreAssets": core_assets,
            "phrases": phrases,
            "anchors": [
                {
                    "id": anchor["id"],
                    "rangeSeconds": anchor["rangeSeconds"],
                    "structuralPass": anchor["structuralPass"],
                    "listeningPass": "NOT_CLAIMED",
                }
                for anchor in package["anchors"]
            ],
            "recombination": recombination,
            "runtimeContract": {
                "trigger": "trusted-input-immediate",
                "internalTiming": "relative-to-actual-input-no-catch-up",
                "missBehavior": "silent-no-queue",
                "pitchInvariantTempoRequiresRuntimeStretch": True,
            },
        }
        manifest_path = output_root / "manifest.json"
        manifest_record = write_json(manifest_path, public_manifest)
        manifest_record["path"] = f"{public_prefix}/manifest.json"
        package_records.append(
            {
                "packageId": runtime_id,
                "title": title,
                "manifest": manifest_record,
                "audioFileCount": 3 + len(phrases),
                "durationSeconds": package["source"]["durationSeconds"],
                "phraseCount": len(phrases),
            }
        )
        validation_packages.append(
            {
                "packageId": runtime_id,
                "assetCount": 3 + len(phrases),
                "recombination": recombination,
                "allAnchorsStructuralPass": all(anchor["structuralPass"] for anchor in package["anchors"]),
                "listeningPass": "NOT_CLAIMED",
            }
        )

    maxima = {
        "durationDeltaSamplesAbs": max(abs(item["quality"]["decodedDurationDeltaSamples"]) for item in all_audio_records),
        "onsetDeltaSamplesAbs": max(abs(item["quality"]["onsetDeltaSamples"]) for item in all_audio_records),
        "tailDeltaSamplesAbs": max(abs(item["quality"]["tailDeltaSamples"]) for item in all_audio_records),
        "peakDeltaDbAbs": max(abs(item["quality"]["peakDeltaDb"]) for item in all_audio_records),
        "decodedPeakLinear": max(10 ** (item["quality"]["decodedPeakDbfs"] / 20.0) for item in all_audio_records),
    }
    minima = {
        "assetSnrDb": min(item["quality"]["snrDb"] for item in all_audio_records),
        "recombinationSnrDb": min(item["recombination"]["decodedRecombinationSnrDb"] for item in validation_packages),
    }
    validation = {
        "schema": "r4d.music-performance.public-audio-validation.v009",
        "collectionId": COLLECTION_ID,
        "inputCollectionVerified": True,
        "packageCount": len(package_records),
        "audioFileCount": len(all_audio_records),
        "audioBytes": sum(item["bytes"] for item in all_audio_records),
        "allAssetsDecode": True,
        "normalizationApplied": False,
        "limiterApplied": False,
        "tolerances": TOLERANCES,
        "observedMaxima": maxima,
        "observedMinima": minima,
        "packages": validation_packages,
        "listeningPass": "NOT_CLAIMED",
    }
    validation_record = write_json(public_root / "validation.json", validation)
    validation_record["path"] = "validation.json"
    catalog = {
        "schema": "r4d.music-performance.public-audio-collection.v009",
        "collectionId": COLLECTION_ID,
        "rightsScope": PERMISSION["scope"],
        "packageCount": len(package_records),
        "audioFileCount": len(all_audio_records),
        "audioBytes": sum(item["bytes"] for item in all_audio_records),
        "notices": notices_record,
        "validation": validation_record,
        "packages": package_records,
    }
    catalog_record = write_json(public_root / "catalog.json", catalog)
    catalog_record["path"] = "catalog.json"

    safe_scan_json(public_root)
    allowed_extensions = {".mp3", ".json"}
    for path in public_root.rglob("*"):
        if path.is_file() and path.suffix.lower() not in allowed_extensions:
            raise ValueError(f"Staging contains non-public extension: {path}")
    allowlisted = []
    for path in sorted(item for item in public_root.rglob("*") if item.is_file()):
        relative = path.relative_to(public_root).as_posix()
        allowlisted.append(
            {
                "path": relative,
                "mime": MIME if path.suffix.lower() == ".mp3" else "application/json",
                "bytes": path.stat().st_size,
                "sha256": sha256(path),
            }
        )
    allowlist = {
        "schema": "r4d.music-performance.public-audio-allowlist.v009",
        "collectionId": COLLECTION_ID,
        "rightsScope": PERMISSION["scope"],
        "scopeExclusions": EXCLUDED,
        "fileCountExcludingThisManifest": len(allowlisted),
        "files": allowlisted,
    }
    allowlist_path = public_root / "PUBLIC-ASSET-ALLOWLIST.json"
    write_json(allowlist_path, allowlist)
    safe_scan_json(public_root)
    print(
        json.dumps(
            {
                "collectionId": COLLECTION_ID,
                "collectionRoot": str(public_root),
                "allowlistSha256": sha256(allowlist_path),
                "catalogSha256": sha256(public_root / "catalog.json"),
                "validationSha256": sha256(public_root / "validation.json"),
                "noticesSha256": sha256(public_root / "NOTICES.json"),
                "packageCount": len(package_records),
                "audioFileCount": len(all_audio_records),
                "audioBytes": sum(item["bytes"] for item in all_audio_records),
                "observedMaxima": maxima,
                "observedMinima": minima,
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
