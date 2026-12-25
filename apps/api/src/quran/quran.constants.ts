import { CANONICAL_SURAHS, CanonicalSurah } from '@muslim-cave/types';

export { CANONICAL_SURAHS };
export type { CanonicalSurah };

/**
 * Map of canonical surahs keyed by surah number (1-114).
 */
export const SURAHS_BY_NUMBER: Map<number, CanonicalSurah> = new Map(
  CANONICAL_SURAHS.map((s) => [s.number, s]),
);

/**
 * Known curated mappings between MP3Quran external reciter IDs and local Creator slugs.
 * Ensures verified identity deduplication across providers.
 */
export const CURATED_MP3QURAN_RECITER_MAPPINGS: Record<string, string> = {
  '118': 'mahmoud-khalil-al-husary',
  '112': 'muhammad-siddiq-al-minshawi',
  '51': 'abdulbasit-abdulsamad',
  '102': 'maher-al-muaiqly',
  '1': 'ibrahim-al-akhdar',
  '106': 'mohammad-al-tablaway',
  '109': 'mohammed-ayyub',
  '92': 'mishary-rashid-alafasy',
  '54': 'saad-al-ghamdi',
  '4': 'abu-bakr-al-shatri',
  '3': 'ahmed-al-ajmi',
  '121': 'mahmoud-ali-al-banna',
  '123': 'mustafa-ismail',
};

/**
 * Standard Riwayah dictionary mapping MP3Quran rewaya_id to standardized names.
 */
export const RIWAYAT_DICTIONARY: Record<
  number,
  { name: string; nameAr: string; style: string }
> = {
  1: { name: "Hafs A'n Assem", nameAr: 'حفص عن عاصم', style: 'Murattal' },
  2: { name: "Warsh A'n Nafi'", nameAr: 'ورش عن نافع', style: 'Murattal' },
  3: { name: "Khalaf A'n Hamzah", nameAr: 'خلف عن حمزة', style: 'Murattal' },
  4: { name: "Al-Bazzi A'n Ibn Kathir", nameAr: 'البزي عن ابن كثير', style: 'Murattal' },
  5: { name: "Qalun A'n Nafi'", nameAr: 'قالون عن نافع', style: 'Murattal' },
  6: { name: "Qunbul A'n Ibn Kathir", nameAr: 'قنبل عن ابن كثير', style: 'Murattal' },
  7: { name: "Al-Susi A'n Abi 'Amr", nameAr: 'السوسي عن أبي عمرو', style: 'Murattal' },
  8: { name: "Qalun A'n Nafi' (Abi Nashit)", nameAr: 'قالون عن نافع من طريق أبي نشيط', style: 'Murattal' },
  9: { name: "Qira'at Ya'qub Al-Hadrami", nameAr: 'قراءة يعقوب الحضرمي بروايتي رويس وروح', style: 'Murattal' },
  10: { name: "Warsh A'n Nafi' (Al-Asbahani)", nameAr: 'ورش عن نافع من طريق أبي بكر الأصبهاني', style: 'Murattal' },
  11: { name: "Al-Bazzi wa Qunbul A'n Ibn Kathir", nameAr: 'البزي وقنبل عن ابن كثير', style: 'Murattal' },
  12: { name: "Al-Duri A'n Al-Kisa'i", nameAr: 'الدوري عن الكسائي', style: 'Murattal' },
  13: { name: "Al-Duri A'n Abi 'Amr", nameAr: 'الدوري عن أبي عمرو', style: 'Murattal' },
  15: { name: "Shu'bah A'n Assem", nameAr: 'شعبة عن عاصم', style: 'Murattal' },
  16: { name: "Ibn Dhakwan A'n Ibn 'Amir", nameAr: 'ابن ذكوان عن ابن عامر', style: 'Murattal' },
  18: { name: "Warsh A'n Nafi' (Al-Azraq)", nameAr: 'ورش عن نافع من طريق الأزرق', style: 'Murattal' },
  19: { name: "Hisham A'n Abi 'Amir", nameAr: 'هشام عن ابي عامر', style: 'Murattal' },
  20: { name: "Ibn Jammaz A'n Abi Ja'far", nameAr: 'ابن جماز عن أبي جعفر', style: 'Murattal' },
  21: { name: "Al-Mushaf Al-Mu'allim", nameAr: 'المصحف المعلم', style: "Mu'allim" },
  22: { name: "Al-Mushaf Al-Mojawwad", nameAr: 'المصحف المجود', style: 'Mojawwad' },
};

/**
 * Normalizes Arabic text by removing harakat, tatweel, and normalizing
 * alif variants, ta marbuta, and ya forms.
 */
export function normalizeArabicText(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/[\u064B-\u065F\u0670]/g, '') // Remove harakat/tashkeel
    .replace(/\u0640/g, '') // Remove tatweel
    .replace(/[أإآٱ]/g, 'ا') // Normalize alif
    .replace(/ة/g, 'ه') // Normalize ta marbuta
    .replace(/ى/g, 'ي') // Normalize ya
    .replace(/[ؤئ]/g, 'ء') // Normalize hamza
    .trim();
}

/**
 * Normalizes a bilingual search query for high-recall search matching.
 * Handles English prefixes (Surah, Sheikh, Al-), Arabic diacritics, and transliteration variations.
 */
export function normalizeSearchQuery(text: string | null | undefined): string {
  if (!text) return '';
  let norm = text.toLowerCase().trim();

  // Strip English honorifics and category prefixes
  norm = norm.replace(/^(surah|soorah|sura|surat)\s+/i, '');
  norm = norm.replace(/^(sheikh|shaikh|qari|shaykh|sheik|al-sheikh)\s+/i, '');

  // Strip transliterated Arabic article prefixes (al-, el-, ar-, as-, etc.)
  norm = norm.replace(/\b(a[lrsztdnc]|el)-/gi, '');

  // Also normalize Arabic representation
  norm = normalizeArabicText(norm);

  return norm;
}

/**
 * Generates a clean URL slug from text.
 */
export function slugifyText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
