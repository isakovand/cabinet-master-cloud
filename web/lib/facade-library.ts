type Template = { id: string; name: string; scheme: unknown };

async function request<T>(data?: { id?: string; name: string; scheme: unknown }) {
  const response = await fetch('/api/facade-templates', data ? {
    method: data.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  } : { cache: 'no-store' });
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error || 'Библиотека недоступна.');
  return body;
}

export const facadeLibrary = {
  list: async () => (await request<{ templates: Template[] }>()).templates,
  update: (id: string, name: string, scheme: unknown) => request<Template>({ id, name, scheme }),
  add: (name: string, scheme: unknown) => request<Template>({ name, scheme })
};
