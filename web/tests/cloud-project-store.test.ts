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
