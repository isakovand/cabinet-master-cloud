import { getD1 } from './db';
import { randomToken, sha256Hex } from './crypto';
import { HttpError } from './errors';

export const SESSION_COOKIE = 'cm_session';
const SESSION_DAYS = 30;
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

export type AccountIdentity = {
  accountId: string;
  login: string;
  email: string;
  companyName: string;
  mustChangePassword: boolean;
  defaultDrawerSlideSystem: string;
  sessionTokenHash: string;
};

export { HttpError } from './errors';

function cookieValue(request: Request, name: string) {
  for (const cookie of request.headers.get('cookie')?.split(';') ?? []) {
    const separator = cookie.indexOf('=');
    if (separator >= 0 && cookie.slice(0, separator).trim() === name) return cookie.slice(separator + 1).trim();
  }
  return '';
}

export function sessionCookie(token: string, request: Request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`;
}

export function clearSessionCookie(request: Request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=0`;
}

export async function createSession(accountId: string, request: Request) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  await getD1().prepare(
    'INSERT INTO sessions (token_hash, account_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(tokenHash, accountId, now.toISOString(), now.toISOString(), new Date(now.getTime() + SESSION_DAYS * 86400_000).toISOString()).run();
  return sessionCookie(token, request);
}

export async function revokeCurrentSession(request: Request) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return;
  await getD1().prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .bind(new Date().toISOString(), await sha256Hex(token))
    .run();
}

export async function requireAccount(request: Request): Promise<AccountIdentity> {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) throw new HttpError(401, 'Требуется вход.', 'UNAUTHORIZED');
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const session = await getD1().prepare(`
    SELECT s.account_id AS accountId, s.last_seen_at AS lastSeenAt, s.expires_at AS expiresAt,
      s.revoked_at AS revokedAt, a.login, a.email, a.company_name AS companyName,
      a.disabled_at AS disabledAt,
      a.must_change_password AS mustChangePassword,
      a.default_drawer_slide_system AS defaultDrawerSlideSystem
    FROM sessions s JOIN accounts a ON a.id = s.account_id
    WHERE s.token_hash = ?
  `).bind(tokenHash).first<{
    accountId: string;
    lastSeenAt: string;
    expiresAt: string;
    revokedAt: string | null;
    login: string;
    email: string;
    companyName: string;
    disabledAt: string | null;
    mustChangePassword: number;
    defaultDrawerSlideSystem: string;
  }>();
  if (session?.disabledAt) throw new HttpError(403, 'Аккаунт отключён.', 'ACCOUNT_DISABLED');
  if (!session || session.revokedAt || new Date(session.expiresAt).getTime() <= now.getTime()) {
    throw new HttpError(401, 'Требуется вход.', 'UNAUTHORIZED');
  }

  if (now.getTime() - new Date(session.lastSeenAt).getTime() >= RENEW_AFTER_MS) {
    await getD1().batch([
      getD1().prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?')
        .bind(now.toISOString(), new Date(now.getTime() + SESSION_DAYS * 86400_000).toISOString(), tokenHash),
      getD1().prepare('UPDATE accounts SET last_seen_at = ? WHERE id = ?')
        .bind(now.toISOString(), session.accountId)
    ]);
  }
  return {
    accountId: session.accountId,
    login: session.login,
    email: session.email,
    companyName: session.companyName,
    mustChangePassword: session.mustChangePassword === 1,
    defaultDrawerSlideSystem: session.defaultDrawerSlideSystem || 'grass',
    sessionTokenHash: tokenHash
  };
}

export async function requireUsableAccount(request: Request) {
  const account = await requireAccount(request);
  if (account.mustChangePassword) {
    throw new HttpError(403, 'Необходимо сменить временный пароль.', 'PASSWORD_CHANGE_REQUIRED');
  }
  return account;
}

export function requireOrigin(request: Request) {
  if (request.method !== 'GET') {
    const origin = request.headers.get('origin');
    if (!origin || origin !== new URL(request.url).origin) {
      throw new HttpError(403, 'Недопустимый источник запроса.', 'INVALID_ORIGIN');
    }
  }
}

export function requireSameOrigin(request: Request) {
  requireOrigin(request);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Ожидается JSON.', 'INVALID_CONTENT_TYPE');
  }
}
