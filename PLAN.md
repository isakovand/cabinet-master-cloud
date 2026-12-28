# Cabinet Master Cloud — план реализации

## Цель и зафиксированные решения

Сохранить текущий vanilla/portable Cabinet Master и добавить рядом облачный Sites-интерфейс с личными кабинетами компаний, входом по email и паролю, библиотекой проектов и автосохранением между устройствами.

- Sites-проект живёт только в `web/`. Корневой `index.html` остаётся точкой входа portable-приложения и не попадает под Vite root.
- `web/` создаётся с D1, но без add-on `auth`: этот add-on предназначен для ChatGPT/SIWC, а продукт использует Clerk.
- Clerk подключается через `@clerk/backend`; `@clerk/nextjs` middleware не используется, потому что Vinext находится на beta-ветке совместимости.
- Один Clerk user соответствует одному изолированному аккаунту компании. Аккаунты создаются администратором в панели Clerk в invite-only режиме; клиент подтверждает email и задаёт пароль.
- `CloudProjectStore` и весь код с `fetch()` находятся в `web/` и не импортируются из `src/app.js` или любого другого файла portable dependency graph.
- `dist-portable/` остаётся версионируемым generated artifact. При любом изменении хэшируемых portable-источников его нужно пересобрать и коммитить вместе с исходниками.
- R2 не используется. Документы и метаданные хранятся в D1; локальный браузерный storage используется только для portable-состояния и аварийных cloud-черновиков.

## Этап 0 — история и воспроизводимый baseline

1. Работать в `cabinet-master-modular/`, а не в родительской папке.
2. Создать здесь Git-репозиторий и `.gitignore` для `node_modules`, временных файлов, `.env*` и build-кэшей. `dist-portable/` не игнорировать.
3. До первой структурной правки выполнить:
   - `npm run check`;
   - `npm run build:portable`;
   - повторно `npm run check`.
4. Проверить, что baseline содержит 98 проходящих тестов и актуальный `dist-portable/build-manifest.json`.
5. Сделать отдельный baseline-коммит со всеми исходниками и четырьмя файлами `dist-portable/`. После этого каждый этап выполнять отдельным небольшим коммитом.

Критерий выхода: есть чистая Git-история, из которой можно восстановить исходное portable-приложение без облачного кода.

## Этап 1 — риск-спайк: vanilla-редактор внутри Vinext/RSC

Это первый продуктовый этап. До Clerk, D1, кабинета и API нужно доказать, что существующий редактор корректно поднимается внутри `web/` без переписывания DOM-приложения.

### 1.1. Каркас Sites

1. Создать Vinext/Sites scaffold в пустом `web/` закреплённой версией `@openai/create-sites@0.2.0`, подключив только D1.
2. В `web/` должны находиться собственные `package.json`, `app/`, Vite/Vinext config, `.openai/hosting.json`, локальные env-примеры и будущий `dist/`.
3. Добавить `web/` в существующий pnpm workspace и сохранить единый корневой lockfile. Не переносить и не переименовывать корневой `index.html`.
4. Vite root и Sites build root явно направить в `web/`, чтобы Vite никогда не выбирал корневой `index.html` как свою entrypoint.

### 1.2. Монтаж существующего редактора

1. Добавить временный маршрут `/spike/editor` и client-компонент `EditorHost`.
2. На build/dev-шаге извлекать редакторную body-разметку из корневого `index.html` в generated-модуль внутри `web/`. Исходной и единственной редактируемой копией разметки остаётся корневой `index.html`; generated-файл не править вручную.
3. `EditorHost` сначала вставляет всю разметку редактора в DOM, и только после commit/mount выполняет динамический импорт web-сборки существующего `src/app.js`.
4. Это использует текущий контракт без рефакторинга: `onDocumentReady()` при `readyState !== "loading"` синхронно вызывает bootstrap, а `collectElements()` находит уже вставленные элементы через глобальный `document`.
5. Вход в редактор и возврат в кабинет должны быть full-document navigation через обычные `<a href>`, а не soft navigation. Это гарантирует повторное выполнение side-effect entry module после возврата на маршрут и исключает проблему module cache.
6. Web-сборка может импортировать существующие `src/`, `assets/css/` и `index.html` только на build-time. Никакие web-модули не должны импортироваться в обратную сторону из `src/`.

### 1.3. Проверка спайка

- Маршрут компилируется в dev и production build.
- Редактор отображает полный существующий UI, создаёт модуль, меняет параметры, переключает «Распил»/«Нестинг» и выполняет browser-экспорт.
- Повторный переход кабинет → редактор → кабинет → редактор заново инициализирует DOM listeners ровно один раз.
- Нет duplicate IDs, двойных обработчиков и ошибок bootstrap в консоли.
- После добавления web-сборки `npm run build:portable && npm run check` по-прежнему проходят.
- `dist-portable/app.bundle.js` по-прежнему не содержит `fetch(` и динамический `import()`.

