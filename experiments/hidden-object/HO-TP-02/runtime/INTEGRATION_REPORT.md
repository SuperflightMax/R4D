# HO-TP-02 — runtime integration v003 / art handoff v002

1 декабря 2026 · `builder-r4d-ho-tp01-01` · **AUTHOR FUNCTIONAL CHECK PASS / ART PARTIAL / FROZEN M2-V006 / FA-01 OPEN / HOLD CTO**.

Реальная четырёхсостоянийная интеграция завершена на адресно переданном exact-кандидате. Оба порядка получены настоящими кликами, в том числе первоначально закрытая B в828,647. Результат авторской проверки ниже не подменяет отдельные Technical/Visual QA или художественную приёмку Макса. A-01/B-01 и132 смешанных пикселя стыка сохраняются открытыми.

**После freeze CTO передал новый независимый FA-01:**14 уже видимых background-пикселей `[834,644,836,651)`, maxΔ19. Это точечное замечание к m2/v006; остальные132 mixed-пикселя не объявляются целиком фоном. Frozen-кандидат ниже сохранён как фактический результат без коррекции и повторного тестирования. Подробность и граница следующего входа — в последнем разделе.

## Точный замороженный результат

Открыть **`K:\Agents\R4D\Review\HO-TP-02\checkpoints\runtime-v003-art-v002\index.html`** в отдельном тестовом браузере. Никаких установок/сервера/сети не требуется. Заморожены12 файлов пакета и17 доказательств. После этого checkpoint упаковка/полировка во время чужой QA не выполняется; исправления — отдельной версией.

- PACKAGE_MANIFEST.json SHA-256 **`490f4d2c4c5ce993916a809e9ac5384e77912097ef9f0642b5964138e496b346`**.
- CHECKPOINT_MANIFEST.json SHA-256 **`9ca596939bd148a3dde33bb87a891b753da6098f754e184a38449c280b70e8e2`**.
- Полный конечный native RGBA обоих порядков SHA-256 **`7c8449ed03c837d16d46ad6f050583254299aa1787652d1619a1fb0d1baaf07c`**.
- Общий выбранный PNG v006 SHA-256 `fa8ba80cb24b5d6d6b8a1c846fa7f8e5502beabe9687c02d5b0c1ee81f7ca5ca`. Canvas соответствует его декодированным пикселям точно; PNG-кодирование механического canvas export может иметь другой file hash.

