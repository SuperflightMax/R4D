# MUSIC-PERFORMANCE-01 runtime

Мобильный runtime первой музыкальной базы. Rev2 first slice разделяет четыре вещи:

- музыкальный пакет с проверяемыми файлами и нотными событиями;
- игровой план, где одна плашка — одна нота либо короткий мотив;
- независимый transport на часах Web Audio;
- касания конкретных падающих плашек, которые единственные запускают сольные голоса.

Runtime не создаёт oscillator, технический тон или иной продуктовый fallback. `package-catalog.json` содержит только музыкальные пакеты, проверенные по handoff manifest и скопированные в `assets/audio/` командой интеграции.

Перед исполнением отдельно выбираются переданные музыкальным пакетом темп и тембр, а runtime независимо задаёт визуальную скорость плашек, один из двух естественных release-профилей и умеренный spatial wet-path. Mountain King rev2 использует настоящий event timeline с ручным `72–132 BPM` (default `96`, step `1`): меняются времена событий, а не playback rate готового mix. Rondo и Wellerman остаются честными v001-вариантами с фиксированными render-темпами. Если handoff содержит один тембр, runtime показывает только его и не синтезирует отсутствующий вариант.

Плашка `note` или `motif` начинает первую атаку на `pointerdown`; внутренние атаки мотива планируются от времени этого тапа. Отпускание освобождает контакт, но не обрывает обычный звук. Только явно authored `hold` получает `noteOff` от `pointerup` / `pointercancel`. Reset, background и смена произведения вызывают `stopAll`, включая ещё не наступившие атаки мотива. Клавиши `1/2/3/4` выбирают ближайшую видимую плашку своей дорожки, игнорируют repeat и не создают нижних мобильных кнопок.

Gain staging фиксирован: master `0.82`, accompaniment bus `0.82`, solo dry bus `1.0` вместе с явно переданным `recommendedSoloGain`; wet-path использует два умеренных early reflection по handoff. Это заранее объявленный headroom, а не динамическая нормализация или скрытая подмена вклада игрока.

## Локальная проверка

```powershell
cd experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm test
npm run check
npm run analyze
npm run integration-check
python -m http.server 4173
```

После запуска страница доступна по `http://127.0.0.1:4173/`.

## Контракт музыкального пакета

V001-машинная форма — `music-package.contract.json`, runtime-проверка — `src/core/music-package.js`. Authored Mountain King rev2 имеет `contractVersion: 3`; его allowlist, event-timeline data и sample map проверяет `src/core/rev2-package.js`, а абсолютный музыкальный план строит `src/core/event-timeline.js`.

Rev2 runtime manifest: `assets/audio/r4d-music-mountain-king-rev2-slice-01/manifest.json`, SHA-256 `18ad00fb63d559973e106db5ebaa1f584918ada53b20b09284f1ff4d47dc9c95`. Он ссылается на source handoff manifest SHA-256 `e5c169c5a9a4f47b0bc0183c891ad2cc33bcae555f44c7d54f627ccbb5c5e129` и содержит ровно 36 разрешённых MP3 + 3 JSON data-файла. Интеграционная проверка повторно сверяет весь исходный handoff, exact hashes и отсутствие QA-reference, renders, source, WAV/OGG.

Manifest каждого произведения размещается вместе с разрешёнными web-ready файлами внутри `assets/audio/<package-id>/`. Все `url` в manifest относительны к самому manifest. Каждый аудиофайл имеет нижнерегистровый SHA-256. Сопровождение обязано явно декларировать `containsSolo: false`; это проверяемое обязательство handoff, а не автоматический анализ содержимого записи.

Минимальная форма:

