import { MetadataRoute } from 'next';
import { getSiteUrl } from '@/utils/seo';
import { CANONICAL_SURAHS } from '@muslim-cave/types';
import { getCreators } from '@/services/creators';
import { getSeriesList } from '@/services/series';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const currentDate = new Date().toISOString();

  // 1. Core Top-level Public Routes
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/explore`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/browse`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/surahs`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
  ];

  // 2. Surah Pages (1 to 114)
  const surahRoutes: MetadataRoute.Sitemap = CANONICAL_SURAHS.map((surah) => ({
    url: `${siteUrl}/surahs/${surah.number}`,
    lastModified: currentDate,
    changeFrequency: 'monthly',
    priority: 0.85,
  }));

  // 3. Dynamic Public Creators / Reciters
  let creatorRoutes: MetadataRoute.Sitemap = [];
  try {
    const creatorsRes = await getCreators();
    if (creatorsRes.data && creatorsRes.data.length > 0) {
      creatorRoutes = creatorsRes.data
        .filter((c) => c.slug)
        .map((c) => ({
          url: `${siteUrl}/creators/${c.slug}`,
          lastModified: c.updatedAt || currentDate,
          changeFrequency: 'weekly',
          priority: 0.8,
        }));
    }
  } catch {
    // Graceful fallback to known verified reciters if API is offline
    creatorRoutes = ['al-husary', 'al-minshawi'].map((slug) => ({
      url: `${siteUrl}/creators/${slug}`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));
  }

  // 4. Dynamic Public Series
  let seriesRoutes: MetadataRoute.Sitemap = [];
  try {
    const seriesRes = await getSeriesList();
    if (seriesRes.data && seriesRes.data.length > 0) {
      seriesRoutes = seriesRes.data
        .filter((s) => s.slug)
        .map((s) => ({
          url: `${siteUrl}/series/${s.slug}`,
          lastModified: s.updatedAt || currentDate,
          changeFrequency: 'weekly',
          priority: 0.8,
        }));
    }
  } catch {
    // Graceful fallback
    seriesRoutes = ['murattal-hafs'].map((slug) => ({
      url: `${siteUrl}/series/${slug}`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));
  }

  return [...staticRoutes, ...surahRoutes, ...creatorRoutes, ...seriesRoutes];
}
