import { requireSameOrigin } from '@/server/auth';
import { login } from '@/server/credentials';
import { errorResponse, readJson } from '@/server/http';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const body = await readJson(request, 4096) as { login?: unknown; password?: unknown };
    const cookie = await login(body?.login, body?.password, request);
    return new Response(null, { status: 204, headers: { 'set-cookie': cookie, 'cache-control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
