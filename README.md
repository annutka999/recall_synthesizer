# RECALL

Веб-синтезатор воспоминаний в виде винтажной камеры. Мелодия здесь это воспоминание, а воспоминание это фотография на экране камеры: шестнадцать колонок кадра равны шестнадцати шагам мелодии. Нота слабеет, и её колонка расплывается. Нота забыта, и на её месте остаётся красный призрак. Нота закреплена, и колонка остаётся резкой. Забытое не исчезает, а становится остаточным следом и окрашивает гармонию.


## Камера как инструмент

Всё управление находится на корпусе камеры.

| Орган камеры | Функция |
| --- | --- |
| Кольцо фокуса | Distance (дальность) |
| Кольцо диафрагмы | Tension (напряжение) |
| Диск экспозиции | Color (цвет, лад) |
| Диск ISO | Dust (зерно, треск) |
| Диск выдержки | Drift (дрейф нот) |
| Диск «возраст плёнки» | Fade (скорость забывания) |
| Кнопки I, II, III | выбор голоса (клик) и громкость (перетащить вверх/вниз), три малых диска меняются под голос |
| Спуск | Capture: записать сыгранное в память |
| Рычаг перемотки | Advance: новая память (seed) |
| Диск режима | Tender, Restless, Fragment |
| Переключатель A / M | Auto (играет партитура) или Manual |
| Вспышка | Flash: акцент и белый кадр |
| Forget, Recall, Dissolve | забыть, вернуть, растворить |
| Reread, Freeze, Pin all | повтор, удержать аккорд, закрепить все ноты |
| Колесо с цифрами | главы партитуры, в центре Play |
| Rec, Stop | запись WAV, сброс |
| Экран | фотография и ноты: клик пишет ноту, Shift закрепляет, правая кнопка стирает |
| Плёнка внизу | по кадру на каждый такт: контактный лист исполнения |


## Структура

```
recall/
├── .github/workflows/build.yml   сборка и публикация на GitHub Pages
├── bun.config.dev.js / bun.config.prod.js
└── src/
    ├── index.html / index.js / index.css
    ├── fonts/  images/
    ├── stylesheets/   vars.css, reset.css, fonts.css, page.css, camera.css
    └── javascript/
        ├── main.js            сборка: запуск звука, экран, подсказки
        ├── utils.js
        ├── music/             theory, themes, memory (модель памяти), score (партитура 4:00)
        ├── audio/             engine (голоса и цепочки), sequencer (такт), recorder (WAV)
        ├── performance/       state, stage, actions, conductor, glide, easing, keyboard
        ├── ui/                camera (корпус), dials (диски), lcd (ноты на экране), emotion
        └── visual/            photograph (экран), scenes (три кадра), prints (отпечатки и плёнка)
```

Классы по BEM с заглавной буквы: `Block__element`, `Block--modifier`.

## Голоса

| Голос | Роль | Цепочка |
| --- | --- | --- |
| IMPRINT | то, что было пережито | FM-колокол → Vibrato → Filter → Chorus → Channel |
| RECONSTRUCTION | возвращение, навязчивость | пила, ритм по Евклиду → BitCrusher → Distortion → Tremolo → Filter → Channel |
| RESIDUE | эмоциональный след | пад из толстой пилы → AutoFilter → Chorus → Widener → Channel, плюс саб |

Битовое дробление в RECONSTRUCTION сделано через WaveShaper, а не Tone.BitCrusher: тому нужен AudioWorklet, который не грузится с `file://`.

Плюс канал GRAIN: шипение, треск, нарастания и удары. Все каналы идут через общие Reverb и Delay в мастер (Compressor → Filter → Limiter).

## Управление

| Клавиши | Действие |
| --- | --- |
| Space | Play / Pause |
| 1–6 | главы |
| Q W E R T Y U I O | Forget, Recall, Dissolve, Reread, Advance, Freeze, Pin all, Capture, Flash |
| Z X C V B N M , . / | играть мелодию |
| ← → ↑ ↓ | диски экспозиции и диафрагмы |
| A S / D F | Fade −/+ и Drift −/+ |
| Esc | сброс |

