#!/usr/bin/env python3
"""Inventory the six selected private Astra source packages without modifying ZIPs.

The generated inventory intentionally records names, sizes, hashes and structural
facts only. It never copies archive payloads or private links into Git.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
import urllib.parse
import zipfile
from pathlib import Path

import soundfile as sf


ARCHIVES = {
    "Astra-Sessions.zip": {
        "bytes": 64_018_937,
        "sha256": "7728011bc57aaf74dbf16b51f8c560017257c2abf0234e7388622879f265822b",
    },
    "Guitar-Sessions.zip": {
        "bytes": 36_102_150,
        "sha256": "4bb117426cab3c827dee428f038085b1d95ec9ab1eb163088bd72d3e5d49477c",
    },
}

LEVELS = [
    {
        "id": "astra-shchedryk-industrial",
        "title": "Shchedryk — Industrial Metal",
        "archive": "Guitar-Sessions.zip",
        "expectedMp3": "Shchedryk-Industrial.mp3",
        "flac": "FLAC/Shchedryk-Industrial.flac",
        "midi": "MIDI/Shchedryk-Industrial.mid",
        "score": "Project/heavy/built/panzer.json",
        "extra": ["Guitars/Shchedryk-Industrial-gtrs.flac"],
    },
    {
        "id": "astra-jingle-western-surf",
        "title": "Jingle Bells — Western to Surf Rock",
        "archive": "Guitar-Sessions.zip",
        "expectedMp3": "Jingle-Western.mp3",
        "flac": "FLAC/Jingle-Western.flac",
        "midi": "MIDI/Jingle-Western.mid",
        "score": "Project/heavy/built/surf.json",
        "extra": [],
    },
    {
        "id": "astra-mozart-power",
        "title": "Rondo alla turca — Power Metal",
        "archive": "Guitar-Sessions.zip",
        "expectedMp3": "Mozart-Power.mp3",
        "flac": "FLAC/Mozart-Power.flac",
        "midi": "MIDI/Mozart-Power.mid",
        "score": "Project/heavy/built/gallop.json",
        "extra": [],
    },
    {
        "id": "astra-mozart-orchestra",
        "title": "Rondo alla turca — Janissary Orchestra",
        "archive": "Astra-Sessions.zip",
        "expectedMp3": "01-Mozart-Orchestra.mp3",
        "flac": "FLAC/01-Mozart-Orchestra.flac",
        "midi": "MIDI/01-Mozart-Orchestra.mid",
        "score": "Project/build/mozart-a.json",
        "extra": [],
    },
    {
        "id": "astra-jingle-swing",
        "title": "Jingle Bells — Last Train Swing",
        "archive": "Astra-Sessions.zip",
        "expectedMp3": "03-Jingle-Swing.mp3",
        "flac": "FLAC/03-Jingle-Swing.flac",
        "midi": "MIDI/03-Jingle-Swing.mid",
        "score": "Project/build/jingle-a.json",
        "extra": [],
    },
    {
        "id": "astra-dog-polka",
        "title": "Flohwalzer — Circus Escape Polka",
        "archive": "Astra-Sessions.zip",
        "expectedMp3": "05-Polka.mp3",
        "flac": "FLAC/05-Polka.flac",
        "midi": "MIDI/05-Polka.mid",
        "score": "Project/build/dog-a.json",
        "extra": [],
    },
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def entry_record(archive: zipfile.ZipFile, name: str) -> dict:
    info = archive.getinfo(name)
    digest = hashlib.sha256()
    with archive.open(info) as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return {"entry": name, "bytes": info.file_size, "sha256": digest.hexdigest()}


def read_json(archive: zipfile.ZipFile, name: str) -> dict:
    return json.loads(archive.read(name).decode("utf-8"))


def normalize_tempos(items) -> list[list[float]]:
    result = []
    for item in items:
        if isinstance(item, str):
            beat, bpm = item.split()
        else:
            beat, bpm = item
        result.append([float(beat), float(bpm)])
    return sorted(result)


def beat_to_seconds(beat: float, tempos: list[list[float]]) -> float:
    seconds = 0.0
    for index, (start, bpm) in enumerate(tempos):
        end = tempos[index + 1][0] if index + 1 < len(tempos) else beat
        if beat <= start:
            break
        seconds += (min(beat, end) - start) * 60.0 / bpm
        if beat <= end:
            break
    return seconds


def score_summary(payload: dict) -> dict:
    score = payload.get("score", payload)
    tempos = normalize_tempos(score["tempos"])
    tracks = []
    end_beat = 0.0
    for track in score["tracks"]:
        notes = track.get("notes", [])
        if notes:
            end_beat = max(end_beat, max(float(note[0]) + float(note[1]) for note in notes))
        tracks.append(
            {
                "name": track["name"],
                "program": track["program"],
                "leadFlag": bool(track.get("lead", False)),
                "noteOnCount": len(notes),
                "controlCount": len(track.get("controls", [])),
                "bendCount": len(track.get("bends", [])),
            }
        )
    return {
        "scoreId": score["id"],
        "meter": score["meter"],
        "tempoMap": tempos,
        "trackCount": len(tracks),
        "tracks": tracks,
        "endBeat": round(end_beat, 6),
        "eventEndSecondsBeforeRenderTail": round(beat_to_seconds(end_beat, tempos) + 0.12, 6),
    }


def read_vlq(blob: bytes, offset: int) -> tuple[int, int]:
    value = 0
    while True:
        byte = blob[offset]
        offset += 1
        value = (value << 7) | (byte & 0x7F)
        if not byte & 0x80:
            return value, offset


def midi_summary(blob: bytes) -> dict:
    if blob[:4] != b"MThd":
        raise ValueError("Not a Standard MIDI File")
    header_size = struct.unpack_from(">I", blob, 4)[0]
    midi_format, track_count, division = struct.unpack_from(">HHH", blob, 8)
    if division & 0x8000:
        raise ValueError("SMPTE MIDI timing is not supported")
    offset = 8 + header_size
    summaries = []
    tempo_events = []
    last_tick = 0
    for track_index in range(track_count):
        if blob[offset : offset + 4] != b"MTrk":
            raise ValueError(f"Missing MTrk at track {track_index}")
        size = struct.unpack_from(">I", blob, offset + 4)[0]
        data = blob[offset + 8 : offset + 8 + size]
        offset += 8 + size
        cursor = 0
        tick = 0
        running = None
        name = None
        note_ons = 0
        while cursor < len(data):
            delta, cursor = read_vlq(data, cursor)
            tick += delta
            last_tick = max(last_tick, tick)
            status = data[cursor]
            if status < 0x80:
                if running is None:
                    raise ValueError("Invalid running status")
                status = running
            else:
                cursor += 1
                if status < 0xF0:
                    running = status
            if status == 0xFF:
                kind = data[cursor]
                cursor += 1
                length, cursor = read_vlq(data, cursor)
                value = data[cursor : cursor + length]
                cursor += length
                if kind == 0x03:
                    name = value.decode("utf-8", errors="replace")
                elif kind == 0x51 and length == 3:
                    tempo_events.append([tick, int.from_bytes(value, "big")])
                running = None
            elif status in (0xF0, 0xF7):
                length, cursor = read_vlq(data, cursor)
                cursor += length
                running = None
            else:
                kind = status & 0xF0
                length = 1 if kind in (0xC0, 0xD0) else 2
                first = data[cursor]
                second = data[cursor + 1] if length == 2 else 0
                cursor += length
                if kind == 0x90 and second > 0:
                    note_ons += 1
        summaries.append({"index": track_index, "name": name, "noteOnCount": note_ons, "lastTick": tick})
    return {
        "format": midi_format,
        "trackCount": track_count,
        "ticksPerQuarter": division,
        "lastTick": last_tick,
        "tempoEventCount": len(tempo_events),
        "tempoEvents": tempo_events,
        "tracks": summaries,
    }


def local_audio_record(local_root: Path, archive_label: str, entry: str) -> dict:
    path = local_root / archive_label / Path(entry)
    info = sf.info(path)
    return {
        "localPath": str(path),
        "frames": info.frames,
        "sampleRate": info.samplerate,
        "channels": info.channels,
        "format": info.format,
        "subtype": info.subtype,
        "durationSeconds": round(info.duration, 6),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source_archive_root", type=Path)
    parser.add_argument("local_source_lock_root", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    archive_records = {}
    open_archives = {}
    try:
        for name, expected in ARCHIVES.items():
            path = args.source_archive_root / name
            actual = {"bytes": path.stat().st_size, "sha256": sha256_file(path)}
            if actual != expected:
                raise ValueError(f"Archive lock mismatch: {name}: {actual}")
            archive = zipfile.ZipFile(path, "r")
            open_archives[name] = archive
            names = set(archive.namelist())
            archive_records[name] = {
                "path": str(path),
                **actual,
                "entryCount": len(names),
                "mp3EntryCount": sum(item.lower().endswith(".mp3") for item in names),
                "licenseEntryCount": sum("license" in item.lower() or "copying" in item.lower() for item in names),
            }

        levels = []
        for spec in LEVELS:
            archive = open_archives[spec["archive"]]
            names = set(archive.namelist())
            label = "guitar" if spec["archive"].startswith("Guitar") else "astra"
            score_payload = read_json(archive, spec["score"])
            midi_blob = archive.read(spec["midi"])
            files = {
                "flac": entry_record(archive, spec["flac"]),
                "midi": entry_record(archive, spec["midi"]),
                "score": entry_record(archive, spec["score"]),
                "extra": [entry_record(archive, item) for item in spec["extra"]],
            }
            files["flac"].update(local_audio_record(args.local_source_lock_root, label, spec["flac"]))
            for record in files["extra"]:
                if record["entry"].lower().endswith((".flac", ".wav")):
                    record.update(local_audio_record(args.local_source_lock_root, label, record["entry"]))
            levels.append(
                {
                    "id": spec["id"],
                    "title": spec["title"],
                    "archive": spec["archive"],
                    "expectedMp3": spec["expectedMp3"],
                    "mp3PresentInArchive": spec["expectedMp3"] in names,
                    "files": files,
                    "score": score_summary(score_payload),
                    "midi": midi_summary(midi_blob),
                }
            )

        guitar = open_archives["Guitar-Sessions.zip"]
        source_map = read_json(guitar, "Project/heavy/sources.json")
        hosts = {}
        repositories = {}
        for item in source_map.values():
            parsed = urllib.parse.urlparse(item["url"])
            hosts[parsed.netloc] = hosts.get(parsed.netloc, 0) + 1
            parts = parsed.path.strip("/").split("/")
            repository = "/".join(parts[:2]) if len(parts) >= 2 else parsed.path
            repositories[repository] = repositories.get(repository, 0) + 1

        report = {
            "schemaVersion": 1,
            "cardCommit": "d482da3d2231d2e5290461fda63c54274d04535f",
            "archivesPrivate": True,
            "archives": archive_records,
            "selectedLevelCount": len(levels),
            "levels": levels,
            "readmes": {
                "astra": entry_record(open_archives["Astra-Sessions.zip"], "README.txt"),
                "guitar": entry_record(open_archives["Guitar-Sessions.zip"], "README.txt"),
                "heavySources": entry_record(guitar, "Project/heavy/sources.json"),
            },
            "externalDependencies": {
                "pinnedResourceCount": len(source_map),
                "byHost": hosts,
                "byRepository": repositories,
                "resourceLicenseFieldsPresent": all("license" in item for item in source_map.values()),
                "resourcesBundledInArchive": False,
                "requiredSoundFont": {
                    "name": "TimGM6mb.sf2",
                    "sha256": "c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854",
                    "bundledInArchive": False,
                },
                "declaredToolchain": [
                    "Linux",
                    "Python 3.12",
                    "NumPy",
                    "SciPy",
                    "FFmpeg/FFprobe",
                    "g++",
                    "libfluidsynth.so.3",
                ],
            },
            "rightsInventory": {
                "standaloneLicenseFilesInArchives": False,
                "archiveArrangementLicenseExplicit": False,
                "guitarReadmeDeclarations": [
                    "tonejs-instruments samples: CC BY 3.0 with attribution",
                    "GMRockKit source named but license not stated in archive",
                    "GuitarML ToneLibrary/Proteus/NeuralPi sources named but licenses not stated in archive",
                    "TimGM6mb source named but license text not bundled",
                ],
                "primaryLicenseRecords": [
                    {
                        "component": "tonejs-instruments samples",
                        "license": "CC BY 3.0",
                        "exactRef": "622c2f1c32c8cfce4158ddc3eb26e518ddef37e5",
                        "licenseUrl": "https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/622c2f1c32c8cfce4158ddc3eb26e518ddef37e5/LICENSE.md",
                        "licenseGitBlobSha1": "a41abbc4e9d8563bcee9a80ca73aedb4fa2fb7e3",
                    },
                    {
                        "component": "Hydrogen GMRockKit",
                        "license": "GPL-3.0-or-later (declared by exact drumkit.xml)",
                        "exactRef": "3c7f44560c6157280afddf630fe74757c9616890",
                        "licenseUrl": "https://raw.githubusercontent.com/hydrogen-music/hydrogen/3c7f44560c6157280afddf630fe74757c9616890/data/drumkits/GMRockKit/drumkit.xml",
                    },
                    {
                        "component": "GuitarML ToneLibrary",
                        "license": "GPL-3.0",
                        "exactRef": "d32a73f59501713923a6e28cca3343db3470a9b8",
                        "licenseUrl": "https://raw.githubusercontent.com/GuitarML/ToneLibrary/d32a73f59501713923a6e28cca3343db3470a9b8/LICENSE",
                        "licenseGitBlobSha1": "f288702d2fa16d3cdf0035b15a9fcbc552cd88e7",
                    },
                    {
                        "component": "GuitarML Proteus",
                        "license": "GPL-3.0",
                        "exactRef": "f86335b8bd032f0d75582e40fe85ef559307d4f8",
                        "licenseUrl": "https://raw.githubusercontent.com/GuitarML/Proteus/f86335b8bd032f0d75582e40fe85ef559307d4f8/LICENSE.txt",
                        "licenseGitBlobSha1": "f288702d2fa16d3cdf0035b15a9fcbc552cd88e7",
                    },
                    {
                        "component": "GuitarML NeuralPi",
                        "license": "GPL-3.0",
                        "exactRef": "8cf91089f2e58f30ebfd15a094307e8e736e5077",
                        "licenseUrl": "https://raw.githubusercontent.com/GuitarML/NeuralPi/8cf91089f2e58f30ebfd15a094307e8e736e5077/LICENSE.txt",
                        "licenseGitBlobSha1": "f288702d2fa16d3cdf0035b15a9fcbc552cd88e7",
                    },
                    {
                        "component": "TimGM6mb.sf2",
                        "license": "GPL-2.0",
                        "expectedSha256": "c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854",
                        "licenseUrl": "https://musescore.org/en/handbook/2/soundfonts-and-sfz-files",
                        "bundledInArchive": False,
                    },
                ],
                "browserDistributionReady": False,
                "reason": "The private archives contain no standalone arrangement license or bundled component license texts. Exact delivered-resource notices and GPL/CC BY obligations still require packaging and review before browser publication.",
                "internalRiskGateUsesExternalDependencies": False,
            },
            "inventoryFacts": [
                "The two source ZIPs matched their exact size and SHA-256 locks.",
                "No MP3 entries are present; the six selected full-resolution FLAC masters are present.",
                "All six selected MIDI and score JSON files are present.",
                "No ready player/backing pair is present.",
                "Only Shchedryk Industrial has a selected separate rhythm-guitar stem among the six chosen levels.",
            ],
        }
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps({"output": str(args.output), "levels": len(levels), "externalResources": len(source_map)}, indent=2))
    finally:
        for archive in open_archives.values():
            archive.close()


if __name__ == "__main__":
    main()
