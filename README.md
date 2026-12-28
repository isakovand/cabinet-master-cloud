# Cabinet Master — исходники v88

Копия исходников опубликованной версии 88 (коммит Sites `96e5722` от 25.12.2026), созданная для самостоятельной разработки в GitHub.

- `dist-portable/index.html` — готовая автономная версия без сервера; откройте в браузере.
- `src/`, `assets/`, `index.html` — общие исходники расчётов и интерфейса.
- `web/` — облачное приложение Vinext/Cloudflare D1; содержит схему БД, миграции, серверные маршруты и тесты, но не рабочую БД.
- `web/.env.example` — шаблон; реальные пароли, ключи, токены и пользовательские данные в копию не включены.
- В `web/.openai/hosting.json` убрана привязка к существующему рабочему сайту. Для отдельной публикации потребуется зарегистрировать свой экземпляр и настроить отдельную БД и секреты. Коммиты в этот GitHub не публикуются автоматически в прежний сайт.

Корневые команды: `pnpm install --frozen-lockfile`, `pnpm run check`, `pnpm run build:portable`. Для облачной разработки: `pnpm --dir web dev`. Актуальный вход облачной версии основан на собственных аккаунтах и сессиях D1; для администратора нужны `ADMIN_LOGIN` и `ADMIN_PASSWORD_PHC` из локального окружения, а не Clerk. См. серверный код и миграции.

---

# Cabinet Master — modular edition

Корневые `src/`, `assets/css/` и `index.html` являются общим authoritative source для portable- и cloud-сборок. Generated-файлы вручную не редактируются.

## Cabinet Master Cloud

В `web/` находится Sites/Vinext-приложение с личным кабинетом, собственной аутентификацией, D1-библиотекой проектов и optimistic autosave. Оно повторно использует корневую DOM-разметку и `src/`, но весь сетевой код остаётся внутри `web/`, поэтому portable-бандл не содержит `fetch()`.

Локальный запуск:

```sh
pnpm install
cd web
pnpm dev
```

Для локальной серверной версии используйте отдельную D1 и шаблон `web/.env.example`; реальная база и учётные данные не входят в репозиторий.

Проверки облачного приложения:

```sh
cd web
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

После изменений корневого `src/`, CSS, `index.html`, package/lockfile или portable build scripts обязательно запустите `npm run build:portable` и закоммитьте обновлённый `dist-portable/` вместе с исходниками.

## Запуск для пользователя без сервера

Откройте `dist-portable/index.html` двойным кликом. Это готовая переносимая версия: весь JavaScript собран в classic bundle, CSS также собран локально; ES module imports, `fetch` и сервер ей не нужны. Папку `dist-portable` можно целиком перенести на другой Mac/PC и открыть в Safari, Chromium или Яндекс Браузере.

После изменения исходников дважды нажмите `Build Portable.command`. Launcher сам установит единственную build-зависимость `esbuild`, если она ещё не установлена, пересоберёт `dist-portable` и проверит hash-manifest. Bundle вручную редактировать нельзя: authoritative source находится в `src/`, `assets/css/` и `index.html`.

То же из терминала:

```sh
npm install
npm run build:portable
npm run check:portable
```

`check:portable` сравнивает детерминированные SHA-256 исходников и выходных файлов с `dist-portable/build-manifest.json`; устаревшая или вручную изменённая сборка завершает CI ошибкой.

## Запуск для разработки

На macOS самый простой способ — дважды нажать `start-cabinet-master.command` в этой папке. Откроется браузер; окно Terminal нужно оставить открытым до завершения работы.

Либо запустите любой статический HTTP-сервер вручную:

```sh
python3 -m http.server 8080
```

Затем откройте `http://127.0.0.1:8080`. Прямое открытие корневого `index.html` через `file://` не может загрузить ES-модули в Safari/Chromium из-за browser security/CORS и поэтому показывает инструкцию. Для запуска двойным кликом предназначен именно `dist-portable/index.html`.

У приложения нет runtime-зависимостей. Для пересборки и проверок требуется Node.js 20+; `esbuild` используется только на этапе сборки:

```sh
npm test
npm run test:golden
npm run test:dom
npm run build:portable
npm run check:portable
npm run check
```

Загрузочный browser smoke запускается командой `npm run smoke:browser`. Скрипт не устанавливает браузер: он использует системный Chrome/Chromium (или путь из `CHROME_PATH`).

## Структура

