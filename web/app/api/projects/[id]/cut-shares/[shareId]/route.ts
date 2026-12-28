import { requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { revokeCutShare } from '@/server/cut-shares';
import { errorResponse } from '@/server/http';

type RouteContext = { params: Promise<{ id: string; shareId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const { id, shareId } = await context.params;
    await revokeCutShare(account.accountId, id, shareId);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
