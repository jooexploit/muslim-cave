import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Diagnostics } from '@/components/layout/ListenerTools';
import { PwaManager } from '@/components/pwa/PwaManager';
import { AudioPlayerProvider } from '@/contexts/AudioPlayerContext';
import { AdminAuthProvider } from '@/contexts/AdminAuthContext';
import { UserAuthProvider } from '@/contexts/UserAuthContext';
import { LibraryProvider } from '@/contexts/LibraryContext';
import {
  getSiteUrl,
  siteConfig,
  generateWebSiteSchema,
  generateOrganizationSchema,
  generateWebApplicationSchema,
} from '@/utils/seo';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#121212',
};

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteConfig.name} — Islamic Audio Sanctuary | Quran, Lectures & Adhkar`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  authors: [{ name: siteConfig.name }],
  keywords: [
    'Muslim Cave',
    'Islamic Audio',
    'Quran Recitation',
    'Holy Quran Audio',
    'Surah Recitation',
    'Islamic Lectures',
    'Adhkar',
    'Morning and Evening Adhkar',
    'Ruqyah',
    'Islamic Podcasts',
    'Al-Husary',
    'Al-Minshawi',
    'Hafs an Asim',
    'Audio Sanctuary',
  ],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  manifest: '/site.webmanifest',
  alternates: {
    canonical: siteUrl,
  },
  openGraph: {
    type: 'website',
    siteName: siteConfig.name,
    title: `${siteConfig.name} — Islamic Audio Sanctuary`,
    description: siteConfig.description,
    url: siteUrl,
    images: [
      {
        url: '/og-image-1200x630.png',
        width: 1200,
        height: 630,
        alt: `${siteConfig.name} logo and preview`,
      },
    ],
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${siteConfig.name} — Islamic Audio Sanctuary`,
    description: siteConfig.description,
    images: ['/twitter-card-1200x630.jpg'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: siteConfig.name,
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
  category: 'audio',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const websiteSchema = generateWebSiteSchema();
  const organizationSchema = generateOrganizationSchema();
  const webApplicationSchema = generateWebApplicationSchema();

  return (
    <html lang="en" dir="ltr" className="dark">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webApplicationSchema) }}
        />
      </head>
      <body className="min-h-screen bg-background-base text-foreground font-sans antialiased selection:bg-brand-green selection:text-black">
        <AdminAuthProvider>
          <UserAuthProvider>
            <LibraryProvider>
              <AudioPlayerProvider>
                <Diagnostics />
                <PwaManager />
                {children}
              </AudioPlayerProvider>
            </LibraryProvider>
          </UserAuthProvider>
        </AdminAuthProvider>
      </body>
    </html>
  );
}
