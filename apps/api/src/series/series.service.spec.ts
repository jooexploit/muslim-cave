import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SeriesService } from './series.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SeriesService', () => {
  let service: SeriesService;
  let prisma: PrismaService;

  const mockPrismaService = {
    audioSeries: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeriesService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<SeriesService>(SeriesService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  it('should return all series with creator and item counts', async () => {
    const mockSeries = [
      {
        id: 's1',
        slug: 'al-husary-murattal-hafs',
        title: "Complete Murattal Recitation (Hafs 'an 'Asim)",
        titleAr: 'المصحف المرتل',
        description: 'Historic recording',
        descriptionAr: null,
        coverImageUrl: null,
        type: 'QURANIC_SERIES',
        creatorId: 'c1',
        creator: {
          id: 'c1',
          slug: 'mahmoud-khalil-al-husary',
          name: 'Mahmoud Khalil Al-Husary',
          nameAr: 'محمود خليل الحصري',
          bio: null,
          bioAr: null,
          avatarUrl: null,
          roles: ['RECITER'],
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
        },
        _count: {
          items: 4,
        },
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
    ];

    mockPrismaService.audioSeries.findMany.mockResolvedValue(mockSeries);

    const result = await service.findAllPublic();

    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Complete Murattal Recitation (Hafs 'an 'Asim)");
    expect(result[0].creator?.name).toBe('Mahmoud Khalil Al-Husary');
    expect(result[0].itemsCount).toBe(4);
    expect(prisma.audioSeries.findMany).toHaveBeenCalled();
  });

  it('should return series details by slug with ordered items', async () => {
    const mockSeries = {
      id: 's1',
      slug: 'al-husary-murattal-hafs',
      title: "Complete Murattal Recitation (Hafs 'an 'Asim)",
      titleAr: 'المصحف المرتل',
      description: 'Historic recording',
      descriptionAr: null,
      coverImageUrl: null,
      type: 'QURANIC_SERIES',
      creatorId: 'c1',
      creator: {
        id: 'c1',
        slug: 'mahmoud-khalil-al-husary',
        name: 'Mahmoud Khalil Al-Husary',
        nameAr: 'محمود خليل الحصري',
        bio: null,
        bioAr: null,
        avatarUrl: null,
        roles: ['RECITER'],
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
      items: [
        {
          id: 'item-1',
          slug: 'al-fatihah-al-husary-murattal',
          title: 'Surah Al-Fatihah',
          titleAr: 'سورة الفاتحة',
          description: null,
          descriptionAr: null,
          coverImageUrl: null,
          status: 'PUBLISHED',
          categoryId: 'cat-1',
          creatorId: 'c1',
          seriesId: 's1',
          episodeNumber: 1,
          seasonNumber: 1,
          surahNumber: 1,
          rewayah: "Hafs 'an 'Asim",
          recitationStyle: 'Murattal',
          publishedAt: new Date('2026-01-01'),
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
          creator: null,
          series: null,
          audioSource: {
            id: 'src-1',
            sourceType: 'DIRECT_UPLOAD',
            format: 'audio/mpeg',
            durationSeconds: 57,
            bitrateKbps: 128,
            fileSizeBytes: BigInt(919680),
            acceptsRanges: true,
            providerName: 'Egyptian Radio',
            attributionText: null,
            isStreamingPermitted: true,
            isDownloadPermitted: true,
            externalUrl: null,
            downloadUrl: null,
          },
        },
      ],
    };

    mockPrismaService.audioSeries.findUnique.mockResolvedValue(mockSeries);

    const result = await service.findBySlugPublic('al-husary-murattal-hafs');

    expect(result.title).toBe("Complete Murattal Recitation (Hafs 'an 'Asim)");
    expect(result.creator?.name).toBe('Mahmoud Khalil Al-Husary');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].episodeNumber).toBe(1);
    expect(result.items[0].audioSource?.durationSeconds).toBe(57);
  });

  it('should throw NotFoundException if series does not exist', async () => {
    mockPrismaService.audioSeries.findUnique.mockResolvedValue(null);

    await expect(service.findBySlugPublic('unknown')).rejects.toThrow(
      NotFoundException,
    );
  });
});
