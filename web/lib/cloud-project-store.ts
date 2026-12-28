import { createProjectDocument } from '../../src/data/project-document.js';

export type CloudProjectStatus =
  | { state: 'saved'; message: string }
  | { state: 'saving'; message: string }
  | { state: 'offline'; message: string }
  | { state: 'conflict'; message: string; recoveryProjectId?: string };

type CloudProject = {
  id: string;
  document: { data: Record<string, unknown> };
  revision: number;
};

function projectData(data: object) {
  const result: Record<string, unknown> = { ...data };
  for (const key of ['activePage', 'cutChecklist', 'cutActiveWidthKey', 'drawerActiveModuleId',
    'shelfActiveModuleId', 'selectedModuleIds']) delete result[key];
  return result;
}

// Output preferences may accompany an edit, but never trigger one by themselves.
function editSignature(data: object) {
  const result = projectData(data);
  delete result.pdfSettings;
  delete result.labelSettings;
  for (const key of ['strip', 'nesting']) {
    const settings = result[key];
    if (settings && typeof settings === 'object') {
      const copy: Record<string, unknown> = { ...settings };
      delete copy.filters;
      delete copy.exportLayers;
      result[key] = copy;
    }
  }
  return JSON.stringify(result);
}

export class CloudProjectStore {
  private loading = false;
  private restoringDraft = false;
  private lastEdit: string | null = null;
  private revision: number;
  private pendingDocument: ReturnType<typeof createProjectDocument> | null = null;
  // Identifies one logical save across its retries, so a lost response cannot
  // make the server mint a second conflict copy for the same changes.
  private pendingAttemptId: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private stopped = false;
  private readonly draftKey: string;
  private readonly pageHide = () => void this.flush(true);

  constructor(
    private project: CloudProject,
    private onStatus: (status: CloudProjectStatus) => void
  ) {
    this.revision = project.revision;
    this.draftKey = `cabinet-cloud-draft:${project.id}`;
    window.addEventListener('pagehide', this.pageHide);
    this.onStatus({ state: 'saved', message: 'Сохранено' });
  }

  load() {
    this.loading = true;
    this.restoringDraft = false;
    const rawDraft = localStorage.getItem(this.draftKey);
    if (rawDraft) {
      try {
        const draft = JSON.parse(rawDraft);
        if (draft?.data && typeof draft.data === 'object') {
          this.restoringDraft = editSignature(draft.data) !== editSignature(this.project.document.data);
          return { found: true, data: projectData(draft.data), migrated: false };
        }
      } catch {
        localStorage.removeItem(this.draftKey);
      }
    }
    return { found: true, data: projectData(this.project.document.data), migrated: false };
  }

  // The editor fills defaults and normalizes shelf gaps during the first render.
  finishLoading(data: object) {
    this.loading = false;
    this.lastEdit = this.restoringDraft ? null : editSignature(data);
    if (this.restoringDraft) this.save(data);
  }

  save(data: object) {
    if (this.loading) return true;
    const signature = editSignature(data);
    if (signature === this.lastEdit) return true;
    const document = createProjectDocument(projectData(data));
    this.pendingDocument = document;
    // New content supersedes whatever was queued, so it starts a new attempt.
    this.pendingAttemptId = null;
    localStorage.setItem(this.draftKey, JSON.stringify(document));
    this.lastEdit = signature;
    this.onStatus({ state: 'saving', message: 'Сохранение…' });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(false), 1000);
    return true;
  }

  clear() {
    localStorage.removeItem(this.draftKey);
  }

  /** Отправляет отложенные изменения не дожидаясь debounce — кнопка «Сохранить проект». */
  async flushNow() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.pendingDocument && !this.inFlight) {
      this.onStatus({ state: 'saved', message: 'Сохранено' });
      return;
    }
    await this.flush(false);
  }

  dispose() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    window.removeEventListener('pagehide', this.pageHide);
  }

  private async flush(keepalive: boolean) {
    this.timer = null;
    if (this.stopped || !this.pendingDocument) return;
    if (this.inFlight) {
      this.timer = setTimeout(() => void this.flush(false), 50);
      return;
    }
    this.inFlight = true;
    const document = this.pendingDocument;
    this.pendingDocument = null;
    const saveAttemptId = (this.pendingAttemptId ??= crypto.randomUUID());
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(this.project.id)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        keepalive,
        body: JSON.stringify({ document, baseRevision: this.revision, saveAttemptId })
      });
      const body = await response.json().catch(() => ({})) as {
        revision?: number;
        recoveryProjectId?: string;
        error?: string;
      };
      if (response.status === 409) {
        this.pendingDocument = null;
        this.pendingAttemptId = null;
        this.onStatus({
          state: 'conflict',
          message: 'Изменения сохранены в защитной копии',
          recoveryProjectId: body.recoveryProjectId
        });
        return;
      }
      if (!response.ok || !body.revision) throw new Error(body.error || 'Save failed');
      this.revision = body.revision;
      this.pendingAttemptId = null;
      if (this.pendingDocument) return;
      localStorage.removeItem(this.draftKey);
      this.onStatus({ state: 'saved', message: 'Сохранено' });
    } catch (error) {
      console.warn('Cabinet Master cloud save failed.', error);
      this.pendingDocument ??= document;
      this.onStatus({ state: 'offline', message: 'Нет сети — черновик сохранён' });
      if (!this.stopped && !keepalive) {
        this.timer = setTimeout(() => void this.flush(false), 5000);
      }
    } finally {
      this.inFlight = false;
      if (this.pendingDocument && !this.timer && !this.stopped) {
        this.timer = setTimeout(() => void this.flush(false), 0);
      }
    }
  }
}
