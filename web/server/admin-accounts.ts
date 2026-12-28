import { requireOrigin } from './auth';
import { requireAdmin } from './admin-auth';
import { hashPassword, randomTemporaryPassword } from './crypto';
import { getD1 } from './db';
import { HttpError } from './errors';

export async function requireAdminMutation(request: Request) {
  requireOrigin(request);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Ожидается JSON.', 'INVALID_CONTENT_TYPE');
  }
  return requireAdmin(request);
}

export function normalizeLogin(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 200) : '';
}

export async function findAccountByLogin(login: string) {
  return getD1().prepare(`SELECT id, login, disabled_at AS disabledAt FROM accounts
    WHERE login = ? COLLATE NOCASE`).bind(login).first<{ id: string; login: string; disabledAt: string | null }>();
}

export async function createTemporaryCredential() {
  const temporaryPassword = randomTemporaryPassword();
  return { temporaryPassword, passwordPhc: await hashPassword(temporaryPassword) };
}

export function requireLogin(value: unknown) {
  const login = normalizeLogin(value);
  if (!login) throw new HttpError(400, 'Укажите логин.', 'INVALID_LOGIN');
  return login;
}
