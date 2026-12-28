import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { api, cutShareServer, dbGet, resetDatabase } from './helpers/api.mjs';

const { getPublicCutShare } = cutShareServer;

beforeEach(async () => resetDatabase());

const snapshot = {
  version: 1,
  projectName: 'Кухня',
  layouts: [{
    stripNo: 1, material: 'ЛДСП 16 мм', stripWidth_mm: 580, usableLength_mm: 2420, leftover_mm: 800,
    cuts: [
      { cutLength_mm: 720, partName: 'Боковина', partGroup: 'vertical', moduleId: 'm1', detailId: 'auto:m1:left' },
      { cutLength_mm: 900, partName: 'Полка', partGroup: 'horizontal', moduleId: 'm1', detailId: 'auto:m1:shelf' }
    ]
  }]
};

test('владелец создаёт отдельный снимок распила без изменения проекта', async () => {
  const project = await api.create('alice', 'Кухня');
  const before = await api.get('alice', project.body.id);
  const created = await api.createCutShare('alice', project.body.id, { snapshot, expiryDays: 7 });
  assert.equal(created.status, 201);
  assert.match(created.body.url, /^http:\/\/localhost:3000\/share\/cut\/[A-Za-z0-9_-]+$/);
  assert.equal((await api.get('alice', project.body.id)).body.revision, before.body.revision);
  assert.deepEqual((await api.get('alice', project.body.id)).body.document, before.body.document);

  const token = created.body.url.split('/').at(-1);
  const shared = await getPublicCutShare(token);
  assert.equal(shared?.snapshot.projectName, 'Кухня');
  assert.equal(shared?.snapshot.layouts[0].cuts.length, 2);
  assert.ok(dbGet('SELECT last_opened_at FROM cut_shares WHERE id = ?', created.body.id)?.last_opened_at);
});

test('ссылку нельзя создавать для чужого проекта, а просмотр не требует сессии', async () => {
  const project = await api.create('alice', 'Кухня');
  assert.equal((await api.createCutShare(undefined, project.body.id, { snapshot, expiryDays: 7 })).status, 401);
  assert.equal((await api.createCutShare('bob', project.body.id, { snapshot, expiryDays: 7 })).status, 404);

  const created = await api.createCutShare('alice', project.body.id, { snapshot, expiryDays: null });
  const token = created.body.url.split('/').at(-1);
  assert.ok(await getPublicCutShare(token), 'публичное чтение работает без рабочей сессии');
});

test('отзыв немедленно закрывает публичную ссылку', async () => {
  const project = await api.create('alice', 'Кухня');
  const created = await api.createCutShare('alice', project.body.id, { snapshot, expiryDays: 30 });
  const token = created.body.url.split('/').at(-1);
  assert.ok(await getPublicCutShare(token));
  assert.equal((await api.revokeCutShare('alice', project.body.id, created.body.id)).status, 204);
  assert.equal(await getPublicCutShare(token), null);
  assert.equal((await api.listCutShares('alice', project.body.id)).body.shares[0].revokedAt != null, true);
});

test('невалидный снимок и срок отклоняются', async () => {
  const project = await api.create('alice', 'Кухня');
  const badSnapshot = await api.createCutShare('alice', project.body.id, { snapshot: { projectName: 'X' }, expiryDays: 7 });
  assert.equal(badSnapshot.status, 400);
  assert.equal(badSnapshot.body.code, 'INVALID_CUT_SNAPSHOT');
  const badExpiry = await api.createCutShare('alice', project.body.id, { snapshot, expiryDays: 365 });
  assert.equal(badExpiry.status, 400);
  assert.equal(badExpiry.body.code, 'INVALID_EXPIRY');
});

test('токен хранится только в виде хэша', async () => {
  const project = await api.create('alice', 'Кухня');
  const created = await api.createCutShare('alice', project.body.id, { snapshot, expiryDays: 7 });
  const token = created.body.url.split('/').at(-1);
  const row = dbGet('SELECT token_hash FROM cut_shares WHERE id = ?', created.body.id) as { token_hash: string } | null;
  assert.equal(row?.token_hash.length, 64);
  assert.notEqual(row?.token_hash, token);
});
