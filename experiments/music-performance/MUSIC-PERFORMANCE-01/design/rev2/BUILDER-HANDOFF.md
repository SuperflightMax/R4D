# Builder handoff — portrait rev2

## Экран и игровая геометрия

Рабочая база — 390×844 CSS px; обязательная narrow-проверка — 320×700. Вся геометрия привязана к viewport, а не к raster master.

| Область | 390×844 | 320×700 | Правило |
|---|---:|---:|---|
| Внешний отступ playfield | 14 px | 8 px | не учитывать safe-area внутри ширины дорожек |
| Междорожечный зазор | 4 px | 4 px | постоянный, поддерживает различение под пальцами |
| Ширина дорожки | 87.5 px | 73 px | `(viewport - 2*outer - 3*gutter)/4` |
| Верх playfield | 108 px | 88 px | до него остаётся тихий HUD-safe фон |
| Rhythm guide Y | 71% h | 71% h | широкая линия-ориентир, не hit window |
| Низ playfield | `h - max(18,safe-bottom)` | то же | без фиксированных кнопок |
| Short plaque visual | 74×54 px | 62×48 px | не меньше; сохранять силуэт и bold glyph |
| Plaque hit area | 86×68 px | 72×64 px | только внутри собственной дорожки |
| Hold head visual | 74×58 px | 62×52 px | корона отличает от short до чтения хвоста |
| Hold ribbon | 20–24 px | 18–22 px | минимум три различимых сегмента |

Плашка — настоящий интерактивный объект. Расширенный hit area прозрачен, следует за самой плашкой и не превращается в нижнюю неподвижную кнопку. При перекрытии кандидатов событие получает ближайшая к guide ожидаемая плашка этой дорожки.

## Вписывание generated master

`observatory-screen-master.png` — художественный target, а не готовый bitmap-layout. Использовать его как источник/референс для фона и архитектурной рамки с `cover` по playfield и центральным crop. В узком 320 px режиме сохранять четыре центральных арки и guide; допускается срезать крайние колонны/растения. Не растягивать master неравномерно.

HUD и настройки рендерятся кодом поверх тихой верхней зоны. В master нет текста специально: generated псевдотекст не должен попасть в runtime.

## Цвет и различение рук

Это палитра одного экрана, не общая дизайн-система:

- мир/глубина: `#071329`, `#0B1D3C`, `#142852`;
- металл/guide: `#B97834`, `#E0A34C`, highlight `#FFD88B`;
- левая рука, lanes 1–2: `#25CDB7`, highlight `#8CF4E8`;
- правая рука, lane 3: `#9B68F1`, highlight `#D9B4FF`;
- правая рука, lane 4: `#E88E55`, highlight `#FFD07A`;
- neutral text/HUD: `#E9F1FF` на `#08142B`;
- miss/dormant: `#66738E`, `#8993AB`; красный не использовать.

Для двух одновременных касаний цвет — только второй канал различения. Первый — два разнесённых локальных crescent-силуэта; второй — left/right orientation; третий — разные teal и violet/amber accents.

## Слои

| z | Содержимое | Ограничение |
|---:|---|---|
| 0 | цельный фон обсерватории | статичен; низкий контраст за нотами |
| 10 | арки и frame четырёх lanes | не уже 2 px на narrow |
| 20 | lane tint/подсветка | opacity 0.14 normal, до 0.24 active |
| 30 | широкий rhythm guide | всегда видим, но не перекрывает tile |
| 40 | hold ribbons | за головами плашек |
| 50 | short/hold heads | всегда выше реакций и контакта |
| 55 | touch contact | clipped к своей lane; центр плашки свободен |
| 60 | success/release/miss particles | ниже guide или сбоку; incoming zone запрещена |
| 70 | HUD/settings/summary | только top safe zone и post-run view |
| 80 | background/interrupted veil + sigil | перекрывает ввод, не выглядит как failure |

