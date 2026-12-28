# Архитектура

## Правила зависимостей

```text
UI / app → data adapters → project document
UI / app → domain → config + numeric utils
UI / app → exports ← domain results
app → UI view-models → UI feature renderers
app → UI controllers → DOM event/state orchestration
app → pure renderers → platform canvas/browser adapters → browser APIs
domain + exports ✕ DOM / window / localStorage
```

`src/domain` принимает все данные аргументами и возвращает новые структуры. Модули можно импортировать напрямую в Node-тестах. `src/data` отделяет чистый формат документа от browser storage. `src/exports` превращает готовые данные в SVG, HTML или PDF bytes без доступа к DOM.

`src/ui/view-models` формирует чистые project overview, warnings, details rows и strip statistics. `src/ui/features` содержит module card shell, shelf/drawer editors, details table, strip maps/cut checklist, nesting и preview lightbox. Feature-модули строят DOM и передают пользовательские действия наружу через callbacks; изменения project state остаются в composition layer. `src/ui/controllers` задаёт порядок save → sync fields → modules → calculated views и отдельно связывает core project/planning inputs.

`src/renderers/module-svg.js` и `src/renderers/labels.js` не обращаются к DOM/state: они получают материал, полочные зазоры и project data аргументами и возвращают SVG или draw-command models. `src/platform/canvas-renderer.js` выполняет эти команды на Canvas 2D; `src/platform/browser-io.js` остаётся границей для canvas creation, base64 decoding, file read, Blob download, print iframe, dialogs, scroll и animation frame.

`src/app.js` остаётся compatibility/composition layer: он хранит состояние, нормализует пользовательский ввод, связывает callbacks и координирует перерисовку. Расширенная деталировка, overrides, фильтры, сверление, полосы, нестинг и расчёт ящиков вызываются из domain-модулей. Nesting SVG, проектный PDF HTML, PDF-контейнер из JPEG-страниц и экспорт боковины SVG вызываются из `src/exports` на реальном production path.

`src/domain/nesting.js` сначала строит строгие manufacturing compatibility keys, затем в режимах `pairs`/`auto` превращает совместимые экземпляры в compound candidates. Candidate имеет bounding length `Σ(length членов) + toolDiameter × (N − 1)`, но после размещения разворачивается обратно в исходные placements с уникальными instance metadata. На листе отдельно хранится `compoundGroups[]` с bounding box, members и открытыми separators. Ветка `off` использует прежние одиночные candidates без compound-полей. `src/domain/nesting-settings.js` централизует безопасные defaults/migration для UI и schema-v2 state.

`src/exports/nesting-svg.js` формирует compound SVG в рекомендуемом порядке: `internal-cuts` раньше `work-contour`. Для группы создаётся один замкнутый внешний `<rect>`, а границы членов — открытые `<line>`. Сверление и metadata строятся из исходных member placements. Layer switches независимы; legacy renderer остаётся characterization-compatible для негруппированного вызова без явных layer options.

Критические event flows изолированы и связываются до planning/actions controllers: создание модулей — в `module-creation-controller.js`, переходы «Распил»/«Нестинг» — в `workspace-navigation-controller.js`, добавление пользовательской детали — в `custom-detail-controller.js`. Так ошибка необязательной feature-обвязки не может оставить основные кнопки без listener. Реальные `click`/`submit` события проверяются dependency-free event harness, включая повторное добавление модуля и оба перехода с возвратом.

«Распил» и «Нестинг» не открывают popup: контроллер синхронно меняет `state.activePage`, сохраняет состояние и переключает уже существующие DOM-секции. Поэтому `window.open`, popup blocker и async user-activation к этому сценарию не относятся.

Панель этих действий расположена в конце документа. Нижний scroll clearance у `.app-shell` является частью click-path контракта: кнопки должны целиком помещаться над browser chrome даже после раскрытия `<details>`, иначе клик по обрезанной нижней части может попасть в соседний `<summary>`.

ES modules требуют HTTP origin. Синхронный classic-script guard в `index.html` выполняется даже при `file://`: скрывает недействующий интерфейс и показывает launcher-инструкцию. `start-cabinet-master.command` поднимает сервер только из modular-папки на `127.0.0.1`.

Для пользователей `scripts/build-portable.mjs` собирает тот же authoritative module graph в IIFE classic bundle и объединяет CSS в `dist-portable/`. Portable HTML не содержит dev file guard. `build-manifest.json` детерминированно связывает SHA-256 исходников и выходных файлов; `check:portable` обнаруживает stale или вручную изменённый generated artifact.

Перед удалением прежних реализаций новые domain/export-функции были сопоставлены с ними на одинаковых данных. После подтверждения совпадения неиспользуемый legacy-код деталировки, полос, нестинга и вынесенных экспортов удалён из `src/app.js`.

## Автоматизированная browser-граница

`npm run test:dom` использует dependency-free event harness и проверяет mutation/callback contracts. `npm run smoke:browser` поднимает временный Node HTTP server и загружает приложение системным Chrome/Chromium в headless-режиме. CI запускает обе проверки; браузер не входит в зависимости приложения и на локальной машине задаётся через `CHROME_PATH`, если не найден в стандартном месте.

Следующая безопасная итерация — дальнейшее деление modal/export orchestration и расширение переносимого browser-сценария интерактивными событиями без дублирования уже покрытого controller harness.

Расчётные формулы нельзя менять во время структурного переноса. Любое изменение golden-результата оформляется отдельно.
