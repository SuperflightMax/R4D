# Independent Technical QA — exact candidate a7768b9a

Дата: 2 декабря 2026. Роль: `technical-qa-r4d-music-performance-01`.

## Идентичность и итог

- source HEAD и `origin/codex/r4d-music-performance-01` до QA-записей:
  `a7768b9a41db65aae89744bbea4eaf7dd3dc1d5c`;
- карточка: `MUSIC-PERFORMANCE-01` rev1, blob
  `bf950f9b54421b34e2ad3973174d1c0739e83574`;
- runtime tree: 39 файлов, SHA-256
  `6cec5964a50b3f7381559a3067845c66ad2ce166e2a6d8ca3fd6e8bdffc9914d`;
- manifest SHA-256:
  `76b62c34377c2bd0d91e5bf4506b20fd54107c76b28ba2bfa89e22f79549308e`;
- accompaniment SHA-256:
  `fa48eef159c6c2f4140a4203394c4ac3f71d7f01ecc34b2a9e4ee35960ae87cf`.

**Bounded verdict: PARTIAL. Полного Technical PASS нет.** Проверенная локальная
desktop Web Audio часть работоспособна и даёт настоящий ненулевой browser-render,
а не только `play` log. Но это не физический DAC/проводные наушники и не телефон
Макса. Review URL отсутствует. Кроме того, exact candidate содержит одну композицию
вместо трёх и не содержит обещанной матрицы темпа/визуальной скорости/тембра/
release/пространственной обработки. Поэтому против полного объёма rev1 кандидат
**NOT READY / FAIL по комплектности**, без оценки музыкального вкуса.

## Наблюдения по поручению

### 1. Pointerdown → voice → фактический browser-render — PARTIAL

Внешний in-memory QA probe зеркалировал уже существующие Web Audio узлы в отдельные
`MediaStreamDestination` для full mix, solo и accompaniment; runtime-файлы не
менялись. Trusted mouse `pointerdown` для `solo-001` получен при
`AudioContext.currentTime=0.920090703`; его `AudioBufferSourceNode.start()` получил
то же `when=0.920090703`. Ненулевой блок solo graph наблюдён analyser-ом при
`0.952018141`, то есть через 31.93 ms в шкале AudioContext. Это наблюдение включает
render quantum/analyser window и 2 ms polling и **не является** измерением задержки
до физического выхода.

Ненулевой solo render независимо записан MediaRecorder-ом. Например,
`hold5-solo.wav` имеет peak `0.762726`, RMS `0.3934` и два отдельных сигнальных
интервала; `interactive3-solo.wav` — peak `1.0`, RMS `0.3255`. Поэтому одного
лога запуска здесь не использовали как доказательство звука. Общего аппаратного
sample-clock с пальцем и физическим выходом нет; абсолютная latency pending.

### 2. Пропуск и пустой tap — PASS в desktop browser-render

Hands-off прогон дошёл до итога `0/76`, `missed=76`. Записанный full mix и
отдельный accompaniment после декодирования побитно одинаковы:
30.54 s, peak `0.305695`, RMS `0.068162`, SHA-256 обоих WAV
`3ed82095cdfc8960e7e7f569df42bc99de118578c7cb4ae19f8e1ccd9af382aa`.
Solo capture пуст; скрытого автосоло не наблюдалось.

Trusted empty tap имел `noteId=null`; между ним и следующей настоящей нотой не
появился ни один solo route/source. Сопровождение продолжило тот же источник и
не изменило позицию/темп. Пропущенная нота позже не доигрывалась и очередь не
создавалась; следующий выбранный event запускал собственный sample.

### 3. Short, hold, release, два pointerId и pointercancel — PASS в доказанной части

- поздний short `solo-011`: ожидаемое время `322.421385`, trusted pointerdown и
  source start `322.470023` (+48.6 ms); запущен его short buffer, ранняя/поздняя
  ошибка не квантовалась к сетке;
- ранний short `solo-001`: expected `3.000119`, pointer/source start `0.920091`;
  нота действительно стартовала примерно на 2.08 s раньше ожидаемого момента;
- hold `solo-007`: press `36.551111`, release `36.681723`; direct gain ramp
  закончился при `37.101723`, source stop назначен `37.121723`;
- hold `solo-010`: press `37.761451`, pointer перемещён за исходную область,
  release `39.082086`; direct ramp до `39.502086`, stop `39.522086`;
- два trusted pointer (`pointerId=2/3`) независимо запустили `solo-015/016` в
  `322.661587`; отпускание pointer 3 не создало release/stop для pointer 2;
- trusted `pointercancel` для `solo-017` при `323.851610` назначил release и stop
  `323.971610`;
- unit scenario подтверждает, что удержанный голос переживает уход/дедлайн
  падающей плашки и что один pointer не обрывает второй.

Обработка wet/reverb в exact candidate отсутствует: direct release отделён и
наблюдаем, но отдельный wet tail проверить невозможно. Это не считается PASS
обработки.

### 4. Hands-off и accompaniment identity — PASS в browser-render

Помимо совпадения WAV выше, проверены manifest/resource SHA-256 и независимый
accompaniment route. `containsSolo:false` учтён лишь как декларация; основное
аудиодоказательство — равенство hands-off full mix и isolated accompaniment при
отсутствующем solo capture.

