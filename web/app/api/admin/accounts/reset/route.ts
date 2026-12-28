import { createTemporaryCredential, findAccountByLogin, requireAdminMutation, requireLogin } from '@/server/admin-accounts';
import { getD1 } from '@/server/db';
import { HttpError } from '@/server/errors';
import { errorResponse, json, readJson } from '@/server/http';

export async function POST(request: Request) {
  try {
    await requireAdminMutation(request);
    const login = requireLogin((await readJson(request, 4096) as { login?: unknown }).login);
    const account = await findAccountByLogin(login);
    if (!account) throw new HttpError(404, 'Аккаунт не найден.', 'NOT_FOUND');
    const credential = await createTemporaryCredential();
    const now = new Date().toISOString();
    await getD1().batch([
      getD1().prepare(`UPDATE accounts SET password_phc = ?, must_change_password = 1,
        failed_attempts = 0, locked_until = NULL WHERE id = ?`).bind(credential.passwordPhc, account.id),
      getD1().prepare('UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now, account.id)
    ]);
    return json({ login: account.login, temporaryPassword: credential.temporaryPassword });
  } catch (error) { return errorResponse(error); }
}
