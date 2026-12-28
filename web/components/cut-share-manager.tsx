'use client';

import { useEffect, useState } from 'react';

type ShareRow = {
  id: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastOpenedAt: string | null;
};

type CreatedShare = { id: string; url: string; createdAt: string; expiresAt: string | null };

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'никогда';

export function CutShareManager({ projectId, onClose, getSnapshot }: {
  projectId: string;
  onClose: () => void;
  getSnapshot: () => unknown;
}) {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [expiryDays, setExpiryDays] = useState('7');
  const [created, setCreated] = useState<CreatedShare | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    fetch(`/api/projects/${encodeURIComponent(projectId)}/cut-shares`, { credentials: 'same-origin' })
      .then(async (response) => {
        const body = await response.json() as { shares?: ShareRow[]; error?: string };
        if (!response.ok) throw new Error(body.error || 'Не удалось загрузить ссылки.');
        setShares(body.shares || []);
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, [projectId]);

  async function createShare() {
    setSaving(true);
    setError('');
    setCopied(false);
    try {
      const snapshot = getSnapshot();
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/cut-shares`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ snapshot, expiryDays: expiryDays === 'never' ? null : Number(expiryDays) })
      });
      const body = await response.json() as CreatedShare & { error?: string };
      if (!response.ok) throw new Error(body.error || 'Не удалось создать ссылку.');
      setCreated(body);
      setShares((current) => [{ ...body, revokedAt: null, lastOpenedAt: null }, ...current]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось создать ссылку.');
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    if (!created?.url) return;
    await navigator.clipboard.writeText(created.url);
    setCopied(true);
  }

  async function revoke(shareId: string) {
    setError('');
    const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/cut-shares/${encodeURIComponent(shareId)}`, {
      method: 'DELETE', credentials: 'same-origin', headers: { 'content-type': 'application/json' }
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string };
      setError(body.error || 'Не удалось отключить ссылку.');
      return;
    }
    const revokedAt = new Date().toISOString();
    setShares((current) => current.map((share) => share.id === shareId ? { ...share, revokedAt } : share));
    if (created?.id === shareId) setCreated(null);
  }

  return (
    <div className="cloud-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="cloud-modal cloud-cut-share-modal" role="dialog" aria-modal="true" aria-labelledby="cut-share-title" onMouseDown={(event) => event.stopPropagation()}>
        <div>
          <p className="cloud-eyebrow">Гостевой распил</p>
          <h2 id="cut-share-title">Поделиться распилом</h2>
          <p>Будет создан отдельный снимок. Отметки гостя не изменят проект.</p>
        </div>
        <label>
          Срок действия
          <select value={expiryDays} onChange={(event) => setExpiryDays(event.currentTarget.value)}>
            <option value="1">1 день</option>
            <option value="7">7 дней</option>
            <option value="30">30 дней</option>
            <option value="never">Бессрочно</option>
          </select>
        </label>
        <button className="cloud-button cloud-button-primary" type="button" onClick={createShare} disabled={saving}>
          {saving ? 'Создаём…' : 'Создать новую ссылку'}
        </button>
        {created ? (
          <div className="cloud-share-created">
            <strong>Ссылка готова</strong>
            <input value={created.url} readOnly aria-label="Гостевая ссылка" />
            <div className="cloud-modal-actions">
              <a className="cloud-button" href={created.url} target="_blank" rel="noreferrer">Открыть</a>
              <button className="cloud-button cloud-button-primary" type="button" onClick={copyLink}>{copied ? 'Скопировано' : 'Копировать'}</button>
            </div>
            <small>Сохраните ссылку сейчас: из соображений безопасности повторно показать её нельзя.</small>
          </div>
        ) : null}
        <div className="cloud-share-list">
          <strong>Созданные ссылки</strong>
          {loading ? <p>Загружаем…</p> : shares.length === 0 ? <p>Ссылок пока нет.</p> : shares.map((share) => {
            const expired = Boolean(share.expiresAt && new Date(share.expiresAt).getTime() <= openedAt);
            const inactive = Boolean(share.revokedAt) || expired;
            return (
              <div className="cloud-share-row" key={share.id}>
                <div>
                  <span>{inactive ? 'Неактивна' : `Действует до: ${formatDate(share.expiresAt)}`}</span>
                  <small>Создана: {formatDate(share.createdAt)}{share.lastOpenedAt ? ` · открыта: ${formatDate(share.lastOpenedAt)}` : ''}</small>
                </div>
                {!inactive ? <button type="button" onClick={() => void revoke(share.id)}>Отключить</button> : null}
              </div>
            );
          })}
        </div>
        {error ? <p className="cloud-auth-error">{error}</p> : null}
        <div className="cloud-modal-actions"><button className="cloud-button" type="button" onClick={onClose}>Закрыть</button></div>
      </section>
    </div>
  );
}
