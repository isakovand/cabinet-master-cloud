import { HttpError } from './errors';

export function json(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return Response.json(data, { ...init, headers });
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return json({ error: error.message, code: error.code }, { status: error.status });
  }
  console.error(error);
  return json({ error: 'Внутренняя ошибка сервера.', code: 'INTERNAL_ERROR' }, { status: 500 });
}

export async function readJson(request: Request, maxBytes = 2 * 1024 * 1024) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxBytes) throw new HttpError(413, 'Проект слишком большой.', 'PAYLOAD_TOO_LARGE');
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, 'Проект слишком большой.', 'PAYLOAD_TOO_LARGE');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, 'Некорректный JSON.', 'INVALID_JSON');
  }
}
