# MUSIC-PERFORMANCE-01 — диагностический контракт для кандидата

Это предложение Builder/CTO о минимальных **пассивных** точках наблюдения. QA не
вносит их в продукт. Кандидат должен работать и без подключённого сборщика, а
диагностика не должна подменять реальный ввод, планировать ноты или менять
аудиограф. Любой диагностический режим обязан быть частью идентифицированного
exact package; отдельная исправленная QA-копия не доказывает публичную сборку.

## Формат trace

UTF-8 JSON Lines, одна запись на событие. Обязательные общие поля:

```json
{"schema":"mpqa.trace.v1","run_id":"T-01-early","seq":17,"event":"pointerdown","perf_ms":12345.678,"audio_s":31.250123,"context_id":"ctx-1","data":{}}
```

- `seq` строго возрастает в порядке записи;
- `perf_ms` берётся из одной `performance.timeOrigin`/`performance.now()` шкалы;
- `audio_s` — `AudioContext.currentTime`, снятый в точке события, не
  пересчитанный позднее; для событий до создания контекста поле можно опустить;
- `context_id` меняется при реальном создании нового AudioContext;
- `run_id` неизменен в одном прогоне;
- `data` содержит предметные поля ниже;
- экспорт trace происходит после прогона в отдельный файл и не считается
  свидетельством физического звука.

## Идентичность и настройки

Первое событие `session_meta`:

```json
{
  "schema": "mpqa.trace.v1",
  "run_id": "T-01-early",
  "seq": 1,
  "event": "session_meta",
  "perf_ms": 0.0,
  "data": {
    "scenario": "timing",
    "candidate_commit": "<40 hex>",
    "package_id": "<stable id>",
    "package_tree_sha256": "<64 hex>",
    "build_mode": "review|local-exact",
    "review_url": null,
    "user_agent": "<actual UA>",
    "song_id": "<id>",
    "song_data_sha256": "<64 hex>",
    "layout_version": "<id>",
    "settings": {
      "tempo": "<value>",
      "visual_speed": "<value>",
      "timbre": "<id>",
      "release": "<id>",
      "spatial_fx": false
    }
  }
}
```

Значения берутся из фактической сборки. Ручная подпись «это commit X» без связи
с package manifest недостаточна.

## Минимальные события

### Аудиоконтекст, transport и ресурсы

- `audio_context_state`: `data.state`, `data.reason`.
- `output_timestamp`: одновременные `data.context_time_s` и
  `data.performance_time_ms` из `getOutputTimestamp()`, если API доступен;
  отсутствие API фиксируется явно.
- `resource_ready`: `data.resource_id`, `data.kind`, `data.decoded=true`.
- `resource_request_start`, `decode_start`, `decode_end`: реальные времена и
  resource id. После целевого `pointerdown` их отсутствие должно быть
  наблюдаемым, а не предположенным.
- `transport_start`, `transport_sample`, `transport_stop`:
  `data.transport_s`, `data.tempo`, `data.song_id`, `data.reason`. Samples нужны
  до, во время и после пропуска/пустого тапа/возврата.
- `visibility_change`: `data.state`; отдельно `pagehide`, `pageshow`,
  `audio_interruption`, если платформа их выдаёт.

### Ввод и выбор ноты

- `pointerdown`, `pointerup`, `pointercancel`: `data.pointer_id`, координаты,
  `data.is_primary`, `data.pointer_type`.
- `hit_resolved`: `data.pointer_id`, `data.result=note|empty`, а для note —
  `data.note_id`, `data.midi`, `data.expected_transport_s`, `data.voice_id`.
- `note_missed`: `data.note_id`, `data.expected_transport_s`.

Одна и та же плашка имеет стабильный `note_id`. Пустой тап не получает
`voice_id`. Повторный контакт с уже сыгранной плашкой виден как отдельное
`hit_resolved` с причиной отказа, а не как второй голос.

