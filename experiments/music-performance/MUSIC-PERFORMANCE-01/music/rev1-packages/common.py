#!/usr/bin/env python3
"""Shared deterministic music/audio helpers for MUSIC-PERFORMANCE-01 rev1."""

from __future__ import annotations

import hashlib
import json
import math
import re
import struct
from pathlib import Path

import numpy as np
import soundfile as sf


SAMPLE_RATE = 44_100
NOTE_OFFSETS = {
    "C": 0,
    "C#": 1,
    "D": 2,
    "D#": 3,
    "E": 4,
    "F": 5,
    "F#": 6,
    "G": 7,
    "G#": 8,
    "A": 9,
    "A#": 10,
    "B": 11,
}


def note_to_midi(note: str) -> int:
    match = re.fullmatch(r"([A-G]#?)(-?\d+)", note)
    if not match:
        raise ValueError(f"Unsupported note name: {note}")
    pitch, octave = match.groups()
    return (int(octave) + 1) * 12 + NOTE_OFFSETS[pitch]


def midi_to_note(midi: int) -> str:
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    return f"{names[midi % 12]}{midi // 12 - 1}"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def dbfs(peak: float) -> float:
    return -120.0 if peak <= 0 else 20.0 * math.log10(peak)


def decode_audio(path: Path, target_peak: float | None = None) -> tuple[np.ndarray, int]:
    audio, sample_rate = sf.read(path, dtype="float32", always_2d=True)
    audio = np.nan_to_num(audio)
    audio -= np.mean(audio, axis=0, keepdims=True)
    threshold = max(float(np.max(np.abs(audio))) * 0.0015, 1e-5)
    active = np.flatnonzero(np.max(np.abs(audio), axis=1) > threshold)
    if active.size:
        pre_roll = int(0.008 * sample_rate)
        audio = audio[max(0, int(active[0]) - pre_roll):]
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    elif audio.shape[1] > 2:
        audio = audio[:, :2]
    peak = float(np.max(np.abs(audio)))
    if target_peak is not None and peak > 0:
        audio = audio * (target_peak / peak)
    return audio.astype(np.float32), sample_rate


def resample_linear(audio: np.ndarray, source_rate: int, ratio: float = 1.0) -> np.ndarray:
    length = max(1, int(round(len(audio) * SAMPLE_RATE / source_rate / ratio)))
    positions = np.arange(length, dtype=np.float64) * source_rate * ratio / SAMPLE_RATE
    positions = np.minimum(positions, len(audio) - 1)
    base = np.arange(len(audio), dtype=np.float64)
    channels = [np.interp(positions, base, audio[:, channel]) for channel in range(audio.shape[1])]
    return np.stack(channels, axis=1).astype(np.float32)


def pan_stereo(audio: np.ndarray, pan: float) -> np.ndarray:
    pan = max(-1.0, min(1.0, pan))
    left = math.cos((pan + 1.0) * math.pi / 4.0)
    right = math.sin((pan + 1.0) * math.pi / 4.0)
    mono = np.mean(audio, axis=1)
    return np.column_stack((mono * left, mono * right)).astype(np.float32)


def nearest_zone(target_midi: int, zones: dict[int, Path]) -> tuple[int, Path]:
    root = min(zones, key=lambda candidate: (abs(candidate - target_midi), candidate))
    return root, zones[root]


def add_sample(
    mix: np.ndarray,
    source: tuple[np.ndarray, int],
    root_midi: int,
    target_midi: int,
    attack_seconds: float,
    gate_seconds: float,
    gain: float,
    pan: float,
    release_seconds: float,
) -> None:
    ratio = 2.0 ** ((target_midi - root_midi) / 12.0)
    audio = resample_linear(source[0], source[1], ratio)
    usable_seconds = min(len(audio) / SAMPLE_RATE, max(0.03, gate_seconds + release_seconds))
    usable_frames = max(1, int(round(usable_seconds * SAMPLE_RATE)))
    audio = audio[:usable_frames]
    fade_frames = min(len(audio), max(1, int(round(release_seconds * SAMPLE_RATE))))
    audio[-fade_frames:] *= np.linspace(1.0, 0.0, fade_frames, dtype=np.float32)[:, None]
    audio = pan_stereo(audio, pan) * gain
    start = max(0, int(round(attack_seconds * SAMPLE_RATE)))
    end = min(len(mix), start + len(audio))
    if end > start:
        mix[start:end] += audio[: end - start]


