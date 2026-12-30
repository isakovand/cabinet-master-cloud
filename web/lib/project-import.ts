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
