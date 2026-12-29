import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';
import { findOwnedProject, normalizeProjectDocument, projectPayload } from '@/server/projects';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const account = await requireUsableAccount(request);
    const { id } = await context.params;
    const row = await findOwnedProject(account.accountId, id);
    if (!row) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
    return json(projectPayload(row));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const { id } = await context.params;
    const body = await readJson(request) as { document?: unknown; baseRevision?: unknown; saveAttemptId?: unknown };
    const baseRevision = Number(body.baseRevision);
    const saveAttemptId = String(body.saveAttemptId || '').slice(0, 120);
    if (!Number.isInteger(baseRevision) || baseRevision < 1 || !saveAttemptId) {
      throw new HttpError(400, 'Некорректные параметры сохранения.', 'INVALID_SAVE');
    }
    const normalized = normalizeProjectDocument(body.document);
    const now = new Date().toISOString();
    const result = await getD1().prepare(`UPDATE projects SET name = ?, document_json = ?, schema_version = ?,
      revision = revision + 1, module_count = ?, updated_at = ?
      WHERE id = ? AND account_id = ? AND deleted_at IS NULL AND revision = ?`)
      .bind(normalized.name, normalized.documentJson, normalized.schemaVersion, normalized.moduleCount,
        now, id, account.accountId, baseRevision)
      .run();
    if ((result.meta.changes ?? 0) > 0) {
      return json({ id, revision: baseRevision + 1, updatedAt: now, name: normalized.name });
    }

    const current = await findOwnedProject(account.accountId, id);
    if (!current) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
    // Повтор после потерянного ответа: эти данные уже сохранены, конфликта нет.
    if (JSON.stringify(JSON.parse(current.documentJson).data) === JSON.stringify(normalized.document.data)) {
      return json({ id, revision: current.revision, updatedAt: current.updatedAt, name: current.name });
    }
    let recovery = await getD1().prepare(
      'SELECT id FROM projects WHERE account_id = ? AND conflict_attempt_id = ?'
    ).bind(account.accountId, saveAttemptId).first<{ id: string }>();
    if (!recovery) {
      const recoveryId = crypto.randomUUID();
      const recoveryName = `${normalized.name} — конфликт ${new Date(now).toLocaleString('ru-RU')}`.slice(0, 120);
      try {
        await getD1().prepare(`INSERT INTO projects
          (id, account_id, name, document_json, schema_version, revision, module_count, source,
           conflict_of_project_id, conflict_attempt_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 1, ?, 'conflict_copy', ?, ?, ?, ?)`)
          .bind(recoveryId, account.accountId, recoveryName, normalized.documentJson, normalized.schemaVersion,
            normalized.moduleCount, id, saveAttemptId, now, now)
          .run();
        recovery = { id: recoveryId };
      } catch {
        recovery = await getD1().prepare(
          'SELECT id FROM projects WHERE account_id = ? AND conflict_attempt_id = ?'
        ).bind(account.accountId, saveAttemptId).first<{ id: string }>();
      }
    }
    return json({ code: 'REVISION_CONFLICT', currentRevision: current.revision, recoveryProjectId: recovery?.id }, { status: 409 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const { id } = await context.params;
    const body = await readJson(request) as { name?: unknown };
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) throw new HttpError(400, 'Название не может быть пустым.', 'INVALID_NAME');
    const current = await findOwnedProject(account.accountId, id);
    if (!current) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
    if (name === current.name) return json({ id, name, revision: current.revision, updatedAt: current.updatedAt });
    const parsed = JSON.parse(current.documentJson);
    parsed.data.projectName = name;
    const normalized = normalizeProjectDocument(parsed);
    const now = new Date().toISOString();
    await getD1().prepare(`UPDATE projects SET name = ?, document_json = ?, revision = revision + 1,
      updated_at = ? WHERE id = ? AND account_id = ? AND deleted_at IS NULL`)
      .bind(normalized.name, normalized.documentJson, now, id, account.accountId)
      .run();
    return json({ id, name: normalized.name, revision: current.revision + 1, updatedAt: now });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const account = await requireUsableAccount(request);
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) {
      throw new HttpError(403, 'Недопустимый источник запроса.', 'INVALID_ORIGIN');
    }
    const { id } = await context.params;
    const result = await getD1().prepare(
      'UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ? AND account_id = ? AND deleted_at IS NULL'
    ).bind(new Date().toISOString(), new Date().toISOString(), id, account.accountId).run();
    if ((result.meta.changes ?? 0) === 0) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