def static_headroom_gain(audio: np.ndarray, target_peak: float = 0.76) -> tuple[np.ndarray, dict]:
    """Apply a documented static gain only; never limit, compress, or waveshape."""
    raw_peak = float(np.max(np.abs(audio)))
    if raw_peak <= 0:
        raise ValueError("Render is silent")
    master_gain = min(1.0, target_peak / raw_peak)
    output = (audio * master_gain).astype(np.float32)
    final_peak = float(np.max(np.abs(output)))
    return output, {
        "preMasterPeak": round(raw_peak, 8),
        "preMasterPeakDbfs": round(dbfs(raw_peak), 3),
        "staticMasterGain": round(master_gain, 8),
        "finalPeak": round(final_peak, 8),
        "finalPeakDbfs": round(dbfs(final_peak), 3),
        "rms": round(float(np.sqrt(np.mean(np.square(output)))), 8),
        "limiterOrWaveshaperUsed": False,
    }


def _read_vlq(data: bytes, index: int) -> tuple[int, int]:
    value = 0
    while True:
        byte = data[index]
        index += 1
        value = (value << 7) | (byte & 0x7F)
        if byte < 0x80:
            return value, index


def parse_midi(path: Path) -> dict:
    data = path.read_bytes()
    if data[:4] != b"MThd":
        raise ValueError(f"Not a Standard MIDI file: {path}")
    header_length = struct.unpack(">I", data[4:8])[0]
    midi_format, track_count, division = struct.unpack(">HHH", data[8:14])
    if division & 0x8000:
        raise ValueError("SMPTE MIDI division is not supported")
    position = 8 + header_length
    tracks: list[dict] = []
    for track_index in range(track_count):
        if data[position : position + 4] != b"MTrk":
            raise ValueError(f"Missing MTrk {track_index}")
        length = struct.unpack(">I", data[position + 4 : position + 8])[0]
        track_data = data[position + 8 : position + 8 + length]
        position += 8 + length
        index = 0
        tick = 0
        running_status: int | None = None
        active: dict[tuple[int, int], list[tuple[int, int]]] = {}
        notes: list[dict] = []
        name = f"track-{track_index}"
        tempos: list[dict] = []
        time_signatures: list[dict] = []
        while index < len(track_data):
            delta, index = _read_vlq(track_data, index)
            tick += delta
            status = track_data[index]
            if status < 0x80:
                if running_status is None:
                    raise ValueError("MIDI running status without prior status")
                status = running_status
            else:
                index += 1
                if status < 0xF0:
                    running_status = status
            if status == 0xFF:
                meta_type = track_data[index]
                index += 1
                meta_length, index = _read_vlq(track_data, index)
                payload = track_data[index : index + meta_length]
                index += meta_length
                if meta_type == 0x03:
                    name = payload.decode("utf-8", "replace")
                elif meta_type == 0x51:
                    tempos.append({"tick": tick, "microsecondsPerQuarter": int.from_bytes(payload, "big")})
                elif meta_type == 0x58:
                    time_signatures.append(
                        {"tick": tick, "numerator": payload[0], "denominator": 2 ** payload[1]}
                    )
                continue
            if status in (0xF0, 0xF7):
                sysex_length, index = _read_vlq(track_data, index)
                index += sysex_length
                continue
            message_type = status & 0xF0
            channel = status & 0x0F
            if message_type in (0xC0, 0xD0):
                values = (track_data[index],)
                index += 1
            else:
                values = (track_data[index], track_data[index + 1])
                index += 2
            if message_type == 0x90 and values[1] > 0:
                active.setdefault((channel, values[0]), []).append((tick, values[1]))
            elif message_type == 0x80 or (message_type == 0x90 and values[1] == 0):
                key = (channel, values[0])
                if active.get(key):
                    start, velocity = active[key].pop(0)
                    notes.append(
                        {
                            "startTick": start,
                            "endTick": tick,
                            "midi": values[0],
                            "velocity": velocity,
                            "channel": channel,
                        }
                    )
        tracks.append(
            {
                "index": track_index,
                "name": name,
                "notes": sorted(notes, key=lambda item: (item["startTick"], item["midi"])),
                "tempos": tempos,
                "timeSignatures": time_signatures,
            }
        )
    return {"format": midi_format, "division": division, "tracks": tracks}
