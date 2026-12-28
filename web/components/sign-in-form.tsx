'use client';

import { useState } from 'react';

export function SignInForm() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ login: data.get('login'), password: data.get('password') })
    });
    if (response.ok) {
      window.location.assign('/cabinet');
      return;
    }
    const body = await response.json().catch(() => ({})) as { error?: string };
    setError(body.error || 'Войти не удалось.');
    setBusy(false);
  }

  return (
    <form className="cloud-auth-card cloud-auth-form" onSubmit={submit}>
      <h1>Вход в кабинет</h1>
      <p>Используйте логин и пароль, выданные владельцем Cabinet Master.</p>
      <label>Логин<input name="login" autoComplete="username" required maxLength={200} /></label>
      <label>Пароль<input name="password" type="password" autoComplete="current-password" required maxLength={200} /></label>
      {error ? <p className="cloud-auth-error" role="alert">{error}</p> : null}
      <button className="cloud-button cloud-button-primary" type="submit" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
    </form>
  );
}
