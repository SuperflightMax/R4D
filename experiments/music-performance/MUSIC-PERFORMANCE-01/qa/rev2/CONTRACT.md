# Rev2 QA evidence contract

Schema: `music-performance.rev2.qa-evidence.v1`.

The future bundle is JSON and contains `candidate_commit`, the exact three
package IDs, deterministic layouts, factual runs, BPM measurements, generated
art provenance and public v002 evidence. All file paths are workspace-relative;
the checker rejects paths outside `--workspace-root`.

## Top-level shape

```json
{
  "schema": "music-performance.rev2.qa-evidence.v1",
  "candidate_commit": "<40 hex>",
  "packages": ["<exact three IDs>"],
  "tolerances": {
    "schedule_ms": 12,
    "analyser_onset_ms": 150,
    "short_duration_ms": 30,
    "release_tail_max_ms": 700,
    "bpm_timing_ms": 20,
    "pitch_cents": 20
  },
  "layouts": [],
  "runs": [],
  "bpm_measurements": [],
  "art": { "assets": [] },
  "public": {}
}
```

Candidate-specific tolerances must state their measurement uncertainty and may
not be widened merely to obtain PASS.

## Layout snapshots and v001 comparison

Each song has one `difficulty:"easy"` row with at least two independently built
identical `snapshots`. Each action has `action_id`, `beat`, `lane` 0–3, `hand`
(`left` for 0–1, `right` for 2–3) and `kind` (`short` or `hold`). A group at one
beat has at most two actions and at most one per hand.

The same row includes candidate `bpm`, `duration_beats` and an exact declared
v001 `v001_reference_bpm`. `compare_easy_pattern.py` reports action rate,
onset intervals, hand repetitions/transfers, simultaneous groups and densest
one-second windows. The 2x/3x labels are reference proximity only.

## Run events

Every event has `event` and same-clock `audio_s`. Product diagnostics may emit
the semantic records; factual signal onsets/ends and fetch/decode observation
must come from an independent read-only browser probe or capture analyzer.

Required event names:

| Event | Required data / meaning |
| --- | --- |
| `resource_ready` | all resources needed by that attempt are fetched, hashed and decoded; precedes input |
| `pointerdown` | trusted input, `gesture_id`, selected `action_id`, `expected_audio_s`; `accepted` |
| `pointerup`, `pointercancel` | same gesture/action and actual release clock |
| `keyboard_down`, `keyboard_up` | key 1–4, `input_event_id`, `repeat`, `accepted` |
| `action_trigger` | accepted keyboard input ID and exactly one selected action |
| `motif_note_scheduled` | gesture/action, `note_index`, `offset_beats`, `scheduled_audio_s`, musical `duration_s`, MIDI |
| `motif_note_cancelled` | gesture/action/note cancelled by reset/stop/song change |
| `solo_signal_onset`, `solo_signal_end` | `source:"external-analyser"`, linked gesture/action/note; onset has positive peak |
| `accompaniment_signal_onset` | external capture/analyser with positive peak |
| `voice_release_request` | only explicit hold release/cancel/keyup path |
| `reset` | same audio clock as scheduled motif notes |
| `fetch_start`, `decode_start` | independent browser instrumentation |

Required scenarios for every song:

- `motif_early` and `motif_late`: the same action starts on the actual tap; all
  motif offsets equal `tap_audio_s + offset_beats * 60 / BPM`. This rejects
  quantization and catch-up. Each scheduled note needs a captured signal onset.
- `hands_off`: accompaniment signal is nonzero and solo signal is absent.
- `short_release_early` / `short_release_late`: same short action, materially
  different release times, same scheduled and captured musical duration, no
  pointerup/keyup voice release.
- `hold_release`: explicit hold release/cancel causes release request and direct
  signal end within the stated profile.
- `motif_reset`: at least one future motif note exists at reset; every future
  note is cancelled and none sounds afterward.
- `keyboard`: all keys 1–4 have an accepted non-repeat event and an ignored
  repeated keydown. Hold keyup is covered by a hold run.

Every observed solo onset must link to an accepted gesture. This is stronger
than accepting a `containsSolo:false` declaration as the only no-auto-solo
evidence.

## BPM/pitch measurements

`bpm_measurements` contains at least three points per song. Each row has:

- `bpm`, `midi`, `interval_beats`, captured `observed_interval_s`;
- `detected_hz`, `expected_hz` from decoded browser audio;
- `capture_path` and exact `capture_sha256`.

The checker validates beat timing and cents error at each point and pitch spread
for the same song/MIDI across BPM. Product schedule logs alone are insufficient.

## Generated art

`art.assets` covers at least `background`, `lanes-frame`, `short-tile`,
`hold-tile` and `action-state`. Each entry contains runtime PNG/WebP path/hash
and `generation` with:

- `provider` containing `imagegen`;
- `source_type:"generated-image"`;
- nonempty provider artifact ID;
- prompt/generation record path and SHA-256.

This proves resource/provenance linkage, not artistic quality. Python/CSS/SVG
rendering metadata cannot satisfy the image-generation field.

## Public v002

The bundle supplies immutable `version:"v002"`, exact v002 URL, entry HTTP 200,
downloaded build identity path/hash and the report from the existing
`qa/tools/verify_public_resources.py`. Identity candidate/URL must match, all
declared resources must be downloaded, and the report status must be `MATCH`.

## Diagnostic minimum requested from Builder

The product needs only passive, deterministic diagnostics behind an explicit QA
flag. They must not schedule sound, change layout or intercept input. The
independent probe remains responsible for signal, network and decode evidence.
If product diagnostics cannot expose action/motif IDs, note offsets and reset
cancellation on the AudioContext clock, strict correlation is blocked and QA
must return missing evidence rather than infer it from UI logs.