```json
{
  "contractVersion": 2,
  "id": "example-piece",
  "title": "Example Piece",
  "durationBeats": 48,
  "tempoOptions": [
    {
      "id": "original-96",
      "label": "Оригинальный · 96 BPM",
      "tempoBpm": 96,
      "accompaniment": {
        "url": "./accompaniment.mp3",
        "sha256": "<64 lowercase hex chars>",
        "containsSolo": false,
        "gain": 0.9
      }
    }
  ],
  "timbres": [
    {
      "id": "example-instrument",
      "label": "Example instrument",
      "instrumentId": "example-instrument",
      "samples": [
        {
          "id": "sample-c4",
          "kind": "short",
          "url": "./solo-c4.mp3",
          "sha256": "<64 lowercase hex chars>",
          "rootMidi": 60,
          "minMidi": 57,
          "maxMidi": 63,
          "releaseSeconds": 0.1
        }
      ],
      "releaseProfiles": [
        {
          "id": "natural",
          "label": "Мягкое",
          "gainRampSeconds": 0.42,
          "releaseSampleGain": 0,
          "samples": []
        }
      ]
    }
  ],
  "events": [
    { "id": "n-001", "beat": 4, "durationBeats": 0.5, "midi": 60, "kind": "short" },
    { "id": "n-002", "beat": 5, "durationBeats": 2, "midi": 62, "kind": "hold" }
  ]
}
```

`package-catalog.json` содержит только разрешённые интегрированные manifest:

```json
{
  "catalogVersion": 2,
  "packages": [
    {
      "id": "example-piece",
      "title": "Example Piece",
      "manifest": "./assets/audio/example-piece/manifest.json",
      "manifestSha256": "<64 lowercase hex chars>",
      "defaultTempoId": "original-96",
      "tempoOptions": [{ "id": "original-96", "label": "Оригинальный · 96 BPM", "tempoBpm": 96 }],
      "defaultTimbreId": "example-instrument",
      "timbreOptions": [{ "id": "example-instrument", "label": "Example instrument" }],
      "defaultReleaseId": "natural",
      "releaseOptions": [{ "id": "natural", "label": "Мягкое" }]
    }
  ]
}
```

Первое нажатие «Подготовить и начать» создаёт/возобновляет `AudioContext`, затем загружает, сверяет SHA-256 и декодирует выбранный пакет. После появления игровых плашек `pointerdown` выполняет только синхронный `noteOn`: сети и декодирования на этом пути нет.

## Контракт игровых событий rev2

Машинная форма — `performance-event.contract.json`, runtime-проверка — `src/core/performance-events.js`. Для Mountain King source handoff уже authored: ровно 24 действия (`21 motif + hold mk-action-08/16/24`), 76 нот, beats `0,2,…46`, lanes `1,3,2,4`; runtime лишь один раз переводит lanes в `0–3`, не группирует и не перестраивает их. Все note offsets, durations, velocities и articulations сохраняются. `motif` начинает первую атаку от фактического тапа без catch-up; обычный `pointerup` его не обрывает, а authored hold освобождается только release/cancel. Rondo/Wellerman пока используют детерминированную preliminary easy-раскладку. Baseline и точные метрики находятся в `REV2-GAMEPLAY-BASELINE.md`.

## UI rev2

Runtime использует UI handoff exact commit `dea5d05e363b13ef4100fd7cd021c72ae19454e8`: master SHA-256 `7921871007fe02642ed684719edb6f77aca64f5dabe94a5f88994a9c918ed4e7`, atlas SHA-256 `e13485d8f580046d1b01ecadec81780f421efff1e850b035aac78c3898ce3d90`. `assets/ui/rev2/ui-manifest.json` фиксирует alpha-trim threshold `16`, bottom origins и SHA каждого runtime sprite. CSS использует nearest-neighbor, veil `37%`, guide на `71%`, отдельные размеры для `390×844` и `320×700`; artwork не задаёт hit areas.

## Пассивная диагностика

По умолчанию trace полностью выключен. Для независимой QA его можно явно включить query-параметром `?qa=1`; дополнительные `qa_run_id`, `qa_scenario`, `qa_candidate` и `qa_tree_sha256` связывают прогон с внешней идентичностью. Read-only API доступен как `window.__MPQA__.trace()` / `jsonLines()`. Он только фиксирует input, hit/miss, resource/decode, voice request/release, transport/layout/summary и две шкалы часов; он не запускает ноты, не меняет audio graph и не заявляет измерение DAC latency.