- `index.html` — интерфейс и HTML-шаблоны;
- `start-cabinet-master.command` — macOS launcher локального HTTP-сервера без установки зависимостей;
- `Build Portable.command` — macOS launcher воспроизводимой portable-сборки;
- `dist-portable/` — generated self-contained output для запуска двойным кликом через `file://`;
- `assets/css/` — точка входа стилей и слои базовых/компонентных стилей;
- `src/domain/` — чистые расчёты базовой/расширенной деталировки, overrides, сверления, ящиков, полос и нестинга;
- `src/data/` — формат документа проекта и browser storage adapter;
- `src/ui/view-models/` — чистые модели представления для project overview, details table и strip statistics;
- `src/ui/features/` — DOM-renderers project overview, module/shelf/drawer editors, details, strip maps/checklist, nesting и preview lightbox с callback-контрактами;
- `src/ui/controllers/` — orchestration перерисовки и изолированные bindings полей проекта/раскроя;
- `src/ui/` — общий DOM-контракт, escaping и bootstrap;
- `src/renderers/` — чистые module SVG и draw-command models этикеток;
- `src/platform/` — тонкие browser IO и canvas adapters для file read, download, dialogs, scrolling, print iframe и выполнения draw commands;
- `src/exports/` — чистые генераторы nesting SVG, HTML-содержимого проектного PDF, JPEG-to-PDF и CNC SVG боковины;
- `src/app.js` — совместимый UI-адаптер и ещё не выделенные feature-renderers;
- `tests/fixtures/` и `tests/golden/` — входные проекты и зафиксированные расчётные результаты;
- `scripts/check.mjs` — syntax check и проверка локальных ссылок/imports.
- `scripts/build-portable.mjs` / `check-portable.mjs` — classic JS/CSS build и контроль актуальности по SHA-256 manifest.

## Данные и совместимость

Проекты сохраняются в envelope schema v2 (`type`, `version`, `appVersion`, `exportedAt`, `data`). При первом чтении прежнего raw-state или файла v1:

1. исходная строка сохраняется в `cabphp-state-v2:legacy-backup`;
2. данные мигрируют в v2;
3. повреждённые и будущие версии не перезаписываются.

Импорт старых `.cabphp.json` сохранён. PDF, этикетки, SVG, деталировка, карты полос и нестинг остаются браузерными функциями без backend.

### Составной нестинг

В параметрах нестинга доступны режимы `Выключены`, `Только пары` и `Авто`. Старые проекты и новые проекты по умолчанию используют `Выключены`, поэтому прежняя раскладка сохраняется до явного включения. `Авто` объединяет до 4 (настраивается от 2 до 12) строго совместимых одинаковых деталей последовательно вдоль длины листа. Между готовыми деталями резервируется один диаметр инструмента; открытая линия разделения проходит по центру этого зазора.

Совместимость включает материал, толщину, размеры с допуском 0,01 мм, generated detail ID/назначение, ориентацию/направление волокон, кромку и полную схему сверления. Разные детали не смешиваются. В SVG по умолчанию включены граница листа, единый внешний рабочий контур группы, внутренние линии разделения/реза и сверление; индивидуальные legacy-контуры и подписи выключены. Кнопка «SVG без линий реза» создаёт отдельный файл без внешних, внутренних и индивидуальных контуров, не меняя сохранённые настройки.

## Golden-тесты

Fixtures покрывают пустой проект, шкаф, мойку, индукцию, «чебурашку», DTC/Grass, overrides, исключения, сверление, пользовательские данные, раскрой, обычный и составной нестинг. Characterization-тесты фиксируют nesting/PDF exports, compound accounting/геометрию/SVG layers, module SVG, label pages/draw commands, details rows, strip grouping/checklist transitions, module/shelf/drawer markup и другие view-models интерфейса. Минимальный DOM event harness проверяет controllers без jsdom, а adapter contract tests — browser/canvas side effects. Изменять golden-ожидания следует только при намеренном изменении формулы или формата с описанием причины в commit/PR.

Подробнее: [архитектура](./docs/architecture.md), [формулы деталей](./docs/calculation-formulas.md), [формат проекта](./docs/project-format.md), [проверка вручную](./docs/manual-smoke.md).

`.github/workflows/ci.yml` — готовый workflow для случая, когда эта изолированная папка используется как корень отдельного репозитория. В текущем родительском проекте он намеренно не активируется, поскольку изменения за пределами новой папки запрещены.
