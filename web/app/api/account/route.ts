import { HttpError, requireSameOrigin, requireUsableAccount, requireAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';

const CUSTOM_DRAWER_SLIDE = /^custom:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(dtc|grass)$/i;

async function validDefaultDrawerSlideSystem(accountId: string, value: unknown) {
  const system = String(value || '');
  if (system === 'dtc' || system === 'grass') return system;
  const custom = system.match(CUSTOM_DRAWER_SLIDE);
  if (!custom) throw new HttpError(400, 'Некорректный тип направляющих.', 'INVALID_DRAWER_SLIDE_SYSTEM');
  const row = await getD1().prepare(
    'SELECT id FROM drawer_slide_types WHERE id = ? AND account_id = ? AND base_system = ? AND replaced_by IS NULL'
  ).bind(custom[1], accountId, custom[2].toLowerCase()).first<{ id: string }>();
  if (!row) throw new HttpError(400, 'Такой тип направляющих недоступен.', 'INVALID_DRAWER_SLIDE_SYSTEM');
  return `custom:${custom[1]}:${custom[2].toLowerCase()}`;
}

export async function GET(request: Request) {
  try {
    const account = await requireAccount(request);
    return json({
      login: account.login,
      email: account.email,
      companyName: account.companyName,
      mustChangePassword: account.mustChangePassword,
      defaultDrawerSlideSystem: account.defaultDrawerSlideSystem
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const body = await readJson(request) as { defaultDrawerSlideSystem?: unknown };
    const defaultDrawerSlideSystem = await validDefaultDrawerSlideSystem(account.accountId, body.defaultDrawerSlideSystem);
    await getD1().prepare('UPDATE accounts SET default_drawer_slide_system = ? WHERE id = ?')
      .bind(defaultDrawerSlideSystem, account.accountId).run();
    return json({ defaultDrawerSlideSystem });
  } catch (error) {
    return errorResponse(error);
  }
}
