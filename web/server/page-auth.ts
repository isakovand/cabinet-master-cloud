import { env } from 'cloudflare:workers';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireAccount } from './auth';

async function requestForPage(path: string) {
  const incoming = await headers();
  const origin = env.SITE_ORIGIN || 'http://localhost:3000';
  return new Request(new URL(path, origin), { headers: { cookie: incoming.get('cookie') || '' } });
}

export async function requirePageAccount(path: string) {
  try {
    return await requireAccount(await requestForPage(path));
  } catch {
    redirect('/sign-in');
  }
}

export async function requireUsablePage(path: string) {
  const account = await requirePageAccount(path);
  if (account.mustChangePassword) redirect('/change-password');
  return account;
}
