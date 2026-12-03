# MUSIC-PERFORMANCE-01 rev2: gameplay baseline

Канон: `MUSIC-PERFORMANCE-01` rev2, exact commit `7e7b9d3b8938c6b55084053cefe2e44fe543ade8`.
Baseline считается командой `npm run analyze` из неизменённых v001 manifest и v001-раскладки. Это техническая оценка жестовой нагрузки, не человеческая оценка удовольствия или музыкальности.

## Что перенесено из изученных игр

- [A Dance of Fire and Ice, официальный Steam](https://store.steampowered.com/app/977950/A_Dance_of_Fire_and_Ice/): рисунок заранее читаем и не строится на неожиданной реакции. Для этой базы применимы стабильный lead, воспроизводимая раскладка и отсутствие скрытого квантования; строгую систему наказания не переносим.
- [Rhythm Doctor, официальный Steam](https://store.steampowered.com/app/774181/Rhythm_Doctor/): одно понятное действие может выражать выученный музыкальный фрагмент, а усложнённые варианты отделены. Для этой базы это поддерживает короткий мотив как одно действие, но не разрешает длинное автосоло.
- [osu!mania ranking criteria, официальный wiki](https://osu.ppy.sh/wiki/en/Ranking_criteria/osu%21mania): anchor/minijack, плотные chord и длинные stream рассматриваются как отдельные виды физической нагрузки, а не только как число нот. Для этой базы считаются повтор одной рукой, перенос между её дорожками, интервалы, hold и двойные события отдельно.
- [osu!mania mode, официальный wiki](https://osu.ppy.sh/wiki/en/Game_mode/osu%21mania): falling-note lanes, независимая scroll speed и отдельное поведение hold подтверждают полезность раздельных контрактов ввода, визуальной скорости и музыкального времени. Нижние клавиши/кнопки как мобильный режим отсюда не переносятся.

Все три Music handoff теперь authored и заменяют preliminary grouping целиком. Mountain King содержит 21 многонотный motif + 3 explicit hold, Rondo — 50 authored motif + 3 hold (9 motif однонотные и становятся `note`-tile без потери authored type), Wellerman — 21 motif + 2 hold. Точные IDs, hands, lanes, beats, offsets, durations, velocity и articulation не выводятся runtime. Мотив начинается от фактического тапа; последовательные действия чередуют руки, а две дорожки каждой руки чередуются без постоянного бокового переноса большого пальца.

## Измерение V001 и первого rev2-рисунка

Значения ниже — default tempo каждого v001 package. Peak — максимум действий в любом полуоткрытом окне 1 с. Same-hand streak считается по последовательным одиночным действиям; одновременных пар в исходных трёх партиях нет.

| Произведение / BPM | V001 actions | V001 actions/s · peak | V001 alternation · max same hand | Rev2 actions | Rev2 actions/s · peak | Rev2 alternation · max same hand | Снижение |
| --- | ---: | --- | --- | ---: | --- | --- | ---: |
| Mountain King authored / 96 | 76 | 2.533 · 4 | 14.7% · 20 | 24 | 0.800 · 1 | 100% · 1 | 68.4% |
| Rondo authored / 108 | 128 | 4.347 · 8 | 15.0% · 38 | 53 | 1.800 · 2 | 100% · 1 | 58.6% |
| Wellerman authored / 96 | 51 | 1.665 · 4 | 20.0% · 9 | 23 | 0.751 · 2 | 100% · 1 | 54.9% |

Минимальный интервал действий одной руки меняется соответственно: Mountain King `313 → 2500 ms` на default `96 BPM`, Rondo `139 → 1042 ms` на `108 BPM`, Wellerman `313 → 1875 ms` на `96 BPM`. В rev2-рисунке ни на одном default tempo нет интервала одной руки короче 300 ms. Результат authored grouping, а не удаления нот: `76 → 24`, `128 → 53`, `51 → 23` игровых действий при сохранении всех исходных нот внутри действий.

Exact hold-set: Mountain King `mk-action-08/16/24`; Rondo `rondo-action-016/032/048`; Wellerman `wellerman-action-016/017`. Wellerman также сохраняет намеренную паузу между actions на beats `28` и `33`. Обычные note/motif имеют музыкальный конец и не занимают палец после release; только эти explicit hold управляются release/cancel.

## Честные ограничения первого среза

- Свободный ручной event-timeline BPM: Mountain King `72–132`, Rondo `84–132`, Wellerman `72–120`; sample pitch plan остаётся тем же на slow/default/fast.
- Source handoff задаёт все action boundaries; runtime не использует `groupIntoMotifs` или auto-lane ни для одного rev2-пакета.
- Это измерение данных и browser input, не прохождение двумя большими пальцами на физическом телефоне и не измерение палец→ухо.
