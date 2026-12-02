# MUSIC-PERFORMANCE-01 runtime

Мобильный runtime первой музыкальной базы. Он разделяет три вещи:

- музыкальный пакет с проверяемыми файлами и нотными событиями;
- независимый transport на часах Web Audio;
- касания конкретных падающих плашек, которые единственные запускают сольные голоса.

Runtime не создаёт oscillator, технический тон или иной продуктовый fallback. `package-catalog.json` содержит только музыкальные пакеты, проверенные по handoff manifest и скопированные в `assets/audio/` командой интеграции.

Перед исполнением отдельно выбираются переданные музыкальным пакетом темп и тембр, а runtime независимо задаёт визуальную скорость плашек, один из двух естественных release-профилей и умеренный spatial wet-path. Если handoff содержит один темп или один тембр, runtime честно показывает только его и не синтезирует отсутствующий вариант.

Gain staging фиксирован: master `0.82`, accompaniment bus `0.82`, solo dry bus `1.0` вместе с явно переданным `recommendedSoloGain`; wet-path использует два умеренных early reflection по handoff. Это заранее объявленный headroom, а не динамическая нормализация или скрытая подмена вклада игрока.

## Локальная проверка

```powershell
cd experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm test
npm run check
npm run integrate
python -m http.server 4173
```

После запуска страница доступна по `http://127.0.0.1:4173/`.

## Контракт музыкального пакета

Каноническая машинная форма — `music-package.contract.json`, runtime-проверка — `src/core/music-package.js`.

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

## Пассивная диагностика

По умолчанию trace полностью выключен. Для независимой QA его можно явно включить query-параметром `?qa=1`; дополнительные `qa_run_id`, `qa_scenario`, `qa_candidate` и `qa_tree_sha256` связывают прогон с внешней идентичностью. Read-only API доступен как `window.__MPQA__.trace()` / `jsonLines()`. Он только фиксирует input, hit/miss, resource/decode, voice request/release, transport/layout/summary и две шкалы часов; он не запускает ноты, не меняет audio graph и не заявляет измерение DAC latency.
