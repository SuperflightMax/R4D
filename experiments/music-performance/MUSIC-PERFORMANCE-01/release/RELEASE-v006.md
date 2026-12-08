# MUSIC-PERFORMANCE-01 — Review v006

Статус: `PUBLISHED_REVIEW_PUBLIC_V006_PRELOAD_FAIL`.

v006 один раз опубликовала exact runtime `014b175ad6be90e13676d351ecb5b6085067d959` после положительных UI и candidate QA. Public payload был побайтно самосогласован, но selective allowlist пропустил два exact preload dependency, поэтому обычный Start не запускал performance. V006 сохранена immutable и не перезаписывается.

## Exact delivery

- Game: <https://superflight.space/review/r4d/music-performance-01/v006/>.
- Listener: <https://superflight.space/review/r4d/music-performance-01/v006/listen/>.
- Runtime subtree: `e8a8566b2cf9696a9568099e4f868ee7787d394b`.
- Candidate QA: `48508e1aa4ae85d9bd6fd89aec37e0d3050d8a3d`, `ANDROID_PRELOAD_CANDIDATE_PASS_WITH_LIMITATIONS`.
- Public QA: `bd26dcbabec6405365569adf483af4579f70f260`, `PUBLIC_V006_PRELOAD_FAIL`.
- Payload: 303 files / 35,418,426 bytes; tree `0a114b5d0c17ae73c4fc7c1c8d37f60c4ad0f10103e28c7f21b8edf9eb664e86`.
- Identity: `d7abac067c33e513c336f1d1be2765351741c6b46a8c2cad7e3dcac296061112`.
- Tar: `a4655d1056274623ee820887af35525ae93486e144e0628cf318fee597869a90`.
- Payload manifest: `e585c9766c468d8c833f03c9e60424530b61baf9920523c74eb8c765b3fe1410`.
- Immutable root: `/srv/superflight-review/releases/music-performance-01-v006`.
- Server manifest: `d737c8d2939255b6c3adb98d64e84ad3ad4d67767c5be79b14b3641606f03b8d`.
- Whole release tree: `f75bf2bffdccc3404f211bcecdd02d7d2537a18b7a1975734ada2a6db529f923`.
- Backup: `/opt/superflight-studio/backups/review-music-performance-01-v006`.

## Public failure

Exact identity, 303/303 resources, catalogs and historical versions прошли. В двух cold contexts:

- `assets/ui/rev2/sprites/success-consumed.png` → 404;
- `assets/ui/rev2/sprites/contact-two-finger.png` → 404.

Trusted Start оставался в setup с `The source image cannot be decoded`; transport/interaction matrix были заблокированы. Причина — incomplete public allowlist относительно нового 13-path runtime preload contract, а не runtime/audio defect.

Следующая версия обязана проверять contract completeness до server switch. Current music остаётся выбранной Max; A/B не интегрированы. Проверка — desktop Chromium, не physical Android/headphones/DAC.
