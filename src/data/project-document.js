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

// An imported file is data, not executable code. The filename and MIME type
// can be changed by Android, email or a chat app; only the content matters.
export function parseProjectImportText(text) {
  const source = String(text ?? "").trim();
  const fenced = source.match(/^```(?:json|text|txt|php)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/i);
  let value;
  try {
    value = JSON.parse(fenced ? fenced[1].trim() : source);
  } catch {
    throw new ProjectDocumentError("Не удалось прочитать проект. Нужен полный текст JSON, а не код PHP или архив ZIP.", "INVALID_JSON");
  }
  const { data } = readProjectDocument(value);
  if (!Array.isArray(data.modules) || data.modules.some(module => !module || typeof module !== "object" || Array.isArray(module))) {
    throw new ProjectDocumentError("В файле нет списка модулей Cabinet Master. Проверьте содержимое проекта.", "INVALID_DOCUMENT");
  }
  return value;
}

export async function readProjectImportFile(file) {
  if (file.size > 10 * 1024 * 1024) {
    throw new ProjectDocumentError("Файл слишком большой для импорта проекта.", "PAYLOAD_TOO_LARGE");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
    : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  let text;
  try { text = new TextDecoder(encoding, { fatal: true }).decode(bytes); }
  catch { throw new ProjectDocumentError("Файл не является текстовым проектом JSON. Если это ZIP, сначала распакуйте его.", "INVALID_JSON"); }
  return parseProjectImportText(text);
}

function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}
