# RECALL

Веб-синтезатор воспоминаний в виде винтажной камеры. Мелодия здесь это воспоминание, а воспоминание это фотография на экране камеры: шестнадцать колонок кадра равны шестнадцати шагам мелодии. Нота слабеет, и её колонка расплывается. Нота забыта, и на её месте остаётся красный призрак. Нота закреплена, и колонка остаётся резкой. Забытое не исчезает, а становится остаточным следом и окрашивает гармонию.

Версия 2.1 (прототип звука на структуре второго модуля).

## Как запустить

```bash
curl -fsSL https://bun.sh/install | bash   # один раз
bun install
bun run dev      # http://localhost:3000
bun run build    # сборка в dist
```

Звук включается по первому клику (Play).

Файл `src/index.html` напрямую из папки не откроется: браузер не запускает модули с `file://`, а `tone` подключается как пакет. Нужен `bun run dev` или любой локальный сервер. Для показа без Bun есть отдельный `recall-preview.html`: весь код, Tone и шрифты в одном файле, открывается двойным кликом.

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

## Шрифты

Заголовок и гравировка набраны шрифтом с засечками. Пока стоит запасной стек (Cormorant Garamond, затем системные Hoefler Text, Baskerville). Чтобы подключить Cormorant Garamond:

1. Скачать семейство на fonts.google.com (Cormorant Garamond, начертания Light, Regular, Medium, SemiBold, Italic).
2. Положить файлы `.woff2` в `src/fonts/`.
3. Добавить в `src/stylesheets/fonts.css` блоки `@font-face` с путями к этим файлам.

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

## Партитура на 4 минуты

80 тактов по 80 BPM, шесть глав: I Imprint, II Clarity, III Return, IV Intrusion, V Residue, VI What remains. Перед каждым Recall в партитуре стоит удар забвения (Forget), поэтому возвращаются 7–9 фрагментов, а не ноль. AUTO играет партитуру сам, любую ручку можно взять. MANUAL оставляет всё исполнителю.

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

## Новый релиз

```bash
git add .
git commit -am "Changes"
git checkout gh-pages
git merge main
git push origin gh-pages
```
