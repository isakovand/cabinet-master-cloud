'use client';

import { useState } from 'react';

export function ChangePasswordForm({ required }: { required: boolean }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    const currentPassword = String(data.get('currentPassword') || '');
    const newPassword = String(data.get('newPassword') || '');
    if (newPassword !== String(data.get('repeatPassword') || '')) {
      setError('Новые пароли не совпадают.'); setBusy(false); return;
    }
    const response = await fetch('/api/auth/password', {
      method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    if (response.ok) { window.location.assign('/cabinet'); return; }
    const body = await response.json().catch(() => ({})) as { error?: string };
    setError(body.error || 'Не удалось сменить пароль.');
    setBusy(false);
  }

  return <form className="cloud-auth-card cloud-auth-form" onSubmit={submit}>
    <h1>{required ? 'Смените временный пароль' : 'Смена пароля'}</h1>
    <p>{required ? 'Перед продолжением задайте постоянный пароль, известный только вам.' : 'После смены пароля другие ваши сессии завершатся.'}</p>
    <label>Текущий пароль<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={200} /></label>
    <label>Новый пароль<input name="newPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></label>
    <label>Повторите новый пароль<input name="repeatPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></label>
    {error ? <p className="cloud-auth-error" role="alert">{error}</p> : null}
    <button className="cloud-button cloud-button-primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сменить пароль'}</button>
    {!required ? <a className="cloud-text-link" href="/cabinet">Вернуться в кабинет</a> : null}
  </form>;
}
