# Rev5 Astra levels — bounded UI handoff

Один конкретный portrait-handoff для расширения принятого мира v002 до девяти уровней. Это не новый home screen, не дизайн-система и не переоценка художественного вкуса.

Канон: `d482da3d2231d2e5290461fda63c54274d04535f`, `orders/music-performance/MUSIC-PERFORMANCE-01.md`, редакция 5 от 18 декабря 2026.

## Артефакты

- `state-sheet.html` + `state-sheet.css` — исходник цельного mobile state sheet.
- `state-sheet.png` — визуальный артефакт для Builder/review.
- `BUILDER-SPEC.md` — иерархия, copy, состояния, сохранение, layout и preview contract.
- `component-contract.json` — компактный machine-readable inventory.
- `VERIFICATION.md` — размеры рендера и проверка overflow/assets.

State sheet ссылается только на уже существующий v002 master/sprites. `runtime/`, public v001–v008 и музыкальные материалы не меняются этим handoff.
