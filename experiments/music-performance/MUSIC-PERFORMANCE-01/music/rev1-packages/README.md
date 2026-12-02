# MUSIC-PERFORMANCE-01 rev1 — полный музыкальный handoff

Ровно три независимых package ID:

1. `r4d-music-mountain-king-rev1` — «В пещере горного короля»;
2. `r4d-music-rondo-alla-turca-rev1` — Rondo alla turca;
3. `r4d-music-wellerman-rev1` — Wellerman; exact MusicXML скачан и проверен, поэтому fallback на Jingle Bells не понадобился.

Во всех трёх пакетах есть два фиксированных музыкально пригодных темпа, два контрастных CC0 sample-based тембра (`Baroque Alto Recorder` и `Hohner Special 20 C Harmonica`), два характера release (`articulated`, `natural`), отдельное сопровождение без сольной мелодии и точный Web Audio handoff умеренных early reflections. Осциллятора, пищалки и автоматически звучащей сольной партии нет.

Большие файлы находятся только под:

`K:\Agents\R4D\Music-Performance-01\music\package\<package-id>\`

Исходные ноты и CC0-сэмплы находятся только под:

`K:\Agents\R4D\Music-Performance-01\music\sources\`

## Сборка

Нужны Python 3, NumPy и SoundFile. Из корня репозитория:

```powershell
python experiments\music-performance\MUSIC-PERFORMANCE-01\music\rev1-packages\build_packages.py `
  --repo-root . `
  --external-music-root 'K:\Agents\R4D\Music-Performance-01\music'
```

Сборка не скачивает материалы и не расширяет rights gate: она требует уже сохранённые exact PD/CC0-источники, перечисленные в manifest. Каждый WAV/MP3 создаётся с измеренным статическим master gain. Limiter, compressor и waveshaper не используются.

## Проверка

```powershell
python experiments\music-performance\MUSIC-PERFORMANCE-01\music\rev1-packages\validate_packages.py `
  experiments\music-performance\MUSIC-PERFORMANCE-01\music\rev1-packages
```

Проверяются SHA-256, декодируемость, stereo/44.1 kHz, длительности 20–30 секунд, два tempo/timbre/release варианта, разделение solo/accompaniment, peak/headroom и запрет QA-reference в runtime.

## Интеграционная граница

- `solo-events.json` разрешено планировать только от пользовательского ввода.
- `accompaniment-events.json` и готовые accompaniment MP3/WAV не содержат сольной партии.
- `qa-reference-only/` запрещён в runtime: это только проверка нот и суммарного headroom.
- Рекомендованные gains и измерения находятся в `render-report.json`; не заменять их скрытым limiter.
- Умеренный on/off spatial-эффект описан в `spatial-processing.json` и собирается только из native Web Audio nodes, без IR и без генератора звука.
- Этот handoff подтверждает техническую музыкальную корректность, но не подменяет оценку удовольствия и вкуса Max.