Если этот этап не проходит без глубокой переделки `src/app.js`, дальнейшая облачная реализация останавливается: сначала фиксируется минимальный новый host contract, и спайк повторяется.

## Этап 2 — нейтральный host contract и граница portable/cloud

### Контракт

Добавить в vanilla-приложение небольшой синхронный host contract без сетевого кода. Он может быть доступен через `globalThis.__CABINET_PROJECT_STORE__` и иметь форму:

```ts
interface CabinetProjectStore {
  load(): { found: boolean; data: object | null; migrated: boolean };
  save(data: object): boolean;
  clear(): void;
}
```

- `src/app.js` выбирает injected store, если он установлен до импорта entry module; иначе использует текущий `browser-storage.js`.
- Portable fallback сохраняет прежние ключи, миграции и поведение.
- Host contract не знает о Clerk, HTTP, D1, project ID, revision и статусах синхронизации.
- В portable graph запрещены `fetch`, dynamic import облачных модулей и ссылки на `web/`.

### CloudProjectStore

- Реализовать класс только в `web/`.
- До динамического импорта редактора `EditorHost` создаёт store с серверным bootstrap-документом и устанавливает его в `globalThis`.
- `load()` синхронно возвращает bootstrap-документ.
- `save()` синхронно пишет аварийный draft в `cabinet-cloud-draft:<projectId>`, ставит dirty-флаг и запускает debounce сетевого сохранения внутри `web/`.
- `clear()` сбрасывает содержимое текущего документа, но не удаляет облачный project record.
- Статусы `Сохранение / Сохранено / Нет сети / Конфликт` передаются web-интерфейсу через callback/EventTarget, а не импортируются в vanilla app.

После изменения любого файла из `src/`, `assets/css/`, корневого `index.html`, package/lockfile или portable build scripts обязательно выполнить `npm run build:portable`; обновлённые `dist-portable/index.html`, bundle-файлы и manifest коммитить в том же коммите.

Критерий выхода: один и тот же редактор работает с portable store и тестовым in-memory web store; portable bundle не содержит облачного кода.

## Этап 3 — Clerk без Vinext middleware

1. Настроить Clerk в invite-only режиме с email/password, подтверждением email и восстановлением пароля.
2. Использовать Clerk frontend SDK только для login/account UI, а `@clerk/backend` — для проверки каждого серверного запроса.
3. Не использовать `@clerk/nextjs` middleware, SIWC helpers и Sites auth add-on.
4. Создать в `web/server/auth/` helper `requireAccount(request, env)`:
   - проверяет Clerk session/token через `@clerk/backend`;
   - возвращает нормализованный `clerkUserId` и email;
   - делает upsert локального `accounts` record;
   - возвращает единый `401` без раскрытия внутренних деталей.
5. RSC-страницы не считаются security boundary. Они могут отдать только публичный shell; все персональные данные загружаются из route handlers после проверки `requireAccount()`.
6. При `401` клиент очищает приватный UI и направляет на `/sign-in`.
7. Секреты `CLERK_SECRET_KEY`/JWT configuration хранить только в Sites environment; в `.env.example` оставить имена без значений.

Критерий выхода: без валидной сессии ни один API не отдаёт проектные данные; приложение не зависит от beta middleware semantics.

## Этап 4 — D1 и серверный API

### Схема

`accounts`:

- `id` UUID primary key;
- `clerk_user_id` unique;
- `email`, `company_name`;
- `created_at`, `last_seen_at`, `disabled_at`.

`projects`:

- `id`, `account_id`, `name`;
- `document_json` — полный `cabphp-project` envelope v2;
- `schema_version`, `revision`, `module_count`;
- `source`: `new | file_import | local_import | duplicate | conflict_copy`;
- nullable `import_hash`, `conflict_of_project_id`, `conflict_attempt_id`;
- `created_at`, `updated_at`, `deleted_at`.

Индексы создаются под реальные запросы: `(account_id, updated_at DESC)`, `(account_id, name)`, уникальные partial indexes для `import_hash` и `conflict_attempt_id`. Схема хранится в `web/db/schema.ts`; SQL-миграции генерируются, инспектируются и коммитятся.

### API

- `GET /api/projects?cursor=&query=` — список по 30 записей и next cursor.
- `POST /api/projects` — новый проект v2 с `revision = 1`.
- `POST /api/projects/import` — импорт файла/local state с idempotent `importHash`.
- `GET /api/projects/:id` — документ и revision.
- `PUT /api/projects/:id` — `{ document, baseRevision, saveAttemptId }`.
- `PATCH /api/projects/:id` — переименование актуальной серверной версии.
- `POST /api/projects/:id/duplicate` — независимая копия.
- `DELETE /api/projects/:id` — soft delete через `deleted_at`.

