import { Test, TestingModule } from '@nestjs/testing';
import { AudioItemService } from './audio-item.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ContentStatus,
  AudioSourceType,
  RightsStatus,
  TechnicalSourceStatus,
  CreatorRole,
} from '@prisma/client';
import { NotFoundException } from '@nestjs/common';

describe('AudioItemService', () => {
  let service: AudioItemService;
  let prisma: {
    audioItem: {
      count: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
  };

  const mockCreator = {
    id: 'creator-1',
    slug: 'al-husary',
    name: 'Mahmoud Khalil Al-Husary',
    nameAr: 'محمود خليل الحصري',
    bio: 'Prominent Qari',
    bioAr: 'قارئ مصري بارز',
    avatarUrl: 'https://example.com/avatar.jpg',
    roles: [CreatorRole.RECITER],
    createdAt: new Date('2026-11-14T12:00:00Z'),
    updatedAt: new Date('2026-11-14T12:00:00Z'),
  };

  const mockVerifiedSource = {
    id: 'source-1',
    sourceType: AudioSourceType.EXTERNAL_URL,
    storageProvider: null,
    storageKey: 'secret/internal/key.mp3', // Must be redacted
    externalUrl: 'https://archive.example.org/audio.mp3',
    downloadUrl: 'https://archive.example.org/download.mp3',
    format: 'audio/mpeg',
    durationSeconds: 120,
    bitrateKbps: 128,
    fileSizeBytes: BigInt(5242880), // 5 MB
    acceptsRanges: true,
    providerName: 'Official Public Archive',
    attributionText: 'Public domain attribution',
    licenseType: 'PUBLIC_DOMAIN',
    licenseProofUrl: 'https://internal.license.evidence/doc', // Must be redacted
    isStreamingPermitted: true,
    isDownloadPermitted: true,
    rightsStatus: RightsStatus.VERIFIED_PERMITTED,
    rightsVerifiedAt: new Date('2026-11-14T12:00:00Z'),
    rightsVerifiedBy: 'admin-auditor-1', // Must be redacted
    takedownReason: null, // Must be redacted
    technicalStatus: TechnicalSourceStatus.HEALTHY,
    lastTechnicalCheckAt: new Date('2026-11-14T12:00:00Z'),
    technicalNotes: 'Internal probe logs', // Must be redacted
    createdAt: new Date('2026-11-14T12:00:00Z'),
    updatedAt: new Date('2026-11-14T12:00:00Z'),
  };

  const mockStreamingOnlySource = {
    ...mockVerifiedSource,
    id: 'source-2',
    isDownloadPermitted: false,
  };

  const mockPublishedItem = {
    id: 'item-1',
    slug: 'al-fatihah',
    title: 'Surah Al-Fatihah',
    titleAr: 'سورة الفاتحة',
    description: 'The Opening',
    descriptionAr: 'فاتحة الكتاب',
    coverImageUrl: null,
    status: ContentStatus.PUBLISHED,
    categoryId: 'cat-quran',
    creatorId: 'creator-1',
    audioSourceId: 'source-1',
    seriesId: null,
    episodeNumber: 1,
    seasonNumber: 1,
    surahNumber: 1,
    rewayah: "Hafs 'an 'Asim",
    recitationStyle: 'Murattal',
    publishedAt: new Date('2026-11-14T12:00:00Z'),
    createdAt: new Date('2026-11-14T12:00:00Z'),
    updatedAt: new Date('2026-11-14T12:00:00Z'),
    creator: mockCreator,
    series: null,
    audioSource: mockVerifiedSource,
  };

  beforeEach(async () => {
    prisma = {
      audioItem: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([mockPublishedItem]),
        findFirst: jest.fn().mockResolvedValue(mockPublishedItem),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AudioItemService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<AudioItemService>(AudioItemService);
  });

  describe('findAllPublic', () => {
    it('should strictly enforce published status, verified rights, healthy technical status, and streaming permission', async () => {
      const result = await service.findAllPublic({});

      expect(prisma.audioItem.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: ContentStatus.PUBLISHED,
            audioSourceId: { not: null },
            audioSource: {
              rightsStatus: RightsStatus.VERIFIED_PERMITTED,
              technicalStatus: TechnicalSourceStatus.HEALTHY,
              isStreamingPermitted: true,
            },
          }),
        }),
      );

      expect(result.items).toHaveLength(1);
      const item = result.items[0];
      expect(item.id).toBe('item-1');
      expect(item.status).toBe('PUBLISHED');
      expect(item.audioSource?.streamUrl).toBe('/api/stream/item-1');
      expect(item.audioSource?.downloadUrl).toBe('https://archive.example.org/download.mp3');
      // Verify BigInt was converted to string
      expect(item.audioSource?.fileSizeBytes).toBe('5242880');
      // Verify sensitive/internal fields are redacted
      const sourceRecord = item.audioSource as unknown as Record<string, unknown>;
      expect(sourceRecord.storageKey).toBeUndefined();
      expect(sourceRecord.licenseProofUrl).toBeUndefined();
      expect(sourceRecord.rightsVerifiedBy).toBeUndefined();
      expect(sourceRecord.technicalNotes).toBeUndefined();
    });

    it('should redact downloadUrl when isDownloadPermitted is false', async () => {
      prisma.audioItem.findMany.mockResolvedValueOnce([
        {
          ...mockPublishedItem,
          audioSource: mockStreamingOnlySource,
        },
      ]);

      const result = await service.findAllPublic({});
      expect(result.items[0].audioSource?.downloadUrl).toBeNull();
    });

    it('should handle pagination correctly with page and limit', async () => {
      await service.findAllPublic({ page: 2, limit: 10 });

      expect(prisma.audioItem.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        }),
      );
    });

    it('should apply case-insensitive search filter matching title, titleAr, and creator name', async () => {
      await service.findAllPublic({ search: 'Fatihah' });

      expect(prisma.audioItem.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: ContentStatus.PUBLISHED,
            OR: [
              { title: { contains: 'Fatihah', mode: 'insensitive' } },
              { titleAr: { contains: 'Fatihah', mode: 'insensitive' } },
              { creator: { name: { contains: 'Fatihah', mode: 'insensitive' } } },
              { creator: { nameAr: { contains: 'Fatihah', mode: 'insensitive' } } },
            ],
          }),
        }),
      );
    });

    it('should combine category filtering and search with AND without key collision', async () => {
      await service.findAllPublic({ categoryId: 'quran-recitations', q: 'Husary' });

      expect(prisma.audioItem.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: ContentStatus.PUBLISHED,
            AND: [
              {
                OR: [
                  { categoryId: 'quran-recitations' },
                  { category: { slug: 'quran-recitations' } },
                ],
              },
              {
                OR: [
                  { title: { contains: 'Husary', mode: 'insensitive' } },
                  { titleAr: { contains: 'Husary', mode: 'insensitive' } },
                  { creator: { name: { contains: 'Husary', mode: 'insensitive' } } },
                  { creator: { nameAr: { contains: 'Husary', mode: 'insensitive' } } },
                ],
              },
            ],
          }),
        }),
      );
    });
  });

  describe('findBySlugPublic', () => {
    it('should return a published and verified audio item by slug', async () => {
      const result = await service.findBySlugPublic('al-fatihah');
      expect(result.slug).toBe('al-fatihah');
      expect(result.audioSource?.fileSizeBytes).toBe('5242880');
    });

    it('should throw NotFoundException if item is not published, draft, or not found', async () => {
      prisma.audioItem.findFirst.mockResolvedValueOnce(null);

      await expect(service.findBySlugPublic('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