### Голос, note-off и wet tail

- `voice_start_request`: `voice_id`, `pointer_id`, `note_id`, MIDI/частота,
  `scheduled_audio_s` и фактический вызов метода. Это всё ещё не доказательство
  звука.
- `solo_dry_onset`: первый наблюдённый ненулевой блок **на dry solo bus** после
  запуска голоса, из AudioWorklet/эквивалентной render-path точки; `voice_id`,
  `note_id`, `block_start_audio_s`, threshold/method.
- `voice_release_request`: причина `pointerup|pointercancel|stop|song_change|
  background`, `voice_id`, `pointer_id`, `release_audio_s`.
- `solo_dry_below`: момент, когда прямой голос после release устойчиво ниже
  зафиксированного порога; `voice_id`, threshold/hold time.
- `solo_wet_below`: тот же критерий на **wet return**, отдельно от dry bus.
- `voices_all_stopped`: активные voice ids и причина очистки.

Dry и wet наблюдаются раздельно до их суммирования. `source.start()`/`play()` не
называется `solo_dry_onset`. Естественный release инструмента относится к dry
голосу; реверберационный хвост — к wet return. Для физического выхода делаются
парные прогоны с обработкой off/on, сохраняя остальные входы.

### Раскладка и итог

- `layout_snapshot`: `data.snapshot` — канонический массив note id, column,
  expected transport time и duration плюс версия алгоритма/seed, если seed есть.
- `summary_snapshot`: `data.snapshot` — total/played/missed, исходные attack
  offsets, вычисленная медиана, жестовые hold durations и применённые настройки.
- `run_end`: причина и финальное состояние transport/voices.

Snapshot не содержит run id, wall clock или случайные DOM id: два одинаковых
входа должны сравниваться byte-for-byte после канонической JSON-сериализации.

## Связь trace с физическим выходом

Предпочтительная точная схема:

1. Диагностическое sync-поле меняет яркость и кодирует `seq` в том же
   `pointerdown` task до/рядом с запуском голоса.
2. Фотодиод и аналоговый headphone output записываются независимым
   многоканальным интерфейсом в один WAV.
3. Trace даёт для того же `seq`: `perf_ms`, `audio_s`, `output_timestamp`,
   `voice_start_request` и `solo_dry_onset`.
4. Внешний анализ отмечает `captured_onset`, `captured_direct_end` и
   `captured_tail_end` с методом и погрешностью. `correlate_trace.py` соединяет
   цепочку; он не придумывает отсутствующее наблюдение.

Допустимый облегчённый anchor без фотодиода должен иметь описанный способ и
погрешность в `clock-map.json`. В таком случае абсолютная задержка остаётся
неподтверждённой.

## Public Review identity

С exact package ожидаются:

- полный commit;
- `package_id` и SHA-256 канонического package tree;
- список всех публичных ресурсов: URL/path, byte length, SHA-256;
- доступный из сборки read-only `build-identity.json` или эквивалент с теми же
  значениями;
- отсутствие localhost, file path, dev server и иных зависимостей QA/Builder
  машины;
- cache-busted повторная загрузка на физическом телефоне и сохранённые response
  headers/network evidence.

Хеш package подтверждает байты, но не происхождение музыки и право публикации:
это отдельный обязательный вход.

Минимальная машинно-читаемая форма:

```json
{
  "schema": "mpqa.build-identity.v1",
  "candidate_commit": "<40 hex>",
  "package_id": "<id>",
  "package_tree_sha256": "<64 hex>",
  "resources": [
    {"path": "assets/example.bin", "url": "assets/example.bin", "bytes": 123, "sha256": "<64 hex>"}
  ]
}
```

`url` может быть абсолютным HTTPS либо относительным к Review URL. Список
включает entry document, скрипты, стили, музыкальные данные и аудиоресурсы,
которые нужны проверяемой сборке.
