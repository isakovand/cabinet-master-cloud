'use client';
/* eslint-disable @next/next/no-html-link-for-pages -- vinext beta breaks next/link navigation in production. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { DrawerTypeManager } from './drawer-type-manager';
import { TemplateManager } from './template-manager';
import { AccountControl } from './account-control';
import { bindNumericInputs } from '../../src/ui/numeric-input.js';
import { parseProjectImportText, readProjectImportFile } from '../../src/data/project-document.js';
import { importWithDuplicateConfirmation } from '@/lib/project-import';

type ProjectSummary = { id: string; name: string; revision: number; moduleCount: number; source: string; updatedAt: string };
type Account = { email: string; companyName: string; mustChangePassword: boolean };

async function responseJson<T = Record<string, unknown>>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (response.status === 401) {
    window.location.assign('/sign-in');
    throw new Error('Требуется вход.');
  }
  if (response.status === 403 && body.code === 'PASSWORD_CHANGE_REQUIRED') {
    window.location.assign('/change-password');
    throw new Error('Необходимо сменить временный пароль.');
  }
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Операция не выполнена.');
  return body as T;
}

async function sha256(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function CabinetDashboard() {
  const [account, setAccount] = useState<Account | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(true);
  const createDialog = useRef<HTMLDialogElement>(null);
  const [newName, setNewName] = useState('');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const textDialog = useRef<HTMLDialogElement>(null);
  const [projectText, setProjectText] = useState('');
  const [importError, setImportError] = useState('');
  const migratedRef = useRef(false);

  const loadProjects = useCallback(async (cursor?: string | null, append = false, search = query) => {
    const params = new URLSearchParams();
    if (cursor) params.set('cursor', cursor);
    if (search.trim()) params.set('query', search.trim());
    const data = await responseJson<{ projects: ProjectSummary[]; nextCursor: string | null }>(await fetch(`/api/projects?${params}`, { credentials: 'same-origin' }));
    setProjects((current) => append ? [...current, ...data.projects] : data.projects);
    setNextCursor(data.nextCursor);
  }, [query]);

  const importDocument = useCallback(async (document: unknown, source: 'local_import' | 'file_import', allowDuplicate = false) => {
    const importHash = await sha256(JSON.stringify(document));
    const marker = `cabinet-cloud-imported:${importHash}`;
    if (source === 'local_import' && localStorage.getItem(marker)) return null;
    const data = await responseJson<{ id: string; name: string; deduplicated: boolean }>(await fetch('/api/projects/import', {
      method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ document, importHash, source, ...(allowDuplicate ? { allowDuplicate: true } : {}) })
    }));
    if (source === 'local_import') localStorage.setItem(marker, data.id);
    return data;
  }, []);

  // Числовые поля библиотек ведут себя так же, как в редакторе.
  useEffect(() => bindNumericInputs(), []);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/account', { credentials: 'same-origin' }).then((response) => responseJson<Account>(response)),
      // Async request synchronizes the project list with the server on mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadProjects(null, false)
    ])
      .then(([accountData]) => active && setAccount(accountData))
      .catch((error: Error) => active && setMessage(error.message))
      .finally(() => active && setBusy(false));
    return () => { active = false; };
  }, [loadProjects]);

  useEffect(() => {
    if (busy || migratedRef.current) return;
    migratedRef.current = true;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem('cabphp-state-v2');
    } catch {
      // Хранилище заблокировано браузером: импортировать нечего.
    }
    if (!raw) return;
    try {
      const document = JSON.parse(raw);
      void importDocument(document, 'local_import').then((result) => {
        if (!result) return;
        setMessage(`Локальный проект «${result.name}» импортирован.`);
        void loadProjects(null, false);
      }).catch((error: Error) => setMessage(`Локальный проект не импортирован: ${error.message}`));
    } catch {
      queueMicrotask(() => setMessage('Локальный проект повреждён и оставлен без изменений.'));
    }
  }, [busy, importDocument, loadProjects]);

  async function createProject() {
    const name = newName.trim();
    if (!name || busy) return;
    createDialog.current?.close();
    setBusy(true);
    try {
      const data = await responseJson<{ id: string }>(await fetch('/api/projects', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ name })
      }));
      window.location.assign(`/projects/${data.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось создать проект.');
      setBusy(false);
    }
  }

  async function renameProject(project: ProjectSummary) {
    const name = window.prompt('Новое название проекта', project.name)?.trim();
    if (!name || name === project.name) return;
    try {
      await responseJson(await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ name })
      }));
      await loadProjects(null, false);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось переименовать проект.'); }
  }

  async function duplicateProject(project: ProjectSummary) {
    try {
      await responseJson(await fetch(`/api/projects/${project.id}/duplicate`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: '{}'
      }));
      await loadProjects(null, false);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось создать копию.'); }
  }

  async function deleteProject(project: ProjectSummary) {
    if (!window.confirm(`Удалить проект «${project.name}»?`)) return;
    try {
      const response = await fetch(`/api/projects/${project.id}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!response.ok) await responseJson(response);
      setProjects((current) => current.filter((item) => item.id !== project.id));
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось удалить проект.'); }
  }

  async function importProject(read: () => unknown | Promise<unknown>, fromText = false) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setImportError('');
    try {
      const { result, cancelled } = await importWithDuplicateConfirmation(await read(),
        (document, allowDuplicate) => importDocument(document, 'file_import', allowDuplicate),
        (name) => window.confirm(`Проект «${name}» уже был импортирован. Импортировать ещё раз как отдельный проект?`));
      if (cancelled) {
        if (fromText) setImportError('Импорт отменён.'); else setMessage('Импорт отменён.');
        return;
      }
      if (!result) return;
      if (fromText) { textDialog.current?.close(); setProjectText(''); }
      setMessage(`Проект «${result.name}» импортирован.`);
      await loadProjects(null, false);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Не удалось импортировать проект.';
      if (fromText) setImportError(detail); else setMessage(detail);
    } finally { setBusy(false); }
  }

  return (
    <main className="cloud-cabinet">
      <header className="cloud-cabinet-header">
        <a className="cloud-wordmark" href="/">CABINET <span>BUILD</span> MASTER</a>
        <div className="cloud-account"><div><strong>{account?.companyName || 'Личный кабинет'}</strong><small>{account?.email}</small></div><a className="cloud-account-link" href="/change-password">Пароль</a><AccountControl /></div>
      </header>
      <section className="cloud-cabinet-hero">
        <div><p className="cloud-eyebrow">Облачная библиотека</p><h1>Ваши проекты</h1><p>Продолжайте работу на любом устройстве — изменения сохраняются автоматически.</p></div>
        <div className="cloud-primary-actions">
          <TemplateManager />
          <DrawerTypeManager />
          <button className="cloud-button" type="button" onClick={() => fileRef.current?.click()} disabled={busy}>Импортировать файл</button>
          <button className="cloud-button" type="button" disabled={busy} onClick={() => { setImportError(''); textDialog.current?.showModal(); }}>Вставить текст проекта</button>
          <dialog className="cloud-create cloud-import-text" ref={textDialog} aria-labelledby="import-text-title" onCancel={(event) => { if (busy) event.preventDefault(); }}>
            <form onSubmit={(event) => { event.preventDefault(); void importProject(() => parseProjectImportText(projectText), true); }}>
              <h2 id="import-text-title">Импорт из текста</h2>
              <p>Скопируйте весь текст проекта и вставьте сюда. Будет создан отдельный проект.</p>
              <label>Текст проекта
                <textarea rows={8} spellCheck={false} required value={projectText} onChange={(event) => setProjectText(event.target.value)} placeholder="Вставьте JSON проекта…" />
              </label>
              {importError ? <p className="cloud-notice" role="alert">{importError}</p> : null}
              <div>
                <button className="cloud-button" type="button" disabled={busy} onClick={() => textDialog.current?.close()}>Отмена</button>
                <button className="cloud-button cloud-button-primary" type="submit" disabled={busy || !projectText.trim()}>{busy ? 'Импортируем…' : 'Импортировать'}</button>
              </div>
            </form>
          </dialog>
          <button className="cloud-button cloud-button-primary" type="button" onClick={() => {
            setNewName('');
            createDialog.current?.showModal();
          }} disabled={busy}>+ Новый проект</button>
          <dialog className="cloud-create" ref={createDialog} aria-labelledby="create-title">
            <form onSubmit={(event) => { event.preventDefault(); void createProject(); }}>
              <h2 id="create-title">Новый проект</h2>
              <label>Название проекта
                <input autoFocus required maxLength={120} value={newName} onChange={(event) => setNewName(event.target.value)} />
              </label>
              <div>
                <button className="cloud-button" type="button" onClick={() => createDialog.current?.close()}>Отмена</button>
                <button className="cloud-button cloud-button-primary" type="submit" disabled={busy || !newName.trim()}>Создать</button>
              </div>
            </form>
          </dialog>
          <input ref={fileRef} hidden type="file" onChange={(event) => {
            const file = event.target.files?.[0]; if (file) void importProject(() => readProjectImportFile(file)); event.currentTarget.value = '';
          }} />
        </div>
      </section>
      <form className="cloud-search" onSubmit={(event) => { event.preventDefault(); setBusy(true); void loadProjects(null, false, query).finally(() => setBusy(false)); }}>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по названию" aria-label="Поиск проектов" />
        <button className="cloud-button" type="submit">Найти</button>
      </form>
      {message ? <p className="cloud-notice" role="status">{message}</p> : null}
      {busy && projects.length === 0 ? <p className="cloud-empty">Загружаем проекты…</p> : null}
      {!busy && projects.length === 0 ? <section className="cloud-empty"><h2>Здесь появятся ваши проекты</h2><p>Создайте первый проект или импортируйте сохранённый файл Cabinet Master.</p></section> : null}
      <section className="cloud-project-grid" aria-label="Проекты">
        {projects.map((project) => (
          <article className="cloud-project-card" key={project.id}>
            <a className="cloud-project-link" href={`/projects/${project.id}`}>
              <span className="cloud-project-icon" aria-hidden="true">CM</span>
              <div><h2>{project.name}</h2><p>{project.moduleCount} модулей · {new Date(project.updatedAt).toLocaleString('ru-RU')}</p></div>
              {project.source === 'conflict_copy' ? <span className="cloud-conflict-badge">Защитная копия</span> : null}
            </a>
            <div className="cloud-card-actions"><button type="button" onClick={() => renameProject(project)}>Переименовать</button><button type="button" onClick={() => duplicateProject(project)}>Копировать</button><button className="cloud-danger-link" type="button" onClick={() => deleteProject(project)}>Удалить</button></div>
          </article>
        ))}
      </section>
      {nextCursor ? <button className="cloud-button cloud-load-more" type="button" onClick={() => void loadProjects(nextCursor, true)}>Показать ещё</button> : null}
    </main>
  );
}
