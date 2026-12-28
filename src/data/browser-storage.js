import { STORAGE_BACKUP_KEY, STORAGE_KEY } from "../config.js";
import { deserializeProjectDocument, serializeProjectDocument } from "./project-document.js";

export function loadStoredProject(options = {}) {
  const storage = options.storage || window.localStorage;
  const key = options.key || STORAGE_KEY;
  const backupKey = options.backupKey || STORAGE_BACKUP_KEY;
  const raw = storage.getItem(key);
  if (!raw) return { found: false, data: null, migrated: false };

  const result = deserializeProjectDocument(raw);
  if (result.migrated) {
    if (storage.getItem(backupKey) == null) storage.setItem(backupKey, raw);
    storage.setItem(key, JSON.stringify(result.document));
  }
  return { found: true, data: result.data, migrated: result.migrated };
}

export function saveStoredProject(data, options = {}) {
  const storage = options.storage || window.localStorage;
  const key = options.key || STORAGE_KEY;
  const serialized = serializeProjectDocument(data, { pretty: false });
  storage.setItem(key, serialized);
  return serialized;
}

export function clearStoredProject(options = {}) {
  const storage = options.storage || window.localStorage;
  storage.removeItem(options.key || STORAGE_KEY);
}
