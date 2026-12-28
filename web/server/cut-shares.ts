import { getD1 } from './db';
import { randomToken, sha256Hex } from './crypto';
import { HttpError } from './errors';
import { findOwnedProject } from './projects';

const MAX_LAYOUTS = 5000;
const MAX_CUTS = 20_000;
const VALID_EXPIRY_DAYS = new Set([1, 7, 30]);

export type CutShareSnapshot = {
  version: 1;
  projectName: string;
  createdAt: string;
  layouts: Array<{
    stripNo: number;
    material: string;
    stripWidth_mm: number;
    usableLength_mm: number;
    leftover_mm: number;
    cuts: Array<{
      cutLength_mm: number;
      partName: string;
      partGroup: string;
      moduleId: string;
      detailId: string;
    }>;
  }>;
};

const cleanText = (value: unknown, length: number) => String(value ?? '').trim().slice(0, length);
const cleanNumber = (value: unknown, minimum = 0) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < minimum) throw new HttpError(400, 'Некорректные данные распила.', 'INVALID_CUT_SNAPSHOT');
  return Math.round(number * 10) / 10;
};

export function normalizeCutShareSnapshot(value: unknown): CutShareSnapshot {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  if (!source || !Array.isArray(source.layouts) || source.layouts.length > MAX_LAYOUTS) {
    throw new HttpError(400, 'Некорректные данные распила.', 'INVALID_CUT_SNAPSHOT');
  }
  let totalCuts = 0;
  const layouts = source.layouts.map((rawLayout, layoutIndex) => {
    const layout = rawLayout && typeof rawLayout === 'object' && !Array.isArray(rawLayout) ? rawLayout as Record<string, unknown> : null;
    if (!layout || !Array.isArray(layout.cuts)) throw new HttpError(400, 'Некорректные данные распила.', 'INVALID_CUT_SNAPSHOT');
    totalCuts += layout.cuts.length;
    if (totalCuts > MAX_CUTS) throw new HttpError(400, 'Слишком много деталей для одной ссылки.', 'CUT_SNAPSHOT_TOO_LARGE');
    return {
      stripNo: Math.max(1, Math.trunc(cleanNumber(layout.stripNo, 1) || layoutIndex + 1)),
      material: cleanText(layout.material, 120) || 'Материал',
      stripWidth_mm: cleanNumber(layout.stripWidth_mm),
      usableLength_mm: cleanNumber(layout.usableLength_mm),
      leftover_mm: cleanNumber(layout.leftover_mm),
      cuts: layout.cuts.map((rawCut) => {
        const cut = rawCut && typeof rawCut === 'object' && !Array.isArray(rawCut) ? rawCut as Record<string, unknown> : null;
        if (!cut) throw new HttpError(400, 'Некорректные данные распила.', 'INVALID_CUT_SNAPSHOT');
        return {
          cutLength_mm: cleanNumber(cut.cutLength_mm),
          partName: cleanText(cut.partName, 120) || 'Деталь',
          partGroup: cleanText(cut.partGroup, 40) || 'other',
          moduleId: cleanText(cut.moduleId, 120),
          detailId: cleanText(cut.detailId, 160)
        };
      })
    };
  });
  return {
    version: 1,
    projectName: cleanText(source.projectName, 120) || 'Распил',
    createdAt: new Date().toISOString(),
    layouts
  };
}

export async function createCutShare(accountId: string, projectId: string, snapshotValue: unknown, expiryValue: unknown, origin: string) {
  if (!await findOwnedProject(accountId, projectId)) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
  const snapshot = normalizeCutShareSnapshot(snapshotValue);
  const expiryDays = expiryValue == null || expiryValue === '' ? null : Number(expiryValue);
  if (expiryDays !== null && !VALID_EXPIRY_DAYS.has(expiryDays)) {
    throw new HttpError(400, 'Некорректный срок действия ссылки.', 'INVALID_EXPIRY');
  }
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const id = crypto.randomUUID();
  const now = new Date();
  const expiresAt = expiryDays === null ? null : new Date(now.getTime() + expiryDays * 86_400_000).toISOString();
  await getD1().prepare(`INSERT INTO cut_shares
    (id, project_id, account_id, token_hash, snapshot_json, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, projectId, accountId, tokenHash, JSON.stringify(snapshot), now.toISOString(), expiresAt)
    .run();
  return { id, url: `${origin}/share/cut/${token}`, createdAt: now.toISOString(), expiresAt };
}

export async function listCutShares(accountId: string, projectId: string) {
  if (!await findOwnedProject(accountId, projectId)) throw new HttpError(404, 'Проект не найден.', 'NOT_FOUND');
  const result = await getD1().prepare(`SELECT id, created_at AS createdAt, expires_at AS expiresAt,
    revoked_at AS revokedAt, last_opened_at AS lastOpenedAt
    FROM cut_shares WHERE account_id = ? AND project_id = ? ORDER BY created_at DESC LIMIT 30`)
    .bind(accountId, projectId).all<{ id: string; createdAt: string; expiresAt: string | null; revokedAt: string | null; lastOpenedAt: string | null }>();
  return result.results;
}

export async function revokeCutShare(accountId: string, projectId: string, shareId: string) {
  const result = await getD1().prepare(`UPDATE cut_shares SET revoked_at = ?
    WHERE id = ? AND project_id = ? AND account_id = ? AND revoked_at IS NULL`)
    .bind(new Date().toISOString(), shareId, projectId, accountId).run();
  if ((result.meta.changes ?? 0) === 0) throw new HttpError(404, 'Ссылка не найдена.', 'NOT_FOUND');
}

export async function getPublicCutShare(token: string) {
  if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const row = await getD1().prepare(`SELECT id, snapshot_json AS snapshotJson, expires_at AS expiresAt
    FROM cut_shares WHERE token_hash = ? AND revoked_at IS NULL`)
    .bind(tokenHash).first<{ id: string; snapshotJson: string; expiresAt: string | null }>();
  if (!row || (row.expiresAt && new Date(row.expiresAt).getTime() <= now.getTime())) return null;
  await getD1().prepare('UPDATE cut_shares SET last_opened_at = ? WHERE id = ?')
    .bind(now.toISOString(), row.id).run();
  return { id: row.id, snapshot: JSON.parse(row.snapshotJson) as CutShareSnapshot, expiresAt: row.expiresAt };
}