### 5. Нет наказания за ошибку — PASS в browser-render

При hands-off и empty tap не появился отдельный error-source и не остановился
accompaniment. Miss честно отражён в summary. Агрессивного штрафного visual/audio
события в автоматизированном desktop прогоне не обнаружено. Это техническое
наблюдение, не оценка приятности звука Максом.

### 6. Детерминизм, first gesture, сеть/decode, lifecycle — PARTIAL

- два layout snapshot по 76 events побитно одинаковы; layout unit tests также
  проходят;
- fresh load создал running AudioContext только после trusted первой кнопки;
  затем загрузил/хешировал/декодировал accompaniment и 18 solo samples;
- при note-on новых HTTP requests и `decodeAudioData` не наблюдалось; это также
  покрыто unit test `note-on uses prepared buffers without fetch/decode`;
- stop назначает ramp/stop accompaniment и активным voices; restart создаёт один
  новый accompaniment source и не дублирует голоса; в пределах страницы повторно
  используются подготовленные buffers;
- реальный `document.hidden` в headed desktop окружении воспроизвести не удалось,
  поэтому background/foreground на телефоне **pending**, не PASS;
- смена произведения непроверяема: каталог содержит только `mountain-king-v1`.

Дополнительный риск: в overlap-прогоне decoded `interactive3-solo.wav` содержит
53 full-scale samples, mix — 50. Это возможный краткий clipping/ограничение
MediaRecorder path; без физического выхода и слуховой проверки не повышено до
самостоятельного дефекта. Hold и lifecycle записи full-scale samples не имеют.

### 7. Физический телефон и слышимость — PENDING

На QA-машине есть playback devices, но DirectShow не показал ни capture, ни
loopback input. Физический телефон Макса, проводные наушники, безопасный splitter/
аттенюатор и отдельный line-in недоступны. Никто не заявляет, что этот прогон был
реально прослушан через такой тракт. MediaRecorder доказывает сигнал внутри
browser Web Audio graph, но не аналоговый выход устройства.

### 8. Review URL — PENDING GATE, не дефект

Кандидат не опубликован. Review URL, exact public build identity, hashes публичных
ресурсов, cache-busted мобильная загрузка и независимость от localhost не
проверялись по прямому ограничению поручения.

## Выполненные команды

```powershell
git branch --show-current
git rev-parse HEAD
git rev-parse origin/codex/r4d-music-performance-01
git rev-parse "fffd7c5df454383386ed4e174f062e8624dbecf3:orders/music-performance/MUSIC-PERFORMANCE-01.md"
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/hash_tree.py `
  --root experiments/music-performance/MUSIC-PERFORMANCE-01/runtime `
  --candidate-commit a7768b9a41db65aae89744bbea4eaf7dd3dc1d5c `
  --package-id runtime-a7768b9a `
  --out experiments/music-performance/MUSIC-PERFORMANCE-01/qa/evidence/a7768b9a41db65aae89744bbea4eaf7dd3dc1d5c/00-identity/package-manifest.json
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/verify_tree.py `
  --root experiments/music-performance/MUSIC-PERFORMANCE-01/runtime `
  --manifest experiments/music-performance/MUSIC-PERFORMANCE-01/qa/evidence/a7768b9a41db65aae89744bbea4eaf7dd3dc1d5c/00-identity/package-manifest.json `
  --out experiments/music-performance/MUSIC-PERFORMANCE-01/qa/evidence/a7768b9a41db65aae89744bbea4eaf7dd3dc1d5c/00-identity/package-verify-final.json
npm test  # cwd: experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm run check  # тот же cwd
python -m http.server 4173  # тот же cwd
npx --yes --package @playwright/cli playwright-cli -s=musicqa open http://127.0.0.1:4173/ --headed
npx --yes --package @playwright/cli playwright-cli -s=musicqa run-code <trusted-input-and-probe-step>
D:\python310\lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe `
  -i <capture.webm> -ar 48000 -ac 1 <capture.wav>
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/analyze_wav.py <capture-args>
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/selftest.py
D:\python310\lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe `
  -hide_banner -list_devices true -f dshow -i dummy
```

Playwright применял trusted mouse/touch inputs в отдельном headed Chromium;
browser probe был только внешней диагностикой QA. Исходные `runtime/`, `music/`
и `design/` остались неизменны. Inline `run-code` шаги различались по сценарию;
их пассивная диагностическая часть сохранена в `qa/tools/browser-probe-init.js`,
а raw trace/WAV — локально в каталоге этого отчёта и намеренно не коммитится.

## Следующий точный шаг

1. Builder передаёт новый exact candidate полного rev1 scope: три произведения,
   обещанные варианты и (если предусмотрен) отдельный wet path, плюс passive trace
   из `DIAGNOSTIC-CONTRACT.md` с `note_id/resource_sha`, pointer/performance/audio
   clocks, voice start/release, active voice ids и accompaniment position.
2. На физическом телефоне Макса выполнить внешний PCM-захват проводного выхода;
   для абсолютной latency нужен общий аппаратный marker/sample-clock. Без него
   вывод ограничить относительным таймингом и реальной слышимостью.
3. После публикации отдельно проверить exact Review build/resources и мобильную
   загрузку без доступа к локальной машине.

Музыкальный кайф и вкус остаются за Максом; этот отчёт их не подменяет.
