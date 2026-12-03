# Independent public Technical QA — v001 / exact candidate 1c56e051

Дата: 3 декабря 2026, Europe/Kyiv. Роль:
`technical-qa-r4d-music-performance-01`.

## Identity и verdict

- URL: <https://superflight.space/review/r4d/music-performance-01/v001/>;
- runtime candidate: `1c56e05157f1c743a2282fe5a3afe6effc6542ae`;
- release receipt / проверенный `HEAD` и `origin` до QA:
  `ff2c3679c7b1cdf7fa777e0cdba524b86b2caeca`;
- branch: `codex/r4d-music-performance-01`; исходный worktree был чист;
- runtime tree SHA-256:
  `53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803`;
- public payload tree SHA-256:
  `7919abe68897b93c4fd561f54315663132c0a5d61b8f82d5095dbfe82f5db662`;
- public `build-identity.json` SHA-256:
  `b5cd185f145c23edc8b0bcf1c8c1184e5ddfafdcbb4cc9a77ec8334eddd2f01e`.

**Verdict: PASS для exact public v001 в HTTPS и browser Web Audio scope.**
Substantive public defect не найден. Это не физический mobile/wired/DAC PASS и
не оценка музыкального вкуса. Полный release gate остаётся `PARTIAL` по ранее
зафиксированным физическим ограничениям.

## HTTPS identity, bytes и allowlist — PASS

Cache-busted независимые загрузки дали:

- `index.html`: 5,396 bytes, SHA-256
  `e69cf849fab1541fc3c10fbae243d7654368d398a5441ab9528a552c2918995b`;
- `build-identity.json`: 53,703 bytes, exact ожидаемый SHA-256 `b5cd185…`;
- identity объявляет exact candidate `1c56e051…`, package tree `53ad5dd…` и
  exact public URL;
- 161/161 объявленных resources независимо скачаны по HTTPS и совпали по
  length/SHA-256; redirect на другой host не возник;
- MIME: 144 `audio/mpeg`, 9 `application/javascript`, 6 `application/json`,
  1 `text/html`, 1 `text/css`;
- из 161 resource rows плюс самого identity независимо восстановлены ровно
  162 файла / 12,979,069 bytes и public tree `7919abe…`.

Пути identity не содержат QA, tests, development source packages, WAV/OGG,
Markdown, Python, sourcemaps или `qa-reference`. Публичный `src/*.js` —
allowlisted исполняемый browser runtime, а не музыкальные source materials.
Скан всех не-MP3 публичных байтов не нашёл `localhost`, private IPv4, `file://`
или drive paths. Восемь прямых probes (`qa`, `test/tests`, `README`,
`package.json`, `source`, WAV, OGG) вернули 404.

Серверный immutable-root `RELEASE_MANIFEST.json` намеренно не опубликован: три
внешних HTTPS path probe вернули 404. Поэтому receipt hash `884c753f…` не
пересчитан из server-private файла через HTTP; публичным проверяемым manifest
служит exact `build-identity.json`, а его rows независимо восстановили ожидаемый
payload tree. Утечки root manifest нет, дефектом это не считается.

## Desktop portrait browser audio — PASS

Headed Chromium 158 работал в isolated session с viewport 390×844. Финальный
cache-busted URL загрузился с 200. В сохранённом browser-сеансе 96/96 response
lines имеют 200; failed/non-200 = 0. Page errors, unhandled rejections, console
errors и warnings = 0.

Внешний read-only probe зеркалировал Web Audio master/accompaniment/solo-dry/wet
buses в отдельные `MediaStreamDestination`. Продукт и сервер не менялись. Таким
образом проверены фактические PCM/Opus samples browser audio graph, а не только
`play`/`start` logs.

