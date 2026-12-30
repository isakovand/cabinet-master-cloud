import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { api, call, documentFor, hashOf, resetDatabase, routes, schemaObjects } from './helpers/api.mjs';

beforeEach(async () => resetDatabase());

test('без названия проект не создаётся, повтор прежнего имени сохраняет дату', async () => {
  for (const name of [undefined, '', '   ']) assert.equal((await api.create('alice', name)).status, 400);
  assert.deepEqual((await api.list('alice')).body.projects, []);
  const { body } = await api.create('alice', '  Кухня  ');
  assert.equal(body.name, 'Кухня');
  const same = await api.rename('alice', body.id, 'Кухня');
  assert.equal(same.body.revision, body.revision);
  assert.equal(same.body.updatedAt, body.updatedAt);
});

test('тестовая D1 создаётся только из Drizzle-миграции', () => {
  assert.deepEqual(schemaObjects(), [
    { name: 'accounts', type: 'table' },
    { name: 'admin_lockout', type: 'table' },
    { name: 'admin_sessions', type: 'table' },
    { name: 'cut_shares', type: 'table' },
    { name: 'drawer_slide_types', type: 'table' },
    { name: 'facade_templates', type: 'table' },
    { name: 'idx_accounts_login', type: 'index' },
    { name: 'idx_cut_shares_project_created', type: 'index' },
    { name: 'idx_cut_shares_token_hash', type: 'index' },
    { name: 'idx_drawer_slide_types_account_name', type: 'index' },
    { name: 'idx_facade_templates_account_name', type: 'index' },
    { name: 'idx_projects_account_conflict_attempt', type: 'index' },
    { name: 'idx_projects_account_import_hash', type: 'index' },
    { name: 'idx_projects_account_name', type: 'index' },
    { name: 'idx_projects_account_updated', type: 'index' },
    { name: 'idx_sessions_account', type: 'index' },
    { name: 'projects', type: 'table' },
    { name: 'sessions', type: 'table' }
  ]);
});

test('новый проект получает настройку направляющих по умолчанию из аккаунта', async () => {
  assert.equal((await api.create('alice', 'Grass')).body.document.data.drawerSlideSystem, 'grass');
  const changed = await api.setDefaultDrawerSlideSystem('alice', 'dtc');
  assert.equal(changed.status, 200);
  assert.equal((await api.create('alice', 'DTC')).body.document.data.drawerSlideSystem, 'dtc');
  assert.equal((await api.create('bob', 'У Боба')).body.document.data.drawerSlideSystem, 'grass');
});

async function seed(user: string, name: string) {
  const created = await api.create(user, name);
  assert.equal(created.status, 201);
  return created.body as { id: string; revision: number };
}

test('без сессии каждый маршрут отвечает 401', async () => {
  const project = await seed('alice', 'Кухня');
  const anonymous = [
    await api.list(undefined),
    await api.get(undefined, project.id),
    await api.create(undefined, 'Чужой'),
    await api.save(undefined, project.id, { document: documentFor('X'), baseRevision: 1, saveAttemptId: 'a' }),
    await api.rename(undefined, project.id, 'X'),
    await api.duplicate(undefined, project.id),
    await api.remove(undefined, project.id)
  ];
  for (const response of anonymous) {
    assert.equal(response.status, 401, JSON.stringify(response.body));
    assert.equal(response.body.code, 'UNAUTHORIZED');
  }
});

test('аккаунт A не видит и не изменяет проекты аккаунта B', async () => {
  const alice = await seed('alice', 'Кухня Алисы');
  await seed('bob', 'Кухня Боба');

  const bobList = await api.list('bob');
  assert.equal(bobList.body.projects.length, 1);
  assert.ok(!bobList.body.projects.some((row: { id: string }) => row.id === alice.id));

  // Каждая операция над чужим проектом отвечает 404, не раскрывая его существование.
  for (const response of [
    await api.get('bob', alice.id),
    await api.save('bob', alice.id, { document: documentFor('Взлом'), baseRevision: 1, saveAttemptId: 'b' }),
    await api.rename('bob', alice.id, 'Взлом'),
    await api.duplicate('bob', alice.id),
    await api.remove('bob', alice.id)
  ]) {
    assert.equal(response.status, 404, JSON.stringify(response.body));
    assert.equal(response.body.code, 'NOT_FOUND');
  }

  const stillThere = await api.get('alice', alice.id);
  assert.equal(stillThere.status, 200);
  assert.equal(stillThere.body.name, 'Кухня Алисы');
  assert.equal(stillThere.body.revision, 1);
});

