import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';

function lengthMm(value: unknown, positive = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (positive && !value))
    throw new HttpError(400, 'Проверьте размеры фасадов и зазоры.', 'INVALID_DIMENSION');
  return value;
}

function parseTemplate(body: unknown) {
  const input = body as { name?: unknown; scheme?: Record<string, unknown> } | null;
  const name = typeof input?.name === 'string' ? input.name.trim().replace(/\s+/gu, ' ') : '';
  const s = input?.scheme;
  if (!name || name.length > 80 || !Array.isArray(s?.rows) || !s.rows.length)
    throw new HttpError(400, 'Укажите название и схему фасадов.', 'INVALID_TEMPLATE');
  const rows = s.rows.map(row => {
    if (typeof row?.locked !== 'boolean' || typeof row?.guide !== 'boolean')
      throw new HttpError(400, 'Проверьте фиксацию высот.', 'INVALID_ROW');
    return { height: lengthMm(row.height, true), locked: row.locked, gap: lengthMm(row.gap),
      offset: row.offset == null ? null : lengthMm(row.offset), guide: row.guide };
  });
  return { name, scheme: { top: lengthMm(s.top), bottom: lengthMm(s.bottom),
    left: lengthMm(s.left), right: lengthMm(s.right), ...(s.inset === true ? {inset:true} : {}),
    ...(s.referenceEdge === 'top' || s.referenceEdge === 'bottom' ? {referenceEdge:s.referenceEdge} : {}),
    ...(s.autoGap === false ? {autoGap:false} : {}),
    ...(s.equalFreeHeights === true ? {equalFreeHeights:true} : {}),
    ...(typeof s.autoGapTarget === 'number' && Number.isFinite(s.autoGapTarget) && s.autoGapTarget >= 0 ? {autoGapTarget:s.autoGapTarget} : {}), rows } };
}

export async function GET(request: Request) {
  try {
    const account = await requireUsableAccount(request);
    const result = await getD1().prepare(
      'SELECT id, name, scheme_json FROM facade_templates WHERE account_id = ? ORDER BY name_key'
    ).bind(account.accountId).all<{ id: string; name: string; scheme_json: string }>();
    return json({ templates: result.results.map(row => ({
      id: row.id, name: row.name, scheme: JSON.parse(row.scheme_json)
    })) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const { name, scheme } = parseTemplate(await readJson(request, 65536));
    const id = crypto.randomUUID();
    const result = await getD1().prepare(`INSERT INTO facade_templates
      (id,account_id,name,name_key,scheme_json,created_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(account_id,name_key) DO NOTHING`)
      .bind(id, account.accountId, name, name.normalize('NFC').toLowerCase(),
        JSON.stringify(scheme), new Date().toISOString()).run();
    if (!result.meta.changes) throw new HttpError(409, 'Такое название уже есть в библиотеке.', 'DUPLICATE_TEMPLATE');
    return json({ id, name, scheme }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const body = await readJson(request, 65536) as { id?: string };
    const { name, scheme } = parseTemplate(body);
    const id = body.id;
    if (typeof id !== 'string' || !id) throw new HttpError(400, 'Выберите шаблон.', 'INVALID_TEMPLATE');
    const result = await getD1().prepare(`UPDATE OR IGNORE facade_templates
      SET name = ?, name_key = ?, scheme_json = ? WHERE id = ? AND account_id = ?`)
      .bind(name, name.normalize('NFC').toLowerCase(), JSON.stringify(scheme), id, account.accountId).run();
    if (!result.meta.changes) {
      const own = await getD1().prepare('SELECT id FROM facade_templates WHERE id = ? AND account_id = ?')
        .bind(id, account.accountId).first();
      if (!own) throw new HttpError(404, 'Шаблон не найден.', 'NOT_FOUND');
      throw new HttpError(409, 'Такое название уже есть в библиотеке.', 'DUPLICATE_TEMPLATE');
    }
    return json({ id, name, scheme });
  } catch (error) { return errorResponse(error); }
}
