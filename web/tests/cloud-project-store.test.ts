import assert from 'node:assert/strict';
import test from 'node:test';
import { CloudProjectStore, type CloudProjectStatus } from '../lib/cloud-project-store';

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

function installBrowser(fetchImpl: typeof fetch) {
  const storage = new MemoryStorage();
  Object.assign(globalThis, {
    localStorage: storage,
    fetch: fetchImpl,
    window: {
      addEventListener() {},
      removeEventListener() {}
    }
  });
  return storage;
}

const project = {
  id: 'project-1',
  revision: 1,
  document: { data: { projectName: 'Initial', modules: [] } }
};

test('просмотр и галочки не пишут проект, геометрия и миксер сохраняются', async () => {
  const writes: Record<string, unknown>[] = [];
  const storage = installBrowser(async (_, init) => {
    writes.push(JSON.parse(String(init?.body)).document.data);
    return Response.json({ revision: writes.length + 1 });
  });
  const store = new CloudProjectStore(project, () => {});
  const initial = store.load().data;
  store.save(initial);
  const ready = { ...initial, strip: { filters: {}, length: 2440 }, modules: [{ shelfGaps_mm: [300, 300] }] };
  store.finishLoading(ready);
  const viewed = { ...ready, activePage: 'cut', cutChecklist: { cuts: { a: true } },
    strip: { ...ready.strip, filters: { shelves: false } }, selectedModuleIds: ['a'] };
  store.save(viewed);
  await store.flushNow();
  assert.equal(writes.length, 0);
  assert.equal(storage.values.size, 0);
  const edited = { ...viewed, modules: [{ shelfGaps_mm: [200, 400] }] };
  store.save(edited);
  await store.flushNow();
  store.save({ ...edited, activePage: 'nesting' });
  await store.flushNow();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].modules, edited.modules);
  assert.equal('cutChecklist' in writes[0], false);
  store.save({ ...edited, stripManualLayout: { strips: ['b', 'a'] } });
  await store.flushNow();
  assert.equal(writes.length, 2);
  store.dispose();
});

test('после открытия несохранённый черновик повторно отправляется', async () => {
  let writes = 0;
  const storage = installBrowser(async () => Response.json({ revision: ++writes + 1 }));
  storage.setItem('cabinet-cloud-draft:project-1', JSON.stringify({ data: { projectName: 'Правка', modules: [] } }));
  const store = new CloudProjectStore(project, () => {});
  const data = store.load().data;
  assert.equal(data.projectName, 'Правка');
  store.finishLoading(data);
  await store.flushNow();
  assert.equal(writes, 1);
  store.dispose();
});

test('cloud store keeps a draft synchronously and advances revision after debounce', async () => {
  const requests: Array<{ baseRevision: number }> = [];
  const storage = installBrowser(async (_input, init) => {
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({ revision: 2, updatedAt: new Date().toISOString() });
  });
  const statuses: CloudProjectStatus[] = [];
  const store = new CloudProjectStore(project, (status) => statuses.push(status));

  assert.equal(store.save({ projectName: 'Changed', modules: [] }), true);
  assert.ok(storage.getItem('cabinet-cloud-draft:project-1'));
  await new Promise((resolve) => setTimeout(resolve, 1100));

  assert.equal(requests.length, 1);
  assert.equal(requests[0].baseRevision, 1);
  assert.equal(storage.getItem('cabinet-cloud-draft:project-1'), null);
  assert.equal(statuses.at(-1)?.state, 'saved');
  store.dispose();
});

