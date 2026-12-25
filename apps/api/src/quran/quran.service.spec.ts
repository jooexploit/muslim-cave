import { Test, TestingModule } from '@nestjs/testing';
import { QuranService } from './quran.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException } from '@nestjs/common';

describe('QuranService', () => {
  let service: QuranService;
  let prisma: PrismaService;

  const mockPrismaService = {
    creator: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    quranMushaf: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    audioItem: {
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    audioSource: {
      findMany: jest.fn(),
    },
    quranProvider: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuranService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<QuranService>(QuranService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return 114 canonical Surahs', () => {
    const surahs = service.getCanonicalSurahs();
    expect(surahs).toHaveLength(114);
    expect(surahs[0].number).toBe(1);
    expect(surahs[113].number).toBe(114);
  });

  it('should throw NotFoundException for invalid surah number in recordings query', async () => {
    await expect(service.getSurahRecordings(115)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.getSurahRecordings(0)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should throw NotFoundException when reciter is not found', async () => {
    mockPrismaService.creator.findUnique.mockResolvedValue(null);
    await expect(service.getReciterBySlug('non-existent')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should toggle provider and update underlying mushafs', async () => {
    mockPrismaService.quranProvider.update.mockResolvedValue({
      key: 'mp3quran',
      isEnabled: false,
    });
    mockPrismaService.quranMushaf.updateMany.mockResolvedValue({ count: 10 });

    const result = await service.toggleProvider('mp3quran', false);
    expect(result.isEnabled).toBe(false);
    expect(mockPrismaService.quranMushaf.updateMany).toHaveBeenCalledWith({
      where: { providerKey: 'mp3quran' },
      data: { isEnabled: false, isPublished: false },
    });
  });
});
