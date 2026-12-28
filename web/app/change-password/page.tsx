import { ChangePasswordForm } from '@/components/change-password-form';
import { requirePageAccount } from '@/server/page-auth';
/* eslint-disable @next/next/no-html-link-for-pages -- vinext beta breaks next/link navigation in production. */

export const dynamic = 'force-dynamic';

export default async function ChangePasswordPage() {
  const account = await requirePageAccount('/change-password');
  return <main className="cloud-auth-page">
    <a className="cloud-wordmark" href="/">CABINET <span>BUILD</span> MASTER</a>
    <ChangePasswordForm required={account.mustChangePassword} />
  </main>;
}
