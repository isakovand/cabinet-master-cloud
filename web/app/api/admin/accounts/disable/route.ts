import { findAccountByLogin, requireAdminMutation, requireLogin } from '@/server/admin-accounts';
import { getD1 } from '@/server/db';
import { HttpError } from '@/server/errors';
import { errorResponse, readJson } from '@/server/http';

export async function POST(request: Request) {
  try {
    await requireAdminMutation(request);
    const login = requireLogin((await readJson(request, 4096) as { login?: unknown }).login);
    const account = await findAccountByLogin(login);
    if (!account) throw new HttpError(404, 'Аккаунт не найден.', 'NOT_FOUND');
    const active = await getD1().prepare('SELECT count(*) AS count FROM accounts WHERE disabled_at IS NULL').first<{ count: number }>();
    if (!account.disabledAt && (active?.count ?? 0) <= 1) throw new HttpError(400, 'Нельзя отключить последний активный аккаунт.', 'LAST_ACTIVE_ACCOUNT');
    const now = new Date().toISOString();
    await getD1().batch([
      getD1().prepare('UPDATE accounts SET disabled_at = ? WHERE id = ?').bind(now, account.id),
      getD1().prepare('UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now, account.id)
    ]);
    return new Response(null, { status: 204 });
  } catch (error) { return errorResponse(error); }
}
