# Mountain King v1 — музыкальный пакет первого среза

Инструментальный срез «В пещере горного короля»: 12 тактов, 104 BPM, 4/4, **27.692308 секунды музыки** и короткий естественный хвост до 29.442308 секунды.

## Что передаётся runtime-команде

- `solo-events.json` — 76 сольных событий: высота, MIDI, ожидаемая атака и длительность. Встроенное автоматическое воспроизведение этих событий в пользовательской сессии запрещено.
- `accompaniment-events.json` — собственная трёхчастная аранжировка `pianoBass + pianoInner + timpani`. Сольной мелодии в ней нет.
- `instrument.json` — многозонный реальный Baroque Alto Recorder из VCSL: отдельные short и hold samples, `AudioBufferSourceNode.playbackRate`, отпускание через GainNode. Осциллятора нет.
- `manifest.json` — источники, лицензии, локальные пути, размеры и SHA-256 всех файлов передачи, кроме самого manifest.
- На `K:`: Web-ready MP3 сопровождения и сольных сэмплов, lossless WAV сопровождения и два явно помеченных QA-only reference render.

Основной файл сопровождения:

`K:\Agents\R4D\Music-Performance-01\music\package\mountain-king-v1\accompaniment\mountain-king-accompaniment-v1.mp3`

Корень sample-инструмента:

`K:\Agents\R4D\Music-Performance-01\music\package\mountain-king-v1\solo\`

Файлы из `qa-reference-only/` нужны только для проверки соответствия нот и баланса. Подключать их к пользовательской сессии нельзя: это было бы скрытым автосоло.

## Источники и права

- Ноты: Edvard Grieg, public-domain редакция Mutopia `Mutopia-2013/12/07-1888`, исходное издание The University Society, 1918. Pinned source: <https://raw.githubusercontent.com/MutopiaProject/MutopiaProject/2144afd6f52d56c5b6995b8b589ef1268b3139f0/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly>.
- Сэмплы: VCSL, CC0-1.0; web-конверсия pinned commit `62296c0b7916f273b623513c74b140aa7b9696ee`.
- Аранжировка сопровождения и перенос сольной линии в рабочий регистр recorder сделаны для этого пакета.
- Обязательной атрибуции нет. Добровольный credit: Edvard Grieg; Mutopia/Coyau; Versilian Studios/Sam Gossner.

## Сборка

Нужны Python 3, NumPy и SoundFile. Команда из корня репозитория:

```powershell
python experiments\music-performance\MUSIC-PERFORMANCE-01\music\mountain-king-v1\build_package.py `
  --repo-root . `
  --external-root 'K:\Agents\R4D\Music-Performance-01\music\package\mountain-king-v1' `
  --vcsl-root 'K:\Agents\R4D\Music-Performance-01\music\sources\instruments\VCSL-opus-62296c0' `
  --mutopia-source 'K:\Agents\R4D\Music-Performance-01\music\sources\mountain-king\mutopia\Dans_l_antre_du_roi_de_la_montagne.ly'
```

Проверка всех SHA-256, декодирования звука, частоты, каналов, длительности, отсутствия пустого вывода и разделения accompaniment/solo:

```powershell
python experiments\music-performance\MUSIC-PERFORMANCE-01\music\mountain-king-v1\validate_package.py `
  experiments\music-performance\MUSIC-PERFORMANCE-01\music\mountain-king-v1
```

## Граница результата

Пакет подтверждает данные, разрешённые материалы, реальный sample-based звук и отдельное сопровождение. Он ещё не подтверждает интеграцию с touch-вводом, мобильную задержку, Web Audio scheduling внутри runtime или музыкальное удовольствие Max. `runtime/` этим Builder не изменялся.