Эффекты не рисовать выше `guideY - 12 px`, кроме короткого бокового release-thread максимум на 24 px. Максимальный visual footprint одного отклика: 52×44 px на 390, 44×38 px на 320. Все particles clip к своей дорожке; для двух пальцев clip остаётся раздельным.

## Состояния и переходы

| Состояние | Визуал | Вход | Переход/длительность |
|---|---|---|---|
| `normal` | целая short plaque, спокойный core | spawn/approach | постоянное движение по chart-time |
| `down` | scaleY 0.92, core bright, нижний latch открыт | valid pointerdown/keydown | 60 ms ease-out; audio attack начинается сразу |
| `hold` / `active` | crown + tether + lane-edge clamps; head может уйти ниже пальца | valid hold down | down→active 90 ms; затем сохраняется до release/cancel |
| `release` | clamps раскрываются, две star-map нити уходят в стороны | hold pointerup в допустимом состоянии | 210 ms ease-out, затем `consumed` |
| `consumed` | короткий constellation-flower и 2 brass fragments | успешный short или завершённый hold | 230 ms: 80 ms bloom + 150 ms fade |
| `miss` | приглушение, тонкая трещина, пыль вниз | note passes judgement | 360 ms linear/down; остаётся честно заметным минимум 220 ms |
| `empty tap` | четыре тусклых ticks + floor glint | pointerdown без кандидата | 120 ms, без bounce/score/reward sound |
| `two-finger` | два независимых contact marks | два pointerId одновременно | каждый живёт 160 ms; не синхронизировать в общий burst |
| `background/interrupted` | мир dim 56%, закрытый brass iris, dormant stars | visibility loss, blur, interruption | veil in 120 ms; return 160 ms после явного resume |

Short note после `down` не ждёт pointerup: через 60–90 ms переходит в `consumed`, а заданная музыкальная длительность продолжает звучать независимо. Hold использует pointer capture; `pointercancel` даёт спокойный `release` без успешного bloom и затем interrupted presentation.

## Реакции выбранного мира

- Успех: созвездие на плашке на мгновение достраивается, латунный latch открывается, 2–3 фрагмента нотного механизма уходят вниз/вбок.
- Удержание: между guide-anchor и движущимся хвостом остаётся натянутая «звёздная нить»; состояние не зависит от того, осталась ли голова под пальцем.
- Release: нить развязывается в две короткие карты-созвездия; это не полноэкранная вспышка.
- Miss: печать тускнеет и осыпается холодной пылью. Нет shake, красного, vignette, buzzer или отрицательной персонажной реакции.
- Empty tap: мир едва отвечает пылью/бликом, но не притворяется успехом.
- Background/interrupted: обсерватория «закрывает ирис» и замирает; состояние нейтральное и обратимое.

## Summary/readability

Post-run summary не должен повторно использовать игровой guide как фон текста. Помещать summary в верхние 62% на тёмную indigo stained-glass панель с opacity 0.92; минимум 16 px text на 390 и 15 px на 320, line-height ≥1.3. Основные числа/статусы имеют contrast ≥4.5:1. Кнопка повторной попытки/настройки может существовать в summary, но в активной игре нижних фиксированных игровых кнопок нет.

## Риски чтения под пальцами

1. Generated plaque богата латунной рамкой: на 320 px внутренний glyph надо упрощать до одной линии созвездия, иначе state difference потеряется.
2. Палец закрывает центр `down`; latch, contact crescent и success fragments вынесены вниз/сбоку именно поэтому.
3. Зелёный и фиолетовый glow нельзя использовать как единственный маркер двух пальцев; сохранять разнесённый силуэт и lane clip.
4. Фон master детализирован. За активными lanes нужен локальный indigo veil 32–42%, иначе телескоп/лестница конкурируют с нотами.
5. Hold tail должен быть не тоньше 18 px на narrow и иметь сегменты: одна световая линия под пальцем исчезнет.
6. Любой runtime crop проверять отдельно на 390×844 и 320×700: крайние арки можно резать, центральные четыре lane boundaries — нельзя.

