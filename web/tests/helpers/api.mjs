import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createD1 } from './d1.mjs';
import { env } from './stub-cloudflare-workers.mjs';
export { env as testEnv } from './stub-cloudflare-workers.mjs';

const helpersDir = dirname(fileURLToPath(import.meta.url));
const webRoot = resolvePath(helpersDir, '..', '..');
const STUBS = { 'cloudflare:workers': resolvePath(helpersDir, 'stub-cloudflare-workers.mjs') };

function resolveAlias(specifier) {
  const base = resolvePath(webRoot, specifier.slice(2));
  for (const extension of ['.ts', '.tsx', '.mjs', '.js', '']) {
    if (existsSync(base + extension)) return base + extension;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const stub = STUBS[specifier];
    if (stub) return { url: pathToFileURL(stub).href, shortCircuit: true };
    if (specifier.startsWith('@/')) {
      const target = resolveAlias(specifier);
      if (target) return { url: pathToFileURL(target).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
});

export const ORIGIN = 'http://localhost:3000';
export const USERS = {
  alice: { id: 'account_alice', login: 'alice', email: 'alice@example.com', companyName: 'Кухни Алисы', token: 'alice-session-token' },
  bob: { id: 'account_bob', login: 'bob', email: 'bob@example.com', companyName: 'Мебель Боба', token: 'bob-session-token' },
  owner: { id: 'account_owner', login: 'owner', email: '', companyName: 'Владелец', token: 'owner-session-token' }
};

const database = createD1();
const migrationDir = resolvePath(webRoot, 'drizzle');
for (const filename of readdirSync(migrationDir).filter((name) => /^\d+.*\.sql$/.test(name)).sort()) {
  const migrationSql = readFileSync(resolvePath(migrationDir, filename), 'utf8');
  for (const statement of migrationSql.split('--> statement-breakpoint').map((sql) => sql.trim()).filter(Boolean)) {
    database.sqlite.exec(statement);
  }
}
env.DB = database;

const [projects, project, duplicate, projectImport, cutShares, cutShare, drawerSlideTypes, login, logout, password, account, adminAccounts, adminReset, adminDisable, adminEnable, adminSession, cryptoModule, cutSharesServer] = await Promise.all([
  import('../../app/api/projects/route.ts'),
  import('../../app/api/projects/[id]/route.ts'),
  import('../../app/api/projects/[id]/duplicate/route.ts'),
  import('../../app/api/projects/import/route.ts'),
  import('../../app/api/projects/[id]/cut-shares/route.ts'),
  import('../../app/api/projects/[id]/cut-shares/[shareId]/route.ts'),
  import('../../app/api/drawer-slide-types/route.ts'),
  import('../../app/api/auth/login/route.ts'),
  import('../../app/api/auth/logout/route.ts'),
  import('../../app/api/auth/password/route.ts'),
  import('../../app/api/account/route.ts'),
  import('../../app/api/admin/accounts/route.ts'),
  import('../../app/api/admin/accounts/reset/route.ts'),
  import('../../app/api/admin/accounts/disable/route.ts'),
  import('../../app/api/admin/accounts/enable/route.ts'),
  import('../../app/api/admin/session/route.ts'),
  import('../../server/crypto.ts'),
  import('../../server/cut-shares.ts')
]);

export const routes = { projects, project, duplicate, projectImport, cutShares, cutShare, drawerSlideTypes, login, logout, password, account, adminAccounts, adminReset, adminDisable, adminEnable, adminSession };
export const authCrypto = cryptoModule;
export const cutShareServer = cutSharesServer;

async function seedKnownAccounts() {
  const now = new Date();
  for (const user of Object.values(USERS)) {
    database.sqlite.prepare(`INSERT INTO accounts
      (id, login, email, company_name, password_phc, created_at, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(user.id, user.login, user.email, user.companyName, await cryptoModule.hashPassword(`${user.login}-password-123`), now.toISOString(), now.toISOString());
    database.sqlite.prepare(`INSERT INTO sessions
      (token_hash, account_id, created_at, last_seen_at, expires_at)
      VALUES (?, ?, ?, ?, ?)`)
      .run(await cryptoModule.sha256Hex(user.token), user.id, now.toISOString(), now.toISOString(), new Date(now.getTime() + 86400_000).toISOString());
  }
}

export async function resetDatabase() {
  database.sqlite.exec('DELETE FROM cut_shares; DELETE FROM drawer_slide_types; DELETE FROM projects; DELETE FROM sessions; DELETE FROM admin_sessions; DELETE FROM accounts; UPDATE admin_lockout SET failed_attempts = 0, locked_until = NULL WHERE id = 1;');
  await seedKnownAccounts();
}

export function schemaObjects() {
  return database.sqlite.prepare(
    "SELECT name, type FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY name"
  ).all().map(({ name, type }) => ({ name, type }));
}

export function dbGet(sql, ...params) {
  return database.sqlite.prepare(sql).get(...params) ?? null;
}

export function dbAll(sql, ...params) {
  return database.sqlite.prepare(sql).all(...params);
}

export function dbRun(sql, ...params) {
  return database.sqlite.prepare(sql).run(...params);
}

function buildRequest(path, { method = 'GET', user, cookie, body, headers = {} } = {}) {
  const init = { method, headers: new Headers(headers) };
  const token = cookie || (user ? USERS[user]?.token : '');
  if (token) init.headers.set('cookie', token.includes('=') ? token : `cm_session=${token}`);
  if (method !== 'GET') {
    if (!init.headers.has('content-type')) init.headers.set('content-type', 'application/json');
    if (!init.headers.has('origin')) init.headers.set('origin', ORIGIN);
  }
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request(`${ORIGIN}${path}`, init);
}

async function toResult(response) {
  const text = await response.text();
  let body = null;
  if (text) {
    try { body = JSON.parse(text); } catch { body = text; }
  }
  return { status: response.status, body, headers: response.headers };
}

export async function call(handler, path, options = {}, params) {
  const request = buildRequest(path, options);
  const context = params ? { params: Promise.resolve(params) } : undefined;
  return toResult(await handler(request, context));
}

export const api = {
  list: (user, search = '') => call(routes.projects.GET, `/api/projects${search}`, { user }),
  listWithCookie: (cookie) => call(routes.projects.GET, '/api/projects', { cookie }),
  create: (user, name) => call(routes.projects.POST, '/api/projects', { method: 'POST', user, body: { name } }),
  get: (user, id) => call(routes.project.GET, `/api/projects/${id}`, { user }, { id }),
  save: (user, id, body) => call(routes.project.PUT, `/api/projects/${id}`, { method: 'PUT', user, body }, { id }),
  rename: (user, id, name) => call(routes.project.PATCH, `/api/projects/${id}`, { method: 'PATCH', user, body: { name } }, { id }),
  remove: (user, id) => call(routes.project.DELETE, `/api/projects/${id}`, { method: 'DELETE', user }, { id }),
  duplicate: (user, id) => call(routes.duplicate.POST, `/api/projects/${id}/duplicate`, { method: 'POST', user, body: {} }, { id }),
  import: (user, body) => call(routes.projectImport.POST, '/api/projects/import', { method: 'POST', user, body }),
  listCutShares: (user, id) => call(routes.cutShares.GET, `/api/projects/${id}/cut-shares`, { user }, { id }),
  createCutShare: (user, id, body) => call(routes.cutShares.POST, `/api/projects/${id}/cut-shares`, { method: 'POST', user, body }, { id }),
  revokeCutShare: (user, id, shareId) => call(routes.cutShare.DELETE, `/api/projects/${id}/cut-shares/${shareId}`, { method: 'DELETE', user, body: {} }, { id, shareId }),
  drawerSlideTypes: (user) => call(routes.drawerSlideTypes.GET, '/api/drawer-slide-types', { user }),
  createDrawerSlideType: (user, body) => call(routes.drawerSlideTypes.POST, '/api/drawer-slide-types', { method: 'POST', user, body }),
  login: (loginValue, password, headers) => call(routes.login.POST, '/api/auth/login', { method: 'POST', body: { login: loginValue, password }, headers }),
  logout: (cookie) => call(routes.logout.POST, '/api/auth/logout', { method: 'POST', cookie, body: {} }),
  account: (cookie) => call(routes.account.GET, '/api/account', { cookie }),
  setDefaultDrawerSlideSystem: (user, defaultDrawerSlideSystem) => call(routes.account.PATCH, '/api/account', { method: 'PATCH', user, body: { defaultDrawerSlideSystem } }),
  changePassword: (cookie, currentPassword, newPassword) => call(routes.password.POST, '/api/auth/password', { method: 'POST', cookie, body: { currentPassword, newPassword } }),
  adminLogin: (loginValue, passwordValue) => call(routes.adminSession.POST, '/api/admin/session', { method: 'POST', body: { login: loginValue, password: passwordValue } }),
  adminLogout: (cookie) => call(routes.adminSession.DELETE, '/api/admin/session', { method: 'DELETE', cookie, body: '' }),
  adminList: (cookie) => call(routes.adminAccounts.GET, '/api/admin/accounts', { cookie }),
  adminCreate: (cookie, body) => call(routes.adminAccounts.POST, '/api/admin/accounts', { method: 'POST', cookie, body }),
  adminReset: (cookie, loginValue) => call(routes.adminReset.POST, '/api/admin/accounts/reset', { method: 'POST', cookie, body: { login: loginValue } }),
  adminDisable: (cookie, loginValue) => call(routes.adminDisable.POST, '/api/admin/accounts/disable', { method: 'POST', cookie, body: { login: loginValue } }),
  adminEnable: (cookie, loginValue) => call(routes.adminEnable.POST, '/api/admin/accounts/enable', { method: 'POST', cookie, body: { login: loginValue } })
};

export function cookieFrom(response) {
  return response.headers.get('set-cookie')?.split(';')[0] ?? '';
}

export function documentFor(name, modules = []) {
  return { type: 'cabphp-project', version: 2, appVersion: '2.0.0', exportedAt: new Date().toISOString(), data: { projectName: name, modules } };
}

export function hashOf(seed) {
  return seed.padEnd(64, '0').slice(0, 64).replace(/[^a-f0-9]/g, 'a');
}

await resetDatabase();
