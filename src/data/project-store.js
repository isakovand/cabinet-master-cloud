import { clearStoredProject, loadStoredProject, saveStoredProject } from './browser-storage.js';

function isProjectStore(value) {
  return Boolean(
    value
      && typeof value.load === 'function'
      && typeof value.save === 'function'
      && typeof value.clear === 'function'
  );
}

export function createProjectStore(options = {}) {
  const hostStore = options.hostStore
    ?? (typeof globalThis !== 'undefined' ? globalThis.__CABINET_PROJECT_STORE__ : null);

  if (isProjectStore(hostStore)) return hostStore;

  return {
    load(storageOptions = {}) {
      return loadStoredProject(storageOptions);
    },
    save(data, storageOptions = {}) {
      return saveStoredProject(data, storageOptions);
    },
    clear(storageOptions = {}) {
      return clearStoredProject(storageOptions);
    }
  };
}
