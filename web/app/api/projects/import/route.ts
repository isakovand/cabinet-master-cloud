import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';
import { normalizeProjectDocument, projectPayload, type ProjectRow } from '@/server/projects';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const body = await readJson(request) as { document?: unknown; importHash?: unknown; source?: unknown; allowDuplicate?: unknown };
    const importHash = String(body?.importHash || '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(importHash)) {
      throw new HttpError(400, 'Некорректный hash импорта.', 'INVALID_IMPORT_HASH');
    }
    const normalized = normalizeProjectDocument(body.document);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const source = body.source === 'file_import' ? 'file_import' : 'local_import';
    // Background migration must remain idempotent. Only a confirmed user file
    // import is allowed to create a second active copy.
    const allowDuplicate = source === 'file_import' && body.allowDuplicate === true;
    const db = getD1();
    const existing = () => db.prepare(`SELECT id, name, document_json AS documentJson, revision,
      module_count AS moduleCount, source, updated_at AS updatedAt FROM projects
      WHERE account_id = ? AND import_hash = ? AND deleted_at IS NULL
      ORDER BY created_at DESC, id DESC LIMIT 1`)
      .bind(account.accountId, importHash).first<ProjectRow>();

    // Check and insert in a single SQLite statement to avoid duplicate imports
    // when two unconfirmed requests arrive simultaneously. Deleted rows never
    // take part in this check. Confirmed copies retain the same fingerprint.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const inserted = await db.prepare(`INSERT INTO projects
        (id, account_id, name, document_json, schema_version, revision, module_count, source, import_hash, created_at, updated_at)
        SELECT ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?
        WHERE ? = 1 OR NOT EXISTS (
          SELECT 1 FROM projects WHERE account_id = ? AND import_hash = ? AND deleted_at IS NULL
        )`)
        .bind(id, account.accountId, normalized.name, normalized.documentJson, normalized.schemaVersion,
          normalized.moduleCount, source, importHash, now, now, allowDuplicate ? 1 : 0, account.accountId, importHash)
        .run();
      if ((inserted.meta.changes ?? 0) > 0) {
        return json({ id, name: normalized.name, revision: 1, document: normalized.document, updatedAt: now, deduplicated: false }, { status: 201 });
      }
      const match = await existing();
      if (match) return json({ ...projectPayload(match), deduplicated: true });
      // A matching project was deleted between the insert and read. Try again.
    }
    throw new HttpError(409, 'Список проектов изменился. Повторите импорт.', 'IMPORT_RETRY');
  } catch (error) {
    return errorResponse(error);
  }
}
