import type { Metadata } from 'next';
import { env } from 'cloudflare:workers';
import './globals.css';

const title = 'Cabinet Master Cloud';
const description = 'Облачное проектирование корпусной мебели, деталировка, распил и CNC-экспорт.';

export function generateMetadata(): Metadata {
  const configuredOrigin = env.SITE_ORIGIN?.trim();
  const origin = configuredOrigin && /^https?:\/\//.test(configuredOrigin)
    ? new URL(configuredOrigin)
    : undefined;

  return {
    title,
    description,
    ...(origin ? { metadataBase: origin } : {}),
    openGraph: {
      title,
      description,
      type: 'website',
      locale: 'ru_RU',
      ...(origin ? { images: [{ url: new URL('/og.png', origin), width: 1731, height: 909 }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(origin ? { images: [new URL('/og.png', origin)] } : {}),
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>
        {children}
      </body>
    </html>
  );
}
