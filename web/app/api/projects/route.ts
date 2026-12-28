import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';
import { createEmptyDocument, normalizeProjectDocument } from '@/server/projects';

type SummaryRow = {
  id: string;
  name: string;
  revision: number;
  moduleCount: number;
  source: string;
  updatedAt: string;
};

function encodeCursor(row: SummaryRow) {
  return btoa(JSON.stringify([row.updatedAt, row.id]));
}

function decodeCursor(value: string | null): [string, string] | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(atob(value));
    return Array.isArray(parsed) && parsed.length === 2 ? [String(parsed[0]), String(parsed[1])] : null;
  } catch {
    throw new HttpError(400, 'Некорректный cursor.', 'INVALID_CURSOR');
  }
}

export async function GET(request: Request) {
  try {
    const account = await requireUsableAccount(request);
    const url = new URL(request.url);
    const query = String(url.searchParams.get('query') || '').trim().slice(0, 120);
    const cursor = decodeCursor(url.searchParams.get('cursor'));
    const conditions = ['account_id = ?', 'deleted_at IS NULL'];
    const bindings: unknown[] = [account.accountId];
    if (query) {
      conditions.push('name LIKE ?');
      bindings.push(`%${query}%`);
    }
    if (cursor) {
      conditions.push('(updated_at < ? OR (updated_at = ? AND id < ?))');
      bindings.push(cursor[0], cursor[0], cursor[1]);
    }
    const result = await getD1().prepare(`SELECT id, name, revision, module_count AS moduleCount,
      source, updated_at AS updatedAt FROM projects WHERE ${conditions.join(' AND ')}
      ORDER BY updated_at DESC, id DESC LIMIT 31`).bind(...bindings).all<SummaryRow>();
    const rows = result.results ?? [];
    const hasMore = rows.length > 30;
    const projects = rows.slice(0, 30);
    return json({ projects, nextCursor: hasMore ? encodeCursor(projects[projects.length - 1]) : null });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const body = await readJson(request) as { name?: unknown };
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    if (!name) throw new HttpError(400, 'Введите название проекта.', 'INVALID_NAME');
    const document = createEmptyDocument(name);
    document.data.drawerSlideSystem = account.defaultDrawerSlideSystem;
    const normalized = normalizeProjectDocument(document);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await getD1().prepare(`INSERT INTO projects
      (id, account_id, name, document_json, schema_version, revision, module_count, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, 'new', ?, ?)`)
      .bind(id, account.accountId, normalized.name, normalized.documentJson, normalized.schemaVersion, normalized.moduleCount, now, now)
      .run();
    return json({ id, name: normalized.name, revision: 1, document: normalized.document, updatedAt: now }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
