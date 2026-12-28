import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';
import { normalizeProjectDocument, projectPayload, type ProjectRow } from '@/server/projects';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const body = await readJson(request) as { document?: unknown; importHash?: unknown; source?: unknown };
    const importHash = String(body?.importHash || '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(importHash)) {
      throw new HttpError(400, 'Некорректный hash импорта.', 'INVALID_IMPORT_HASH');
    }
    const existing = await getD1().prepare(`SELECT id, name, document_json AS documentJson, revision,
      module_count AS moduleCount, source, updated_at AS updatedAt FROM projects
      WHERE account_id = ? AND import_hash = ? AND deleted_at IS NULL`)
      .bind(account.accountId, importHash).first<ProjectRow>();
    if (existing) return json({ ...projectPayload(existing), deduplicated: true });

    const normalized = normalizeProjectDocument(body.document);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const source = body.source === 'file_import' ? 'file_import' : 'local_import';
    await getD1().prepare(`INSERT INTO projects
      (id, account_id, name, document_json, schema_version, revision, module_count, source, import_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`)
      .bind(id, account.accountId, normalized.name, normalized.documentJson, normalized.schemaVersion,
        normalized.moduleCount, source, importHash, now, now)
      .run();
    return json({ id, name: normalized.name, revision: 1, document: normalized.document, updatedAt: now, deduplicated: false }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
