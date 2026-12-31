import assert from 'node:assert/strict';
import test from 'node:test';
import { importWithDuplicateConfirmation, importSeparateCloudProject } from '../lib/project-import';

const document = { data: { projectName: 'Шкаф', modules: [] } };
const duplicate = { id: 'old', name: 'Шкаф', deduplicated: true };
const fresh = { id: 'new', name: 'Шкаф', deduplicated: false };

test('свободный импорт не требует диалога', async () => {
  assert.deepEqual(await importWithDuplicateConfirmation(document, async (value, allow) => {
    assert.equal(value, document);
    assert.equal(allow, false);
    return fresh;
  }, () => assert.fail('no duplicate')), { result: fresh, cancelled: false });
});

test('отмена повторного импорта не создаёт копию', async () => {
  const calls: boolean[] = [];
  const result = await importWithDuplicateConfirmation(document, async (_, allow) => {
    calls.push(allow);
    return duplicate;
  }, name => { assert.equal(name, 'Шкаф'); return false; });
  assert.deepEqual(calls, [false]);
  assert.deepEqual(result, { result: null, cancelled: true });
});

test('подтверждение повторного импорта создаёт отдельную копию', async () => {
  const calls: boolean[] = [];
  const result = await importWithDuplicateConfirmation(document, async (value, allow) => {
    assert.equal(value, document);
    calls.push(allow);
    return allow ? fresh : duplicate;
  }, name => { assert.equal(name, 'Шкаф'); return true; });
  assert.deepEqual(calls, [false, true]);
  assert.deepEqual(result, { result: fresh, cancelled: false });
});

test('отдельный импорт сообщает об ошибке сервера или некорректном ответе', async () => {
  await assert.rejects(importSeparateCloudProject(document, () => false,
    async () => Response.json({ error: 'Ошибка сервера' }, { status: 400 })), /Ошибка сервера/);
  await assert.rejects(importSeparateCloudProject(document, () => false,
    async () => Response.json({ id: 'new', name: 'Шкаф' })), /Не удалось получить результат импорта проекта/);
});
