import { createSession } from './auth';
import { fakePasswordCheck, hashPassword, verifyPassword } from './crypto';
import { getD1 } from './db';
import { HttpError } from './errors';

const INVALID_MESSAGE = 'Неверный логин или пароль.';

type AccountRow = {
  id: string;
  passwordPhc: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
  disabledAt: string | null;
};

function lockDurationMs(failedAttempts: number) {
  const exponent = Math.max(0, failedAttempts - 5);
  return Math.min(24 * 60 * 60 * 1000, 15 * 60 * 1000 * (2 ** exponent));
}

export async function login(loginValue: unknown, passwordValue: unknown, request: Request) {
  const loginName = typeof loginValue === 'string' ? loginValue.trim().slice(0, 200) : '';
  const password = typeof passwordValue === 'string' ? passwordValue.slice(0, 201) : '';
  const account = loginName ? await getD1().prepare(`
    SELECT id, password_phc AS passwordPhc, failed_attempts AS failedAttempts,
      locked_until AS lockedUntil, disabled_at AS disabledAt
    FROM accounts WHERE login = ? COLLATE NOCASE
  `).bind(loginName).first<AccountRow>() : null;
  const now = new Date();

  if (account?.lockedUntil && new Date(account.lockedUntil).getTime() > now.getTime()) {
    throw new HttpError(429, 'Слишком много попыток. Попробуйте позже.', 'LOGIN_LOCKED');
  }
  if (!account || !account.passwordPhc || password.length > 200) {
    await fakePasswordCheck(password.slice(0, 200));
    throw new HttpError(401, INVALID_MESSAGE, 'INVALID_CREDENTIALS');
  }

  const verification = await verifyPassword(password, account.passwordPhc);
  if (!verification.valid) {
    const failedAttempts = account.failedAttempts + 1;
    const lockedUntil = failedAttempts >= 5
      ? new Date(now.getTime() + lockDurationMs(failedAttempts)).toISOString()
      : null;
    await getD1().prepare('UPDATE accounts SET failed_attempts = ?, locked_until = ? WHERE id = ?')
      .bind(failedAttempts, lockedUntil, account.id)
      .run();
    if (lockedUntil) throw new HttpError(429, 'Слишком много попыток. Попробуйте позже.', 'LOGIN_LOCKED');
    throw new HttpError(401, INVALID_MESSAGE, 'INVALID_CREDENTIALS');
  }
  if (account.disabledAt) throw new HttpError(403, 'Аккаунт отключён.', 'ACCOUNT_DISABLED');

  const passwordPhc = verification.needsRehash ? await hashPassword(password) : account.passwordPhc;
  await getD1().prepare(
    'UPDATE accounts SET password_phc = ?, failed_attempts = 0, locked_until = NULL, last_seen_at = ? WHERE id = ?'
  ).bind(passwordPhc, now.toISOString(), account.id).run();
  return createSession(account.id, request);
}
