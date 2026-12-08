# Evidence manifest

All images are direct Playwright viewport screenshots from candidate `089fbda617b62453b50b8a1ba4561bafc30b6800` through the real runtime entry point.

| File | Viewport | SHA-256 |
|---|---:|---|
| `evidence/320-active.png` | 320×700 | `c62fcb83568f256ef5c7f4b9980f7eefd3010e7e9f6c37b39164098f738e8efd` |
| `evidence/320-layout-conflict.png` | 320×700 | `508a54f90aea86372b2b837d8ff039cb477751098bdb17fc3c1a68ca52d34b02` |
| `evidence/320-layout-pending-valid.png` | 320×700 | `ed162363a0acba70b65bc5faa52e08286e7baa5b0e8f37e0a7835f2f1aff4bab` |
| `evidence/320-manual-step-two-contacts.png` | 320×700 | `c21642f88eb6745c9bcaa1a0d3970d1897de2fbe8bc948f2d5c072e84581f143` |
| `evidence/320-pause-applied.png` | 320×700 | `d74897d971562be0dbc3c7aaec20c6da94f388b3a85d55b3ab968b430bcd99fd` |
| `evidence/390-active.png` | 390×844 | `be1ba0b2f0db7bacc9feabb6fe5b872e02135430c0d9fc68f3be3c0a5d0a3db2` |
| `evidence/390-layout-conflict.png` | 390×844 | `654893b0abea565988c20307e6e64289336a505450dc1e5163bd2368fc47120a` |
| `evidence/390-manual-step-two-contacts.png` | 390×844 | `9bd67030cec4cd447f1164c655574749b8680640299f07ce12f40f9c9aa69b90` |
| `evidence/390-pause-applied.png` | 390×844 | `9858eb269043026394fe75c4b0ab5cb67bba73984e375fd80ee1955938f95344` |
| `evidence/390-snapshot-invalid.png` | 390×844 | `f35417da2f11ee5acf0de37ecf2ad469a3a35f0f94f751c921f0973cb4e6f913` |

## Browser observations

- 390 active: viewport/body 390×844; launcher `54×58`, `x=322.016`, `y=29.984`; no lower fixed buttons.
- 390 intentional pause: shell `372×826`, no shell overflow; pause label stayed `16.920 s`; game input trace stayed at zero during overlay interaction.
- 320 active: viewport/body 320×700; launcher `48×48`, `x=264`, `y=25`.
- 320 applied pause: shell `306×686`, `overflow-x:hidden`, Continue `120.094×42`; no lower fixed buttons.
- 320 layout conflict: `.control-scroll` `clientWidth=291`, `scrollWidth=459`.
- 320 layout pending-valid: `.control-scroll` `clientWidth=291`, `scrollWidth=418`.
- 320 manual step: held rows retain lane 2 `qa:2` and lane 4 `qa:3` after `+1 кадр`; mini-field remains four plain buttons; `.control-scroll` `291/291`.
- Clean 320 session console: `0 errors, 0 warnings`.

Multi-touch in the clean 320 session was produced with Chromium CDP `Input.dispatchTouchEvent` using two simultaneous touch points. This verifies browser input/UI state only; it is not a physical-phone gesture test.