test('полный цикл: создание, сохранение, переименование, дублирование', async () => {
  const project = await seed('alice', 'Кухня');

  const saved = await api.save('alice', project.id, {
    document: documentFor('Кухня', [{ id: 'm1' }, { id: 'm2' }]),
    baseRevision: 1,
    saveAttemptId: 'attempt-1'
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.revision, 2);

  const fetched = await api.get('alice', project.id);
  assert.equal(fetched.body.moduleCount, 2);
  assert.equal(fetched.body.document.data.modules.length, 2);
  assert.equal(fetched.headers.get('cache-control'), 'no-store');

  const renamed = await api.rename('alice', project.id, 'Кухня 2.0');
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, 'Кухня 2.0');
  const afterRename = await api.get('alice', project.id);
  assert.equal(afterRename.body.document.data.projectName, 'Кухня 2.0');
  assert.equal(afterRename.body.moduleCount, 2, 'переименование не должно терять модули');

  const copy = await api.duplicate('alice', project.id);
  assert.equal(copy.status, 201);
  assert.notEqual(copy.body.id, project.id);
  assert.equal(copy.body.revision, 1);
  const copyBody = await api.get('alice', copy.body.id);
  assert.equal(copyBody.body.source, 'duplicate');
  assert.equal(copyBody.body.moduleCount, 2);

  // Копия независима: правка оригинала её не трогает.
  await api.rename('alice', project.id, 'Оригинал');
  assert.equal((await api.get('alice', copy.body.id)).body.name, 'Кухня 2.0 — копия');
});

test('мягко удалённый проект исчезает из списка и из редактора', async () => {
  const project = await seed('alice', 'На удаление');
  const keep = await seed('alice', 'Остаётся');

  const deleted = await api.remove('alice', project.id);
  assert.equal(deleted.status, 204);

  const list = await api.list('alice');
  assert.deepEqual(list.body.projects.map((row: { id: string }) => row.id), [keep.id]);
  assert.equal((await api.get('alice', project.id)).status, 404);
  assert.equal((await api.remove('alice', project.id)).status, 404, 'повторное удаление не должно проходить');

  const resurrect = await api.save('alice', project.id, {
    document: documentFor('Воскрешение'),
    baseRevision: 1,
    saveAttemptId: 'attempt-resurrect'
  });
  assert.equal(resurrect.status, 404, 'сохранение не должно воскрешать удалённый проект');
});

test('поиск и курсорная пагинация выдают каждый проект ровно один раз', async () => {
  for (let index = 0; index < 31; index += 1) {
    await api.create('alice', `Проект ${String(index).padStart(2, '0')}`);
  }
  await api.create('alice', 'Ванная комната');

  const first = await api.list('alice');
  assert.equal(first.body.projects.length, 30);
  assert.ok(first.body.nextCursor);

  const second = await api.list('alice', `?cursor=${encodeURIComponent(first.body.nextCursor)}`);
  assert.equal(second.body.projects.length, 2);
  assert.equal(second.body.nextCursor, null);

  const ids = [...first.body.projects, ...second.body.projects].map((row: { id: string }) => row.id);
  assert.equal(new Set(ids).size, 32, 'страницы не должны пересекаться или терять записи');

  const search = await api.list('alice', '?query=Ванная');
  assert.equal(search.body.projects.length, 1);
  assert.equal(search.body.projects[0].name, 'Ванная комната');

  const foreignSearch = await api.list('bob', '?query=Ванная');
  assert.equal(foreignSearch.body.projects.length, 0, 'поиск не должен пробивать границу аккаунта');
});

test('повторный импорт с тем же hash возвращает уже созданный проект', async () => {
  const document = documentFor('Локальный проект', [{ id: 'm1' }]);
  const importHash = hashOf('deadbeef');

  const first = await api.import('alice', { document, importHash, source: 'local_import' });
  assert.equal(first.status, 201);
  assert.equal(first.body.deduplicated, false);

  const again = await api.import('alice', { document, importHash, source: 'local_import' });
  assert.equal(again.status, 200);
  assert.equal(again.body.deduplicated, true);
  assert.equal(again.body.id, first.body.id);

  assert.equal((await api.list('alice')).body.projects.length, 1, 'второй импорт не должен создавать проект');

  // Тот же документ у другого аккаунта импортируется независимо.
  const bob = await api.import('bob', { document, importHash, source: 'local_import' });
  assert.equal(bob.status, 201);
  assert.notEqual(bob.body.id, first.body.id);

  const badHash = await api.import('alice', { document, importHash: 'не-hash', source: 'local_import' });
  assert.equal(badHash.status, 400);
  assert.equal(badHash.body.code, 'INVALID_IMPORT_HASH');
});

