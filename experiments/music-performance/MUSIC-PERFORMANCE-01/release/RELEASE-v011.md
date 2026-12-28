# MUSIC-PERFORMANCE-01 — Review v011

`PUBLISHED_REVIEW_LEAD_POSTCHECK_PASS_INDEPENDENT_PUBLIC_QA_PENDING`.
[Open v011](https://superflight.space/review/r4d/music-performance-01/v011/).
Published 2026-12-28 19:12:01.337436 UTC by guarded resume of the same
immutable root. Max GO: `Sentinel_e687898ebe548191bee2fd742016ca37`;
exact rev7 card commit `bf1834c52986f499425860d57a680864f4ae09da`.

## Exact release

- Product `b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df`, Git tree
  `5594f3c5263010692ba4e786ed5c57966f456c25`, runtime subtree
  `d83ddeb7eebaace6bb0c24e8527a54224cccd680`.
- [Independent local PASS](../qa/rev7/REPORT-CANDIDATE-B6CEA1A2.md):
  `66473802d95efd4d8aea0f8f90b0a72055912081`.
- Public payload: 2,221 files / 337,942,240 bytes. Manifest SHA-256
  `6f17db00c54aa5a98dcd531c6de0ab07eb68cb38c770403f4485cd79fd16fbd9`;
  payload tree `13a24fc7b512366087cd89681132b64584abfce90cf0dc44d0bf4c18211f2dc1`.
- Root `/srv/superflight-review/releases/music-performance-01-v011`;
  server manifest `73ac755c0a83aeb64966bace3773d5e93f19fbba475ab3632325f11133498f78`;
  whole root tree `ac99727ee0e507d5bc88fbcf86bd4872aa3cc5d46bfaac1a9e0b27d58a8fbebf`.
- Resume transferred no payload bytes and did not recreate the root, replace
  music, or apply the runtime delta again. See the
  [first attempt and retained stage](RELEASE-HOLD-v011.md).

## Serialization and readiness

Read-only recheck and lock-held recheck matched the saved state, both complete
root inventories and modes, prior rollback evidence, protected configuration
and catalog projections. No existing v011 publication or new staging owner
was found. The guarded resume installed the previously validated candidate
snippet `086fd3b2d1ffe62b2bd316a351d655c7349a99bfe5cbb32e8ff9b32645bbc3a0`,
ran `nginx -t`, reloaded (not restarted) nginx and confirmed service active.
No extra route, cache, global MIME, auth, access, DNS or production changes
were made. The saved candidate only changes the general Review root pointer
and adds the v011-scoped WAV location. The exact v010 location is preserved.

Fresh loopback HTTPS connections after reload, 12 s maximum readiness window:
404 at 65 ms (65 ms request), then 200 at 462 ms (67 ms request) with exact
entry SHA-256 `cae6b3359c6ca218ec669bafae1fa95b509f3d7b14254cd0c7de1b1d7aeede78`.
Only transitional 404 was retried. This reproduces an immediate transient
404; it does not identify which nginx worker served either response.
The original full origin smoke then passed unchanged.

## Lead readback

External HTTPS: 11/11 checks after switch, including cache-busted direct game
entry and runtime JS, both catalogs and their current v011 link, exact
catalog hashes for 3 classic and 6 Astra entries, representative WAV / MP3
MIME and length (HEAD; audio byte hashes verified on the server), and expected
404 for the excluded build identity. Origin additionally verified matching
HTML/JS/JSON/PNG bytes, no-store, credits delivery, and
five excluded sidecar/private probes. No audio playback claim is made.

- [Review catalog](https://superflight.space/review/) SHA-256:
  `26cab41cb731edc6168f58911752a1ae3057d6afdd1b7670b9c113ca816c5056`.
- [R4D catalog](https://superflight.space/review/r4d/) SHA-256:
  `4169912a8195d9ece8e61dc1e073858101b7953e52f6fb43a5a616415d684aba`.
- v010 intact: whole old root tree
  `25f0dec10e68d6dbe90faf12874db63488c5959252d7f4703e07c700415bf8c5`;
  public entry `7dedcddf2b75fe3b28b23886c41475c0a7df2f40e928f42f10656b1cdbd3706f`.
- v009 intact: public build identity
  `79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.

Rollback material is at
`/opt/superflight-studio/backups/review-music-performance-01-v011`:
saved previous and candidate snippets, catalog copies, `STATE.json`,
`RESUME_STARTED.json`, `PUBLISHED.json`, and the original
`ROLLED_BACK.json` (SHA-256
`c04490804884b824995421df819532b40714e310ddcaaf0432afa1933b5ad8c0`).
Server `PUBLISHED.json` SHA-256:
`c07670cc79dfd938d4af44d93ebe9b59eacb0656ff0093b1c1c8c7007ece076d`.
No resume rollback was needed. Any future rollback must verify that live
v011 is still exact under the shared lock, restore the saved previous
root/snippet, validate, reload, and create a separate record. Do not overwrite
the first rollback record or remove any immutable root.

Independent public cold-start/touch comparison remains pending. Physical
phone, wired headphones, DAC/OS, acoustic listening and two-thumb
feasibility remain NOT_RUN. Taste stays with Max.
