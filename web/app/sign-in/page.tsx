import { SignInForm } from '@/components/sign-in-form';
/* eslint-disable @next/next/no-html-link-for-pages -- vinext beta breaks next/link navigation in production. */

export default function SignInPage() {
  return (
    <main className="cloud-auth-page">
      <a className="cloud-wordmark" href="/">CABINET <span>BUILD</span> MASTER</a>
      <SignInForm />
    </main>
  );
}
