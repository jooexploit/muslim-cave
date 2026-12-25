import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  ContentStatus,
  RadioStationType,
  RadioStreamProtocol,
  StreamingPermissionStatus,
  TechnicalSourceStatus,
} from '@prisma/client';
import { RadioStationsService } from './radio-stations.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from '../admin/audit/admin-audit.service';
import { RadioStationValidatorService } from './radio-station-validator.service';

describe('RadioStationsService', () => {
  let service: RadioStationsService;
  let prisma: PrismaService;

  const mockStation = {
    id: 'station-1',
    slug: 'holy-quran-radio-cairo',
    name: 'Holy Quran Radio Cairo',
    nameAr: 'إذاعة القرآن الكريم من القاهرة',
    description: 'Official Quran Radio',
    descriptionAr: 'إذاعة القرآن الكريم الرسمية',
    countryCode: 'EG',
    countryName: 'Egypt',
    countryNameAr: 'مصر',
    city: 'Cairo',
    cityAr: 'القاهرة',
    broadcasterName: 'National Media Authority',
    stationType: RadioStationType.QURAN,
    streamUrl: 'https://service.webvideocore.net/.../a.m3u8',
    fallbackStreamUrls: [],
    streamProtocol: RadioStreamProtocol.HLS,
    mimeType: 'application/vnd.apple.mpegurl',
    officialPageUrl: 'https://misrquran.gov.eg/',
    sourceProvider: 'OFFICIAL_BROADCASTER',
    sourceReferenceUrl: 'https://mcit.gov.eg/...',
    streamingPermissionStatus: StreamingPermissionStatus.APPROVED,
    streamingPermissionEvidence: 'Official MCIT release & verified public player',
    downloadPermitted: false,
    publicAttribution: 'Provided via National Media Authority',
    publicAttributionAr: 'عبر الهيئة الوطنية للإعلام',
    rightsReviewedAt: new Date('2026-11-19T12:00:00Z'),
    rightsReviewedBy: 'Super Admin',
    categoryId: 'cat-radio-1',
    coverImageUrl: '/img/radio.webp',
    displayOrder: 1,
    isFeatured: true,
    status: ContentStatus.PUBLISHED,
    isActive: true,
    isVisible: true,
    technicalStatus: TechnicalSourceStatus.HEALTHY,
    lastCheckedAt: new Date('2026-11-19T12:00:00Z'),
    lastErrorCode: null,
    createdAt: new Date('2026-11-19T12:00:00Z'),
    updatedAt: new Date('2026-11-19T12:00:00Z'),
    category: {
      id: 'cat-radio-1',
      slug: 'islamic-radio',
      name: 'Islamic Radio',
      nameAr: 'إذاعات إسلامية',
      description: 'Dedicated Islamic Radio',
      descriptionAr: 'إذاعات إسلامية مباشرة',
      icon: 'radio',
      coverImageUrl: null,
      displayOrder: 8,
      isVisible: true,
      isActive: true,
      isArchived: false,
      contentKind: 'RADIO_STATIONS',
      layoutType: 'RADIO_STATIONS',
      parentId: null,
      createdAt: new Date('2026-11-19T12:00:00Z'),
      updatedAt: new Date('2026-11-19T12:00:00Z'),
    },
  };

  const mockPrisma = {
    radioStation: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    category: {
      findUnique: jest.fn(),
    },
  };

  const mockAudit = {
    log: jest.fn().mockResolvedValue({}),
  };

  const mockValidator = {
    testRadioStream: jest.fn().mockResolvedValue({
      isReachable: true,
      streamProtocol: 'HLS',
      corsAllowed: true,
      isLiveStream: true,
      durationMs: 150,
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RadioStationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AdminAuditService, useValue: mockAudit },
        { provide: RadioStationValidatorService, useValue: mockValidator },
      ],
    }).compile();

    service = module.get<RadioStationsService>(RadioStationsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAllPublic', () => {
    it('strictly returns only active, visible, published, streaming-approved stations', async () => {
      mockPrisma.radioStation.findMany.mockResolvedValue([mockStation]);

      const result = await service.findAllPublic();

      expect(mockPrisma.radioStation.findMany).toHaveBeenCalledWith({
        where: {
          status: ContentStatus.PUBLISHED,
          isActive: true,
          isVisible: true,
          streamingPermissionStatus: StreamingPermissionStatus.APPROVED,
        },
        orderBy: [
          { isFeatured: 'desc' },
          { displayOrder: 'asc' },
          { createdAt: 'asc' },
        ],
      });

      expect(result).toHaveLength(1);
      expect(result[0].slug).toBe('holy-quran-radio-cairo');
      expect(result[0].isLive).toBe(true);
      // Ensure private internal fields are never leaked to public DTO
      expect((result[0] as any).streamingPermissionEvidence).toBeUndefined();
      expect((result[0] as any).fallbackStreamUrls).toBeUndefined();
      expect((result[0] as any).rightsReviewedBy).toBeUndefined();
    });

    it('filters by categorySlug when provided', async () => {
      mockPrisma.radioStation.findMany.mockResolvedValue([mockStation]);

      await service.findAllPublic({ categorySlug: 'islamic-radio' });

      expect(mockPrisma.radioStation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            category: { slug: 'islamic-radio' },
          }),
        }),
      );
    });
  });

  describe('publish', () => {
    it('refuses to publish a station if streaming permission is PENDING', async () => {
      const pendingStation = {
        ...mockStation,
        streamingPermissionStatus: StreamingPermissionStatus.PENDING,
      };
      mockPrisma.radioStation.findUnique.mockResolvedValue(pendingStation);

      await expect(service.publish('station-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('refuses to publish a station if streaming permission is DENIED', async () => {
      const deniedStation = {
        ...mockStation,
        streamingPermissionStatus: StreamingPermissionStatus.DENIED,
      };
      mockPrisma.radioStation.findUnique.mockResolvedValue(deniedStation);

      await expect(service.publish('station-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('successfully publishes station when streaming permission is APPROVED', async () => {
      mockPrisma.radioStation.findUnique.mockResolvedValue(mockStation);
      mockPrisma.radioStation.update.mockResolvedValue({
        ...mockStation,
        status: ContentStatus.PUBLISHED,
      });

      const published = await service.publish('station-1', 'admin-123');

      expect(mockPrisma.radioStation.update).toHaveBeenCalledWith({
        where: { id: 'station-1' },
        data: {
          status: ContentStatus.PUBLISHED,
          isVisible: true,
          isActive: true,
        },
        include: { category: true },
      });
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PUBLISH_RADIO_STATION',
          entityId: 'station-1',
        }),
      );
    });
  });

  describe('create', () => {
    it('enforces downloadPermitted to false strictly for radio stations', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 'cat-radio-1',
        slug: 'islamic-radio',
      });
      mockPrisma.radioStation.findUnique.mockResolvedValue(null);
      mockPrisma.radioStation.create.mockResolvedValue({
        ...mockStation,
        downloadPermitted: false,
      });

      await service.create({
        name: 'Cairo Quran Radio',
        broadcasterName: 'ERTU',
        streamUrl: 'https://example.com/live.m3u8',
        categoryId: 'cat-radio-1',
      });

      expect(mockPrisma.radioStation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            downloadPermitted: false,
          }),
        }),
      );
    });
  });
});
