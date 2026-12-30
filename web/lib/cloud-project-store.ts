import { createProjectDocument } from '../../src/data/project-document.js';
import { importSeparateCloudProject, type ImportResult } from './project-import';

export type CloudProjectStatus = {
  state: 'saved' | 'saving' | 'offline' | 'conflict';
  message: string;
  /** Защитная копия, созданная в этом сеансе: ссылка на неё не должна пропадать. */
  recoveryProjectId?: string;
};

type ProjectDocument = ReturnType<typeof createProjectDocument>;

// baseRevision отсутствует в черновиках, записанных до его появления.
type Draft = ProjectDocument & { baseRevision?: number; saveAttemptId?: string };

type SaveResponse = {
  revision?: number;
  recoveryProjectId?: string;
  error?: string;
};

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
  private pendingDocument: ProjectDocument | null = null;
  // Identifies one logical save across its retries, so a lost response cannot
  // make the server mint a second conflict copy for the same changes.
  private pendingAttemptId: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private stopped = false;
  private projectId: string;
  private draftKey: string;
  // False when the browser storage rejected the latest draft.
  private draftStored = true;
  // The slot still holds an older draft that could not be moved to a copy yet.
  private draftSlotBusy = false;
  private recoveryProjectId: string | undefined;
  // After a conflict the session keeps saving into the recovery copy.
  private savingToCopy = false;
  private readonly pageHide = () => void this.flush(true);

  constructor(
    private project: CloudProject,
    private onStatus: (status: CloudProjectStatus) => void,
    private onImported: (project: ImportResult) => void = () => {}
  ) {
    this.revision = project.revision;
    this.projectId = project.id;
    this.draftKey = `cabinet-cloud-draft:${project.id}`;
    window.addEventListener('pagehide', this.pageHide);
    this.report('saved', 'Сохранено');
  }

  /**
   * Вызывается до load(). Черновик от более старой ревизии нельзя открывать
   * поверх новой: сервер складывает его в защитную копию, а редактор
   * показывает актуальную версию проекта.
   */
  async prepare() {
    const draft = this.readDraft();
    if (!draft || draft.baseRevision === this.revision) return;
    // Черновик старого формата: на первой ревизии перезаписать нечего.
    if (draft.baseRevision === undefined && this.revision === 1) return;
    if (editSignature(draft.data) === editSignature(this.project.document.data)) {
      this.removeDraft();
      return;
    }
    const { baseRevision = this.revision - 1, saveAttemptId = crypto.randomUUID(), ...document } = draft;
    try {
      const { response, body } = await this.send(document, baseRevision, saveAttemptId, {
        signal: AbortSignal.timeout(15_000)
      });
      if (response.status !== 409 || !body.recoveryProjectId) throw new Error(body.error || 'Draft copy failed');
      this.removeDraft();
      this.recoveryProjectId = body.recoveryProjectId;
      this.report('conflict', 'Проект изменён на другом устройстве, ваш черновик сохранён копией');
    } catch (error) {
      console.warn('Cabinet Master stale draft was not copied.', error);
      this.draftSlotBusy = true;
      this.report('conflict', 'Открыта новая версия, старый черновик остался в этом браузере');
    }
  }

  load() {
    this.loading = true;
    this.restoringDraft = false;
    const draft = this.draftSlotBusy ? null : this.readDraft();
    if (draft) {
      this.restoringDraft = editSignature(draft.data) !== editSignature(this.project.document.data);
      return { found: true, data: projectData(draft.data), migrated: false };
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
    this.pendingDocument = createProjectDocument(projectData(data));
    // New content supersedes whatever was queued, so it starts a new attempt.
    this.pendingAttemptId = crypto.randomUUID();
    this.writeDraft();
    this.lastEdit = signature;
    this.report('saving', 'Сохранение…');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(false), 1000);
    return true;
  }

  /** Import is a separate project; never alter this store's ID, draft or history. */
  async importProject(document: unknown, confirm: (name: string) => boolean) {
    const result = await importSeparateCloudProject(document, confirm);
    if (result) this.onImported(result);
    return result;
  }

  clear() {
    this.removeDraft();
  }

  /** Отправляет отложенные изменения не дожидаясь debounce — кнопка «Сохранить проект». */
  async flushNow() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.pendingDocument && !this.inFlight) {
      this.reportSaved();
      return;
    }
    await this.flush(false);
  }

  dispose() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    window.removeEventListener('pagehide', this.pageHide);
  }

  private report(state: CloudProjectStatus['state'], message: string) {
    this.onStatus({ state, message, recoveryProjectId: this.recoveryProjectId });
  }

  private reportSaved() {
    if (this.savingToCopy) this.report('conflict', 'Изменения сохранены в защитной копии');
    else this.report('saved', 'Сохранено');
  }

  // Any localStorage access throws when the browser blocks storage entirely.
  private readDraft(): Draft | null {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(this.draftKey);
    } catch (error) {
      console.warn('Cabinet Master browser storage is unavailable.', error);
    }
    if (!raw) return null;
    try {
      const draft = JSON.parse(raw);
      if (draft?.data && typeof draft.data === 'object') return draft;
    } catch {
      this.removeDraft();
    }
    return null;
  }

  // A full or blocked storage must not stop the cloud save itself.
  private writeDraft() {
    this.draftStored = false;
    if (this.draftSlotBusy) return;
    try {
      localStorage.setItem(this.draftKey, JSON.stringify({
        ...this.pendingDocument,
        baseRevision: this.revision,
        saveAttemptId: this.pendingAttemptId
      }));
      this.draftStored = true;
    } catch (error) {
      console.warn('Cabinet Master draft was not stored.', error);
    }
  }

  private removeDraft() {
    if (this.draftSlotBusy) return;
    try {
      localStorage.removeItem(this.draftKey);
    } catch {
      // Nothing was stored, so there is nothing to remove.
    }
  }

  private switchToCopy(id: string) {
    this.removeDraft();
    this.projectId = id;
    this.draftKey = `cabinet-cloud-draft:${id}`;
    this.draftSlotBusy = false;
    this.revision = 1;
    this.recoveryProjectId = id;
    this.savingToCopy = true;
  }

  private async send(document: object, baseRevision: number, saveAttemptId: string, init: RequestInit) {
    const response = await fetch(`/api/projects/${encodeURIComponent(this.projectId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      ...init,
      body: JSON.stringify({ document, baseRevision, saveAttemptId })
    });
    const body = await response.json().catch(() => ({})) as SaveResponse;
    return { response, body };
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
      const { response, body } = await this.send(document, this.revision, saveAttemptId, { keepalive });
      if (response.status === 409 && body.recoveryProjectId) {
        this.switchToCopy(body.recoveryProjectId);
      } else {
        if (!response.ok || !body.revision) throw new Error(body.error || 'Save failed');
        this.revision = body.revision;
      }
      if (this.pendingDocument) {
        // A newer edit is waiting: its draft now builds on the revision just saved.
        this.writeDraft();
        return;
      }
      this.pendingAttemptId = null;
      this.removeDraft();
      this.reportSaved();
    } catch (error) {
      console.warn('Cabinet Master cloud save failed.', error);
      this.pendingDocument ??= document;
      this.report('offline', this.draftStored
        ? 'Нет сети — черновик сохранён'
        : 'Не сохранено — не закрывайте страницу');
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
