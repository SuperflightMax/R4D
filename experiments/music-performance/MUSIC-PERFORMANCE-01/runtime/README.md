# MUSIC-PERFORMANCE-01 runtime

Минимальный мобильный runtime первой музыкальной базы. Он разделяет три вещи:

- музыкальный пакет с проверяемыми файлами и нотными событиями;
- независимый transport на часах Web Audio;
- касания конкретных падающих плашек, которые единственные запускают сольные голоса.

Runtime не создаёт oscillator, технический тон или иной продуктовый fallback. `package-catalog.json` содержит только музыкальные пакеты, проверенные по handoff manifest и скопированные в `assets/audio/` командой интеграции.

## Локальная проверка

```powershell
cd experiments/music-performance/MUSIC-PERFORMANCE-01/runtime
npm test
npm run check
npm run integrate:mountain-king
python -m http.server 4173
```

После запуска страница доступна по `http://127.0.0.1:4173/`.

## Контракт музыкального пакета

Каноническая машинная форма — `music-package.contract.json`, runtime-проверка — `src/core/music-package.js`.

Manifest каждого произведения размещается вместе с разрешёнными web-ready файлами внутри `assets/audio/<package-id>/`. Все `url` в manifest относительны к самому manifest. Каждый аудиофайл имеет нижнерегистровый SHA-256. Сопровождение обязано явно декларировать `containsSolo: false`; это проверяемое обязательство handoff, а не автоматический анализ содержимого записи.

Минимальная форма:

```json
{
  "contractVersion": 1,
  "id": "example-piece",
  "title": "Example Piece",
  "tempoBpm": 96,
  "durationBeats": 48,
  "accompaniment": {
    "url": "./accompaniment.mp3",
    "sha256": "<64 lowercase hex chars>",
    "containsSolo": false,
    "gain": 0.9
  },
  "solo": {
    "instrumentId": "example-instrument",
    "releaseSeconds": 0.18,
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
    ]
  },
  "events": [
    { "id": "n-001", "beat": 4, "durationBeats": 0.5, "midi": 60, "kind": "short" },
    { "id": "n-002", "beat": 5, "durationBeats": 2, "midi": 62, "kind": "hold" }
  ]
}
```

`package-catalog.json` содержит только разрешённые интегрированные manifest:

```json
{
  "catalogVersion": 1,
  "packages": [
    {
      "id": "example-piece",
      "title": "Example Piece",
      "manifest": "./assets/audio/example-piece/manifest.json",
      "manifestSha256": "<64 lowercase hex chars>"
    }
  ]
}
```

Первое нажатие «Подготовить и начать» создаёт/возобновляет `AudioContext`, затем загружает, сверяет SHA-256 и декодирует выбранный пакет. После появления игровых плашек `pointerdown` выполняет только синхронный `noteOn`: сети и декодирования на этом пути нет.
