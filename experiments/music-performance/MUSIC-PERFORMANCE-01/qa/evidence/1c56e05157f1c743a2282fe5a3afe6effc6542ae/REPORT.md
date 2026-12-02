# Independent Technical QA — exact runtime 1c56e051

Дата: 3 декабря 2026, Europe/Kyiv. Роль:
`technical-qa-r4d-music-performance-01`.

## Идентичность и verdict

- runtime candidate: `1c56e05157f1c743a2282fe5a3afe6effc6542ae`;
- проверенный workspace HEAD: UI-review commit
  `293e863bcb7326cf71d9e3111e8eced0778880a9`;
- diff runtime между этими SHA: пустой; UI commit добавляет только
  `design/mobile-v1/IMPLEMENTATION-REVIEW-1c56e051.md`;
- ветка: `codex/r4d-music-performance-01`, source tree перед QA был чист;
- карточка rev1 blob: `bf950f9b54421b34e2ad3973174d1c0739e83574`;
- runtime: 170 файлов, tree SHA-256
  `53ad5dd8937c844d780b69ec04888e39fd31dbafd3eb4721c67e7c6ceda08803`;
- raw browser evidence: 94 файла, tree SHA-256
  `5ce0bb4497bf8072cb9c4c580047b390c6f4c71d7715f31b6feffbc11d289d1d`.

**Verdict exact runtime: LOCAL DESKTOP BROWSER PASS. Общий release gate:
PARTIAL, полного Technical PASS нет.** В проверенном browser Web Audio path
дефектов rev1 не найдено. Но физический телефон Макса, проводные наушники,
независимый DAC/line capture и реальный mobile system background/foreground не
были доступны. Review URL ещё не опубликован и по поручению не проверялся.
Browser render не выдаётся за физическую слышимость или DAC latency.

## Покрытая матрица

Каждое произведение реально запускалось в обоих tempo. Пара из двух прогонов на
произведение одновременно покрывает оба timbre, оба release, spatial on/off и
оба visual-speed режима:

| Произведение | Прогон A | Прогон B |
|---|---|---|
| Mountain King | 104 BPM, recorder, natural, spatial off, readable; gestures | 120 BPM, harmonica, articulated, spatial on, compact; full hands-off |
| Rondo alla turca | 120 BPM, harmonica, articulated, spatial on, compact; early/late notes | 132 BPM, recorder, natural, spatial off, readable; full hands-off |
| Wellerman | 100 BPM, recorder, articulated, spatial on, readable; hold/cancel/overlap | 112 BPM, harmonica, natural, spatial off, compact; full hands-off + completed interactive summary |

Это pairwise-покрытие всех заявленных вариантов, не заявка на полный cross-product
из 48 комбинаций. Headed Chromium 158 работал с viewport 390×844.

## Фактические проверки

### Три пакета, ресурсы и запрет fallback — PASS

Каталог содержит ровно три произведения и шесть accompaniment stems. Независимо
пересчитаны SHA-256 трёх manifest и всех 144 ссылок: 6 accompaniment, 96 attack/
hold samples, 42 release samples; mismatches = 0. Все шесть stems декларируют
`containsSolo:false`.

Runtime scan не нашёл WAV/FLAC/MIDI/source/QA-reference файлов, Python-генераторов,
`createOscillator` или oscillator fallback. Probe за все прогоны зафиксировал
`oscillator_created=0`. Единственное упоминание `qa-reference-only` — запрет в
интеграционном скрипте, не runtime material.

### Trusted pointerdown → note-on → реальный browser signal — PASS в локальной шкале

Внешний read-only probe зеркалировал уже существующие master/accompaniment/
solo-dry/wet buses в отдельные `MediaStreamDestination`; product graph и runtime
не менялись. Получено 14 trusted note pointerdown pairs:

- 13 source starts имеют ровно тот же `AudioContext.currentTime`/`when`;
- один start попал на следующий render quantum: +5.805 ms;
- между pointerdown и каждым source start: 0 fetch/decode;
- отдельный solo analyser и MediaRecorder дали ненулевой фактический сигнал;
  наблюдаемые pointer→internal-signal интервалы 8.707–130.612 ms. Диапазон
  включает атаку разных samples, analyser window и 2 ms polling.

Это доказывает browser graph render, но не физический DAC latency. Для последней
нужен общий аппаратный sample-clock.

### Early/late, short, hold, release, leave, cancel, multitouch — PASS

- Rondo short `solo-002` стартовал примерно на 1.563 s раньше своего expected
  transport moment; `solo-012` — примерно на 245 ms позже. Оба запустили именно
  выбранные samples сразу, без snap к сетке.
- Wellerman hold `solo-001` продолжился после движения pointer из исходной
  плашки к `(8, 804)` и завершился только на `pointerup`; `solo-002` удерживался
  дольше отдельно.
- `pointercancel` создал `voice_release_request` и соответствующий ramp/stop.
- Natural recorder дал 0.42 s ramp, articulated recorder 0.12 s, articulated
  harmonica 0.18 s. Natural harmonica был выбран и загружен в полном 112 BPM
  прогоне; его release assets прошли SHA/decode.
- Два trusted pointer (`mouse+touch`) владели отдельными voices; более поздний
  release одного не создавал release второго.
- Отдельный two-touch overlap (`pointerId 8/9`) запустил `solo-006/007` с
  разницей 8.7 ms и двумя независимыми voice IDs.

### Miss, empty tap, hands-off и отсутствие наказания — PASS

