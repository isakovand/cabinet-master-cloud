import { APP_VERSION, PROJECT_FILE_TYPE, PROJECT_FILE_VERSION } from "../config.js";

export class ProjectDocumentError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "ProjectDocumentError";
    this.code = code;
  }
}

function assertObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ProjectDocumentError("Некорректный файл проекта.", "INVALID_DOCUMENT");
  }
  return value;
}

export function createProjectDocument(data, options = {}) {
  return {
    type: PROJECT_FILE_TYPE,
    version: PROJECT_FILE_VERSION,
    appVersion: options.appVersion || APP_VERSION,
    exportedAt: options.exportedAt || new Date().toISOString(),
    data: structuredCloneSafe(assertObject(data))
  };
}

export function migrateV1ToV2(document) {
  const source = assertObject(document);
  if (source.type === PROJECT_FILE_TYPE && Number(source.version) === 1) {
    return createProjectDocument(assertObject(source.state), {
      appVersion: String(source.app || "CabPhp legacy"),
      exportedAt: source.exportedAt
    });
  }
  // Raw localStorage values predate the document envelope.
  if (!source.type && !source.version) {
    return createProjectDocument(source, { appVersion: "CabPhp legacy" });
  }
  throw new ProjectDocumentError("Неподдерживаемая версия проекта.", "UNSUPPORTED_VERSION");
}

export function readProjectDocument(value) {
  const source = assertObject(value);
  if (source.type === PROJECT_FILE_TYPE) {
    const version = Number(source.version);
    if (version > PROJECT_FILE_VERSION) {
      throw new ProjectDocumentError(
        `Проект создан в более новой версии (${version}).`,
        "FUTURE_VERSION"
      );
    }
    if (version === PROJECT_FILE_VERSION) {
      return { document: source, data: structuredCloneSafe(assertObject(source.data)), migrated: false };
    }
    const document = migrateV1ToV2(source);
    return { document, data: structuredCloneSafe(document.data), migrated: true };
  }
  const document = migrateV1ToV2(source);
  return { document, data: structuredCloneSafe(document.data), migrated: true };
}

export function serializeProjectDocument(data, options = {}) {
  return JSON.stringify(createProjectDocument(data, options), null, options.pretty === false ? 0 : 2);
}

export function deserializeProjectDocument(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text));
  } catch {
    throw new ProjectDocumentError("Файл проекта содержит некорректный JSON.", "INVALID_JSON");
  }
  return readProjectDocument(parsed);
}

function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}
