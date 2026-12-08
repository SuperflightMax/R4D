# LIVE-DISCO-01 · v006 — подготовка публикации

Подготовка ниже сохранена как история. Публикация впоследствии выполнена по адресному техническому продолжению CTO и финальному узкому QA PASS на commit `f401934d`; фактический результат и receipts — [DELIVERY-V006.md](DELIVERY-V006.md). Для выполнения использованы `qa_reference` / `qa_verdict` и актуальная серверная база; первоначальная граница ожидания снята этим продолжением.

**PREPARED / WAIT_FOR_QA_AND_CTO_TECHNICAL_CONTINUE.** Это подготовленный пакет и локальная проверка сценария. Удалённая загрузка, переключение root, reload и публикация v006 не выполнялись.

Кандидат не менялся: source `929d3ab732f6ef93f52dc96a9156c907f8a191cb`; MP4 SHA-256 `f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5`, 4698234 байта. `CANDIDATE-V006.md` и сопроводительная выдача уже доставлены commit/push `b337fe600f64a6ddd31a7eb6169b4832386216b9`.

## Трёхфайловый пакет

`K:\Agents\R4D\Live-Disco-01\versions\v006\review-package\`:

| Файл | Байт | SHA-256 |
|---|---:|---|
| `index.html` | 1031 | `901338b9a46eb77220a77c6c54417e35f0b5129cd7c892844ba00efb528d555c` |
| `live-disco-v006.mp4` | 4698234 | `f07ed832ef8f2bd9ff600ca69fb17e9582aaa715c7a04be988221a89f4a109e5` |
| `poster.png` | 2590792 | `1d23dfccf498fe6755b52e5f62d3aa12aca6655c7211826ac31a354783845748` |

Плеер — отдельный `review-v006.html`, без iframe, с обычными controls/loop/muted/playsinline, полным кадром и скачиванием exact MP4. Обложка извлечена FFmpeg из самого зафиксированного MP4 при 0.3 s; анимация/арт не перерендеривались и не менялись.

Архив: `K:\Agents\R4D\Live-Disco-01\versions\v006\delivery\live-disco-v006.tar.gz`, 7287495 байт, SHA-256 `33722c59f73e81fa13039a4daa4e59e41c8a00229f9cc196c3058037ece9d474`.

## Отдельный сценарий v006

`publish-review-v006.py` использует существующий общий lock `/run/lock/superflight-domain-split.lock`, штатные inventory/atomic-switch helpers и новый immutable root `/srv/superflight-review/releases/r4d-live-disco-01-v006-f07ed832`. Целевой leaf — `review/r4d/live-disco-01/v006`. Это будущие пути, не подтверждение выкладки.

Сценарий заменяет уже существующие Live Disco articles: две копии в общем каталоге и одну в R4D. Новые карточки не добавляются. Все три строятся из одной записи; основная ссылка/скачивание ведут на v006, история — на прежнюю v005. В R4D обновляется подпись существующего якоря. Остальной HTML проверяется побайтно после исключения только принадлежащих Live Disco карточек/подписи. При неожиданном количестве карточек или более новой версии сценарий останавливается.

При будущей активации новый release копируется из **свежего действующего server root**, а не из сохранённых локальных HTML. Все старые файлы, включая v005, сохраняются с хешами/владельцами/правами; допустимые изменения — два каталога и три новых файла. Проверяются прежний manifest и защищённые конфигурации. Изменяется только литерал root существующего Review snippet, с `nginx -t`, graceful reload, коротким ожиданием готовности worker и exact публичными проверками. Guarded rollback отказывается перекрывать позднейший release и сохраняет metadata snippet. Старые `review.html` / `publish-review.py` v005 оставлены неизменными.

## Выполненная локальная проверка

Два текущих публичных каталога прочитаны обычными GET для локальной подготовки; никаких SSH/SCP/записей на сервере не было. В `versions\v006\delivery\baseline-public\` сохранены входы, хеши и две полученные preview-копии.

```text
python publish-review-v006.py RELEASE-SPEC-V006.template.json K:\Agents\R4D\Live-Disco-01\versions\v006\delivery\live-disco-v006.tar.gz --catalog-dir K:\Agents\R4D\Live-Disco-01\versions\v006\delivery\baseline-public --preview-date 2026-12-08
```

Результат: LOCAL_PREPARATION_ONLY; ровно три обычных файла, все размеры/SHA совпали; player ссылается на v006 MP4 и poster; три существующие карточки обновлены; остальной HTML неизменен. Все входы `CANDIDATE.json`, exact MP4 и старые v005 templates повторно проверены без изменения. `--activate` не запускался.

## После PASS и технического продолжения CTO

В рабочей копии `RELEASE-SPEC-V006.template.json` заполнить фактические QA/CTO references, актуальную клиентскую дату публикации и **свежие** `previous_root`, manifest/snippet SHA из штатного read-only preflight. Статус рабочей копии — `READY_AFTER_QA_AND_CTO_CONTINUE`. Незаполненный template не активируется. Сохранённые здесь публичные HTML не считаются server-root baseline.

Только после этого — обычная доставка архива/сценария на Review host и явный `--activate` по техническому продолжению CTO. Здесь работа остановлена до этой границы. STATE.md, MAX-REVIEW-V005.md и QA-V006.md не менялись.
