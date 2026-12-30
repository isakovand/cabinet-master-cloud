import assert from "node:assert/strict";
import test from "node:test";
import { PROJECT_FILE_TYPE, PROJECT_FILE_VERSION, STORAGE_BACKUP_KEY, STORAGE_KEY } from "../src/config.js";
import { loadStoredProject, saveStoredProject } from "../src/data/browser-storage.js";
import {
  ProjectDocumentError,
  createProjectDocument,
  deserializeProjectDocument,
  readProjectDocument,
  parseProjectImportText,
  readProjectImportFile,
  serializeProjectDocument
} from "../src/data/project-document.js";

class MemoryStorage {
  #items = new Map();
  getItem(key) { return this.#items.has(key) ? this.#items.get(key) : null; }
  setItem(key, value) { this.#items.set(key, String(value)); }
  removeItem(key) { this.#items.delete(key); }
}

const sample = { projectName: "Round trip", modules: [], extraFutureSafeField: { enabled: true } };

test("schema v2 round-trip preserves project data", () => {
  const serialized = serializeProjectDocument(sample, { exportedAt: "2026-08-19T00:00:00.000Z" });
  const result = deserializeProjectDocument(serialized);
  assert.equal(result.document.version, PROJECT_FILE_VERSION);
  assert.deepEqual(result.data, sample);
  assert.equal(result.migrated, false);
});

test("v1 project file migrates to v2", () => {
  const legacy = { type: PROJECT_FILE_TYPE, version: 1, app: "CabPhp", exportedAt: "2025-01-01T00:00:00.000Z", state: sample };
  const result = readProjectDocument(legacy);
  assert.equal(result.document.version, 2);
  assert.deepEqual(result.data, sample);
  assert.equal(result.migrated, true);
});

test("raw legacy localStorage is backed up before migration", () => {
  const storage = new MemoryStorage();
  const raw = JSON.stringify(sample);
  storage.setItem(STORAGE_KEY, raw);
  const result = loadStoredProject({ storage });
  assert.deepEqual(result.data, sample);
  assert.equal(storage.getItem(STORAGE_BACKUP_KEY), raw);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).version, 2);
});

test("save adapter writes a v2 envelope", () => {
  const storage = new MemoryStorage();
  saveStoredProject(sample, { storage });
  const saved = JSON.parse(storage.getItem(STORAGE_KEY));
  assert.equal(saved.type, PROJECT_FILE_TYPE);
  assert.equal(saved.version, 2);
  assert.deepEqual(saved.data, sample);
});

test("invalid JSON and future versions fail without mutation", () => {
  assert.throws(() => deserializeProjectDocument("{"), (error) => error instanceof ProjectDocumentError && error.code === "INVALID_JSON");
  const storage = new MemoryStorage();
  const future = JSON.stringify({ ...createProjectDocument(sample), version: 999 });
  storage.setItem(STORAGE_KEY, future);
  assert.throws(() => loadStoredProject({ storage }), (error) => error.code === "FUTURE_VERSION");
  assert.equal(storage.getItem(STORAGE_KEY), future);
  assert.equal(storage.getItem(STORAGE_BACKUP_KEY), null);
});

test("import accepts project data by content, regardless of filename or MIME type", async () => {
  const text = serializeProjectDocument({projectName: "Шкаф", modules: [{id:"m1", width_mm:400}]});
  for (const [name, type] of [["wardrobe.cabphp.json", "application/json"], ["wardrobe.txt", "text/plain"], ["wardrobe.php", "application/x-httpd-php"], ["wardrobe", "application/octet-stream"]]) {
    const doc = await readProjectImportFile(new File([text], name, { type }));
    assert.equal(doc.data.projectName, "Шкаф");
    assert.equal(doc.data.modules[0].width_mm, 400);
  }
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
  assert.equal((await readProjectImportFile(new File([utf16], "wardrobe.txt"))).data.projectName, "Шкаф");
});

test("paste accepts BOM, fenced JSON and legacy projects", () => {
  const text = serializeProjectDocument(sample);
  for (const source of ["\uFEFF" + text, "\n" + text + "\n", "```json\n" + text + "\n```"]) {
    assert.deepEqual(parseProjectImportText(source).data, sample);
  }
  assert.deepEqual(parseProjectImportText(JSON.stringify(sample)), sample);
  const legacy = {type: PROJECT_FILE_TYPE, version: 1, state: sample};
  assert.deepEqual(readProjectDocument(parseProjectImportText(JSON.stringify(legacy))).data, sample);
});

test("unrelated text, PHP source, zip and malformed project never become a new project", async () => {
  for (const invalid of ["", "<?php echo 'hello'; ?>", "{", "{}", "[]", '{"modules": [null]}', '"text"']) {
    assert.throws(() => parseProjectImportText(invalid), ProjectDocumentError);
  }
  assert.throws(() => parseProjectImportText(JSON.stringify({...createProjectDocument(sample),version: 999})), error => error.code === "FUTURE_VERSION");
  await assert.rejects(readProjectImportFile(new File([Uint8Array.of(80,75,3,4,255)], "file.zip")), ProjectDocumentError);
});
