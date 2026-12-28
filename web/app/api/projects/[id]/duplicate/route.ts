import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json } from '@/server/http';
import { findOwnedProject, normalizeProjectDocument } from '@/server/projects';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const { id } = await context.params;
    const current = await findOwnedProject(account.accountId, id);
    if (!current) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
    const parsed = JSON.parse(current.documentJson);
    parsed.data.projectName = `${current.name} — копия`.slice(0, 120);
    const normalized = normalizeProjectDocument(parsed);
    const duplicateId = crypto.randomUUID();
    const now = new Date().toISOString();
    await getD1().prepare(`INSERT INTO projects
      (id, account_id, name, document_json, schema_version, revision, module_count, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, 'duplicate', ?, ?)`)
      .bind(duplicateId, account.accountId, normalized.name, normalized.documentJson,
        normalized.schemaVersion, normalized.moduleCount, now, now)
      .run();
    return json({ id: duplicateId, name: normalized.name, revision: 1, updatedAt: now }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
