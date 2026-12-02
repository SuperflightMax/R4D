# MUSIC-PERFORMANCE-01 — независимый Technical QA harness

Статус пакета: **HARNESS READY / EXACT CANDIDATE 1c56e051 CHECKED / LOCAL BROWSER PASS / RELEASE GATE PARTIAL**.

Актуальный однократный независимый отчёт по полному runtime candidate
`1c56e05157f1c743a2282fe5a3afe6effc6542ae` находится в
`evidence/1c56e05157f1c743a2282fe5a3afe6effc6542ae/REPORT.md`. Локальный desktop
browser-render прошёл; полного release PASS нет без физического телефона,
проводного тракта, реального mobile background/foreground и будущего Review URL.
Предыдущий bounded-отчёт по первому slice `a7768b9a…` сохранён отдельно в его
evidence-каталоге и не описывает финальный candidate.

Harness был подготовлен до появления кандидатов; результаты каждого exact SHA
записываются только в соответствующем evidence-каталоге. QA читает продукт и
музыкальные материалы, но не меняет `runtime/`, `music/` или `design/`. Автор
реализации не считается независимым QA.

Канон проверки — `orders/music-performance/MUSIC-PERFORMANCE-01.md`, редакция 1,
blob `bf950f9b54421b34e2ad3973174d1c0739e83574`, и прямое поручение CTO на этот
Stage 2.

## Состав

- `DIAGNOSTIC-CONTRACT.md` — минимальные пассивные точки наблюдения, которые
  Builder должен дать QA вместе с кандидатом.
- `RUN-MATRIX.md` — конкретные независимые прогоны, входы, ожидаемые наблюдения
  и сохраняемые свидетельства.
- `tools/capture_phone_audio.ps1` — захват физического выхода телефона через
  независимый аудиоинтерфейс в PCM WAV.
- `tools/analyze_wav.py` — независимая огибающая и интервалы сигнала из WAV.
- `tools/trace_check.py` — проверка формата trace и различающих инвариантов.
- `tools/correlate_trace.py` — корреляция pointer/Web Audio/dry path с
  наблюдениями в физическом WAV.
- `tools/compare_runs.py` — сравнение раскладки и итогов двух одинаковых
  прогонов.
- `tools/hash_tree.py` и `tools/verify_tree.py` — SHA-256-манифест exact package.
- `tools/verify_public_resources.py` — независимая загрузка и сверка байтов,
  перечисленных публичной build identity.
- `tools/selftest.py` — синтетическая самопроверка инструментов во временном
  каталоге; никогда не создаёт продуктовый verdict/evidence.
- `templates/` — пустые формы для clock map и наблюдений, не тестовые данные.
- `evidence/` — локальное место будущих сырых свидетельств; сейчас пусто.

Все Python-инструменты используют только стандартную библиотеку. Для захвата и
визуализации аудио нужен установленный `ffmpeg`/`ffprobe`; устанавливать его этим
пакетом не требуется.

Проверка самого harness без кандидата:

```powershell
python experiments/music-performance/MUSIC-PERFORMANCE-01/qa/tools/selftest.py
```

Она создаёт и удаляет только синтетические файлы в системном temp и возвращает
`HARNESS_SELFTEST_OK`; это не приёмка и не свидетельство работы продукта.

## Обязательные входы после появления кандидата

1. Полный 40-символьный commit кандидата и чистый source tree.
2. Точный корень собранного package и его `package_id`.
3. Локальный URL/команда запуска и точный Review URL той же сборки.
4. Три набора нотных событий: `song_id`, `note_id`, MIDI/частота, ожидаемые
   attack/release, tempo map и версия раскладки.
5. Состав сопровождения без скрытого солиста или отдельный проверяемый эталон.
6. Матрица обещанных тембров, release, обработки, музыкального темпа и
   визуальной скорости.
7. Trace по `DIAGNOSTIC-CONTRACT.md`; Builder-логи сами по себе не являются
   доказательством физического звука.
8. Целевой телефон/ОС/браузер, проводной выход и название входа независимого
   аудиоинтерфейса.
9. Для Review: build identity, server/package manifest и способ доказать, что
   URL обслуживает именно этот package, а не локальную или закэшированную копию.

## Физический захват звука

Основной способ:

