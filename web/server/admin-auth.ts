import { env } from 'cloudflare:workers';
import { fakePasswordCheck, isValidPasswordPhc, randomToken, sha256Hex, verifyPassword } from './crypto';
import { getD1 } from './db';
import { HttpError } from './errors';

export const ADMIN_SESSION_COOKIE = 'cm_admin';
const ADMIN_SESSION_MS = 2 * 60 * 60 * 1000;
const INVALID_MESSAGE = 'Неверный логин или пароль.';

function cookieValue(request: Request, name: string) {
  for (const cookie of request.headers.get('cookie')?.split(';') ?? []) {
    const separator = cookie.indexOf('=');
    if (separator >= 0 && cookie.slice(0, separator).trim() === name) return cookie.slice(separator + 1).trim();
  }
  return '';
}

function adminConfiguration() {
  const login = env.ADMIN_LOGIN?.trim();
  const passwordPhc = env.ADMIN_PASSWORD_PHC?.trim();
  const iterations = passwordPhc?.split('$')[1];
  if (!login || !passwordPhc || !isValidPasswordPhc(passwordPhc) || iterations !== '100000') {
    throw new HttpError(503, 'Административный вход не настроен.', 'ADMIN_NOT_CONFIGURED');
  }
  return { login, passwordPhc };
}

function adminCookie(token: string, request: Request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${ADMIN_SESSION_COOKIE}=${token}; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=${ADMIN_SESSION_MS / 1000}`;
}

export function clearAdminCookie(request: Request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${ADMIN_SESSION_COOKIE}=; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=0`;
}

function lockDurationMs(failedAttempts: number) {
  const exponent = Math.max(0, failedAttempts - 5);
  return Math.min(24 * 60 * 60 * 1000, 15 * 60 * 1000 * (2 ** exponent));
}

export async function loginAdmin(loginValue: unknown, passwordValue: unknown, request: Request) {
  const { login, passwordPhc } = adminConfiguration();
  const now = new Date();
  const lockout = await getD1().prepare('SELECT failed_attempts AS failedAttempts, locked_until AS lockedUntil FROM admin_lockout WHERE id = 1')
    .first<{ failedAttempts: number; lockedUntil: string | null }>();
  if (!lockout) throw new HttpError(503, 'Административный вход не настроен.', 'ADMIN_NOT_CONFIGURED');
  if (lockout.lockedUntil && new Date(lockout.lockedUntil).getTime() > now.getTime()) {
    throw new HttpError(429, 'Слишком много попыток. Попробуйте позже.', 'ADMIN_LOCKED');
  }
  const submittedLogin = typeof loginValue === 'string' ? loginValue.trim().slice(0, 200) : '';
  const password = typeof passwordValue === 'string' ? passwordValue.slice(0, 201) : '';
  const verification = submittedLogin === login && password.length <= 200
    ? await verifyPassword(password, passwordPhc)
    : (await fakePasswordCheck(password.slice(0, 200)), { valid: false });
  if (!verification.valid) {
    const failedAttempts = lockout.failedAttempts + 1;
    const lockedUntil = failedAttempts >= 5 ? new Date(now.getTime() + lockDurationMs(failedAttempts)).toISOString() : null;
    await getD1().prepare('UPDATE admin_lockout SET failed_attempts = ?, locked_until = ? WHERE id = 1')
      .bind(failedAttempts, lockedUntil).run();
    if (lockedUntil) throw new HttpError(429, 'Слишком много попыток. Попробуйте позже.', 'ADMIN_LOCKED');
    throw new HttpError(401, INVALID_MESSAGE, 'INVALID_CREDENTIALS');
  }
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  await getD1().batch([
    getD1().prepare('UPDATE admin_lockout SET failed_attempts = 0, locked_until = NULL WHERE id = 1'),
    getD1().prepare('INSERT INTO admin_sessions (token_hash, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(tokenHash, now.toISOString(), now.toISOString(), new Date(now.getTime() + ADMIN_SESSION_MS).toISOString())
  ]);
  return adminCookie(token, request);
}

export async function requireAdmin(request: Request) {
  // Removing ADMIN_* revokes existing administrator cookies immediately.
  adminConfiguration();
  try {
    const token = cookieValue(request, ADMIN_SESSION_COOKIE);
    if (!token) throw new Error('missing');
    const session = await getD1().prepare('SELECT expires_at AS expiresAt, revoked_at AS revokedAt FROM admin_sessions WHERE token_hash = ?')
      .bind(await sha256Hex(token)).first<{ expiresAt: string; revokedAt: string | null }>();
    if (!session || session.revokedAt || new Date(session.expiresAt).getTime() <= Date.now()) throw new Error('invalid');
    return session;
  } catch {
    throw new HttpError(404, 'Страница не найдена.', 'NOT_FOUND');
  }
}

export async function revokeAdminSession(request: Request) {
  const token = cookieValue(request, ADMIN_SESSION_COOKIE);
  if (!token) return;
  await getD1().prepare('UPDATE admin_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .bind(new Date().toISOString(), await sha256Hex(token)).run();
}
