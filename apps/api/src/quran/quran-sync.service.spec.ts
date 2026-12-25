import { Test, TestingModule } from '@nestjs/testing';
import { QuranSyncService } from './quran-sync.service';
import { PrismaService } from '../prisma/prisma.service';
import { Mp3QuranProvider } from './providers/mp3quran.provider';
import { AlQuranCloudProvider } from './providers/alquran-cloud.provider';

describe('QuranSyncService', () => {
  let service: QuranSyncService;
  let mp3quranProvider: Mp3QuranProvider;

  const mockPrismaService = {
    quranProvider: {
      upsert: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
    quranReciterMapping: {
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(1),
    },
    quranMushaf: {
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'mushaf-1' }),
      update: jest.fn().mockResolvedValue({ id: 'mushaf-1' }),
      count: jest.fn().mockResolvedValue(1),
    },
    creator: {
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'creator-1', slug: 'test-reciter', name: 'Test Reciter', nameAr: 'قارئ تجريبي' }),
      update: jest.fn().mockResolvedValue({}),
    },
    audioSeries: {
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'series-1' }),
    },
    audioItem: {
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'item-1' }),
      update: jest.fn().mockResolvedValue({ id: 'item-1' }),
      count: jest.fn().mockResolvedValue(114),
    },
    audioSource: {
      create: jest.fn().mockResolvedValue({ id: 'source-1' }),
      update: jest.fn().mockResolvedValue({ id: 'source-1' }),
    },
    category: {
      findUnique: jest.fn().mockResolvedValue({ id: 'cat-quran' }),
      findFirst: jest.fn().mockResolvedValue({ id: 'cat-quran' }),
    },
    $transaction: jest.fn().mockImplementation(async (cb) => {
      return cb(mockPrismaService);
    }),
  };

  const mockMp3Quran = {
    providerKey: 'mp3quran',
    providerName: 'MP3Quran.net',
    officialUrl: 'https://www.mp3quran.net',
    permissionUrl: 'https://www.mp3quran.net/privacy-en.html',
    permissionReviewDate: '2026-11-18',
    licenseStatement: 'Permitted',
    fetchReciters: jest.fn().mockResolvedValue([
      { id: '102', name: 'Maher Al Meaqli', nameAr: 'ماهر المعيقلي', letter: 'M' },
    ]),
    fetchMushafs: jest.fn().mockResolvedValue([
      {
        id: '102',
        reciterId: '102',
        name: "Hafs A'n Assem - Murattal",
        nameAr: 'حفص عن عاصم - مرتل',
        serverUrl: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/',
        surahTotal: 114,
        surahList: Array.from({ length: 114 }, (_, i) => i + 1),
        recitationStyle: 'Murattal',
      },
    ]),
    getSurahAudioUrl: jest.fn((m, n) => `https://cdn.mp3quran.net/audio/maher-muaiqly/r1/${String(n).padStart(3, '0')}.mp3`),
    checkHealth: jest.fn().mockResolvedValue({ isHealthy: true, latencyMs: 50 }),
  };

  const mockAlQuranCloud = {
    providerKey: 'alquran_cloud',
    providerName: 'Al Quran Cloud',
    officialUrl: 'https://alquran.cloud',
    permissionUrl: 'https://alquran.cloud/terms-and-conditions',
    permissionReviewDate: '2026-11-18',
    licenseStatement: 'Permitted',
    fetchReciters: jest.fn().mockResolvedValue([]),
    fetchMushafs: jest.fn().mockResolvedValue([]),
    getSurahAudioUrl: jest.fn(),
    checkHealth: jest.fn().mockResolvedValue({ isHealthy: true, latencyMs: 50 }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuranSyncService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: Mp3QuranProvider, useValue: mockMp3Quran },
        { provide: AlQuranCloudProvider, useValue: mockAlQuranCloud },
      ],
    }).compile();

    service = module.get<QuranSyncService>(QuranSyncService);
    mp3quranProvider = module.get<Mp3QuranProvider>(Mp3QuranProvider);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should calculate counts in DRY_RUN mode without modifying database', async () => {
    mockPrismaService.quranProvider.findUnique.mockResolvedValue({
      key: 'mp3quran',
      isEnabled: true,
    });

    const summary = await service.syncCatalog({
      providerKey: 'mp3quran',
      mode: 'DRY_RUN',
    });

    expect(summary.mode).toBe('DRY_RUN');
    expect(summary.recitersDiscovered).toBe(1);
    expect(summary.mushafsDiscovered).toBe(1);
    expect(summary.surahsDiscovered).toBe(114);
    // In DRY_RUN, no audio item creates should be called
    expect(mockPrismaService.audioItem.create).not.toHaveBeenCalled();
  });

  it('should reject sync if provider is disabled by kill-switch', async () => {
    mockPrismaService.quranProvider.findUnique.mockResolvedValue({
      key: 'mp3quran',
      isEnabled: false,
    });

    await expect(
      service.syncCatalog({
        providerKey: 'mp3quran',
        mode: 'SYNC_METADATA',
      }),
    ).rejects.toThrow('kill-switch');
  });

  it('should create reciter, mushaf, series and tracks in SYNC_METADATA mode', async () => {
    mockPrismaService.quranProvider.findUnique.mockResolvedValue({
      key: 'mp3quran',
      isEnabled: true,
    });
    mockPrismaService.quranReciterMapping.findUnique.mockResolvedValue(null);
    mockPrismaService.creator.findUnique.mockResolvedValue(null);
    mockPrismaService.quranMushaf.findUnique.mockResolvedValue(null);
    mockPrismaService.audioSeries.findUnique.mockResolvedValue(null);
    mockPrismaService.audioItem.findUnique.mockResolvedValue(null);

    const summary = await service.syncCatalog({
      providerKey: 'mp3quran',
      mode: 'SYNC_METADATA',
      reciterLimit: 1,
    });

    expect(summary.recitersCreated).toBe(1);
    expect(summary.mushafsCreated).toBe(1);
    expect(summary.surahsCreated).toBe(114);
    expect(mockPrismaService.quranMushaf.create).toHaveBeenCalled();
    expect(mockPrismaService.audioSeries.create).toHaveBeenCalled();
  });
});
