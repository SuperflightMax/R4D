# LIVE-DISCO-01 v007 — private editable project

Internal Max/team demonstration under canonical rev2. Do not publish the video,
audio, new plates or this ZIP to public Review, a public folder or Git.
CTO handles the existing restricted Drive route; this project adds no sharing.

## Open and export
Node 24.15.0; npm 11; @napi-rs/canvas pinned to 1.2.1 in package-lock.json.
Run `npm ci` then `npm run preview` (localhost 127.0.0.1:4191 only).
Open that localhost address for editable canvas playback and time scrubbing.
Export: `node render.mjs --ffmpeg ABSOLUTE_PATH_TO_FFMPEG --out ../exports/live-disco-v007.mp4`.
If --ffmpeg is omitted, Python + imageio-ffmpeg supplies the existing FFmpeg.
The prepared audio/disco-loop.wav is already included; no Python needed if an
FFmpeg binary is provided. Rendering stills: `node render.mjs --still 0.31 --out ../output/still.png`.

config.json in this package uses relative assets/audio paths for portability.
The public code checkout config names the explicit external K media directory.
All media required for opening/export are included here; no network asset fetch.
No node_modules/intermediate frames/MP4/export is needed inside the ZIP.

## Local changes
config.characters.green.cycles slows only green (same original pivot/silhouette).
config.speakers.peakScale (1.7), jump (38), inwardTravel (52) controls full cabinets.
config.lighting controls floor contrast/spill, EQ and lamp brightness.
config.titleBrightness is retained; title/crown phase/illumination is in stage.js.
scene.js owns unchanged v006 character cutouts and motion transforms.
lighting.js owns source-derived floor material/reflections and full perspective EQ.
stage.js owns cabinets/cones, actual vinyl surface rotation, objects, all lamps,
spotlights/disco ball, holes/waves and perimeter. No full-frame strobe.
assets/eq-clean-plate.png is used only under panels/cabinet holes; original source
and character clean plate stay unchanged. New plate prompts are saved in assets/.

The 32 beat markers in beat-timeline.json drive the 16.7 s loop. Official tempo
115 BPM; rounding the 501-frame phrase changes timing by 0.026%. Visual accents
use 32 beats per duration. Source music offset/loop/level/fades are recorded.
Music credit and license: CREDITS.md. Regenerate the WAV only if needed with
Python 3.10 + numpy + imageio-ffmpeg: `python prepare-audio.py --audio-dir audio`.

Layer order: cleared background -> floor/reflections -> background beams -> wall
EQ -> moving cabinets -> five dancers -> DJ desk -> rotating record surfaces ->
local object lights/foreground beams -> front EQ. Geometry remains stationary
except characters/cabinets/record surfaces. PixiJS transfer is future work;
Canvas masks/blends/transforms can be translated, floor masks may be pre-baked.

Frozen base v006 source 929d3ab732f6ef93f52dc96a9156c907f8a191cb,
MP4 f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5.
No v006 master or public file changed. BASELINE-V006.json records original hashes.

External private project: K:\Agents\R4D\Live-Disco-01\versions\v007\project\
