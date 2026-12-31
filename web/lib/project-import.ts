export type ImportResult = { id: string; name: string; deduplicated: boolean };

// Both file and pasted-text imports use the same confirmation flow.
// Cancellation performs no second request and never overwrites the old project.
export async function importWithDuplicateConfirmation(
  document: unknown,
  request: (document: unknown, allowDuplicate: boolean) => Promise<ImportResult | null>,
  confirm: (name: string) => boolean
): Promise<{ result: ImportResult | null; cancelled: boolean }> {
  const first = await request(document, false);
  if (!first?.deduplicated) return { result: first, cancelled: false };
  if (!confirm(first.name)) return { result: null, cancelled: true };
  return { result: await request(document, true), cancelled: false };
}

// The editor uses the same import endpoint and fingerprint as the project list.
// It must never PUT imported data into the currently open project.
export async function importSeparateCloudProject(
  document: unknown,
  confirm: (name: string) => boolean,
  request: typeof fetch = fetch
): Promise<ImportResult | null> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(document)));
  const importHash = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  const { result, cancelled } = await importWithDuplicateConfirmation(document, async (value, allowDuplicate) => {
    const response = await request('/api/projects/import', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ document: value, importHash, source: 'file_import', ...(allowDuplicate ? { allowDuplicate: true } : {}) })
    });
    const body = await response.json().catch(() => null) as (Partial<ImportResult> & { error?: unknown }) | null;
    if (!response.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'Не удалось импортировать проект.');
    if (!body || typeof body.id !== 'string' || !body.id || typeof body.name !== 'string' || typeof body.deduplicated !== 'boolean') {
      throw new Error('Не удалось получить результат импорта проекта.');
    }
    return { id: body.id, name: body.name, deduplicated: body.deduplicated };
  }, confirm);
  if (cancelled) return null;
  if (!result?.id || result.deduplicated) throw new Error('Не удалось создать отдельный проект.');
  return result;
}
