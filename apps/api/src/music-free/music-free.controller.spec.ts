import { Test, TestingModule } from '@nestjs/testing';
import { MusicFreeController } from './music-free.controller';
import { MusicFreeService } from './music-free.service';
import { TelegramBotService } from './telegram/telegram-bot.service';
import { TelegramAuthService } from '../user-auth/telegram-auth.service';
import { BadRequestException } from '@nestjs/common';
import { Request, Response } from 'express';

describe('MusicFreeController', () => {
  let controller: MusicFreeController;
  let service: jest.Mocked<Partial<MusicFreeService>>;

  const mockSession = {
    sessionToken: 'test-session-token-1234567890123456',
    sessionTokenHash: 'test-session-hash-abc',
  };

  const mockJob: any = {
    id: 'job-123',
    sourceType: 'CATALOG_ITEM',
    catalogItemId: 'item-1',
    sourceFingerprint: 'fp-123',
    cacheKey: 'ck-123',
    permissionScope: 'SHARED_PUBLIC',
    modelPreset: 'Kim_Vocal_2.onnx',
    modelVersion: '1.0.0',
    status: 'COMPLETED',
    progressStage: 'Completed',
    progressPercent: 100,
    queuedAt: '2026-11-19T20:00:00.000Z',
    resultAssetId: 'asset-123',
  };

  const mockAsset: any = {
    id: 'asset-123',
    cacheKey: 'ck-123',
    sourceFingerprint: 'fp-123',
    permissionScope: 'SHARED_PUBLIC',
    sourceType: 'CATALOG_ITEM',
    sourceCatalogItemId: 'item-1',
    sourceTitle: 'Nasheed Without Music',
    streamUrl: '/api/music-free/stream/asset-123',
    downloadUrl: '/api/music-free/download/asset-123',
    format: 'audio/mpeg',
    durationSeconds: 120,
    fileSizeBytes: '1048576',
    modelPreset: 'Kim_Vocal_2.onnx',
    modelVersion: '1.0.0',
    isDownloadPermitted: true,
    createdAt: '2026-11-19T20:00:00.000Z',
  };

  const mockPlayableItem: any = {
    id: 'asset-123',
    slug: 'music-free-asset-123',
    title: 'Nasheed Without Music (Vocals Only)',
    audioSource: {
      streamUrl: '/api/music-free/stream/asset-123',
      downloadUrl: '/api/music-free/download/asset-123',
    },
  };

  beforeEach(async () => {
    service = {
      resolveSession: jest.fn().mockReturnValue(mockSession),
      requireInviteAccess: jest.fn().mockResolvedValue(undefined),
      searchEligibleCatalog: jest.fn().mockResolvedValue([
        {
          id: 'item-1',
          type: 'CATALOG_ITEM',
          title: 'Nasheed',
          isEligible: true,
          hasCachedResult: false,
        },
      ]),
      searchWebAudio: jest.fn().mockResolvedValue([
        {
          id: 'web-1',
          title: 'Amr Diab - Tamally Maak',
          channel: 'Mazzika',
          durationSeconds: 260,
          durationFormatted: '4:20',
          thumbnailUrl: 'https://example.com/thumb.jpg',
          webpageUrl: 'https://www.youtube.com/watch?v=EgmXTmj62ic',
        },
      ]),
      inspectUrl: jest.fn().mockResolvedValue({
        title: 'Tamally Maak',
        artist: 'Amr Diab',
        artworkUrl: 'https://example.com/thumb.jpg',
        durationSeconds: 260,
        durationFormatted: '4:20',
        platform: 'YouTube',
        isDirectAudio: false,
      }),
      createUploadJob: jest.fn().mockResolvedValue({
        job: mockJob,
        asset: null,
        isCachedHit: false,
      }),
      createCatalogJob: jest.fn().mockResolvedValue({
        job: mockJob,
        asset: mockAsset,
        isCachedHit: true,
      }),
      createExternalUrlJob: jest.fn().mockResolvedValue({
        job: { ...mockJob, sourceType: 'EXTERNAL_URL' },
        asset: null,
        isCachedHit: false,
      }),
      getJobStatus: jest.fn().mockResolvedValue({
        job: mockJob,
        asset: mockAsset,
      }),
      cancelJob: jest.fn().mockResolvedValue({
        ...mockJob,
        status: 'CANCELLED',
      }),
      getAsset: jest.fn().mockResolvedValue(mockAsset),
      toPublicAudioItem: jest.fn().mockReturnValue(mockPlayableItem),
      serializeJob: jest.fn().mockImplementation((j, hit) => ({ ...j, isCachedHit: hit ?? false })),
      serializeAsset: jest.fn().mockImplementation((a) => a),
      streamAsset: jest.fn().mockResolvedValue(undefined),
      downloadAsset: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MusicFreeController],
      providers: [
        {
          provide: MusicFreeService,
          useValue: service,
        },
        {
          provide: TelegramBotService,
          useValue: {
            createLinkingToken: jest.fn().mockResolvedValue({
              token: 'tok-123',
              deepLink: 'https://t.me/Muslim_cave_bot?start=mc_tok-123',
              botUsername: 'Muslim_cave_bot',
              expiresAt: new Date().toISOString(),
            }),
            checkLinkStatus: jest.fn().mockResolvedValue({ status: 'PENDING' }),
            getSubscriptionStatus: jest.fn().mockResolvedValue({ isConnected: false }),
            disconnectSession: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: TelegramAuthService,
          useValue: {
            validateSession: jest.fn().mockResolvedValue({
              user: { id: 'usr-123', telegramId: '12345678', role: 'USER' },
              quota: { dailyDurationSecondsLimit: 1800, dailyDurationSecondsUsed: 0 },
            }),
          },
        },
      ],
    }).compile();

    controller = module.get<MusicFreeController>(MusicFreeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('search', () => {
    it('should search eligible catalog', async () => {
      const res = await controller.search('nasheed');
      expect(service.searchEligibleCatalog).toHaveBeenCalledWith('nasheed');
      expect(res.success).toBe(true);
      expect(res.data).toBeDefined();
      expect(res.data![0].id).toBe('item-1');
    });
  });

  describe('webSearch', () => {
    it('should search online audio sources', async () => {
      const res = await controller.webSearch('amr diab');
      expect(service.searchWebAudio).toHaveBeenCalledWith('amr diab');
      expect(res.success).toBe(true);
      expect(res.data).toBeDefined();
      expect(res.data![0].id).toBe('web-1');
      expect(res.data![0].title).toBe('Amr Diab - Tamally Maak');
    });
  });

  describe('inspectUrl', () => {
    it('should inspect remote URL and return track metadata', async () => {
      const res = await controller.inspectUrl('https://www.youtube.com/watch?v=123');
      expect(service.inspectUrl).toHaveBeenCalledWith('https://www.youtube.com/watch?v=123');
      expect(res.success).toBe(true);
      expect(res.data).toBeDefined();
      expect(res.data.title).toBe('Tamally Maak');
      expect(res.data.artist).toBe('Amr Diab');
    });
  });

  describe('upload', () => {
    it('should throw BadRequestException if no file is provided', async () => {
      const req = { user: { id: 'usr-123' } } as any;
      const res = {} as Response;
      await expect(controller.upload(undefined as any, undefined, undefined, req, res)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should process valid upload with session resolution', async () => {
      const req = { user: { id: 'usr-123' } } as any;
      const res = {} as Response;
      const mockFile = {
        buffer: Buffer.from('mock'),
        originalname: 'song.mp3',
        mimetype: 'audio/mpeg',
        size: 1000,
      } as Express.Multer.File;

      const result = await controller.upload(mockFile, 'Kim_Vocal_2.onnx', undefined, req, res);
      expect(service.resolveSession).toHaveBeenCalledWith(req, res);
      expect(service.createUploadJob).toHaveBeenCalledWith(
        mockFile,
        mockSession.sessionTokenHash,
        'Kim_Vocal_2.onnx',
        undefined,
        'usr-123',
      );
      expect(result.success).toBe(true);
      expect(result.data!.id).toBe(mockJob.id);
    });
  });

  describe('createJob', () => {
    it('should throw BadRequestException if catalogItemId is missing', async () => {
      const req = { user: { id: 'usr-123' } } as any;
      const res = {} as Response;
      await expect(controller.createJob({} as any, req, res)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should create or reuse catalog job', async () => {
      const req = { user: { id: 'usr-123' } } as any;
      const res = {} as Response;

      const result = await controller.createJob(
        { sourceType: 'CATALOG_ITEM', catalogItemId: 'item-1' },
        req,
        res,
      );

      expect(service.createCatalogJob).toHaveBeenCalledWith(
        'item-1',
        mockSession.sessionTokenHash,
        expect.any(String),
        'usr-123',
      );
      expect(result.success).toBe(true);
      expect(result.data!.isCachedHit).toBe(true);
    });

    it('should create external URL job', async () => {
      const req = { user: { id: 'usr-123' } } as any;
      const res = {} as Response;

      const result = await controller.createJob(
        { sourceType: 'EXTERNAL_URL', externalUrl: 'https://archive.org/sample.mp3' },
        req,
        res,
      );

      expect(service.createExternalUrlJob).toHaveBeenCalledWith(
        'https://archive.org/sample.mp3',
        mockSession.sessionTokenHash,
        expect.any(String),
        undefined,
        'AUDIO',
        'usr-123',
      );
      expect(result.success).toBe(true);
      expect(result.data!.sourceType).toBe('EXTERNAL_URL');
    });
  });

  describe('getJob', () => {
    it('should return job status and asset details', async () => {
      const req = {} as Request;
      const res = {} as Response;

      const result = await controller.getJob('job-123', req, res);
      expect(service.getJobStatus).toHaveBeenCalledWith('job-123', mockSession.sessionTokenHash, undefined);
      expect(result.success).toBe(true);
      expect(result.data!.id).toBe('job-123');
    });
  });

  describe('cancelJob', () => {
    it('should cancel active job', async () => {
      const req = {} as Request;
      const res = {} as Response;

      const result = await controller.cancelJob('job-123', req, res);
      expect(service.cancelJob).toHaveBeenCalledWith('job-123', mockSession.sessionTokenHash, undefined);
      expect(result.success).toBe(true);
      expect(result.data!.status).toBe('CANCELLED');
    });
  });

  describe('getAsset', () => {
    it('should return asset and player-compatible item', async () => {
      const req = {} as Request;
      const res = {} as Response;

      const result = await controller.getAsset('asset-123', req, res);
      expect(service.getAsset).toHaveBeenCalledWith('asset-123', mockSession.sessionTokenHash, undefined, undefined);
      expect(result.success).toBe(true);
      expect(result.data!.playableItem.id).toBe('asset-123');
    });
  });

  describe('stream', () => {
    it('should delegate to service.streamAsset', async () => {
      const req = {} as Request;
      const res = {} as Response;

      await controller.stream('asset-123', 'bytes=0-1000', req, res);
      expect(service.streamAsset).toHaveBeenCalledWith(
        'asset-123',
        'bytes=0-1000',
        mockSession.sessionTokenHash,
        res,
        undefined,
        undefined,
      );
    });
  });

  describe('download', () => {
    it('should delegate to service.downloadAsset', async () => {
      const req = {} as Request;
      const res = {} as Response;

      await controller.download('asset-123', req, res);
      expect(service.downloadAsset).toHaveBeenCalledWith(
        'asset-123',
        mockSession.sessionTokenHash,
        res,
        undefined,
        undefined,
      );
    });
  });
});
