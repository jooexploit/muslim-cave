import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { STORAGE_SERVICE } from '../storage/storage.interface';
import { ProcessingJobService } from './processing-job.service';
import { VocalSeparationService } from './vocal-separation.service';
import { AudioValidationService } from './audio-validation.service';
import { SilenceTrimmingService } from './silence-trimming.service';
import { VideoProcessingService } from './video-processing.service';
import { SocialMediaAudioService } from './social-media-audio.service';
import { MusicFreeWorkerService } from './music-free-worker.service';
import { TelegramBotService } from './telegram/telegram-bot.service';
import { ServerLoadProtectionService } from '../common/queue/server-load-protection.service';
import {
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
  AudioSourceType,
  MusicFreeJobStatus,
  MusicFreeSourceType,
  MusicFreePermissionScope,
} from '@prisma/client';

// Integration suite: needs a live database (and worker tooling). Opt in with RUN_INTEGRATION_TESTS=1.
const describeIntegration =
  process.env.RUN_INTEGRATION_TESTS === '1' ? describe : describe.skip;

describeIntegration('MusicFreeWorkerService End-to-End Processing', () => {
  let module: TestingModule;
  let worker: MusicFreeWorkerService;
  let prisma: PrismaService;
  let storage: LocalStorageService;

  let testCategoryId: string;
  let testCreatorId: string;
  let testSourceId: string;
  let testItemId: string;
  let testJobId: string;
  let testCacheKey: string;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env',
        }),
      ],
      providers: [
        PrismaService,
        ProcessingJobService,
        VocalSeparationService,
        SilenceTrimmingService,
        VideoProcessingService,
        AudioValidationService,
        SocialMediaAudioService,
        ServerLoadProtectionService,
        MusicFreeWorkerService,
        {
          provide: TelegramBotService,
          useValue: {
            sendJobCompletionNotification: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: STORAGE_SERVICE,
          useClass: LocalStorageService,
        },
      ],
    }).compile();

    worker = module.get<MusicFreeWorkerService>(MusicFreeWorkerService);
    prisma = module.get<PrismaService>(PrismaService);
    storage = module.get<LocalStorageService>(STORAGE_SERVICE);

    // Setup catalog records with real audio file in storage
    const category = await prisma.category.create({
      data: {
        slug: 'test-category-' + Date.now(),
        name: 'Test Category',
      },
    });
    testCategoryId = category.id;

    const creator = await prisma.creator.create({
      data: {
        slug: 'test-reciter-' + Date.now(),
        name: 'Test Reciter',
      },
    });
    testCreatorId = creator.id;

    const source = await prisma.audioSource.create({
      data: {
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        storageProvider: 'LOCAL',
        storageKey: 'test_worker_sample.wav',
        format: 'audio/wav',
        durationSeconds: 5,
        providerName: 'Test Provider',
        rightsStatus: RightsStatus.VERIFIED_PERMITTED,
        isStreamingPermitted: true,
        technicalStatus: TechnicalSourceStatus.HEALTHY,
      },
    });
    testSourceId = source.id;

    const item = await prisma.audioItem.create({
      data: {
        slug: 'test-worker-item-' + Date.now(),
        title: 'Worker Test Recitation',
        status: ContentStatus.PUBLISHED,
        categoryId: testCategoryId,
        creatorId: testCreatorId,
        audioSourceId: testSourceId,
      },
    });
    testItemId = item.id;
  }, 30000);

  afterAll(async () => {
    // Clean up DB records
    if (testJobId) {
      await prisma.musicFreeJob.deleteMany({ where: { id: testJobId } });
    }
    if (testCacheKey) {
      await prisma.musicFreeAsset.deleteMany({ where: { cacheKey: testCacheKey } });
    }
    if (testItemId) {
      await prisma.audioItem.deleteMany({ where: { id: testItemId } });
    }
    if (testSourceId) {
      await prisma.audioSource.deleteMany({ where: { id: testSourceId } });
    }
    if (testCreatorId) {
      await prisma.creator.deleteMany({ where: { id: testCreatorId } });
    }
    if (testCategoryId) {
      await prisma.category.deleteMany({ where: { id: testCategoryId } });
    }

    await prisma.$disconnect();
  });

  it(
    '1. should process a real audio item through the worker to COMPLETED status with vocals-only asset',
    async () => {
    testCacheKey = 'worker_test_cache_' + Date.now();
    const testFp = 'test_fp_' + Date.now();

    const job = await prisma.musicFreeJob.create({
      data: {
        sourceType: MusicFreeSourceType.CATALOG_ITEM,
        catalogItemId: testItemId,
        sourceFingerprint: testFp,
        cacheKey: testCacheKey,
        permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
        modelPreset: 'Kim_Vocal_2.onnx',
        modelVersion: '0.48.0',
        outputFormat: 'audio/mpeg',
        outputBitrate: '256k',
        status: MusicFreeJobStatus.PROCESSING, // simulated claimed state
        progressStage: 'Worker started',
      },
    });
    testJobId = job.id;

    // Execute real separation worker
    await worker.processJob(job);

    // Verify job in database
    const completedJob = await prisma.musicFreeJob.findUnique({
      where: { id: testJobId },
      include: { resultAsset: true },
    });

    expect(completedJob).not.toBeNull();
    expect(completedJob?.status).toBe(MusicFreeJobStatus.COMPLETED);
    expect(completedJob?.progressPercent).toBe(100);
    expect(completedJob?.resultAssetId).not.toBeNull();
    expect(completedJob?.resultAsset?.storageKey).toBe(`vocals/${testCacheKey}.mp3`);
    expect(completedJob?.resultAsset?.durationSeconds).toBeGreaterThan(4.0);
    expect(completedJob?.resultAsset?.durationSeconds).toBeLessThan(6.0);
    expect(Number(completedJob?.resultAsset?.fileSizeBytes)).toBeGreaterThan(5000);

    // Verify output file exists in persistent storage
    const storageFileExists = await storage.exists(completedJob!.resultAsset!.storageKey);
    expect(storageFileExists).toBe(true);

    const stats = await storage.getStats(completedJob!.resultAsset!.storageKey);
    expect(stats.exists).toBe(true);
    expect(stats.mimeType).toBe('audio/mpeg');
    expect(stats.size).toBeGreaterThan(5000);
  }, 300000);

  it('2. should handle missing or corrupted input gracefully and mark job retry/fail', async () => {
    const brokenJob = await prisma.musicFreeJob.create({
      data: {
        sourceType: MusicFreeSourceType.DIRECT_UPLOAD,
        inputStorageKey: 'non_existent_file_xyz.mp3',
        sourceFingerprint: 'broken_fp_' + Date.now(),
        cacheKey: 'broken_cache_' + Date.now(),
        permissionScope: MusicFreePermissionScope.SESSION_PRIVATE,
        modelPreset: 'Kim_Vocal_2.onnx',
        modelVersion: '0.48.0',
        status: MusicFreeJobStatus.PROCESSING,
      },
    });

    await worker.processJob(brokenJob);

    const updated = await prisma.musicFreeJob.findUnique({
      where: { id: brokenJob.id },
    });

    expect(updated?.retryCount).toBe(1);
    expect(updated?.errorMessage).toBeDefined();

    await prisma.musicFreeJob.delete({ where: { id: brokenJob.id } });
  });
});