1. Проводной выход телефона подключается через безопасный пассивный
   splitter/аттенюатор к проводным наушникам и к высокоомному line-in отдельного
   USB-аудиоинтерфейса QA-машины. Не подавать headphone-level сигнал в mic-in без
   подходящего ослабления.
2. Интерфейс пишет несжатый PCM, предпочтительно 48 kHz, 16/24 bit. Уровень
   выставляется до прогона без клиппинга и не меняется внутри сравнения.
3. Для точной общей временной шкалы предпочтителен интерфейс с дополнительным
   каналом: в него пишется фотодиод с диагностического sync-поля, которое меняет
   состояние в том же обработчике `pointerdown`. Тогда световой фронт и
   физический аудиосигнал находятся в одном WAV/sample clock. Trace связывает
   этот фронт с `performance.now()`, `AudioContext.currentTime` и `voice_id`.
4. Если фотодиода/общего аппаратного такта нет, допустима привязка к
   детерминированному звуковому anchor и `getOutputTimestamp()`. Она подтверждает
   относительное раннее/позднее исполнение и джиттер, но **не даёт права заявлять
   точную абсолютную задержку палец → физический выход**.

Список DirectShow-устройств:

```powershell
ffmpeg -hide_banner -list_devices true -f dshow -i dummy
```

Захват (команда работает в foreground; без `-DurationSeconds` завершить `q` в
консоли ffmpeg):

```powershell
$qa = "experiments/music-performance/MUSIC-PERFORMANCE-01/qa"
$ev = "$qa/evidence/<candidate-commit>/T-01-early"
pwsh -File "$qa/tools/capture_phone_audio.ps1" `
  -DeviceName "Line (QA USB Audio)" `
  -Output "$ev/phone-output.wav" `
  -Channels 2 -SampleRate 48000
```

После записи рядом сохраняются metadata JSON, SHA-256 и, если доступен,
`ffprobe` JSON. Это фактический внешний сигнал, а не Web Audio `play` log.

## Порядок запуска на exact candidate

Из корня репозитория:

```powershell
$qa = "experiments/music-performance/MUSIC-PERFORMANCE-01/qa"
$commit = "<40-char-candidate-commit>"
$source = "<absolute-source-repository>"
$package = "<absolute-package-root>"
$ev = "$qa/evidence/$commit"
New-Item -ItemType Directory -Force "$ev/00-identity" | Out-Null

git -C "$source" cat-file -e "$commit^{commit}"
git -C "$source" rev-parse HEAD | Tee-Object "$ev/00-identity/source-head.txt"
git -C "$source" status --porcelain=v1 | Tee-Object "$ev/00-identity/source-status.txt"
git -C "$source" show -s --format=fuller "$commit" | Tee-Object "$ev/00-identity/source-commit.txt"

python "$qa/tools/hash_tree.py" `
  --root "$package" --candidate-commit "$commit" --package-id "<package-id>" `
  --out "$ev/00-identity/package-manifest.json"

python "$qa/tools/verify_tree.py" `
  --root "$package" --manifest "$ev/00-identity/package-manifest.json" `
  --out "$ev/00-identity/package-verify.json"
```

Для каждого прогона из `RUN-MATRIX.md` сохраняются trace и внешний WAV:

```powershell
python "$qa/tools/trace_check.py" `
  --trace "$ev/T-01-early/trace.jsonl" `
  --scenario timing `
  --out "$ev/T-01-early/trace-check.json"

python "$qa/tools/analyze_wav.py" `
  --wav "$ev/T-01-early/phone-output.wav" `
  --channel 0 --window-ms 5 --noise-seconds 0.5 --threshold-db 12 `
  --out-dir "$ev/T-01-early/audio-analysis"
```

Для визуального просмотра физического WAV:

```powershell
ffmpeg -y -i "$ev/T-01-early/phone-output.wav" `
  -lavfi "showspectrumpic=s=2048x1024:legend=1" `
  "$ev/T-01-early/spectrogram.png"
ffmpeg -y -i "$ev/T-01-early/phone-output.wav" `
  -filter_complex "showwavespic=s=2048x512:split_channels=1" -frames:v 1 `
  "$ev/T-01-early/waveform.png"
