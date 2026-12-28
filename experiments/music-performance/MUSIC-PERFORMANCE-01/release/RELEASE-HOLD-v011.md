# MUSIC-PERFORMANCE-01 — Review v011 hold

**SWITCH_ATTEMPT_ROLLED_BACK / NOT_PUBLISHED.** One guarded attempt on Max GO
`Sentinel_e687898ebe548191bee2fd742016ca37`, exact Product
`b6cea1a2f7220f5dbc893c4c7c5cce9b663c14df` and independent local PASS
`66473802d95efd4d8aea0f8f90b0a72055912081`. No repeat switch was attempted.

Under the shared Review lock, preflight found no existing v011, validated
nginx and the current v010 root/manifest, and projected changes to the two
Music catalogs only. The verified transfer reused the authorized byte-exact
v010 leaf with independent copies (no hardlinks to the old root); the delta
contained five runtime paths, 220,904 bytes, and no audio. The selected v011
leaf was fully verified: 2,221 files, 337,942,240 bytes. The QA export,
candidate manifest, build identity and private/dev/source paths were not
in the public leaf.

- Selective package on K: `Review/rev6-difficulty/release-v011-b6cea1a2`.
- Public payload manifest: `6f17db00c54aa5a98dcd531c6de0ab07eb68cb38c770403f4485cd79fd16fbd9`.
- Public payload tree: `13a24fc7b512366087cd89681132b64584abfce90cf0dc44d0bf4c18211f2dc1`.
- Delta tar: `94df673f923b02ec3765774f0078f5202d71a970bd36dcaf7c976a445e682a77`.
- Retained inactive root: `/srv/superflight-review/releases/music-performance-01-v011`.
- Server manifest: `73ac755c0a83aeb64966bace3773d5e93f19fbba475ab3632325f11133498f78`.
- Server tree: `ac99727ee0e507d5bc88fbcf86bd4872aa3cc5d46bfaac1a9e0b27d58a8fbebf`.
- Backup: `/opt/superflight-studio/backups/review-music-performance-01-v011`.
  `STATE.json` SHA-256 `f78bdff191da4e5ae03afcadec87fa3b96964e9324fc94e5ff94f5db63382ec0`.
  `PUBLISHED.json` absent; `ROLLED_BACK.json` present.

The switch installed the candidate snippet (SHA-256
`086fd3b2d1ffe62b2bd316a351d655c7349a99bfe5cbb32e8ff9b32645bbc3a0`).
On 2026-12-28 19:06:31 UTC, `nginx -t` and reload succeeded; the first
cache-busted origin GET for `v011/index.html?v011check=3651d80c02244526`
returned **404** (nginx access log). The failure guard restored v010 and
reloaded nginx at 19:06:31.433300 UTC. Both reloads and the GET occurred in
the same logged second. Old-worker handling immediately after reload is
plausible but not proven by the single request; the retained entry file
exists and its path is world-traversable. The public v011 URL returned
404 again from outside the origin after rollback.

Restored live snippet:
`4a10c10acaa7ace171b00f564b7eec3346f1283cac1fa7c3faa25e0ce125da51`;
active v010 server manifest:
`07343cfbde74cad518aa8375b8de5e048f2f66c474daae9f643e822aa0df0a80`.
Active global and R4D catalogs matched their preflight SHA-256
`05f82a57f6b0452a1d5beb53b3a57c7973bb6d130c0de0ce938308e2c0a8707b` and
`1bc38970a43c94ad50a221528c956570e1289a6485d2d4a8381087a0fda00ed2`.
Protected server hashes matched; v009 build identity stayed
`79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`.
No external successful v011 gate, public browser smoke, or physical phone
test was claimed.

Next controlled action, if authorized: keep the retained root immutable;
recheck its full manifest and the live current root/catalogs under the
shared lock. If the saved root is still the exact baseline, use a guarded
resume with a bounded post-reload route-readiness check before the full
origin checks. Preserve the previous root and stop on persistent HTTP,
byte, MIME or catalog drift. Never reapply a stale catalog projection if
the shared Review root has moved.
