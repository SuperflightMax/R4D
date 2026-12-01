# HO-TP-02 — runtime-v004 / art-handoff-v003

Интерактивный технический кандидат:4 согласованных состояния, оба порядка, state-dependent L-маски и локальные переходы200мс. **ART PARTIAL**: A-01/B-01 и остальные118 mixed-пикселей открыты для независимых QA;14 FA-01 пикселей исправлены; художественная приёмка Макса не заявляется.

Зафиксированный вход для QA: `K:\Agents\R4D\Review\HO-TP-02\checkpoints\runtime-v004-art-v003\index.html`. Запуск — открыть этот локальный HTML в отдельном тестовом браузере, без установки/сервера/сети. CHECKPOINT_MANIFEST.json и PACKAGE_MANIFEST.json фиксируют точные файлы/хеши. После передачи независимым QA frozen-каталог не пересобирать и не менять.

Активный рабочий bundle: `K:\Agents\R4D\Review\HO-TP-02\runtime\index.html`. Из `D:\dev\R4D` до заморозки:

```powershell
& .\experiments\hidden-object\HO-TP-02\runtime\pack.ps1
node .\experiments\hidden-object\HO-TP-02\runtime\integration-update-check.cjs
```

Не запускать упаковку или авторский повтор во время чужой проверки. Для исправления нужен отдельный checkpoint/версия, сохранённые оговорки не стираются. Сценарий author-check предназначен для активного bundle до freeze; независимые QA используют frozen HTML и свои проверки. Ранние author-check.cjs / integration-pending-check.cjs относятся к прежним source/pending этапам, на полном пакете не запускаются.

Исходник C2/1672×941 SHA-256 `f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e`. Адресный artist manifest `K:\Agents\R4D\Review\HO-TP-02\art\art_handoff_manifest_v003.json`, SHA-256 `1de6fd607f0df50415dd42692c0b0dde55d295b58ec5dc7a4733ae6257837797`. Выбраны intermediate v003, common final v007, visible masks v005 и4 exact transition supports v007. ART_BINDING.json — небольшой проверяемый адаптер exact записей, не новая художественная истина. PNG-байты не меняются, script-drawn art и старые HO-TP-01 патчи не используются. В runtime встроены реальные PNG; тяжёлые данные остаются в K, в репозитории только код/метаданные/документы.

Кнопки outside art: source/work в одном масштабе, полный кадр, отдельный увеличенный стык `[760,610,170,100]`, native1:1, явный reset. Source comparison read-only; view/zoom не сбрасывает прогресс. Во время200мс локального перехода дополнительные клики отвергаются, чтобы не использовать частично меняющуюся видимость B. После конца доступна маска целевого состояния. Reset отменяет RAF. Один общий final даёт одинаковые пиксели для обоих порядков.

A — маленькая передняя булочка≈841,649; B — слева позади≈803,638. В source-точке828,647 сначала видна и снимается A; после её перехода там видна и снимается B. Это следствие реальных масок, не ручная прямоугольная зона. B initial698 hit-пикселей, after A718, все20 новых первоначально под A; A263 и её маска после B прежняя. Неподвижные борт/ткань/соседи не подбираются. L PNG читаются по яркости>=128, не по PNGalpha; replacement/transition supports для ввода не используются.

Packer сверяет exact манифест и12 выбранных файлов по байтам/SHA/размерам до записи runnable. Runtime проверяет opaque full-state pixels, ноль изменений за ROI, binary L, видимую геометрию A/B и эквивалентность4 transition supports реальным RGB delta. Изменяются только эти пиксели между endpoint-растрами, глобального fade нет. FA-01 полоса14 пикселей теперь неизменна при втором B; остальные118 смешанных пикселей остаются открытым наблюдением, не автоматически объявляются фоном/тенью.

`window.HOTP02.snapshot()` — read-only наблюдение readiness/state/progress/busy, source/art/manifest identity, viewRect/sourcePoint, событий настоящих кликов и диагностики delta. `maskAt(state,item,x,y)` читает выбранную L-маску, `contourAt` — геометрию текущего state, `hitTest` добавляет блокировки busy/comparison/absent. Мутационных QA-хуков, назначающих успешный state, нет.

Авторская проверка и доказательства: `runtime/output/playwright/update-v004-art-v003/` в K, UPDATE_CHECK.json, FA01_INPUT_CHECK.json, полный canvas export, full desktop и3 реальные фазы затронутого B-перехода. Точный текущий результат — `D:\dev\R4D\experiments\hidden-object\HO-TP-02\runtime\INTEGRATION_UPDATE_V004.md`. Первый source-only BUILD_REPORT и source-v001 frozen сохранены отдельно; HO-TP-01/source/release/URL не изменены. Ни L1/три находки/дверцы, ни полный HO/универсальная технология этим срезом не зачитываются.

Точечный checker v004 повторяет только новые endpoint/orders/FA-01/supports/UI. Старый integration-author-check.cjs и INTEGRATION_REPORT.md фиксируют m2/v006; их новые результаты не приписываются m3. Полный старый набор reset/zoom/negative-case проверок не повторялся без причины.