test('устаревшая revision создаёт ровно одну защитную копию на saveAttemptId', async () => {
  const project = await seed('alice', 'Общий проект');
  await api.save('alice', project.id, {
    document: documentFor('С ноутбука'),
    baseRevision: 1,
    saveAttemptId: 'laptop-1'
  });

  const payload = {
    document: documentFor('С телефона'),
    baseRevision: 1,
    saveAttemptId: 'phone-1'
  };

  const conflict = await api.save('alice', project.id, payload);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, 'REVISION_CONFLICT');
  assert.equal(conflict.body.currentRevision, 2);
  assert.ok(conflict.body.recoveryProjectId);

  // Повтор того же запроса — потерянный ответ, keepalive при закрытии вкладки.
  const repeated = await api.save('alice', project.id, payload);
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.recoveryProjectId, conflict.body.recoveryProjectId);

  const list = await api.list('alice');
  const copies = list.body.projects.filter((row: { source: string }) => row.source === 'conflict_copy');
  assert.equal(copies.length, 1, 'повтор одного сохранения не должен плодить копии');

  // Защитная копия содержит именно те изменения, которые не прошли.
  const recovery = await api.get('alice', conflict.body.recoveryProjectId);
  assert.equal(recovery.body.document.data.projectName, 'С телефона');

  // Актуальная версия на сервере не перезаписана.
  const current = await api.get('alice', project.id);
  assert.equal(current.body.document.data.projectName, 'С ноутбука');
  assert.equal(current.body.revision, 2);

  // Другое сохранение — другой saveAttemptId — получает собственную копию.
  const other = await api.save('alice', project.id, { ...payload, saveAttemptId: 'phone-2' });
  assert.equal(other.status, 409);
  assert.notEqual(other.body.recoveryProjectId, conflict.body.recoveryProjectId);
  assert.equal(
    (await api.list('alice')).body.projects.filter((row: { source: string }) => row.source === 'conflict_copy').length,
    2
  );
});

test('изменяющие запросы проверяют источник, тип и размер', async () => {
  const project = await seed('alice', 'Защита');

  const foreignOrigin = await call(
    routes.projects.POST,
    '/api/projects',
    { method: 'POST', user: 'alice', body: { name: 'CSRF' }, headers: { origin: 'https://evil.example' } }
  );
  assert.equal(foreignOrigin.status, 403);
  assert.equal(foreignOrigin.body.code, 'INVALID_ORIGIN');

  const missingOrigin = await call(
    routes.projects.POST,
    '/api/projects',
    { method: 'POST', user: 'alice', body: { name: 'CSRF' }, headers: { origin: '' } }
  );
  assert.equal(missingOrigin.status, 403);
  assert.equal(missingOrigin.body.code, 'INVALID_ORIGIN');

  const wrongType = await call(
    routes.projects.POST,
    '/api/projects',
    { method: 'POST', user: 'alice', body: 'name=CSRF', headers: { 'content-type': 'text/plain' } }
  );
  assert.equal(wrongType.status, 415);
  assert.equal(wrongType.body.code, 'INVALID_CONTENT_TYPE');

  const oversized = await api.save('alice', project.id, {
    document: documentFor('Огромный', [{ id: 'm1', note: 'ы'.repeat(1_200_000) }]),
    baseRevision: 1,
    saveAttemptId: 'huge'
  });
  assert.equal(oversized.status, 413);
  assert.equal(oversized.body.code, 'PAYLOAD_TOO_LARGE');

  const brokenJson = await call(
    routes.projects.POST,
    '/api/projects',
    { method: 'POST', user: 'alice', body: '{ не json' }
  );
  assert.equal(brokenJson.status, 400);
  assert.equal(brokenJson.body.code, 'INVALID_JSON');

  const futureVersion = await api.save('alice', project.id, {
    document: { ...documentFor('Из будущего'), version: 99 },
    baseRevision: 1,
    saveAttemptId: 'future'
  });
  assert.equal(futureVersion.status, 400);
  assert.equal(futureVersion.body.code, 'FUTURE_VERSION');
  assert.equal((await api.get('alice', project.id)).body.revision, 1, 'отклонённый документ не меняет проект');
});

