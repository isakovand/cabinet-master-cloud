import { createTemporaryCredential, findAccountByLogin, requireAdminMutation, requireLogin } from '@/server/admin-accounts';
import { requireAdmin } from '@/server/admin-auth';
import { getD1 } from '@/server/db';
import { HttpError } from '@/server/errors';
import { errorResponse, json, readJson } from '@/server/http';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const result = await getD1().prepare(`SELECT login, company_name AS companyName,
      created_at AS createdAt, last_seen_at AS lastSeenAt, disabled_at AS disabledAt,
      must_change_password AS mustChangePassword
      FROM accounts ORDER BY login COLLATE NOCASE`).all();
    return json({ accounts: result.results ?? [] });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    await requireAdminMutation(request);
    const body = await readJson(request, 4096) as { login?: unknown; companyName?: unknown };
    const login = requireLogin(body.login);
    const companyName = typeof body.companyName === 'string' ? body.companyName.trim().slice(0, 200) : '';
    if (!companyName) throw new HttpError(400, 'Укажите название компании.', 'INVALID_COMPANY');
    if (await findAccountByLogin(login)) throw new HttpError(409, 'Такой логин уже существует.', 'LOGIN_EXISTS');
    const credential = await createTemporaryCredential();
    const now = new Date().toISOString();
    await getD1().prepare(`INSERT INTO accounts
      (id, login, company_name, password_phc, created_at, last_seen_at, must_change_password)
      VALUES (?, ?, ?, ?, ?, ?, 1)`)
      .bind(crypto.randomUUID(), login, companyName, credential.passwordPhc, now, now).run();
    return json({ login, temporaryPassword: credential.temporaryPassword }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