test('повтор после потерянного ответа уходит с тем же saveAttemptId', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const attempts: string[] = [];
  let failNext = true;
  installBrowser(async (_input, init) => {
    attempts.push(JSON.parse(String(init?.body)).saveAttemptId);
    if (failNext) {
      failNext = false;
      throw new TypeError('network down');
    }
    return Response.json({ revision: 2, updatedAt: new Date().toISOString() });
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  t.mock.method(console, 'warn', () => {}); // сбой сети здесь ожидаем

  const store = new CloudProjectStore(project, () => {});
  store.save({ projectName: 'Повтор', modules: [] });

  t.mock.timers.tick(1000);
  await settle();
  assert.equal(attempts.length, 1);

  t.mock.timers.tick(5000);
  await settle();

  // Сервер дедуплицирует защитные копии по saveAttemptId, поэтому повтор
  // одного и того же сохранения обязан нести тот же идентификатор.
  assert.equal(attempts.length, 2);
  assert.equal(attempts[1], attempts[0]);
  store.dispose();
});

test('новая правка после успешного сохранения получает новый saveAttemptId', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const attempts: string[] = [];
  installBrowser(async (_input, init) => {
    const payload = JSON.parse(String(init?.body));
    attempts.push(payload.saveAttemptId);
    return Response.json({ revision: payload.baseRevision + 1, updatedAt: new Date().toISOString() });
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  const store = new CloudProjectStore(project, () => {});
  store.save({ projectName: 'Первая', modules: [] });
  t.mock.timers.tick(1000);
  await settle();

  store.save({ projectName: 'Вторая', modules: [] });
  t.mock.timers.tick(1000);
  await settle();

  assert.equal(attempts.length, 2);
  assert.notEqual(attempts[1], attempts[0]);
  store.dispose();
});

test('revision conflict surfaces the one recovery project returned by the server', async () => {
  installBrowser(async () => Response.json({
    code: 'REVISION_CONFLICT',
    currentRevision: 2,
    recoveryProjectId: 'recovery-1'
  }, { status: 409 }));
  const statuses: CloudProjectStatus[] = [];
  const store = new CloudProjectStore(project, (status) => statuses.push(status));
  store.save({ projectName: 'Conflict', modules: [] });
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const conflict = statuses.at(-1);
  assert.equal(conflict?.state, 'conflict');
  assert.equal(conflict?.state === 'conflict' ? conflict.recoveryProjectId : null, 'recovery-1');
  store.dispose();
});

test('вид модулей сохраняется в проекте без изменения размеров', async () => {
  const writes: Record<string, unknown>[] = [];
  installBrowser(async (_, init) => {
    writes.push(JSON.parse(String(init?.body)).document.data);
    return Response.json({ revision: 2 });
  });
  const store = new CloudProjectStore(project, () => {});
  const initial = store.load().data;
  store.finishLoading(initial);
  const moduleAppearance = { style: 'matte', palette: 'gray' };
  store.save({ ...initial, moduleAppearance });
  await store.flushNow();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].moduleAppearance, moduleAppearance);
  store.dispose();
});

const DRAFT = 'cabinet-cloud-draft:project-1';
const doc = (projectName: string) => ({ data: { projectName, modules: [] } });

/** Сервер с той же логикой ревизий, что и PUT /api/projects/:id. */
function installServer(revision: number, projectName: string) {
  const projects = new Map([['project-1', { revision, name: projectName }]]);
  const server = {
    projects,
    offline: false,
    /** Выполняется, пока запрос «в пути». */
    onRequest: null as null | (() => void),
    open: (id = 'project-1') => ({ id, revision: projects.get(id)!.revision, document: doc(projects.get(id)!.name) })
  };
  const storage = installBrowser(async (input, init) => {
    server.onRequest?.();
    if (server.offline) throw new TypeError('network down');
    const row = projects.get(String(input).split('/').at(-1)!)!;
    const body = JSON.parse(String(init?.body));
    const name = body.document.data.projectName;
    if (body.baseRevision !== row.revision) {
      const id = `copy-${projects.size}`;
      projects.set(id, { revision: 1, name });
      return Response.json({ recoveryProjectId: id }, { status: 409 });
    }
    row.revision += 1;
    row.name = name;
    return Response.json({ revision: row.revision });
  });
  return Object.assign(server, { storage });
}

test('старый черновик уходит в копию и не затирает новую версию', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const server = installServer(1, 'Исходный');
  server.offline = true;
  const before = new CloudProjectStore(server.open(), () => {});
  before.finishLoading(before.load().data);
  before.save(doc('Правка без сети').data);
  await before.flushNow();
  before.dispose();

  server.offline = false;
  server.projects.set('project-1', { revision: 2, name: 'Новая версия' });
  const statuses: CloudProjectStatus[] = [];
  const after = new CloudProjectStore(server.open(), (status) => statuses.push(status));
  await after.prepare();
  const { data } = after.load();
  assert.equal(data.projectName, 'Новая версия');
  after.finishLoading(data);
  await after.flushNow();
  assert.equal(server.projects.get('project-1')?.name, 'Новая версия');
  assert.equal(server.projects.get('copy-1')?.name, 'Правка без сети');
  assert.equal(server.storage.getItem(DRAFT), null);

  after.save(doc('Продолжаем').data);
  await after.flushNow();
  assert.equal(server.projects.get('project-1')?.name, 'Продолжаем');
  assert.deepEqual(statuses.at(-1), { state: 'saved', message: 'Сохранено', recoveryProjectId: 'copy-1' });
  after.dispose();
});

test('черновик от текущей ревизии восстанавливается, совпавший с сервером удаляется', async () => {
  const server = installServer(3, 'На сервере');
  server.storage.setItem(DRAFT, JSON.stringify({ ...doc('Правка'), baseRevision: 3 }));
  const fresh = new CloudProjectStore(server.open(), () => {});
  await fresh.prepare();
  assert.equal(fresh.load().data.projectName, 'Правка');
  fresh.dispose();

  server.storage.setItem(DRAFT, JSON.stringify({ ...doc('На сервере'), baseRevision: 2 }));
  const same = new CloudProjectStore(server.open(), () => {});
  await same.prepare();
  assert.equal(server.storage.getItem(DRAFT), null);
  assert.equal(server.projects.size, 1);
  same.dispose();
});

