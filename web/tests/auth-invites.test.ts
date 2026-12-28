import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { api, authCrypto, cookieFrom, dbGet, dbRun, resetDatabase, USERS } from './helpers/api.mjs';

beforeEach(async () => resetDatabase());

test('неверный пароль и неизвестный логин дают одинаковый ответ и сопоставимое время', async () => {
  const startedKnown = performance.now();
  const known = await api.login('alice', 'wrong-password');
  const knownMs = performance.now() - startedKnown;
  const startedUnknown = performance.now();
  const unknown = await api.login('nobody', 'wrong-password');
  const unknownMs = performance.now() - startedUnknown;

  assert.equal(known.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(known.body, unknown.body);
  assert.ok(Math.max(knownMs, unknownMs) / Math.max(1, Math.min(knownMs, unknownMs)) < 3);
});

test('отозванная, истёкшая и отсутствующая сессии не работают', async () => {
  assert.equal((await api.account('')).status, 401);
  const aliceHash = await authCrypto.sha256Hex(USERS.alice.token);
  dbRun('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?', new Date().toISOString(), aliceHash);
  assert.equal((await api.account(`cm_session=${USERS.alice.token}`)).status, 401);

  const bobHash = await authCrypto.sha256Hex(USERS.bob.token);
  dbRun('UPDATE sessions SET expires_at = ? WHERE token_hash = ?', new Date(0).toISOString(), bobHash);
  assert.equal((await api.account(`cm_session=${USERS.bob.token}`)).status, 401);
});

test('отключённый аккаунт получает 403', async () => {
  dbRun('UPDATE accounts SET disabled_at = ? WHERE id = ?', new Date().toISOString(), USERS.alice.id);
  const result = await api.account(`cm_session=${USERS.alice.token}`);
  assert.equal(result.status, 403);
  assert.equal(result.body.code, 'ACCOUNT_DISABLED');
});

test('после пяти промахов вход блокируется, после истечения блокировки успех сбрасывает счётчик', async () => {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    assert.equal((await api.login('alice', 'wrong-password')).status, 401);
  }
  assert.equal((await api.login('alice', 'wrong-password')).status, 429);
  assert.equal((await api.login('alice', 'alice-password-123')).status, 429);
  dbRun('UPDATE accounts SET locked_until = ? WHERE id = ?', new Date(0).toISOString(), USERS.alice.id);
  const success = await api.login('alice', 'alice-password-123');
  assert.equal(success.status, 204);
  const account = dbGet('SELECT failed_attempts, locked_until FROM accounts WHERE id = ?', USERS.alice.id);
  assert.ok(account);
  assert.equal(account.failed_attempts, 0);
  assert.equal(account.locked_until, null);
});

test('сессионный токен не хранится в открытом виде', async () => {
  const loggedIn = await api.login('alice', 'alice-password-123');
  const cookie = cookieFrom(loggedIn);
  const token = cookie.split('=')[1];
  assert.ok(token);
  assert.equal(dbGet('SELECT token_hash FROM sessions WHERE token_hash = ?', token), null);
  assert.ok(dbGet('SELECT token_hash FROM sessions WHERE token_hash = ?', await authCrypto.sha256Hex(token)));
});
