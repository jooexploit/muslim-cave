import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { CreatorService } from './creator.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatorRole } from '@prisma/client';

describe('CreatorService', () => {
  let service: CreatorService;
  let prisma: PrismaService;

  const mockPrismaService = {
    creator: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreatorService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<CreatorService>(CreatorService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  it('should return all creators with items and series counts', async () => {
    const mockCreators = [
      {
        id: 'c1',
        slug: 'mahmoud-khalil-al-husary',
        name: 'Mahmoud Khalil Al-Husary',
        nameAr: 'محمود خليل الحصري',
        bio: 'Renowned Qari',
        bioAr: 'قارئ مصري بارز',
        avatarUrl: null,
        roles: [CreatorRole.RECITER],
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
        _count: {
          items: 4,
          series: 1,
        },
      },
    ];

    mockPrismaService.creator.findMany.mockResolvedValue(mockCreators);

    const result = await service.findAllPublic();

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Mahmoud Khalil Al-Husary');
    expect(result[0].itemsCount).toBe(4);
    expect(result[0].seriesCount).toBe(1);
    expect(prisma.creator.findMany).toHaveBeenCalled();
  });

  it('should return creator details by slug', async () => {
    const mockCreator = {
      id: 'c1',
      slug: 'mahmoud-khalil-al-husary',
      name: 'Mahmoud Khalil Al-Husary',
      nameAr: 'محمود خليل الحصري',
      bio: 'Renowned Qari',
      bioAr: 'قارئ مصري بارز',
      avatarUrl: null,
      roles: [CreatorRole.RECITER],
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
      series: [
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
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
        },
      ],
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

    mockPrismaService.creator.findUnique.mockResolvedValue(mockCreator);

    const result = await service.findBySlugPublic('mahmoud-khalil-al-husary');

    expect(result.name).toBe('Mahmoud Khalil Al-Husary');
    expect(result.items).toHaveLength(1);
    expect(result.series).toHaveLength(1);
    expect(result.items[0].audioSource?.durationSeconds).toBe(57);
    expect(result.items[0].audioSource?.streamUrl).toBe('/api/stream/item-1');
  });

  it('should throw NotFoundException if creator does not exist', async () => {
    mockPrismaService.creator.findUnique.mockResolvedValue(null);

    await expect(service.findBySlugPublic('non-existent')).rejects.toThrow(
      NotFoundException,
    );
  });
});