Каждый handler вызывает `requireAccount()` и добавляет `account_id` в SQL predicate. `account_id` не принимается от клиента. Чужой или удалённый проект отвечает `404`. Ответы с личными данными получают `Cache-Control: no-store`; mutating requests проверяют same-origin `Origin`, JSON content type и лимит документа 2 MiB.

## Этап 5 — кабинет и миграция локальных данных

- `/` показывает брендированный вход; авторизованного пользователя переводит в `/cabinet`.
- `/cabinet` показывает company/email, выход, поиск и cursor pagination.
- Операции: создать, открыть, переименовать, дублировать, soft-delete и импортировать `.cabphp.json`.
- Карточка показывает название, дату, число модулей и признак conflict copy.
- При первом успешном входе проверить `cabphp-state-v2`, нормализовать v1/v2/raw-state, вычислить SHA-256 и автоматически вызвать import API.
- Unique `(account_id, import_hash)` исключает повторный импорт того же локального документа.
- Исходный localStorage не удалять. Маркер успешного импорта писать только после ответа сервера.
- Повреждённый или future-version документ не изменять; показать ошибку и оставить ручной импорт/экспорт.

## Этап 6 — production autosave и конфликты

- Debounce: 1 секунда после последнего изменения.
- Не более одного PUT в полёте; новые изменения объединяются в следующий save.
- На `pagehide` отправлять последний запрос с `keepalive`, если dirty.
- Каждый PUT использует `baseRevision` и условный update `WHERE revision = ?`.
- При stale revision сервер не перезаписывает текущий проект. В транзакции он создаёт `conflict_copy` из клиентского документа и возвращает `409`, current revision и `recoveryProjectId`.
- `saveAttemptId` и unique index гарантируют ровно одну recovery copy при повторе запроса.
- UI предлагает открыть актуальную облачную версию или защитную копию.
- Real-time collaboration и автоматическое field-level merge не входят в v1.

## Этап 7 — финальная интеграция и публикация

1. Сохранить browser-only PDF/SVG/labels/распил/нестинг и `.cabphp.json` без backend-переноса.
2. Добавить русские metadata, favicon и branded social preview без пользовательских данных.
3. Выполнить web production build, D1 migrations, весь `npm run check` и контроль portable manifest.
4. Убедиться, что `web/dist/server/index.js`, `.openai/hosting.json` и миграции входят в Sites package.
5. Создать Site только один раз, настроить Clerk allowed origins/callback URLs и Sites environment secrets.
6. Sites access оставить public только для доступности страницы Clerk login; проектные маршруты и API защищены приложением.
7. Перед первой публичной публикацией получить явное подтверждение пользователя, затем сохранить и развернуть версию.

## Обязательные тесты

### Regression/portable

- Все исходные 98 тестов проходят.
- `build-portable`, `check-portable` и sourceHash актуальны.
- Portable bundle не содержит `fetch(`, dynamic `import()`, ссылок на Clerk/D1/`web/`.
- Golden-формулы и экспортные файлы не меняются из-за хостингового переноса.

### Editor spike

- DOM вставлен до импорта entry module.
- Bootstrap и listeners создаются один раз на document load.
- Full navigation повторно инициализирует редактор.
- Основные действия, модальные окна, экспорт и мобильный layout работают внутри `web/`.

### Auth/API/isolation

- `401` без Clerk session.
- Account A не читает, не изменяет и не определяет наличие проектов B.
- CRUD, поиск, pagination и soft delete.
- Повтор import/save идемпотентен.
- Future/invalid/oversized document не изменяет D1.

### Autosave

- Debounce и один запрос в полёте.
- Offline draft сохраняется и повторно отправляется после восстановления сети.
- Stale revision создаёт ровно одну conflict copy и не меняет актуальный документ.
- Portable storage и cloud draft keys не пересекаются.

## Критерии готовности v1

- Приглашённая компания входит с одним логином на нескольких устройствах и видит только свои проекты.
- Локальный проект автоматически импортируется ровно один раз.
- Проект, сохранённый на одном устройстве, открывается на другом с полным v2-состоянием.
- Одновременное редактирование не уничтожает ни одну версию.
- Portable-приложение остаётся полностью автономным и воспроизводимым.
- Кабинет масштабируется до сотен аккаунтов и проектов за счёт server-side фильтрации, индексов и cursor pagination.

## Вне v1

- Отдельные сотрудники и роли внутри компании.
- Admin UI внутри Cabinet Master; аккаунты управляются через Clerk Dashboard.
- Платежи, тарифы, квоты, публичные ссылки и real-time collaboration.
- R2 uploads и серверная генерация экспортов.
- Собственный домен, если он не будет предоставлен перед первой публикацией.
