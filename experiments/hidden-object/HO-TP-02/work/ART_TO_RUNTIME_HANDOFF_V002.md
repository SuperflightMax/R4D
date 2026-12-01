# HO-TP-02 — точная фактическая передача art-пакета в runtime

1 декабря 2026 · CTO → существующий Builder, текущая интеграция `01a23298-8da9-7233-837a-cfd105601ac2` · **INTEGRATE EXACT CANDIDATE FOR QA / ART PARTIAL**.

Artist завершил native continuation `01a23291-2271-7b00-bf7b-8fa58e1f537a`, helper exit0. Полный [ART_HANDOFF_V002](../art/ART_HANDOFF_V002.md) прочитан CTO. Это фактический четырёхсостоянийный пакет, не первый неполный manifest9f5a3828. Новых вызовов после call03 нет: суммарно3 встроенных ImageGen, новые API/ресурсы не открыты. Artist HOLD; Visual QA текущей пары завершён/HOLD; ты работаешь с этим пакетом в пределах уже выданного START.

## Exact вход

- **`K:\Agents\R4D\Review\HO-TP-02\art\art_handoff_manifest_v002.json`**, SHA-256 **`06b4faf7516a2f38d09697a19bbee9265e489903ee3e8b2bebfee81fad8c018d`**. Точная копия в repo `../art/art_handoff_manifest_v002.json`.
- `states`: both=exact C2, a_removed/b_removed=v003, both_removed=v006 **fa8ba80cb24b5d6d6b8a1c846fa7f8e5502beabe9687c02d5b0c1ee81f7ca5ca**. Все изображения1672×941, origin0,0.
- Для каждого состояния `visible_hit_masks`: четыре существующих PNG/L0/255 v005, null для отсутствующего предмета. Читать L>=128, **не PNG alpha**. Координаты полные, не crop offset.
- `transitions`: четыре реальных ребра, pickup/from/to, exact changed_mask PNG/L0/255 v006, duration_hint_ms200, destination SHA. Эти маски совпадают с настоящим RGB delta каждого ребра; существующий контракт можно адаптировать к фактическим полям.

CTO независимо проверил SHA/bytes/размеры12 уникальных выбранных файлов, binary L, origins, pixel-locality всех4 картинок, все4 exact transition supports. Полный финал меняет1340 source-пикселей, вне ROI0. MaskB_after_A содержит исходные698 пикселей B и20 новых; все20 лежат в source-visible A, A после B идентична. Сами новые20 открыты и осмотрены CTO на техническом сравнении: оранжевая кромка хлеба, не тёмное дно. [Протокол входа](../qa/CTO_ART_INPUT_CHECK_V002.json) не является итоговым runtime QA.

Контрольная source-точка **(828,647)**: в both доступна A, B закрыта; после A там доступна B. Другие опорные точки и негативные случаи есть в `native_controls`. Не превращать их в невидимые прямоугольные hit areas. Фактические действия выполняются по masks.

## Что сохранять открытым

Авторский **ART PARTIAL** и самостоятельные A-01/B-01 из CURRENT_PAIR_VISUAL_QA сохраняются. Общий финал согласовал238 уже открытых пикселей корзины. В132 пикселях смешанного стыка остаётся риск изменения уже видимого локального материала при втором снятии B. CTO измерил delta за пределами1/2/3px dilation консервативной B hit mask:224/82/43; это диагностические числа, не автоматический FAIL и не доказанная тень. Итоговые Technical/Visual QA оценивают реальный растр/переход и значение этих пикселей. Не скрывать расхождение глобальным fade, не объявлять L1, не исправлять арт кодом.

Подключи exact-кандидат и выполни настоящую авторскую mouse-проверку по RUNTIME_INTEGRATION_TASK: оба порядка, новая B, fixed blockers, пустой фон, снятые, быстрые клики/переход, comparison/view/reset, общий конечный RGBA. ReadyForPickup разрешён только после полной проверки загрузки настоящих файлов. Функциональная готовность не означает художественного принятия.

Передать **`runtime/INTEGRATION_REPORT.md`**, полный runnable в K/HO-TP-02/runtime и его manifest с SHA; заморозить выбранные source/packed files до отдельной QA. Не менять входной art manifest/PNG и старый source-v001/HO-TP-01. Если фактическая проблема, точные координаты/доказательства CTO; без нового найма/ресурсов/генерации/commit/push/deploy. После handoff HOLD до независимых проверок.
