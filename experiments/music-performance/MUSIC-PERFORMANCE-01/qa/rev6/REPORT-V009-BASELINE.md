# Rev6 QA start — exact v009 negative control

Verdict: **NOT_REV6 (expected baseline result; no rev6 candidate tested).**

Canonical inputs were read with exact `git show`:

- rev6 card `c6f9bc0f006efb2260196a164cd6c7cb75fee6c2`, blob
  `0b2c74d5e1245ebe3d1dcb03cad4d53421693b94`;
- Product review brief `2ee3dccc61075a0c1639ccd25ced227d60094974`,
  blob `5d2016283720f20639bc106070a2948065e8bcf0`.

The analyzed control is exact v009 Product
`2cfdf335889b07c7814dffc3e98f1f91025d9929`, runtime subtree
`51db4716924e9acd316dc2eea348d7037d729a85`, prior independent public QA
`def47451620dccc988abc29507e73682860df703`. The staged
`build-identity.json` hashes to
`79e13c7d1deabc818f475da1fd7ecc02b696c9bb2b1fc0bf844ed8fcd971ce5a`
and names the same Product/runtime identity.

## Observable baseline

The six public Astra manifests contain 516 prepared phrase windows and 2,541
player-role events. The exact v009 adapter exposes one clip action per phrase,
uses the phrase-window start as `expectedBeat`, and retains inner attacks as
metadata. With the current grouping limits, every tested target density
0.75/1.0/1.5/2.0/2.5 remains capped at the same per-song phrase count. The
layout's requested double share can warn, but it does not create a pair.

| v009 work | window actions | source events | raw simultaneous source moments* | actual pairs | >1 ms attack/window mismatch | ≥100 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Shchedryk | 67 | 233 | 85 | 0 | 1 | 1 |
| Jingle Western | 85 | 337 | 19 | 0 | 8 | 8 |
| Mozart Power | 128 | 719 | 0 | 0 | 128 | 1 |
| Mozart Orchestra | 128 | 791 | 0 | 0 | 96 | 1 |
| Jingle Swing | 64 | 135 | 0 | 0 | 57 | **24** |
| Dog Waltz / Polka | 44 | 326 | 31 | 0 | 2 | **2** |

`*` Raw same-time source events are only candidates for musical classification;
they are not automatically valid two-hand pairs. Conversely, zero in this
column reflects the current phrase/event representation and does not prove that
the authored arrangement has no separable musical pair.

The largest observed window-start/first-source-attack offsets are about 587.5 ms
in Jingle Swing and **810.81 ms** in Polka. The 100 ms bucket reproduces the
brief's 24/64 Jingle Swing finding; it is an audit count, not a PASS tolerance.
The future contract checks data alignment at 1 ms rounding tolerance and keeps
device/DAC latency as a separate measurement.

The three v002 control charts remain present with 24/53/23 current actions and
76/128/51 source notes. They are regression controls only; v009 provides no
rev6 linked/independent scale matrix for them either.

## Verifier result

The negative-control run produced:

- 9 songs discovered;
- linked configs: **0/90**;
- independent-axis configs: **0/270**;
- expected issue classes: missing controls/matrices, six phrase-window ceilings,
  zero built pairs, and first-attack/window misalignment;
- verdict: **NOT_REV6**.

The verifier self-test also accepted a complete in-memory 90/270 contract and
rejected a 50 ms source-attack mutation with `ATTACK_ALIGNMENT`. This tests the
checker itself without pretending a Product candidate exists.

Evidence:

- `evidence/v009-baseline/export.json` — normalized exact-byte observations;
- `evidence/v009-baseline/verification.json` — bounded negative-control result.

## Future exact candidate inputs

1. Exact Product commit/runtime subtree and a stable calibration identity.
2. Candidate export matching `CONTRACT.md`: actual actions/source attacks for
   all 90 linked and 270 independent configurations, facts and deterministic
   identities—not coefficients alone.
3. Structured state traces for link/unlink/relink, draft/apply/cancel,
   tempo-continue versus rebuild+restart, invalid proposal, persistence and
   exact manual-value preservation.
4. One reusable input recording executed in normal and manual-step clocks with
   matching logical hashes, plus two-held-contact/pause/reset queue evidence.
5. Headed trusted-input trace and captured Web Audio PCM for first attack,
   grouping, real pair sides, miss/backing, tails, authored tempo and zero
   post-input preparation.
6. Proportionate v009 regression at both portrait viewports and exact public
   package/resource identities. Public HTTPS is tested only after a release
   exists.

Physical phone, wired headphones, DAC/acoustic latency, human two-thumb
10/10/10 feasibility and Max's musical assessment remain **OPEN**. Desktop
touch emulation, calculations and browser graph PCM do not close them.
