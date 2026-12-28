import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { beforeEach } from 'node:test';
import { api, authCrypto, cookieFrom, dbAll, dbGet, dbRun, resetDatabase, schemaObjects, testEnv, USERS } from './helpers/api.mjs';
import { createD1 } from './helpers/d1.mjs';

const runtimeEnv = testEnv as Record<string, string | undefined>;
const ADMIN_PASSWORD = 'admin-password-123';

beforeEach(async () => {
  await resetDatabase();
  runtimeEnv.ADMIN_LOGIN = 'admin-separate';
  runtimeEnv.ADMIN_PASSWORD_PHC = await authCrypto.hashPassword(ADMIN_PASSWORD);
});

async function adminCookie() {
  const response = await api.adminLogin('admin-separate', ADMIN_PASSWORD);
  assert.equal(response.status, 204);
  return cookieFrom(response);
}

test('0003 сохраняет Maximum, его пароль и проекты, а is_owner удалён', async () => {
  const database = createD1();
  for (const filename of ['0000_orange_aqueduct.sql', '0001_light_domino.sql', '0002_admin_panel.sql']) {
    for (const statement of readFileSync(resolve('drizzle', filename), 'utf8').split('--> statement-breakpoint').map((sql) => sql.trim()).filter(Boolean)) database.sqlite.exec(statement);
  }
  const passwordPhc = await authCrypto.hashPassword('maximum-password-123');
  const now = new Date().toISOString();
  database.sqlite.prepare('INSERT INTO accounts (id, login, email, company_name, password_phc, created_at, last_seen_at, is_owner) VALUES (?, ?, ?, ?, ?, ?, ?, 1)')
    .run('maximum', 'Maximum', '', 'Maximum', passwordPhc, now, now);
  database.sqlite.prepare('INSERT INTO projects (id, account_id, name, document_json, schema_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('project', 'maximum', 'Кухня', '{}', 2, now, now);
  for (const statement of readFileSync(resolve('drizzle', '0003_admin_separate.sql'), 'utf8').split('--> statement-breakpoint').map((sql) => sql.trim()).filter(Boolean)) database.sqlite.exec(statement);
  const account = database.sqlite.prepare('SELECT login, password_phc FROM accounts WHERE id = ?').get('maximum');
  assert.ok(account);
  assert.equal(account.login, 'Maximum'); assert.equal(account.password_phc, passwordPhc);
  const projectCount = database.sqlite.prepare('SELECT count(*) AS count FROM projects WHERE account_id = ?').get('maximum');
  assert.ok(projectCount);
  assert.equal(projectCount.count, 1);
  const columns = database.sqlite.prepare("PRAGMA table_info('accounts')").all().map((column) => String(column.name));
  assert.ok(!columns.includes('is_owner'));
});

test('схема тестовой базы включает административные таблицы и не содержит is_owner', () => {
  const names = schemaObjects().map((item) => String(item.name));
  assert.deepEqual(names.filter((name) => ['accounts', 'projects', 'sessions', 'admin_sessions', 'admin_lockout'].includes(name)), ['accounts', 'admin_lockout', 'admin_sessions', 'projects', 'sessions']);
  const columns = dbAll("PRAGMA table_info('accounts')").map((column) => String(column.name));
  assert.ok(!columns.includes('is_owner'));
});

test('рабочая запись после 0003 входит с прежним паролем', async () => {
  assert.equal((await api.login('owner', 'owner-password-123')).status, 204);
});

test('рабочая кука не открывает все административные маршруты, а admin-кука не открывает проекты', async () => {
  const work = `cm_session=${USERS.alice.token}`;
  const adminCalls = [
    () => api.adminList(work),
    () => api.adminCreate(work, { login: 'x', companyName: 'X' }),
    () => api.adminReset(work, 'alice'),
    () => api.adminDisable(work, 'alice'),
    () => api.adminEnable(work, 'alice')
  ];
  for (const call of adminCalls) assert.equal((await call()).status, 404);
  assert.equal((await api.adminList()).status, 404);
  const admin = await adminCookie();
  assert.match(admin, /^cm_admin=/);
  assert.equal((await api.listWithCookie(admin)).status, 401);
});

test('административный вход и выход используют отдельную короткую сессию', async () => {
  const response = await api.adminLogin('admin-separate', ADMIN_PASSWORD);
  assert.equal(response.status, 204);
  const cookie = cookieFrom(response);
  assert.match(cookie, /^cm_admin=/);
  assert.match(response.headers.get('set-cookie') ?? '', /SameSite=Strict/);
  assert.match(response.headers.get('set-cookie') ?? '', /Max-Age=7200/);
  assert.equal((await api.adminList(cookie)).status, 200);
  assert.equal((await api.adminLogout(cookie)).status, 204);
  assert.equal((await api.adminList(cookie)).status, 404);
});

test('административная сессия старше двух часов не работает', async () => {
  const cookie = await adminCookie();
  dbRun('UPDATE admin_sessions SET expires_at = ?', new Date(Date.now() - 1).toISOString());
  assert.equal((await api.adminList(cookie)).status, 404);
});

test('неверные данные, блокировка и сброс счётчика администратора', async () => {
  const wrongLogin = await api.adminLogin('wrong', ADMIN_PASSWORD);
  const wrongPassword = await api.adminLogin('admin-separate', 'wrong-password');
  assert.equal(wrongLogin.status, 401);
  assert.deepEqual(wrongLogin.body, wrongPassword.body);
  for (let attempt = 0; attempt < 2; attempt += 1) assert.equal((await api.adminLogin('admin-separate', 'wrong-password')).status, 401);
  assert.equal((await api.adminLogin('admin-separate', 'wrong-password')).status, 429);
  dbRun('UPDATE admin_lockout SET locked_until = NULL WHERE id = 1');
  assert.equal((await api.adminLogin('admin-separate', ADMIN_PASSWORD)).status, 204);
  const lockout = dbGet('SELECT failed_attempts FROM admin_lockout WHERE id = 1');
  assert.ok(lockout);
  assert.equal(lockout.failed_attempts, 0);
});

test('незаданные и кривые ADMIN-переменные возвращают 503', async () => {
  delete runtimeEnv.ADMIN_LOGIN;
  delete runtimeEnv.ADMIN_PASSWORD_PHC;
  let response = await api.adminLogin('anything', 'anything-password');
  assert.equal(response.status, 503); assert.equal(response.body.code, 'ADMIN_NOT_CONFIGURED');
  runtimeEnv.ADMIN_LOGIN = 'admin-separate'; runtimeEnv.ADMIN_PASSWORD_PHC = 'not-a-phc';
  response = await api.adminLogin('admin-separate', 'anything-password');
  assert.equal(response.status, 503); assert.equal(response.body.code, 'ADMIN_NOT_CONFIGURED');
});

test('создание, reset и защита последнего активного аккаунта', async () => {
  const admin = await adminCookie();
  const created = await api.adminCreate(admin, { login: ' Client ', companyName: 'Клиент' });
  assert.equal(created.status, 201);
  assert.equal((await api.login('client', created.body.temporaryPassword)).status, 204);
  assert.equal((await api.adminCreate(admin, { login: 'CLIENT', companyName: 'Повтор' })).status, 409);
  const previous = await api.login('alice', 'alice-password-123');
  const reset = await api.adminReset(admin, 'alice');
  assert.equal(reset.status, 200);
  assert.equal((await api.account(cookieFrom(previous))).status, 401);
  assert.equal((await api.login('alice', reset.body.temporaryPassword)).status, 204);
  dbRun('UPDATE accounts SET disabled_at = ? WHERE id != ?', new Date().toISOString(), USERS.alice.id);
  const last = await api.adminDisable(admin, 'alice');
  assert.equal(last.status, 400); assert.equal(last.body.code, 'LAST_ACTIVE_ACCOUNT');
  const stored = dbGet('SELECT password_phc FROM accounts WHERE login = ?', 'Client');
  assert.ok(stored);
  assert.ok(!String(stored.password_phc).includes(created.body.temporaryPassword));
});
