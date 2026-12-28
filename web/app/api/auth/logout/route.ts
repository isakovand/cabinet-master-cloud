import { clearSessionCookie, requireSameOrigin, revokeCurrentSession } from '@/server/auth';
import { errorResponse } from '@/server/http';

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    await revokeCurrentSession(request);
    return new Response(null, {
      status: 204,
      headers: { 'set-cookie': clearSessionCookie(request), 'cache-control': 'no-store' }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
