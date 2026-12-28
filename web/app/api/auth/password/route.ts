import { requireAccount, requireSameOrigin } from '@/server/auth';
import { hashPassword, validatePassword, verifyPassword } from '@/server/crypto';
import { getD1 } from '@/server/db';
import { HttpError } from '@/server/errors';
import { errorResponse, readJson } from '@/server/http';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireAccount(request);
    const body = await readJson(request, 4096) as { currentPassword?: unknown; newPassword?: unknown };
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = body.newPassword;
    const row = await getD1().prepare('SELECT password_phc AS passwordPhc FROM accounts WHERE id = ?')
      .bind(account.accountId).first<{ passwordPhc: string | null }>();
    if (!row || !(await verifyPassword(currentPassword, row.passwordPhc)).valid) {
      throw new HttpError(401, 'Текущий пароль неверен.', 'INVALID_CURRENT_PASSWORD');
    }
    if (!validatePassword(newPassword)) {
      throw new HttpError(400, 'Новый пароль должен содержать от 10 до 200 символов.', 'WEAK_PASSWORD');
    }
    if ((await verifyPassword(newPassword, row.passwordPhc)).valid) {
      throw new HttpError(400, 'Новый пароль должен отличаться от текущего.', 'PASSWORD_UNCHANGED');
    }
    const now = new Date().toISOString();
    await getD1().batch([
      getD1().prepare('UPDATE accounts SET password_phc = ?, must_change_password = 0 WHERE id = ?')
        .bind(await hashPassword(newPassword), account.accountId),
      getD1().prepare(`UPDATE sessions SET revoked_at = ?
        WHERE account_id = ? AND token_hash <> ? AND revoked_at IS NULL`)
        .bind(now, account.accountId, account.sessionTokenHash)
    ]);
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
