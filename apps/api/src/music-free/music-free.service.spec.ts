import { Test, TestingModule } from '@nestjs/testing';
import { MusicFreeService } from './music-free.service';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE } from '../storage/storage.interface';
import { AudioValidationService } from './audio-validation.service';
import { ProcessingJobService } from './processing-job.service';
import { SocialMediaAudioService } from './social-media-audio.service';
import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { ContentStatus, RightsStatus } from '@prisma/client';

describe('MusicFreeService', () => {
  let service: MusicFreeService;
  let prisma: any;
  let storage: any;
  let validator: any;
  let jobService: any;

  beforeEach(async () => {
    prisma = {
      audioItem: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      musicFreeJob: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      musicFreeAsset: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
    };

    storage = {
      getStats: jest.fn(),
      readBytes: jest.fn(),
      getStream: jest.fn(),
      save: jest.fn(),
      exists: jest.fn(),
    };

    validator = {
      validateMagicBytes: jest.fn().mockReturnValue(true),
      inspectAudioFile: jest.fn(),
    };

    jobService = {
      createJob: jest.fn(),
      claimNextJob: jest.fn(),
    };

    const socialMediaAudio = {
      isSocialMediaUrl: jest.fn().mockReturnValue(true),
      detectPlatform: jest.fn().mockReturnValue('Spotify'),
      resolveSpotifyMetadata: jest.fn(),
      extractAudio: jest.fn(),
      inspectUrlMetadata: jest.fn().mockResolvedValue({
        title: 'Song',
        artist: 'Artist',
        platform: 'Spotify',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MusicFreeService,
        { provide: PrismaService, useValue: prisma },
        { provide: STORAGE_SERVICE, useValue: storage },
        { provide: AudioValidationService, useValue: validator },
        { provide: ProcessingJobService, useValue: jobService },
        { provide: SocialMediaAudioService, useValue: socialMediaAudio },
      ],
    }).compile();

    service = module.get<MusicFreeService>(MusicFreeService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('only accepts an active, unexpired redemption for the current user', async () => {
    prisma.musicFreeInviteCode = { findFirst: jest.fn().mockResolvedValue(null) };
    await expect(service.requireInviteAccess('listener')).rejects.toThrow(ForbiddenException);
    expect(prisma.musicFreeInviteCode.findFirst).toHaveBeenCalledWith({
      where: {
        redeemedByUserId: 'listener', isActive: true, redeemedAt: { not: null },
        OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }],
      },
      select: { id: true },
    });
  });

  it('rejects a code that was taken or disabled during redemption', async () => {
    prisma.musicFreeInviteCode = {
      findUnique: jest.fn().mockResolvedValue({ id: 'code', isActive: true }),
      findFirst: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    };
    await expect(service.redeemInviteCode('ABCDEF', 'listener')).rejects.toThrow(BadRequestException);
  });

  describe('resolveSession', () => {
    it('should generate new session when none provided in cookie or header', () => {
      const mockReq: any = { cookies: {}, headers: {} };
      const mockRes: any = { cookie: jest.fn(), setHeader: jest.fn(), headersSent: false };

      const result = service.resolveSession(mockReq, mockRes);
      expect(result.sessionToken).toBeDefined();
      expect(result.sessionTokenHash).toBeDefined();
      expect(mockRes.cookie).toHaveBeenCalled();
      expect(mockRes.setHeader).toHaveBeenCalledWith('x-session-id', result.sessionToken);
    });

    it('should reuse existing session from cookie', () => {
      const mockReq: any = {
        cookies: { mc_session: '1234567890abcdef1234567890abcdef' },
        headers: {},
      };
      const result = service.resolveSession(mockReq);
      expect(result.sessionToken).toBe('1234567890abcdef1234567890abcdef');
    });
  });

  describe('searchEligibleCatalog', () => {
    it('should filter items and mark cache availability', async () => {
      prisma.audioItem.findMany.mockResolvedValue([
        {
          id: 'item-1',
          title: 'Nasheed Peace',
          titleAr: 'نشيد سلام',
          audioSource: { durationSeconds: 150, format: 'audio/mpeg' },
          creator: { name: 'Vocalist' },
          coverImageUrl: '/images/cover.jpg',
        },
      ]);
      prisma.musicFreeAsset.findMany.mockResolvedValue([]);

      const res = await service.searchEligibleCatalog('peace');
      expect(res).toHaveLength(1);
      expect(res[0].id).toBe('item-1');
      expect(res[0].isEligible).toBe(true);
      expect(res[0].hasCachedResult).toBe(false);
    });
  });

  describe('createCatalogJob', () => {
    it('should throw NotFoundException if item does not exist', async () => {
      prisma.audioItem.findUnique.mockResolvedValue(null);
      await expect(
        service.createCatalogJob('non-existent', 'session-hash'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if streaming rights not permitted', async () => {
      prisma.audioItem.findUnique.mockResolvedValue({
        id: 'item-1',
        status: ContentStatus.PUBLISHED,
        audioSource: { isStreamingPermitted: false },
      });

      await expect(
        service.createCatalogJob('item-1', 'session-hash'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return cached hit if asset already exists', async () => {
      prisma.audioItem.findUnique.mockResolvedValue({
        id: 'item-1',
        title: 'Song',
        status: ContentStatus.PUBLISHED,
        audioSource: {
          isStreamingPermitted: true,
          rightsStatus: RightsStatus.VERIFIED_PERMITTED,
          storageKey: 'song.mp3',
        },
      });

      storage.getStats.mockResolvedValue({ exists: true, size: 50000 });
      storage.readBytes.mockResolvedValue(Buffer.from('sample-audio-bytes'));

      const cachedAsset: any = {
        id: 'asset-1',
        cacheKey: 'test-cache-key',
        permissionScope: 'SHARED_PUBLIC',
        sourceTitle: 'Song',
        fileSizeBytes: BigInt(50000),
        durationSeconds: 120,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      prisma.musicFreeAsset.findUnique.mockResolvedValue(cachedAsset);
      prisma.musicFreeAsset.update.mockResolvedValue(cachedAsset);
      prisma.musicFreeJob.findFirst.mockResolvedValue({
        id: 'job-1',
        resultAssetId: 'asset-1',
        status: 'COMPLETED',
      });

      const result = await service.createCatalogJob('item-1', 'session-hash');
      expect(result.isCachedHit).toBe(true);
      expect(result.asset?.id).toBe('asset-1');
    });
  });

  describe('createExternalUrlJob', () => {
    it('should create queued job for Spotify URLs', async () => {
      prisma.musicFreeAsset.findFirst.mockResolvedValue(null);
      prisma.musicFreeJob.findFirst.mockResolvedValue(null);
      prisma.musicFreeJob.create.mockImplementation((args: any) =>
        Promise.resolve({
          id: 'job-spotify',
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );

      const res = await service.createExternalUrlJob(
        'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
        'session-123',
      );

      expect(res.job.status).toBe('QUEUED');
      expect(res.job.originalFilename).toBe('spotify_track.mp3');
      expect(res.isCachedHit).toBe(false);
    });

    it('should create queued job for YouTube and Facebook URLs', async () => {
      prisma.musicFreeAsset.findFirst.mockResolvedValue(null);
      prisma.musicFreeJob.findFirst.mockResolvedValue(null);
      prisma.musicFreeJob.create.mockImplementation((args: any) =>
        Promise.resolve({
          id: 'job-social',
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );

      const yt = await service.createExternalUrlJob(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'session-123',
      );
      expect(yt.job.originalFilename).toBe('youtube_track.mp3');

      const fb = await service.createExternalUrlJob(
        'https://www.facebook.com/watch/?v=123456789',
        'session-123',
      );
      expect(fb.job.originalFilename).toBe('facebook_video.mp3');
    });

    it('should throw BadRequestException for invalid URL', async () => {
      await expect(
        service.createExternalUrlJob('ftp://invalid.com/audio.mp3', 'session-123'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getJobStatus privacy', () => {
    it('should throw ForbiddenException when accessing another session private job', async () => {
      prisma.musicFreeJob.findUnique.mockResolvedValue({
        id: 'job-pvt',
        permissionScope: 'SESSION_PRIVATE',
        sessionTokenHash: 'owner-session-hash',
      });

      await expect(
        service.getJobStatus('job-pvt', 'attacker-session-hash'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
