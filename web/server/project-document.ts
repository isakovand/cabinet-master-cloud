import { createProjectDocument, readProjectDocument } from '../../src/data/project-document.js';
import { PROJECT_FILE_VERSION } from '../../src/config.js';
import { HttpError } from './errors';

export type ProjectDocument = ReturnType<typeof createProjectDocument>;

export function normalizeProjectDocument(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Некорректный документ проекта.', 'INVALID_DOCUMENT');
  }
  let result;
  try {
    result = readProjectDocument(value);
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'INVALID_DOCUMENT';
    throw new HttpError(400, error instanceof Error ? error.message : 'Некорректный документ проекта.', code);
  }
  const document = createProjectDocument(result.data);
  const name = String(result.data.projectName || 'Новый проект').trim().slice(0, 120) || 'Новый проект';
  return {
    document,
    documentJson: JSON.stringify(document),
    name,
    moduleCount: Array.isArray(result.data.modules) ? result.data.modules.length : 0,
    schemaVersion: PROJECT_FILE_VERSION
  };
}

export function createEmptyDocument(name = 'Новый проект') {
  return createProjectDocument({ projectName: name, modules: [] });
}
