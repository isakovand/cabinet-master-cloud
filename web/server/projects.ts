import { getD1 } from './db';
export { createEmptyDocument, normalizeProjectDocument } from './project-document';

export type ProjectRow = {
  id: string;
  name: string;
  documentJson: string;
  revision: number;
  moduleCount: number;
  source: string;
  updatedAt: string;
};

export async function findOwnedProject(accountId: string, projectId: string) {
  return getD1().prepare(`SELECT id, name, document_json AS documentJson, revision,
    module_count AS moduleCount, source, updated_at AS updatedAt
    FROM projects WHERE id = ? AND account_id = ? AND deleted_at IS NULL`)
    .bind(projectId, accountId)
    .first<ProjectRow>();
}

export function projectPayload(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    document: JSON.parse(row.documentJson),
    revision: row.revision,
    moduleCount: row.moduleCount,
    source: row.source,
    updatedAt: row.updatedAt
  };
}