| Пакет / действие | Trusted input | pointer→source | pointer→solo analyser | Фактический capture |
|---|---:|---:|---:|---|
| Mountain King, hold `solo-076` | mouse | 0.7 ms | 21.0 ms | solo-dry peak −17.38 dBFS |
| Rondo, short `solo-002` | emulated touch | 0.4 ms | 124.0 ms | solo-dry peak −20.75 dBFS |
| Wellerman, hold `solo-001` | mouse | 0.3 ms | 17.4 ms | solo-dry peak −17.09 dBFS |

Все три произведения реально загрузили manifest/accompaniment/samples и дали
ненулевой browser mix и solo-dry. Разница до analyser onset включает sample
attack и polling analyser; это browser-clock наблюдение, не hardware latency.

Mountain hold удерживался 659.4 ms, Wellerman hold — 921.1 ms. После pointerup
direct solo-dry сигнал закончился через 410.7 ms и 402.0 ms соответственно,
согласно natural release. Spatial был выключен, wet peak = 0: наблюдаемый спад
относится к прямому голосу, не к wet tail. Rondo short sample закончился до
позднего pointerup, что отдельно отличает short от hold.

Отдельный полный Mountain hands-off capture завершился `0/76`, дал ненулевой
mix peak −13.40 dBFS и полностью нулевой solo-dry (`peak/RMS = -inf`). Значит в
этом public browser run сопровождение шло, а runtime не создал автоматический
solo voice. Это не заменяет человеческое прослушивание содержания самого
accompaniment stem.

После каждого короткого Rondo/Wellerman прогона UI stop сообщил освобождение
старых voices и accompaniment. Этот public smoke не повторяет полную локальную
матрицу из QA commit `d36abd3e1013979a06ad9e23f3989a4e1a8ee364`.

## Android-like mobile emulation — PASS только как smoke

Отдельный Playwright context использовал portrait 390×844, DPR 2,
`isMobile=true`, `hasTouch=true` и Android-like UA. Trusted touch по
`solo-001` дал same-clock source start через 0.9 ms, analyser onset и
ненулевой solo-dry capture (peak −27.90 dBFS). Request failures, non-2xx и
console errors = 0.

Это эмуляция Chromium, не физический телефон. Она не доказывает реальную
слышимость, wired endpoint, DAC latency, mobile OS background/foreground или
поведение конкретного Safari/Chrome build на телефоне Макса.

## Evidence и команды

Raw browser WebM/WAV, downloaded public resources и waveform analysis остаются
локально по `qa/evidence` policy. Полный exact inventory и SHA-256 каждого
локального evidence-файла сохранены в
`qa/public-v001-1c56e051-evidence-manifest.json`. Коммитятся отчёт, summary и
ключевые компактные identity/resource/trace records; raw audio адресуется
SHA-256 в этом manifest.

Основные выполненные команды:

```powershell
curl.exe --fail --location <v001/?qa_cache_bust=...>
curl.exe --fail --location <v001/build-identity.json?qa_cache_bust=...>
python qa/tools/verify_public_resources.py --identity <identity> --base-url <v001/> --out-dir <resources> --report <report>
npx --yes --package @playwright/cli playwright-cli -s=musicqa-public open about:blank --headed
npx --yes --package @playwright/cli playwright-cli -s=musicqa-public run-code <trusted pointer/touch and capture scenarios>
npx --yes --package @playwright/cli playwright-cli -s=musicqa-public requests --static
ffmpeg -i <capture.webm> -ac 1 -ar 48000 <capture.wav>
python qa/tools/analyze_wav.py --wav <capture.wav> --out-dir <analysis>
python qa/tools/hash_tree.py --root <public evidence> --candidate-commit 1c56e051... --package-id public-v001-independent-evidence --out <qa/manifest>
```

## Что остаётся до полного release gate

1. Физический телефон Макса с проводными наушниками и независимый слушатель.
2. Фактическая слышимость/баланс и палец→DAC latency на общем аппаратном clock.
3. Реальный mobile system background/foreground.
4. Человеческое прослушивание accompaniment на скрытое мелодическое удвоение.
5. Музыкальный кайф и вкус — только Max.

Public v001 исправлять или откатывать по этому QA не требуется.
