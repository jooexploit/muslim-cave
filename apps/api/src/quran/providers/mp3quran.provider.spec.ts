import { Mp3QuranProvider } from './mp3quran.provider';

describe('Mp3QuranProvider', () => {
  let provider: Mp3QuranProvider;

  beforeEach(() => {
    provider = new Mp3QuranProvider();
  });

  it('should have correct provider metadata and rights statements', () => {
    expect(provider.providerKey).toBe('mp3quran');
    expect(provider.providerName).toBe('MP3Quran.net');
    expect(provider.officialUrl).toBe('https://www.mp3quran.net');
    expect(provider.permissionUrl).toBe('https://www.mp3quran.net/privacy-en.html');
    expect(provider.permissionReviewDate).toBe('2026-11-18');
    expect(provider.licenseStatement).toContain('MP3Quran explicitly permits');
  });

  it('should generate correct 3-digit padded Surah audio URL', () => {
    const mockMushaf = {
      id: '102',
      reciterId: '102',
      name: "Hafs A'n Assem - Murattal",
      serverUrl: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/',
      surahTotal: 114,
      surahList: [1, 2, 3],
    };

    expect(provider.getSurahAudioUrl(mockMushaf, 1)).toBe(
      'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/001.mp3',
    );
    expect(provider.getSurahAudioUrl(mockMushaf, 55)).toBe(
      'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/055.mp3',
    );
    expect(provider.getSurahAudioUrl(mockMushaf, 114)).toBe(
      'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/114.mp3',
    );
  });

  it('should ensure trailing slash when constructing Surah URL', () => {
    const mockMushaf = {
      id: '1',
      reciterId: '1',
      name: 'Murattal',
      serverUrl: 'https://cdn.mp3quran.net/audio/akhdar/r1', // without trailing slash
      surahTotal: 114,
      surahList: [1],
    };

    expect(provider.getSurahAudioUrl(mockMushaf, 1)).toBe(
      'https://cdn.mp3quran.net/audio/akhdar/r1/001.mp3',
    );
  });
});
