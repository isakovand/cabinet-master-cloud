import assert from 'node:assert/strict';
import test from 'node:test';
import { createProjectStore } from '../src/data/project-store.js';

test('injected host store is used without wrapping or importing cloud code', () => {
  const hostStore = {
    load: () => ({ found: true, data: { projectName: 'Cloud' }, migrated: false }),
    save: () => true,
    clear: () => undefined
  };

  assert.equal(createProjectStore({ hostStore }), hostStore);
});

test('invalid host store falls back to browser storage adapter', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key)
  };
  const store = createProjectStore({ hostStore: {} });

  store.save({ projectName: 'Portable' }, { storage, key: 'project' });
  assert.equal(store.load({ storage, key: 'project' }).data.projectName, 'Portable');
  store.clear({ storage, key: 'project' });
  assert.equal(store.load({ storage, key: 'project' }).found, false);
});