Активная копия по-прежнему `K:\Agents\R4D\Review\HO-TP-02\runtime\`; независимой QA передаётся именно frozen-каталог выше. Первый frozen `checkpoints/source-v001` не менялся: все4 хеша CHECKPOINT_MANIFEST повторно совпали при проверке сохранности, без повторного визуального ревью. Принятый HO-TP-01/source/release/URL не менялся и не пересобирался.

## Начало, норматив и передача данных

Фактический turn **`01a23298-8da9-7233-837a-cfd105601ac2`**, первая отметка **2026-12-01 17:13:18 UTC**. Проверены `gpt-6.1-sol`, effort `xhigh`, cwd `D:\dev\R4D`, branch `main`, стартовый HEAD `2b2b1d033f208d43e7b36c6891607790ffc82ea3`. Checkout Builder не менял.

Полностью прочитаны RUNTIME_INTEGRATION_TASK, CURRENT_PAIR_VISUAL_QA, TECHNICAL_QA_SCOPE, собственный ART_CONTRACT; затем адресный ART_TO_RUNTIME_HANDOFF_V002 и полный exact artist manifest. Действует карточка HO-TP-02 rev2/blob `5563a9f8e131b2e4825aea138f4bcafec61dcb42`; чтение ролей и исходного допуска сохранено из первого этапа. Новый owner gate не вводился.

Точный вход: **`K:\Agents\R4D\Review\HO-TP-02\art\art_handoff_manifest_v002.json`**, SHA-256 **`06b4faf7516a2f38d09697a19bbee9265e489903ee3e8b2bebfee81fad8c018d`**. Это полный handoff, не первый неполный manifest9f5a3828. Source C2 SHA-256 `f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e`,1672×941. Both=exact source; промежуточные изображения v003; общий final v006; visible masks v005; changed supports v006.

ART_BINDING.json — механический указатель exact полей states/visible_hit_masks/transitions в ограниченный интерфейс нового runtime, не новая художественная истина. Исходный manifest и PNG не редактировались. Packer проверил SHA/bytes/размеры12 выбранных файлов, source, identity манифеста и полный состав входа до записи runnable. Все origins0,0. Путь к Artist не сканируется в поисках последней версии; полный вход получен прямым сообщением CTO.

## Реализованное поведение

Four states: both, a_removed, b_removed, both_removed. A→B и B→A используют один целевой final. L0/255-маски читаются по яркости>=128, не PNGalpha; удалённые объекты масок не имеют. B initial698 пикселей, after A718; A263 пикселя и её геометрия после B та же. Runtime проверяет binary L, отсутствие hit-overlap исходных A/B, сохранность A после B, включение исходной B в новую и наличие реальной новой области. Никаких приблизительных прямоугольников, replacement alpha как ввода или старых HO-TP-01 патчей нет.

Переходы сериализованы200мс: дополнительный клик во время busy отвергается с событием TRANSITION, не ставится в гонку с новой маской B. Целевой state защёлкивается при принятом клике; snapshot отдельно показывает from/to/item/progress/busy, конечная маска начинает принимать ввод только после окончания. Повторно снятое не появляется до явного reset. Reset отменяет RAF и возвращает exact both.

Только реальные delta-пиксели blend-ятся между source/target изображениями. Каждая из4 выбранных transition L-масок попиксельно проверена на эквивалентность фактическому RGB delta и destination SHA. За support исходные пиксели текущего состояния не меняются, global fade нет. В конце буфер получает exact целевой растр. Согласованность художественного фона не выдумывается: диагностика явно выводит повторно изменившиеся пиксели и координаты вне binary hit без ложного приравнивания AA/contact support к object-only маске.

Полный fit1920×1080, source/work в том же масштабе, detail `[760,610,170,100]`, native1:1 сохранены. Сравнение read-only и не сбрасывает прогресс, view/zoom работают также во время перехода. Управление вне растра. Snapshot и sourcePoint/maskAt/contourAt/hitTest только наблюдают; QA-хуков, назначающих успешные состояния, нет.

## Фактическая авторская проверка

**2026-12-01 17:27:14 UTC**, установленный headless Chromium145.0.7632.6, viewport1920×1080/deviceScale1. Image/PNG вход настоящий; нет fake masks, mock-картинок или синтетических успешных state. Настоящая мышь, часы браузера управляются для воспроизводимых фаз RAF.

- Все4 видимые L-маски сопоставлены с независимым браузерным декодированием каждого пикселя: mismatch0/nonL0, counts263/698/718/263. Alpha255 присутствует на6293408 пикселях4 файлов; она не используется как hit. Runtime отдельно подтвердил20 новых пикселей B. CTO ранее проверил, что все20 исходно лежат под A; реальная source-точка828,647 проверена мышью в обеих доступностях.
- Первый клик828,647 вboth снял переднюю A, не B; после перехода та же точка сняла новую B. Обратный порядок:803,638 снял B, затем841,649 снял сохранившуюся A. Оба final равны друг другу и выбранному PNG по всем RGBA-каналам, maxError0.
- Пустые/неподвижные source-точки844,656 (борт),818,692 (ткань),883,641 (чужая правая булочка),760,680/900,675 (фон),1400,600 (море) не снимают объекты. После A точка837,648 — открытая корзина, а не B: не кликается. Повторный A_core после A, B_core после B и оба после final не дают респавна.
- Проверены все4 перехода: начало progress0 пиксельно равно предыдущему состоянию, средняя фаза около0,48 соответствует точному RGB blend, конец после224мс равен целевому PNG. differentChannels/maxError0, изменение вне exact transition support0 во всех измеренных фазах. Реальные start/middle/end crops сохранены.
- Reset из исходного, каждого одиночного и конечного состояний, reset на96мс перехода; повторный быстрый клик во время busy; source comparison после A и в середине перехода; native/detail/view без респавна. Второй B в828,647 действительно подобран в полном native1:1 после сравнения.
- Во всех измеренных кадрах вне ROI `[650,560,980,815)` изменённых пикселей0. В проверенных полосах переднего борта `[780,654,925,670)` и ткани `[755,670,930,785)` изменений0. Исходный both пиксельно равен C2. Финал меняет1340 source-пикселей.
- Console/page/request ошибок0, внешних HTTP(S)-запросов0. Полный финальный desktop и реальная полоса перехода B после A дополнительно осмотрены через view_image. Это авторский осмотр вывода, не независимый Visual QA и не принятие Макса.

| Переход | Exact изменённых пикселей | Из них вне binary hit | Support подтверждён |
| --- | ---: | ---: | --- |
| both→a_removed | 370 | 107 | да |
| both→b_removed | 970 | 272 | да |
| a_removed→both_removed | 1102 | 384 | да |
| b_removed→both_removed | 370 | 107 | да |

## Открытые художественные наблюдения

**ART PARTIAL и A-01/B-01 не сняты.** При втором B-подборе132 из370 пикселей, менявшихся при снятии A, меняются снова;238 уже открытых пикселей сохранены. Из этих132 —20 видимой новой B,112 вне консервативной binary B mask. Это не доказывает, что112 — чистый фон или тень; actual support включает смешанный стык/AA/context. Во втором A-подборе повторного изменения ранее изменённой B-области0.

Координатные примеры открытого стыка:830…835,y640;829…835,y641;828…834,y642. Полные examples есть в AUTHOR_CHECK.json/snapshot. CTO сообщил диагностические224/82/43 пикселя вне dilation B mask1/2/3px — они не превращены в автоматический PASS/FAIL. Расхождение не скрыто ни глобальным fade, ни дорисовкой кодом, ни переименованием в L1. Значение132 пикселей в реальном масштабе/переходе решают независимые Technical/Visual QA на frozen-кандидате.

Красота скрытой геометрии B и реконструкции плетения не доказывается общим final hash. Проверяются O2/O4/D2/A1 в границах карточки; L1/O1/дверцы/движение ткани/полный HO/универсальный рецепт не заявляются.

## Воспроизведение до freeze и дальнейшая граница

Для активной рабочей копии из `D:\dev\R4D`, до независимой QA:

```powershell
& .\experiments\hidden-object\HO-TP-02\runtime\pack.ps1
node .\experiments\hidden-object\HO-TP-02\runtime\integration-author-check.cjs
```

После freeze использовать только frozen HTML выше и отдельные независимые проверки. Во время них не перепаковывать активный вход, не запускать авторский повтор с записью доказательств поверх него. Отдельный INTEGRATION_REPORT хранится в repo вне самоссылочного manifest; BUILD_REPORT первого source-only этапа остаётся историей. Source-v001/его Git-версия и HO-TP-01 не изменены. Установок/сервера/деплоя/покупок нет.

## Точные файлы frozen-пакета

Пути относительно `K:\Agents\R4D\Review\HO-TP-02\checkpoints\runtime-v003-art-v002\`. Проверенные HTML/style/app/assets/binding/artist manifest не изменились при финальной упаковке документации. PACKAGE_MANIFEST.json фиксирует также12 выбранных исходных PNG; CHECKPOINT_MANIFEST.json связывает package/evidence с author-check.

| Файл | SHA-256 |
| --- | --- |
| index.html | `b603559252b2205eabb11ab96b8139713460e039980f8924bbe908c2206d660a` |
| style.css | `168825e97ab8321a06fae805b779eb7f0afcd02a677937ac02ec85d46c057a56` |
| app.js | `f04b2d518c1cc5d67a1ed429f584a7e83408b8c3812a48d7f97556b55202455f` |
| pack.ps1 | `be62c6358e170b940fc56b498e8cd1b78da9e7446b73e69de12b3fdb0bd90a1c` |
| author-check.cjs | `051c93cb0335712dd7ba098540c1cad8dc37aef5c5c0e2cc4edb35f904ac76b9` |
| integration-pending-check.cjs | `690c304b50f581f95837bae906bf97cd7a428d6317a175bfe041de5ab263cb69` |
| integration-author-check.cjs | `f2b0513d5cbd2d11d099200af567df43bd990a7f4f46907413f178ec35be3bbb` |
| README.md | `e59dfda0fd09a9c517f8cd27497bfdfa6660212457727d54495dd0f66f7df0e8` |
| ART_CONTRACT.md | `0aff504cca8e4be885dbcbc51870afe49a0aa8d5480074b0baa3c86d66b1916b` |
| assets.js | `250b0690c6bcffddb7195185350580885132db858a92ce56b462a20297084bad` |
| ART_BINDING.json | `49d1d0d6c7d974a96e69265d97e130354104032aa190b70de15c24d6fa77b24b` |
| ARTIST_MANIFEST.json | `06b4faf7516a2f38d09697a19bbee9265e489903ee3e8b2bebfee81fad8c018d` |

Доказательства внутри frozen/evidence:

| Файл | SHA-256 |
| --- | --- |
| evidence/AUTHOR_CHECK.json | `120a9d64fee553560bd71486a4f5dd7aa3caef6be8e6aa77e07e4914927e258d` |
| evidence/initial-full-1920x1080.png | `ca67b762b17700af5199732cd83ecaf1888d50d0b66a70800117c750abb77cc0` |
| evidence/both-removed-full-1920x1080.png | `cdfb2944ea964ed0251290f367fa6012ffd57a15fcae7e69bdbca7c927a051d8` |
| evidence/both-removed-from-real-A-B.png | `b1b996f2962acee579633209cc6506efdadef59b217127d7cfb1642fa119a475` |
| evidence/A-first-start.png | `7c8acfb20efb61af4c5ef8d6059daff1f7825e792b5ffb41ccae1f5a971041bc` |
| evidence/A-first-middle.png | `13284cc46ac34a272b7ce9b72790c93da280824641f46649bd383313e6e7eb31` |
| evidence/A-first-end.png | `baab5d1682b4c0b079c2f294ec15a9ba3d45f75d83c328e31c659c2f4256c62d` |
| evidence/B-after-A-start.png | `baab5d1682b4c0b079c2f294ec15a9ba3d45f75d83c328e31c659c2f4256c62d` |
| evidence/B-after-A-middle.png | `2aaca236f206de3ac9126417ee8d9b4ee3ca6a23d2876a39319012affc4776d0` |
| evidence/B-after-A-end.png | `3959ac5ec6a2da7943b05d2f3f7d451deeffcbe89256e01623adb70aff444cf4` |
| evidence/B-first-start.png | `7c8acfb20efb61af4c5ef8d6059daff1f7825e792b5ffb41ccae1f5a971041bc` |
| evidence/B-first-middle.png | `d6c6038f8fefd7d99bd786437fab7f723b6cf3ed5b0a4e1c78a7665646a8d485` |
| evidence/B-first-end.png | `03188ac8303d4c0c3ce91d5981794f8018cf034ffdd3b9da2411a66c601dcc63` |
| evidence/A-after-B-start.png | `03188ac8303d4c0c3ce91d5981794f8018cf034ffdd3b9da2411a66c601dcc63` |
| evidence/A-after-B-middle.png | `bbc5c2b2925ba3f5f8728bd36eee629d5fe4527bc9825d32ef49e8f3aba72630` |
| evidence/A-after-B-end.png | `3959ac5ec6a2da7943b05d2f3f7d451deeffcbe89256e01623adb70aff444cf4` |
| evidence/B-after-A-transition-4x.png | `de14d576fb47849a5891d699cd972255bd4601fcc1649069d5801fc5427a817e` |

## Учёт и STOP

Текущий turn:17:13:18 UTC первая конфигурационная проверка;17:21:02 UTC проверка нового кода в честном ART_PENDING; затем адресный полный handoff в той же работе, binding17:23:56 UTC, реальная author-check17:27:14 UTC, freeze17:31:03 UTC. Оценка активной работы этого turn около20минут, не точный таймтрек; с первым source-only этапом Builder HO-TP-02 около30минут. Интервалы HOLD не считаются активными. Пустого ожидания/цикла опроса Artist-каталога не было.

Генерационных вызовов Builder0. Artist сообщил3 встроенных вызова HO-TP-02; это не перенос старой8/20 квоты и не новое разрешение на вызовы. Не было новых ресурсов/API/библиотек/установок, найма/делегирования/subagents, обхода отказа инструментов, commit/push/deploy. Чужой WIP, исходный C2, Artist/CTO-файлы и принятый HO-TP-01 не менялись.

**Frozen runtime и полный отчёт переданы CTO. AUTHOR FUNCTIONAL CHECK PASS / ART PARTIAL / HOLD CTO до независимой приёмки. Дополнительные проверки/фоновые действия/полировка не запускаются.**

## Уточнение CTO: FA-01 после заморозки

1 декабря2026, адресное сообщение CTO; фиксация после17:34:46 UTC. Самостоятельный final-static Visual QA нашёл **FA-01:14 уже видимых background-пикселей в полуоткрытой рамке `[834,644,836,651)`, maxΔ19**. Это полученное независимое наблюдение, не новое измерение/визуальное ревью Builder. Оно уточняет открытый риск стыка: нельзя считать всю общую рамку или все132 mixed-пикселя чистым background.

По сообщению CTO Artist получил узкую техническую коррекцию общего final: сохранить только эти14 пикселей из a_removed, все остальные пиксели оставить exact v006; без новых генераций и без изменения старых пакетов. **Новый результат ещё не передан Builder.** До адресного handoff manifest v003 не выбирается и не подхватывается по имени/папке.

Текущий m2/v006 уже завершён и сохранён в `checkpoints/runtime-v003-art-v002`, package SHA `490f4d2c4c5ce993916a809e9ac5384e77912097ef9f0642b5964138e496b346`, checkpoint SHA `9ca596939bd148a3dde33bb87a891b753da6098f754e184a38449c280b70e8e2`. Это фактический frozen-кандидат с открытым FA-01, не исправленный общий final и не принятый продукт. Его runnable/evidence/manifests, исходный source-v001 и HO-TP-01 не менялись.

В этом follow-up изменены только пояснения INTEGRATION_REPORT. Код/механика/маски/контуры/art binding прежние; author-check, browser, packer, генерации и цикл опроса не запускались. Нового расхода/найма/commit/push/deploy нет.

**HOLD CTO до нового exact art-входа manifest v003.**