```

После разметки наблюдаемых физических фронтов копируются и заполняются формы:

```powershell
Copy-Item "$qa/templates/observations.template.csv" "$ev/observations.csv"
Copy-Item "$qa/templates/clock-map.template.json" "$ev/clock-map.json"
python "$qa/tools/correlate_trace.py" `
  --trace "$ev/T-01-early/trace.jsonl" `
  --observations "$ev/observations.csv" `
  --clock-map "$ev/clock-map.json" `
  --out "$ev/T-01-early/correlation.json"
```

Детерминизм двух одинаковых прогонов:

```powershell
python "$qa/tools/compare_runs.py" `
  --left "$ev/D-01-a/trace.jsonl" --right "$ev/D-01-b/trace.jsonl" `
  --out "$ev/D-01-compare.json"
```

Инструменты возвращают ненулевой exit code при нарушении собственного формата
или проверяемого инварианта. Их успешный запуск означает только валидность
данного evidence, а не PASS продукта.

## Будущая проверка Review URL

После получения URL и указанного кандидатом пути к build identity:

```powershell
$review = "<https-review-url>"
$identityUrl = "<https-review-url>/<build-identity-path>"
$nonce = [guid]::NewGuid().ToString('N')
$reviewEvidence = "$ev/R-01-review"
New-Item -ItemType Directory -Force $reviewEvidence | Out-Null

curl.exe --fail --show-error --location `
  --dump-header "$reviewEvidence/entry.headers.txt" `
  --output "$reviewEvidence/entry.html" `
  "$review?qa_cache_bust=$nonce"
curl.exe --fail --show-error --location `
  --dump-header "$reviewEvidence/build-identity.headers.txt" `
  --output "$reviewEvidence/build-identity.json" `
  "$identityUrl?qa_cache_bust=$nonce"
Get-FileHash -Algorithm SHA256 "$reviewEvidence/entry.html", "$reviewEvidence/build-identity.json" |
  ConvertTo-Json | Set-Content -Encoding utf8NoBOM "$reviewEvidence/download-hashes.json"
$localMatches = Select-String -Path "$reviewEvidence/entry.html", "$reviewEvidence/build-identity.json" `
  -Pattern 'localhost|127\.0\.0\.1|file:|[A-Za-z]:\\' -AllMatches |
  Out-String
Set-Content -Encoding utf8NoBOM "$reviewEvidence/local-dependency-scan.txt" -Value $localMatches

python "$qa/tools/verify_public_resources.py" `
  --identity "$reviewEvidence/build-identity.json" `
  --base-url "$review" `
  --out-dir "$reviewEvidence/resources" `
  --report "$reviewEvidence/resource-verify.json"
```

Инструмент скачивает перечисленные в build identity ресурсы как сырые байты и
сверяет их SHA-256/length с manifest. QA не угадывает asset URLs из DOM. Пустой результат
`local-dependency-scan.txt` ожидаем, но не заменяет реальную загрузку.

Физический телефон открывает cache-busted URL по сети, которая не может достать
QA/Builder localhost; локальный dev server на это время выключен. Сохраняются
экранная запись, фактический user agent, response/network export доступным на
телефоне способом и короткий R-03 с внешним WAV. Desktop mobile emulation — лишь
дополнительная диагностика.

## Что сохраняется на каждый прогон

- `run-input.json`: candidate/package/song/settings, точная последовательность
  действий и устройство;
- `trace.jsonl` и `trace-check.json`;
- исходный `phone-output.wav`, его SHA-256 и metadata;
- огибающая, найденные интервалы, waveform/spectrogram;
- `observations.csv`, clock map и `correlation.json` с неопределённостью метода;
- скрин/видео состояния, если проверяется фон, restart, смена произведения или
  публичный URL;
- отдельная запись факта, ограничения или дефекта. Непроверенное так и
  называется непроверенным.

Сырые записи по умолчанию не коммитятся: они могут быть большими. Итоговый
отчёт позднее ссылается на exact candidate, manifest и локальное evidence.

## Граница вывода

До exact candidate не выполняется ни один продуктовый прогон и нет вердикта.
Даже после технического PASS остаются за Max: нравится ли звучание, удобна ли
игра и хочется ли повторить. Красота визуала и музыкальный кайф не выводятся из
trace, спектра или временных метрик.
