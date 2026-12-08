"""Recreate the private 32-beat loop from the authorized original (no downloads)."""
import argparse
import json
import subprocess
import wave
from pathlib import Path
import numpy as np
import imageio_ffmpeg

parser = argparse.ArgumentParser()
parser.add_argument('--audio-dir', required=True)
args = parser.parse_args()
root = Path(args.audio_dir).resolve()
source = root / 'Disco Medusae.mp3'
start = 32 * 60 / 115 + .065
phrase = 32 * 60 / 115
duration = 16.7
rate = 48000
raw = subprocess.run([
    imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-ss', str(start),
    '-i', str(source), '-t', str(phrase), '-f', 'f32le', '-ac', '2',
    '-ar', str(rate), 'pipe:1'
], capture_output=True, check=True).stdout
samples = np.frombuffer(raw, dtype='<f4').reshape(-1, 2)
count = round(duration * rate)
positions = np.linspace(0, len(samples) - 1, count)
loop = np.stack([np.interp(positions, np.arange(len(samples)), samples[:, i])
                 for i in range(2)], axis=1) * .72
fade = round(.006 * rate)
loop[:fade] *= np.linspace(0, 1, fade)[:, None]
loop[-fade:] *= np.linspace(1, 0, fade)[:, None]
with wave.open(str(root / 'disco-loop.wav'), 'wb') as output:
    output.setnchannels(2)
    output.setsampwidth(2)
    output.setframerate(rate)
    output.writeframes(np.clip(loop * 32767, -32768, 32767).astype('<i2').tobytes())
timeline = {
    'title': 'Disco Medusae', 'author': 'Kevin MacLeod', 'isrc': 'USUAN1500041',
    'source': 'https://www.incompetech.com/music/royalty-free/index.html?isrc=USUAN1500041',
    'download': 'https://www.incompetech.com/music/royalty-free/mp3-royaltyfree/Disco%20Medusae.mp3',
    'license': 'CC BY 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by/4.0/',
    'officialBpm': 115, 'excerptStartSeconds': start,
    'sourcePhraseSeconds': phrase, 'outputSeconds': duration, 'gain': .72,
    'seamFadeSeconds': .006,
    'changes': '32-beat excerpt, tiny resampling to 501 frames/30fps, 6ms seam fades, level adjusted',
    'beatMarkers': [i * duration / 32 for i in range(33)],
    'tempoPlacement': 'Official BPM, time-domain onset placement aid (0.065s offset); source beat32. No FFT.'
}
(root / 'beat-timeline.json').write_text(json.dumps(timeline, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'samples': count, 'peak': float(np.abs(loop).max()),
                  'rms': float(np.sqrt(np.mean(loop * loop))), 'timeline': str(root / 'beat-timeline.json')}))
