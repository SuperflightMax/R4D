# MUSIC-PERFORMANCE-01 rev6 difficulty — execution gate

Рабочий пакет Lead для одного кандидата rev6. Это не второй канон: при расхождении действуют exact card `c6f9bc0f006efb2260196a164cd6c7cb75fee6c2:orders/music-performance/MUSIC-PERFORMANCE-01.md` (blob `0b2c74d5e1245ebe3d1dcb03cad4d53421693b94`) и product brief `2ee3dccc61075a0c1639ccd25ced227d60094974:work/requests/MUSIC_PERFORMANCE_01_V009_DIFFICULTY_PRODUCT_REVIEW.md` (blob `5d2016283720f20639bc106070a2948065e8bcf0`). Прямой GO Max получен 19 декабря 2026; это продолжение существующей команды.

## Exact baseline и запрет публикации

- Рабочая ветка и исходный HEAD/origin: `codex/r4d-music-performance-01` / `def47451620dccc988abc29507e73682860df703`.
- База Product: `2cfdf335889b07c7814dffc3e98f1f91025d9929`, runtime subtree `51db4716924e9acd316dc2eea348d7037d729a85`; public QA v009: `def47451620dccc988abc29507e73682860df703`.
- Публичная v009, server leaf/root, catalogs, rollback и все прежние immutable версии не меняются. Сейчас нет release-build, server preflight/mutation, catalog patch или публикации.
- Будущий кандидат именуется `music-performance-rev6-difficulty-<product-short-sha>-rNN` и собирается только после integration freeze в `K:\Agents\R4D\Music-Performance-01\Review\rev6-difficulty\<candidate-id>\`. Большие/приватные Audio-материалы остаются в `K:\Agents\R4D\Music-Performance-01\music\rev6\difficulty\`.
- Будущий Review leaf получает новую отдельную immutable version после v009, но номер/URL не резервируется до exact candidate и независимого PASS. V009 не перезаписывается.

## Владельцы и фактический старт

| Владелец | Единственный write scope | Фактический rev6 turn |
| --- | --- | --- |
| Product Builder | `experiments/music-performance/MUSIC-PERFORMANCE-01/runtime/` | Existing thread `01a237bd-c36b-7630-886b-0492186a4d11`, turn `01a28b61-67ef-7880-8d72-d311ae04c8ef`: начаты state/persistence/apply/UI contracts; музыкальные коэффициенты не выдумываются до Audio handoff |
| Music/Audio Builder | `experiments/music-performance/MUSIC-PERFORMANCE-01/music/rev6/difficulty/`; крупные/приватные данные только на K: | Existing thread `01a237bd-c369-7c60-8bf7-9216443adbc6`, turn `01a28b61-644b-7122-84b4-94452acc70f9`: exact ZIP/hash и rev5/v009 данные сверены; начата инвентаризация реальных атак, authored tempo map и музыкально честных пар без повторного рендера |
| UI Designer | `experiments/music-performance/MUSIC-PERFORMANCE-01/design/rev6-difficulty/` | Existing thread `01a237bd-c369-7e23-b182-5ab6d8cbd8dc`, turn `01a28b61-6e6f-79b0-81d9-4e7e2b51f363`: начат конкретный handoff одного блока «Сложность» для setup и первого экрана paused-пульта в существующем мире |
| Technical QA | `experiments/music-performance/MUSIC-PERFORMANCE-01/qa/rev6/`; читает candidate, не исправляет его | Existing thread `01a237bd-c369-7942-9f8d-e6ba0069b55e`, turn `01a28b61-7391-7d00-a4aa-2f98f5ac017e`: exact card прочитана, начат независимый contract/evidence preflight; PASS отсутствующему candidate не выдаётся |
| Lead | только `experiments/music-performance/MUSIC-PERFORMANCE-01/coordination/rev6-difficulty/`; release orchestration — только после gates | Этот пакет; публикация не начата |

Запрещены `git add -A`, `git add .`, широкие pathspec и захват чужих файлов. Каждый commit содержит только scope владельца. В общем worktree безопасная очередь: Audio/UI handoffs → Product exact candidate → QA evidence commit → Lead candidate/release record; перед каждым commit владелец повторно сверяет HEAD/status и уже вошедшие чужие commits. Известные чужие untracked QA evidence не трогать.

## Зависимости и первый observable

```text
Audio attack/pair/tempo data ─┐
                              ├─> Product (единственный runtime integrator)
UI mobile handoff ────────────┘                │
                                               v
                         один локальный mobile rev6 candidate
                                               │
                         independent Technical QA exact SHA
                                               │
                              Lead candidate review/freeze
