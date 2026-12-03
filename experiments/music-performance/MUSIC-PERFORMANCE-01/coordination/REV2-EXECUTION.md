# MUSIC-PERFORMANCE-01 rev2 — исполнимый пакет Lead

Состояние: `STARTED / FIRST_INTEGRATED_OBSERVABLE_PENDING / V002_NOT_STAGED_OR_PUBLISHED`.

Lead: `lead-r4d-music-performance-01` · заказчик: `cto-r4d-music-performance-01` · действующий GO: `Sentinel_da342a1330508191b8bac6f7d5b16ca0`.

Единственный канон требований — `orders/music-performance/MUSIC-PERFORMANCE-01.md`, редакция 2, exact commit `7e7b9d3b8938c6b55084053cefe2e44fe543ade8`, blob `88e01b026a74d9998a4a9c33b9c19e0c82ddd4c9`, статус «Передача CTO: МОЖНО». Этот файл только исполняет карточку и не пересказывает её как второй канон.

## 1. Неподвижная граница

- V001 source `1c56e05157f1c743a2282fe5a3afe6effc6542ae`, release record `ff2c3679c7b1cdf7fa777e0cdba524b86b2caeca`, public QA `4c286bee6f202364a322d4e115de91fd82beeb4d` и URL <https://superflight.space/review/r4d/music-performance-01/v001/> остаются immutable baseline. Server leaf/root/backup v001 не перезаписывать, не чинить и не использовать как mutable preview.
- Public QA v001 дал `PASS_PUBLIC_V001_WITH_NON_PHYSICAL_LIMITATIONS` для exact HTTPS/browser Web Audio scope. Это полезный baseline, но не продуктовая приёмка играбельности, арта или звука и не выполнение rev2.
- Сейчас нет server actions, release staging, catalog edit или публикации. Будущий v002 — отдельная версия после exact candidate и независимого QA.
- Существующая команда продолжает тот же заказ. Новые команды, сотрудники, платные библиотеки/сервисы/лицензии, оборудование и постоянные права не открыты.

## 2. Запущенные поручения и write scopes

`STARTED` ниже означает выданное под прямой GO исполнимое поручение; это не ACK результата и не разрешение писать за другого владельца.

