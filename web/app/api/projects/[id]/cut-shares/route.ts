import { requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { createCutShare, listCutShares } from '@/server/cut-shares';
import { errorResponse, json, readJson } from '@/server/http';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const account = await requireUsableAccount(request);
    const { id } = await context.params;
    return json({ shares: await listCutShares(account.accountId, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const { id } = await context.params;
    const body = await readJson(request) as { snapshot?: unknown; expiryDays?: unknown };
    return json(await createCutShare(account.accountId, id, body.snapshot, body.expiryDays, new URL(request.url).origin), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
