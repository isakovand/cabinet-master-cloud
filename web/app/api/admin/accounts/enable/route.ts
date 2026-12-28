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
    await getD1().prepare('UPDATE accounts SET disabled_at = NULL WHERE id = ?').bind(account.id).run();
    return new Response(null, { status: 204 });
  } catch (error) { return errorResponse(error); }
}
