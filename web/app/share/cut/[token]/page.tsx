import type { Metadata } from 'next';
import { PublicCutShare } from '@/components/public-cut-share';
import { getPublicCutShare } from '@/server/cut-shares';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Гостевой распил · Cabinet Master',
  description: 'Интерактивная карта распила Cabinet Master.',
  robots: { index: false, follow: false },
  openGraph: { title: 'Гостевой распил · Cabinet Master', description: 'Интерактивная карта распила Cabinet Master.', images: [] },
  twitter: { card: 'summary', title: 'Гостевой распил · Cabinet Master', description: 'Интерактивная карта распила Cabinet Master.', images: [] }
};

export default async function SharedCutPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await getPublicCutShare(token);
  if (!share) {
    return <main className="cloud-auth-page"><section className="cloud-auth-card"><p className="cloud-eyebrow">Гостевой распил</p><h1>Ссылка недоступна</h1><p>Она могла истечь или была отключена владельцем проекта.</p></section></main>;
  }
  return <PublicCutShare shareId={share.id} snapshot={share.snapshot} expiresAt={share.expiresAt} />;
}
