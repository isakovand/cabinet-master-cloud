import { spawnSync } from 'node:child_process';

const action = process.argv[2];
const args = process.argv.slice(3);
const remote = args.includes('--remote');
if (remote) {
  throw new Error('Sites manages production D1 internally; Wrangler --remote cannot access it. Configure ADMIN_LOGIN and ADMIN_PASSWORD_PHC in Sites for administration.');
}

function option(name, required = false) {
  const index = args.indexOf(`--${name}`);
  const value = index >= 0 ? args[index + 1] : '';
  if (required && !value) throw new Error(`Missing --${name}`);
  return value;
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function bytesToBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

async function passwordPhc(password) {
  if (password.length < 10 || password.length > 200) throw new Error('CM_PASSWORD must contain 10 to 200 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  // Keep in sync with server/crypto.ts. Cloudflare Workers caps deriveBits at 100k.
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256);
  return `pbkdf2-sha256$100000$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(bits))}`;
}

function execute(statement) {
  const command = ['exec', 'wrangler', 'd1', 'execute', 'site-creator-d1', '--config', 'wrangler.account.jsonc', remote ? '--remote' : '--local', '--command', statement, '--json'];
  if (!remote && process.env.CM_D1_PERSIST_TO) command.push('--persist-to', process.env.CM_D1_PERSIST_TO);
  const result = spawnSync('pnpm', command, {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_WRITE_LOGS: 'false', WRANGLER_LOG_PATH: '.wrangler/logs' }
  });
  if (result.status !== 0) throw new Error(result.stderr.trim() || result.stdout.trim() || 'wrangler failed');
  try {
    return JSON.parse(result.stdout);
  } catch {
    return result.stdout.trim();
  }
}

function rows(result) {
  const entry = Array.isArray(result) ? result[0] : result;
  return entry?.results ?? entry?.result?.[0]?.results ?? [];
}

if (!['hash', 'disable', 'list', 'create'].includes(action)) {
  throw new Error('Usage: account.mjs hash|disable|list|create [--login ...] [--company ...]');
}

if (action === 'hash') {
  const password = process.env.CM_PASSWORD;
  if (!password) throw new Error('CM_PASSWORD is required. The password is never accepted as a command argument.');
  console.log(await passwordPhc(password));
} else if (action === 'list') {
  const result = execute('SELECT login, company_name AS companyName, disabled_at AS disabledAt, created_at AS createdAt FROM accounts ORDER BY login');
  console.table(rows(result));
} else if (action === 'create') {
  const login = option('login', true);
  const company = option('company') || login;
  const password = process.env.CM_PASSWORD;
  if (!password) throw new Error('CM_PASSWORD is required. The password is never accepted as a command argument.');
  const now = new Date().toISOString();
  const phc = await passwordPhc(password);
  execute(`INSERT INTO accounts (id, login, company_name, password_phc, created_at, last_seen_at)
    VALUES (${sql(crypto.randomUUID())}, ${sql(login)}, ${sql(company)}, ${sql(phc)}, ${sql(now)}, ${sql(now)})`);
  console.log(`Account ${login} created.`);
} else if (action === 'disable') {
  const login = option('login', true);
  const now = new Date().toISOString();
  execute(`UPDATE accounts SET disabled_at = ${sql(now)} WHERE login = ${sql(login)};
    UPDATE sessions SET revoked_at = ${sql(now)} WHERE account_id = (SELECT id FROM accounts WHERE login = ${sql(login)}) AND revoked_at IS NULL;`);
  console.log(`Account ${login} disabled.`);
}
