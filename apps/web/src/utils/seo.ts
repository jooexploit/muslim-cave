import type { Metadata } from 'next';

/**
 * Resolves the base site URL dynamically from environment variables,
 * defaulting to a clean local or placeholder URL if unconfigured.
 */
export function getSiteUrl(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');

  return envUrl.replace(/\/+$/, '');
}

export const siteConfig = {
  name: 'Muslim Cave',
  nameAr: 'كهف المسلم',
  tagline: 'One place. Every meaningful Islamic listen.',
  taglineAr: 'منصة الاستماع الإسلامي الموثوقة',
  description:
    'One place. Every meaningful Islamic listen. Stream authentic Quran recitations, verified Islamic lectures, series, podcasts, and daily adhkar.',
  themeColor: '#1ED760',
  backgroundColor: '#121212',
  defaultOgImage: '/og-image-1200x630.png',
  defaultTwitterCard: '/twitter-card-1200x630.jpg',
};

export interface PageMetadataOptions {
  title?: string;
  description?: string;
  path?: string;
  ogType?: 'website' | 'article' | 'music.song' | 'music.playlist' | 'profile';
  ogImage?: string;
  twitterImage?: string;
  noIndex?: boolean;
}

export function constructMetadata(options: PageMetadataOptions = {}): Metadata {
  const siteUrl = getSiteUrl();
  const title = options.title
    ? `${options.title} | ${siteConfig.name}`
    : `${siteConfig.name} — Islamic Audio Sanctuary | Quran, Lectures & Adhkar`;
  const description = options.description || siteConfig.description;
  const canonicalUrl = options.path ? `${siteUrl}${options.path}` : siteUrl;

  const ogImageUrl = options.ogImage
    ? options.ogImage.startsWith('http')
      ? options.ogImage
      : `${siteUrl}${options.ogImage}`
    : `${siteUrl}${siteConfig.defaultOgImage}`;

  const twitterImageUrl = options.twitterImage
    ? options.twitterImage.startsWith('http')
      ? options.twitterImage
      : `${siteUrl}${options.twitterImage}`
    : `${siteUrl}${siteConfig.defaultTwitterCard}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: siteConfig.name,
      locale: 'en_US',
      type: options.ogType || 'website',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${siteConfig.name} — Islamic Audio Sanctuary`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [twitterImageUrl],
    },
    robots: options.noIndex
      ? {
          index: false,
          follow: false,
          nocache: true,
          googleBot: {
            index: false,
            follow: false,
          },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
          },
        },
  };
}

/**
 * JSON-LD Structured Data Schema Generators
 */
export function generateWebSiteSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.name,
    alternateName: [siteConfig.nameAr, 'MuslimCave', 'Muslim Cave Platform'],
    url: siteUrl,
    description: siteConfig.description,
    inLanguage: ['en', 'ar'],
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteUrl}/explore?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function generateOrganizationSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteConfig.name,
    alternateName: siteConfig.nameAr,
    url: siteUrl,
    logo: `${siteUrl}/brand/symbol-green-badge.png`,
    image: `${siteUrl}${siteConfig.defaultOgImage}`,
    description: siteConfig.description,
  };
}

export function generateWebApplicationSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: siteConfig.name,
    alternateName: siteConfig.nameAr,
    url: siteUrl,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript. Requires HTML5 Audio.',
    description: siteConfig.description,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  };
}

export function generateBreadcrumbSchema(items: { name: string; path: string }[]) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${siteUrl}${item.path}`,
    })),
  };
}
