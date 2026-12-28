import { clearAdminCookie, loginAdmin, revokeAdminSession } from '@/server/admin-auth';
import { requireOrigin, requireSameOrigin } from '@/server/auth';
import { errorResponse, readJson } from '@/server/http';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const body = await readJson(request, 4096) as { login?: unknown; password?: unknown };
    const cookie = await loginAdmin(body.login, body.password, request);
    return new Response(null, { status: 204, headers: { 'set-cookie': cookie, 'cache-control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    requireOrigin(request);
    await revokeAdminSession(request);
    return new Response(null, { status: 204, headers: { 'set-cookie': clearAdminCookie(request), 'cache-control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
