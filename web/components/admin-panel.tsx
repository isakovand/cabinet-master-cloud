'use client';
/* eslint-disable @next/next/no-html-link-for-pages -- vinext beta breaks next/link navigation in production. */

import { useCallback, useEffect, useState } from 'react';

type Account = { login: string; companyName: string; createdAt: string; lastSeenAt: string; disabledAt: string | null; mustChangePassword: number };
type Credential = { login: string; temporaryPassword: string };

export function AdminPanel() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [credential, setCredential] = useState<Credential | null>(null);
  const [message, setMessage] = useState('');
  const request = useCallback(async (path: string, options: RequestInit = {}) => {
    const response = await fetch(path, { credentials: 'same-origin', ...options });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    return { response, data };
  }, []);
  const load = useCallback(async () => {
    const { response, data } = await request('/api/admin/accounts');
    if (response.status === 404) { setAccounts(null); return; }
    if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Операция не выполнена.');
    setAccounts((data as { accounts: Account[] }).accounts);
  }, [request]);
  // Async request synchronizes the administrative session after the first render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load().catch((error: Error) => setMessage(error.message)); }, [load]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage('');
    const data = new FormData(event.currentTarget);
    const result = await request('/api/admin/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: data.get('login'), password: data.get('password') }) });
    if (!result.response.ok) { setMessage(typeof result.data.error === 'string' ? result.data.error : 'Не удалось войти.'); return; }
    await load();
  }
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(''); const form = event.currentTarget; const data = new FormData(form);
    const result = await request('/api/admin/accounts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: data.get('login'), companyName: data.get('companyName') }) });
    if (!result.response.ok) { setMessage(typeof result.data.error === 'string' ? result.data.error : 'Не удалось создать аккаунт.'); return; }
    setCredential(result.data as Credential); form.reset(); await load();
  }
  async function act(path: string, login: string) {
    setMessage(''); const result = await request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login }) });
    if (!result.response.ok) { setMessage(typeof result.data.error === 'string' ? result.data.error : 'Операция не выполнена.'); return; }
    if (typeof result.data.temporaryPassword === 'string') setCredential(result.data as Credential); await load();
  }
  async function signOut() { await request('/api/admin/session', { method: 'DELETE' }); setAccounts(null); setCredential(null); setMessage(''); }

  if (accounts === null) return <main className="cloud-auth-page"><a className="cloud-wordmark" href="/">CABINET <span>BUILD</span> MASTER</a><form className="cloud-auth-card cloud-auth-form" onSubmit={signIn}><h1>Администрирование</h1><p>Войдите с отдельными административными учётными данными.</p><label>Логин<input name="login" autoComplete="username" required /></label><label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>{message ? <p className="cloud-auth-error" role="alert">{message}</p> : null}<button className="cloud-button cloud-button-primary">Войти</button></form></main>;
  return <main className="cloud-cabinet cloud-admin"><header className="cloud-cabinet-header"><a className="cloud-wordmark" href="/">CABINET <span>BUILD</span> MASTER</a><button className="cloud-button" onClick={() => void signOut()}>Выйти</button></header><section className="cloud-cabinet-hero"><div><p className="cloud-eyebrow">Управление доступом</p><h1>Аккаунты</h1><p>Создавайте клиентов и выдавайте временные пароли лично.</p></div></section><div className="cloud-admin-layout"><form className="cloud-auth-card cloud-auth-form" onSubmit={(event) => void create(event)}><h2>Новый клиент</h2><label>Логин<input name="login" required maxLength={200} /></label><label>Компания<input name="companyName" required maxLength={200} /></label><button className="cloud-button cloud-button-primary">Создать аккаунт</button></form>{credential ? <section className="cloud-temporary-password" role="status"><strong>Временный пароль для {credential.login}</strong><code>{credential.temporaryPassword}</code><button className="cloud-button" type="button" onClick={() => void navigator.clipboard.writeText(credential.temporaryPassword)}>Скопировать</button><p>Сохраните сейчас: этот пароль больше не будет показан.</p></section> : null}</div>{message ? <p className="cloud-notice" role="alert">{message}</p> : null}<div className="cloud-account-table-wrap"><table className="cloud-account-table"><thead><tr><th>Логин</th><th>Компания</th><th>Состояние</th><th>Последний вход</th><th></th></tr></thead><tbody>{accounts.map((account) => <tr key={account.login}><td>{account.login}</td><td>{account.companyName}</td><td>{account.disabledAt ? 'Отключён' : account.mustChangePassword ? 'Ждёт смены пароля' : 'Активен'}</td><td>{new Date(account.lastSeenAt).toLocaleString('ru-RU')}</td><td><div className="cloud-table-actions"><button onClick={() => void act('/api/admin/accounts/reset', account.login)}>Сбросить пароль</button><button onClick={() => void act(account.disabledAt ? '/api/admin/accounts/enable' : '/api/admin/accounts/disable', account.login)}>{account.disabledAt ? 'Включить' : 'Отключить'}</button></div></td></tr>)}</tbody></table></div></main>;
}