| Владелец | Статус и единственный write scope | Первый handoff |
| --- | --- | --- |
| Lead | `STARTED`; только `coordination/`, позднее новый `release/v002/` | синхронизация зависимостей, exact candidate/QA gate и отдельный v002 release record |
| Product Builder | `STARTED`; единственный владелец `runtime/` | реализованный игровой рисунок для двух больших пальцев, short/hold/motif semantics, обычный tap по плашке, keyboard и единое musical time |
| Music/Audio Builder | `STARTED`; только новый `music/rev2/`; большие материалы — `K:\Agents\R4D\Music-Performance-01\music\rev2\` | мотивы/упрощённая solo data, богатое accompaniment, качественный string timbre и доказанный настоящий manual-tempo path |
| UI Designer | `STARTED`; только новый `design/mobile-v2/` | реальные generated pixel-art assets, цельный portrait screen/handoff, состояния short/hold/hit/miss без CSS/SVG-подмены генерации |
| Technical QA | `STARTED_BASELINE`; только новый `qa/rev2/`; продукт читает, но не исправляет | read-only v001 baseline, затем проверки одного exact integrated commit, полного candidate и будущего public v002 |

Product Builder — единственный runtime write-owner и конечный владелец реализованного игрового рисунка/удобства двух больших пальцев: левая рука обслуживает lanes 1–2, правая 3–4. Music определяет музыкально осмысленные границы мотивов вместе с Product через handoff-data, но не пишет в runtime. UI передаёт ресурсы/геометрию/состояния, но не интегрирует их в runtime. Product копирует только названные в handoff manifests файлы с совпавшими hashes.

Никто не меняет `release/` v001, `qa/` v001, чужой scope или server state. Запрещены `git add -A`, `git add .`, `git commit -a`, широкий glob и захват соседних dirty/untracked файлов. Каждый commit адресно включает только назначенный scope.

## 3. Зависимости и первый integrated observable

Music/Audio, UI и Product начинают параллельно. Product может строить runtime event/input contract и детерминированный chart format от v001 baseline, но первый интегрированный commit делает только после двух scoped handoff-коммитов Music и UI.

Первый observable — **одна содержательная фраза Wellerman**, выбранная как дешёвый интеграционный срез, а не как принятие одной мелодии вместо трёх. Он обязан одновременно доказать:

1. **Две руки и рисунок.** Lanes 1–2 закреплены за левым большим пальцем, 3–4 — за правым; не более одного контакта на руку. Лёгкий chart содержит преимущественно чередование, отдельно видимые repeat/neighbor-transfer, один осмысленный hold и ограниченное двойное событие. Product публикует интервалы в секундах на выбранных BPM и сравнение action frequency/сложных bursts с той же фразой v001; ориентир карточки — примерно вдвое реже, в трудном месте до втрое, без механического удаления каждой второй ноты.
2. **Мотив как событие.** Одна short-плашка немедленно запускает первую атаку короткого мотива от фактического tap; внутренние ноты следуют от этого tap. Ранний/поздний tap сдвигает весь мотив, miss не звучит и не создаёт долг, следующий tap не исполняет старую группу. Обычный pointerup не обрывает musical duration; отдельно обозначенный hold управляется отпусканием/cancel. Reset/stop/song change отменяют ещё не начавшиеся ноты группы.
3. **Настоящий manual tempo.** До старта доступен телефонный регулятор с понятным BPM и существенно замедленной точкой; внутри попытки BPM фиксирован. Observable проходит минимум в slow/middle/upper точках задокументированного диапазона. Accompaniment, motifs, durations, chart fall/evaluation используют одно musical time, pitch не меняется. Music handoff называет фактический путь — event-based accompaniment либо проверенную pitch-preserving обработку — и измерения диапазона; два готовых MP3 под свободным slider не принимаются.
4. **Звук.** Содержательная фраза имеет богатое accompaniment без solo duplication, реальные атаки/спады и headroom; доступны harmonica и один качественный string solo timbre. String — не oscillator/placeholder. Обычная нота заканчивается музыкально, release/spatial остаются компактными и не меняют chart/notes.
5. **Арт и экран.** В runtime реально присутствуют generated pixel-art background, lane/frame, short tile, hold tile и тематические реакции из одного мира. UI handoff содержит исходные generated raster assets, provenance/manifest и screen proof; Python/SVG/CSS-рисунок или его raster export не считается generation. На portrait phone следующая плашка не закрыта пальцем/эффектом.
6. **Наблюдаемость.** Product сохраняет детерминированный chart/event identity и диагностирует фактические tap→motif starts, miss, cancel/reset и выбранный BPM без автотапа в продукте. Observable runnable локально обычной ссылкой; server/Review не используется.

Первый observable не обязан иметь финальный polish всех песен, но не может обходить motif, true tempo, string и generated-art paths заглушками. Если один из этих четырёх входов отсутствует, это не integrated observable и Product commit не передаётся QA.

## 4. Интеграция от среза к полному candidate

1. **Scoped handoffs.** Music commit передаёт manifest paths/bytes/SHA-256/rights, мотивы и manual-tempo evidence; UI commit — generated asset manifest/provenance, layout/states и внутренний art screen review. Оба сохраняют v001 inputs нетронутыми.
2. **First observable commit.** Product интегрирует только exact handoffs, фиксирует Wellerman chart rationale и self-check. UI читает фактический runtime screen against handoff; Music читает фактический audio/event binding. Исправляет только Product в `runtime/` либо соответствующий upstream-владелец в своём scope с новым handoff commit.
3. **QA slice.** QA получает один exact Product commit. Проверяет baseline/candidate action intervals и hand burden, early/late/miss/overlap/reset, short≠hold, три tempo points/pitch, фактический browser PCM, generated assets и trusted two-contact input. Slice verdict не открывает Review и не заменяет проверку трёх песен.
4. **Three-piece completion.** После работоспособного контракта Music завершает мотивы, rich accompaniment, string/manual-tempo data для Wellerman, Rondo и Mountain King; UI завершает цельный набор состояний/арта; Product интегрирует все три и проверяет неспешный вариант каждой.
5. **Exact candidate.** Product отдаёт один clean `REV2_CANDIDATE_SHA` только из `runtime/`. Lead сверяет ancestry, exact upstream commits и отсутствие v001/release/server mutations. UI и Music проводят read-only implementation review; найденные дефекты возвращаются владельцу scope.
6. **Independent QA.** QA проверяет весь лёгкий chart всех трёх произведений, settings matrix, input/audio/background/reset, resource identity и известные ограничения. Только достаточный verdict на exact SHA позволяет Lead заморозить новый `release/v002/`; вкус/удовольствие остаются Max.

Commit-очередь общего worktree сериализована: `Lead coordination → Music rev2 handoff → UI mobile-v2 handoff → Product observable → QA slice → upstream/Product corrections → Product full candidate → UI/Music read-only reviews → QA exact candidate → Lead v002 release`. Перед каждым commit проверяются свободный index, `git status --short`, exact staged paths и `git diff --cached --check`; force-push/rebase/reset чужих файлов запрещены.

## 5. QA gates

- **Baseline:** immutable v001 `1c56e051…`, local QA `d36abd3e…`, public QA `4c286bee…`. Использовать для сравнения, не исправлять и не переименовывать в rev2 PASS.
- **Slice:** один exact Wellerman integrated commit; объективные chart/input/tempo/audio/art evidence. Human mobile может остаться честно `UNCONFIRMED`, если устройства нет; это не повод выдумывать PASS или покупать оборудование.
- **Candidate:** все три песни, доступный slow вариант каждой, полный two-thumb burden report, motif semantics, manual tempo, rich accompaniment/string, generated art, reset/background и фактический browser output.
- **Public:** только после отдельной v002 публикации — exact build identity/resources, cache-busted URL, browser/mobile-load и отсутствие private/localhost paths. QA не чинит public или runtime.

Подтверждённый defect возвращается конкретному владельцу. Изменённый runtime получает новый candidate SHA и затронутый retest. Известное обязательное невыполнение не объявляется неблокирующим улучшением.

## 6. Будущий v002 route — сейчас без server actions

- Предполагаемый versioned URL: `https://superflight.space/review/r4d/music-performance-01/v002/`.
- Leaf: `review/r4d/music-performance-01/v002/`.
- Предполагаемый immutable root: `/srv/superflight-review/releases/music-performance-01-v002`.
- Предполагаемый fresh rollback root: `/opt/superflight-studio/backups/review-music-performance-01-v002`.

Эти имена — reservation для отдельной версии, не staging/deploy GO. До exact full candidate, implementation reviews и независимого QA Lead не открывает `release/v002/`, не трогает server, каталог, nginx, v001 или чужие Review routes. Публикация выполняется один раз через существующий serialized Review mechanism после отдельного фактического release gate; затем QA получает exact public URL.

## 7. Out of scope и следующая синхронизация

Не запускать нижние кнопки, случайные раскладки, adaptive orchestra/live conducting, dynamic style change, новую fail/punishment system, editor, monetization/catalog research или другие R4D-направления. Пустой tap остаётся нейтральным; видимая плашка нажимается по самой плашке.

Следующая синхронизация Lead происходит при появлении обоих exact upstream handoff commits Music/UI и Product observable commit. До этих трёх SHA статусы — `STARTED / OUTPUT_PENDING`; никаких утверждений о выполненном rev2, candidate или v002 delivery нет.