```

Product не ждёт Audio, чтобы закончить независимые state, draft/apply/cancel, autosave и manual-step contracts, но не называет заглушки работающей сложностью. Audio не пишет runtime. UI не интегрирует дизайн. QA не исправляет продукт и получает только один frozen SHA.

Первый командный observable — локальный мобильный rev6 candidate на реальных данных хотя бы одного рискованного места, который одновременно показывает: настоящие внутренние атаки частоты, независимые стороны музыкальной пары, попадание плашки в первую фактическую атаку и расчёт времени по authored tempo map. Это внутренняя последовательность до полного кандидата, не сокращённый pilot и не основание сдать меньше девяти уровней. Если такой срез невозможен, Audio/Product фиксируют exact песню/фразу, отсутствующую атаку либо пару, входные identities и конкретную техническую развилку; остальная разрешённая работа продолжается.

## Measurable integration gate

До передачи кандидата QA должны одновременно выполняться:

1. **Audio/data:** для всех девяти уровней pinned package/calibration identities; доступные первые атаки внутри групп; authored tempo map; пары только из двух независимых одновременных музыкальных частей; сохранены tails, свинг/затакты и player/accompaniment boundary. Нет скрытого автосоло, фиктивных пар или private source bytes/paths в public-ready runtime.
2. **Быстрый блок:** до Start и на первом экране пульта одновременно видны три шкалы `1–10` и «Двигать вместе». Связанный ход даёт `1/1/1 … 10/10/10`, unlink не меняет числа, relink использует последнюю вручную изменённую шкалу и заранее показывает результат.
3. **Действительные ступени:** построены `9 × 10 = 90` связанные конфигурации. На каждом уровне соседние ступени меняют заказанное свойство: частота — реальные моменты, работа пальцев — руки/колонки/честные пары при тех же моментах, темп — скорость по authored map без смены pitch/рисунка. Для каждого результата записаны моменты, actions, пары, повторы/переносы, peaks и tempo factor.
4. **Независимые оси:** на каждой композиции каждая шкала проходит `1→10` при двух фиксированных допустимых значениях. Недоступная комбинация объясняет exact конфликт и предлагает ближайший набор, не меняя его без действия игрока. Полный `9×1000` перебор не требуется.
5. **Применение/сохранение:** один draft и одно атомарное apply; frequency/fingers требуют явного rebuild+restart, tempo-only продолжает с сохранённой позиции, cancel возвращает applied values/position. Autosave, repeat, A→B→A и reload восстанавливают triple/link/calibration/layout identity и точные ручные настройки; opening pult не округляет manual BPM.
6. **Игровой контракт:** первая слышимая атака следует фактическому tap; miss молчит и не догоняется; одна сторона пары не играет вторую; short/hold, pause/Continue, preview, end/restart и no-network/no-decode tap path не регрессируют. Время пальцев и hit timing считаются по authored tempo map, а не одному reference BPM.
7. **Manual step QA:** тот же input/time/scoring contract принимает два независимых контакта, hold через шаги, next-frame/Δt/next-event, reset/replay и воспроизводимый input trace; step mode не становится auto-player. Автосимулятор реакции/двух больших пальцев не строится.
8. **UI/mobile:** существующий визуальный мир и читаемость сохранены; блок реально управляется touch на согласованных узких portrait viewports, не закрывает Start/первый экран пульта и различает applied, draft, manual tuning, conflict и rebuild-needed.

Product freeze фиксирует full SHA/tree/runtime subtree, Audio identities/hashes, UI handoff commit, 90-row matrix summary и воспроизводимый local staging. Любое изменение runtime/audio data после freeze создаёт новый candidate identity и требует свежего independent QA.

Independent QA проверяет exact SHA: связанную матрицу, независимые sweeps, attack/pair/tempo anchors (особенно Polka upbeat и Jingle Swing), persistence/draft/apply/cancel, manual step и соразмерную v009 regression. Desktop touch emulation/browser PCM не выдаются за физический телефон, проводные наушники или человеческую two-thumb достижимость.

`10/10/10` можно технически передать Max для пробы после отсутствия расчётных конфликтов, но до живого исполнения плотного участка и выхода на физическом телефоне двумя большими пальцами запрещены формулировки «человеком проверено», «удобно» или «достижимо». Вкус и ощущение вызова оценивает Max.

## Handoff order

1. Audio и UI завершают exact scoped handoffs; Product параллельно заканчивает независимую инфраструктуру.
2. Product интегрирует только переданные реальные данные и UI handoff, выдаёт один full-nine local candidate от v009.
3. UI делает read-only review фактической runtime-реализации; подтверждённые defects исправляет только Product новым SHA.
4. Independent QA получает один exact candidate; подтверждённые defects возвращаются Product и требуют полного retest нового SHA.
5. Только после достаточного independent PASS Lead проводит candidate review, фиксирует identities/manifest/rollback и отдельно готовит новый immutable Review route. До этого release/server/catalog остаются HOLD.