test('черновик старого формата без ревизии не затирает изменённый проект', async () => {
  const server = installServer(5, 'На сервере');
  server.storage.setItem(DRAFT, JSON.stringify(doc('Старый черновик')));
  const store = new CloudProjectStore(server.open(), () => {});
  await store.prepare();
  assert.equal(store.load().data.projectName, 'На сервере');
  assert.equal(server.projects.get('copy-1')?.name, 'Старый черновик');
  store.dispose();
});

test('если копию создать не удалось, старый черновик остаётся нетронутым', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const server = installServer(2, 'На сервере');
  const raw = JSON.stringify({ ...doc('Старый черновик'), baseRevision: 1 });
  server.storage.setItem(DRAFT, raw);
  server.offline = true;
  const store = new CloudProjectStore(server.open(), () => {});
  await store.prepare();
  const { data } = store.load();
  assert.equal(data.projectName, 'На сервере');
  store.finishLoading(data);
  server.offline = false;
  store.save(doc('Новая правка').data);
  await store.flushNow();
  assert.equal(server.projects.get('project-1')?.name, 'Новая правка');
  assert.equal(server.storage.getItem(DRAFT), raw);
  store.dispose();
});

test('после конфликта все правки сеанса идут в одну копию', async () => {
  const server = installServer(1, 'Исходный');
  const statuses: CloudProjectStatus[] = [];
  const store = new CloudProjectStore(server.open(), (status) => statuses.push(status));
  store.finishLoading(store.load().data);
  server.projects.set('project-1', { revision: 2, name: 'С другого устройства' });
  // Правка, сделанная во время конфликтующего запроса, тоже не должна потеряться.
  server.onRequest = () => {
    server.onRequest = null;
    store.save(doc('Вторая').data);
  };
  store.save(doc('Первая').data);
  await store.flushNow();
  await store.flushNow();
  assert.equal(server.projects.get('copy-1')?.name, 'Вторая');
  store.save(doc('Третья').data);
  await store.flushNow();
  assert.equal(server.projects.size, 2);
  assert.equal(server.projects.get('copy-1')?.name, 'Третья');
  assert.equal(server.projects.get('project-1')?.name, 'С другого устройства');
  assert.equal(server.storage.values.size, 0);
  assert.equal(statuses.at(-1)?.state, 'conflict');
  store.dispose();
});

test('черновик правки, ждущей ответа, привязан к новой ревизии', async () => {
  const server = installServer(1, 'Исходный');
  const store = new CloudProjectStore(server.open(), () => {});
  store.finishLoading(store.load().data);
  server.onRequest = () => {
    server.onRequest = null;
    store.save(doc('Вторая').data);
  };
  store.save(doc('Первая').data);
  await store.flushNow();
  assert.equal(JSON.parse(server.storage.getItem(DRAFT)!).baseRevision, 2);
  store.dispose();
});

test('переполненное хранилище не мешает облаку и не даёт ложного статуса', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const server = installServer(1, 'Исходный');
  server.storage.setItem = () => { throw new Error('QuotaExceededError'); };
  server.offline = true;
  const statuses: CloudProjectStatus[] = [];
  const store = new CloudProjectStore(server.open(), (status) => statuses.push(status));
  store.finishLoading(store.load().data);
  assert.equal(store.save(doc('Правка').data), true);
  assert.equal(statuses.at(-1)?.state, 'saving');
  t.mock.timers.tick(1000);
  await settle();
  assert.deepEqual([statuses.at(-1)?.state, statuses.at(-1)?.message], ['offline', 'Не сохранено — не закрывайте страницу']);
  server.offline = false;
  t.mock.timers.tick(5000);
  await settle();
  assert.equal(server.projects.get('project-1')?.name, 'Правка');
  assert.equal(statuses.at(-1)?.state, 'saved');
  store.dispose();
});

test('при полностью заблокированном хранилище проект открывается и сохраняется', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const server = installServer(1, 'Исходный');
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('SecurityError'); }
  });
  t.after(() => Object.defineProperty(globalThis, 'localStorage', original));

  const statuses: CloudProjectStatus[] = [];
  const store = new CloudProjectStore(server.open(), (status) => statuses.push(status));
  await store.prepare();
  const { data } = store.load();
  assert.equal(data.projectName, 'Исходный');
  store.finishLoading(data);
  store.save(doc('Правка').data);
  await store.flushNow();
  assert.deepEqual(server.projects.get('project-1'), { revision: 2, name: 'Правка' });
  assert.equal(statuses.at(-1)?.state, 'saved');

  server.offline = true;
  store.save(doc('Без сети').data);
  await store.flushNow();
  assert.equal(statuses.at(-1)?.message, 'Не сохранено — не закрывайте страницу');
  store.clear();
  store.dispose();
});
