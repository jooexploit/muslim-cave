import {
  CANONICAL_SURAHS,
  SURAHS_BY_NUMBER,
  normalizeArabicText,
  normalizeSearchQuery,
  slugifyText,
} from './quran.constants';

describe('Quran Constants & Normalization', () => {
  it('should have exactly 114 canonical Surahs', () => {
    expect(CANONICAL_SURAHS).toHaveLength(114);
    expect(CANONICAL_SURAHS[0].number).toBe(1);
    expect(CANONICAL_SURAHS[0].name).toBe('Al-Fatihah');
    expect(CANONICAL_SURAHS[0].nameAr).toBe('الفاتحة');
    expect(CANONICAL_SURAHS[113].number).toBe(114);
    expect(CANONICAL_SURAHS[113].name).toBe('An-Nas');
    expect(CANONICAL_SURAHS[113].nameAr).toBe('الناس');
  });

  it('should index all 114 surahs in SURAHS_BY_NUMBER map', () => {
    expect(SURAHS_BY_NUMBER.size).toBe(114);
    expect(SURAHS_BY_NUMBER.get(55)?.name).toBe('Ar-Rahman');
    expect(SURAHS_BY_NUMBER.get(55)?.nameAr).toBe('الرحمن');
  });

  describe('normalizeArabicText', () => {
    it('should remove harakat/tashkeel', () => {
      expect(normalizeArabicText('سُورَةُ الرَّحْمَٰنِ')).toBe('سوره الرحمن');
    });

    it('should normalize alif variants (أ إ آ -> ا)', () => {
      expect(normalizeArabicText('إبراهيم')).toBe('ابراهيم');
      expect(normalizeArabicText('أحمد')).toBe('احمد');
      expect(normalizeArabicText('آل عمران')).toBe('ال عمران');
    });

    it('should normalize ya and ta marbuta', () => {
      expect(normalizeArabicText('الحصري')).toBe(normalizeArabicText('الحصرى'));
      expect(normalizeArabicText('الفاتحة')).toBe(normalizeArabicText('الفاتحه'));
    });

    it('should remove tatweel', () => {
      expect(normalizeArabicText('مـــحـــمـــد')).toBe('محمد');
    });
  });

  describe('normalizeSearchQuery', () => {
    it('should strip common English prefixes', () => {
      expect(normalizeSearchQuery('Surah Ar-Rahman')).toBe(
        normalizeSearchQuery('Ar-Rahman'),
      );
      expect(normalizeSearchQuery('Sheikh Al-Husary')).toBe(
        normalizeSearchQuery('Husary'),
      );
    });

    it('should handle bilingual equivalence', () => {
      expect(normalizeSearchQuery('سورة الفاتحة')).toBe('سوره الفاتحه');
    });
  });

  describe('slugifyText', () => {
    it('should create URL-safe slugs', () => {
      expect(slugifyText('Mahmoud Khalil Al-Husary')).toBe(
        'mahmoud-khalil-al-husary',
      );
      expect(slugifyText("Hafs A'n Assem - Murattal")).toBe(
        'hafs-an-assem-murattal',
      );
    });
  });
});