Trusted empty tap получил `result=empty`, не создал source/voice и не изменил
accompaniment transport. Пропуски не доигрывались позже и не создавали очередь.
Отдельного error-source, штрафной остановки, изменения accompaniment или
агрессивного penalty event нет.

Три полных hands-off прогона дали:

- Mountain King: `0/76`, missed 76;
- Rondo alla turca: `0/128`, missed 128;
- Wellerman: `0/51`, missed 51.

Во всех decoded solo-dry и wet WAV peak/RMS равны нулю. После компенсации
стабильного 120-sample MediaRecorder/Opus offset full mix коррелирует с isolated
accompaniment на `0.99938–0.99952`, gain scale `0.8191–0.8196`, что соответствует
master gain 0.82. Это фактическое доказательство отсутствия автоматически
добавленного solo voice. Семантическое утверждение, что arrangement stem нигде
музыкально не удваивает мелодию, всё ещё требует реального слушателя/reference;
одна декларация `containsSolo:false` за такое доказательство не выдана.

### Spatial, visual speed и accompaniment transport — PASS

Spatial-on дал отдельный ненулевой wet WAV (peak до `0.03088`); spatial-off wet
WAV во всех соответствующих прогонах равен нулю. Dry атаки при этом остаются
отдельно наблюдаемыми.

Один и тот же Wellerman 100 BPM accompaniment захвачен при `readable` и
`compact`. После выравнивания по audio onset корреляция = `0.9994967`; изменился
только lead/onset примерно на 0.908 s, что соответствует разнице visual lead
1.5 beats при 100 BPM. Ресурс и музыкальный темп не изменились.

Для каждого из трёх manifest layout построен дважды и побитно повторился; во всех
использованы lanes 0–3. Между `readable` и `compact` note IDs, beats и lane
совпадают, а spawnBeat сдвигается ровно на 1.5 beats. Unit constraints на третий
одновременный палец и занятые thumbs также проходят.

### Summary, stop/restart и background — PARTIAL

Hands-off summaries правильно отражают 0 played/all missed и выбранные settings.
Завершённый интерактивный Wellerman summary зафиксировал 1/51, 50 missed,
attack error 1505 ms и hold как `close` с absolute duration error 94 ms; настройки
совпали с session meta.

Многократные manual stop/restart/song changes назначали accompaniment/voice
ramp+stop, давали новый transport origin и оставляли `active_voice_ids=[]`.
Зависших или двойных voices не наблюдалось.

Обычный desktop tab switch не перевёл страницу в `document.hidden`; доступный
`Page.setWebLifecycleState(frozen)` также оставил `visibilityState=visible`, а
`Emulation.setPageVisibilityOverride` в этом Chromium отсутствует. Поэтому
реальный system background/foreground на мобильном **PENDING**, а не PASS.

### Headroom и clipping — PASS для испытанной нагрузки

44 browser-capture tracks декодированы в PCM 48 kHz/mono. Максимумы:

- accompaniment: 0.3097 FS;
- mix: 0.2932 FS;
- solo-dry: 0.2398 FS;
- wet: 0.03088 FS.

Во всех 44 WAV: samples ≥0.99 FS = 0, full-scale samples = 0. Двухголосный
spatial-on overlap дал mix peak 0.2519, solo-dry 0.2295, wet 0.03088. Клиппинг в
проверенной максимально допустимой двухпальцевой нагрузке не найден. Это не
заменяет физическую проверку аналогового выхода конкретного телефона.

## Команды и свидетельства

Основные выполненные команды:

```powershell
git diff --name-status 1c56e05157f1c743a2282fe5a3afe6effc6542ae 293e863bcb7326cf71d9e3111e8eced0778880a9 -- experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm test
npm run check
python qa/tools/hash_tree.py --root <runtime> --candidate-commit 1c56e051... --package-id runtime-1c56e051 --out <evidence>/package-manifest.json
python qa/tools/verify_tree.py --root <runtime> --manifest <evidence>/package-manifest.json --out <evidence>/package-verify-final.json
python -m http.server 4173
npx --yes --package @playwright/cli playwright-cli -s=musicqa-final open about:blank --headed
npx --yes --package @playwright/cli playwright-cli -s=musicqa-final run-code <scenario>
D:\python310\lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe -i <capture.webm> -ar 48000 -ac 1 <capture.wav>
```

`npm test`: 17/17; `npm run check`: PASS. Runtime tree после браузерных прогонов
снова `MATCH`. Raw WebM/WAV/trace остаются локально по evidence policy; их полный
SHA-256 manifest коммитится рядом с отчётом. Ключевой accumulated probe SHA-256:
`3073f1f052996bf2809dd0de2b18704da68ae257ec41ed12a402386e4d8b8df0`.

## Физические и release blockers

QA-машина показывает только playback devices; DirectShow не нашёл capture или
loopback input. Физического телефона Макса, проводных наушников, splitter/
аттенюатора, независимого line-in и отдельного слушателя не было. Следовательно,
не проверены:

1. физическая слышимость и баланс на телефоне/проводных наушниках;
2. абсолютная палец→DAC latency;
3. реальный mobile system background/foreground;
4. человеческая проверка отсутствия скрытой мелодии внутри accompaniment stems;
5. Review URL/exact public package/resource hashes и отсутствие localhost
   зависимости — публикации ещё нет;
6. музыкальный кайф и вкус, которые оценивает только Макс.

До release gate нужен один физический mobile/wired-audio прогон с внешним PCM
capture и слушателем, затем отдельная exact Review проверка после публикации.
Runtime исправлять по этому локальному QA не требуется.