test('повтор уже сохранённых данных не считается конфликтом', async () => {
  const project = await seed('alice', 'Потерянный ответ');
  const payload = { document: documentFor('Правка'), baseRevision: 1, saveAttemptId: 'lost-1' };
  assert.equal((await api.save('alice', project.id, payload)).status, 200);
  const repeated = await api.save('alice', project.id, payload);
  assert.equal(repeated.status, 200);
  assert.equal(repeated.body.revision, 2);
  assert.equal((await api.list('alice')).body.projects.length, 1);
});

test('удалённый импорт можно повторить; подтверждённые копии остаются отдельными', async () => {
  const document = documentFor('Шкаф 1600 × 2000', [{ id: 'm1' }, { id: 'm2' }]);
  const payload = { document, importHash: hashOf('same-imported-wardrobe'), source: 'file_import' };
  const first = await api.import('alice', payload);
  assert.equal(first.status, 201);
  assert.equal((await api.remove('alice', first.body.id)).status, 204);
  const restored = await api.import('alice', payload);
  assert.equal(restored.status, 201);
  assert.notEqual(restored.body.id, first.body.id);
  assert.equal(restored.body.document.data.modules.length, 2);
  assert.equal((await api.get('alice', first.body.id)).status, 404);

  const duplicate = await api.import('alice', payload);
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.deduplicated, true);
  assert.equal(duplicate.body.id, restored.body.id);
  assert.equal((await api.list('alice')).body.projects.length, 1);

  const copied = await api.import('alice', { ...payload, allowDuplicate: true });
  assert.equal(copied.status, 201);
  assert.equal(copied.body.deduplicated, false);
  assert.notEqual(copied.body.id, restored.body.id);
  assert.deepEqual(copied.body.document.data, restored.body.document.data);
  assert.equal((await api.list('alice')).body.projects.length, 2);
  // Deleting either copy does not hide the remaining duplicate.
  assert.equal((await api.remove('alice', restored.body.id)).status, 204);
  assert.equal((await api.import('alice', payload)).body.id, copied.body.id);
  assert.equal((await api.remove('alice', copied.body.id)).status, 204);
  const fresh = await api.import('alice', payload);
  assert.equal(fresh.status, 201);
  assert.equal(fresh.body.deduplicated, false);
  assert.equal((await api.list('alice')).body.projects.length, 1);
  // A different account never sees the active copies.
  const bob = await api.import('bob', payload);
  assert.equal(bob.status, 201);
  assert.notEqual(bob.body.id, fresh.body.id);
});

test('одновременные неподтверждённые импорты не плодят копии', async () => {
  const payload = { document: documentFor('Шкаф'), importHash: hashOf('parallel'), source: 'file_import' };
  const results = await Promise.all(Array.from({length: 3}, () => api.import('alice', payload)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 200, 201]);
  assert.equal(new Set(results.map(r => r.body.id)).size, 1);
  const background = await api.import('alice', { ...payload, source: 'local_import', allowDuplicate: true });
  assert.equal(background.body.deduplicated, true);
  assert.equal((await api.list('alice')).body.projects.length, 1);
});

test('смена индекса не изменяет уже импортированные и удалённые проекты', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync, readdirSync } = await import('node:fs');
  const db = new DatabaseSync(':memory:');
  try {
    const dir = new URL('../drizzle/', import.meta.url);
    const files = readdirSync(dir).filter(name => /^\d+.*\.sql$/.test(name)).sort();
    const applyMigration = (name: string) => {
      for (const statement of readFileSync(new URL(name, dir), 'utf8').split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean)) db.exec(statement);
    };
    files.filter(name => name !== '0010_project_import_copies.sql').forEach(applyMigration);
    db.exec("INSERT INTO accounts (id, login, company_name, created_at, last_seen_at) VALUES ('a','a','A','now','now')");
    db.exec("INSERT INTO projects (id, account_id, name, document_json, schema_version, source, import_hash, created_at, updated_at, deleted_at) VALUES ('old', 'a', 'Old', '{}', 2, 'file_import', 'hash', 'now', 'now', 'deleted')");
    const before = db.prepare("SELECT * FROM projects WHERE id='old'").get();
    applyMigration('0010_project_import_copies.sql');
    assert.deepEqual(db.prepare("SELECT * FROM projects WHERE id='old'").get(), before);
    db.exec("INSERT INTO projects (id, account_id, name, document_json, schema_version, source, import_hash, created_at, updated_at) VALUES ('copy', 'a', 'Copy', '{}', 2, 'file_import', 'hash', 'now', 'now')");
    assert.equal(db.prepare('SELECT count(*) AS count FROM projects').get()?.count, 2);
  } finally { db.close(); }
});
