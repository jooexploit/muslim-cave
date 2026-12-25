import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import {
  MusicFreeJobStatus,
  MusicFreeSourceType,
  MusicFreePermissionScope,
} from '@prisma/client';

// Integration suite: needs a live database (and worker tooling). Opt in with RUN_INTEGRATION_TESTS=1.
const describeIntegration =
  process.env.RUN_INTEGRATION_TESTS === '1' ? describe : describe.skip;

describeIntegration('MusicFree Database Behavior & Integrity', () => {
  let prisma: PrismaService;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const testFingerprint = 'test_sha256_' + Date.now();
  const testCacheKey = 'cache_key_' + Date.now();
  const testSessionHash = 'session_hash_' + Date.now();
  let createdJobId: string;
  let createdAssetId: string;

  it('1. should create a MusicFreeAsset with unique cacheKey and metadata', async () => {
    const asset = await prisma.musicFreeAsset.create({
      data: {
        cacheKey: testCacheKey,
        sourceFingerprint: testFingerprint,
        permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
        sourceType: MusicFreeSourceType.CATALOG_ITEM,
        sourceTitle: 'Test Recitation',
        sourceTitleAr: 'تلاوة تجريبية',
        creatorName: 'Al-Husary',
        storageKey: 'vocals/test-vocals.mp3',
        format: 'audio/mpeg',
        durationSeconds: 56.8,
        fileSizeBytes: BigInt(919680),
        sampleRate: 44100,
        channels: 2,
        modelPreset: 'Kim_Vocal_2.onnx',
        modelVersion: '0.48.0',
        isDownloadPermitted: true,
      },
    });

    expect(asset.id).toBeDefined();
    expect(asset.cacheKey).toBe(testCacheKey);
    expect(asset.permissionScope).toBe(MusicFreePermissionScope.SHARED_PUBLIC);
    expect(asset.durationSeconds).toBe(56.8);
    expect(Number(asset.fileSizeBytes)).toBe(919680);
    createdAssetId = asset.id;
  });

  it('2. should reject duplicate MusicFreeAsset cacheKey', async () => {
    await expect(
      prisma.musicFreeAsset.create({
        data: {
          cacheKey: testCacheKey, // DUPLICATE KEY
          sourceFingerprint: 'another_fp',
          permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
          sourceType: MusicFreeSourceType.CATALOG_ITEM,
          sourceTitle: 'Duplicate',
          storageKey: 'vocals/dup.mp3',
          durationSeconds: 10,
          fileSizeBytes: BigInt(100),
          modelPreset: 'Kim_Vocal_2.onnx',
          modelVersion: '0.48.0',
        },
      }),
    ).rejects.toThrow();
  });

  it('3. should create a MusicFreeJob with status lifecycle transitions', async () => {
    // 3.1 QUEUED
    const job = await prisma.musicFreeJob.create({
      data: {
        sourceType: MusicFreeSourceType.CATALOG_ITEM,
        sourceFingerprint: testFingerprint,
        cacheKey: testCacheKey,
        permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
        sessionTokenHash: testSessionHash,
        modelPreset: 'Kim_Vocal_2.onnx',
        modelVersion: '0.48.0',
        status: MusicFreeJobStatus.QUEUED,
        progressStage: 'Waiting in queue',
        progressPercent: 0,
      },
    });

    expect(job.id).toBeDefined();
    expect(job.status).toBe(MusicFreeJobStatus.QUEUED);
    expect(job.retryCount).toBe(0);
    createdJobId = job.id;

    // 3.2 VALIDATING
    const validatingJob = await prisma.musicFreeJob.update({
      where: { id: createdJobId },
      data: {
        status: MusicFreeJobStatus.VALIDATING,
        progressStage: 'Validating audio input signature',
        progressPercent: 15,
      },
    });
    expect(validatingJob.status).toBe(MusicFreeJobStatus.VALIDATING);
    expect(validatingJob.progressPercent).toBe(15);

    // 3.3 PROCESSING (lease claiming)
    const workerId = 'worker_test_1';
    const leaseExp = new Date(Date.now() + 60000);
    const processingJob = await prisma.musicFreeJob.update({
      where: { id: createdJobId },
      data: {
        status: MusicFreeJobStatus.PROCESSING,
        workerId,
        leaseExpiresAt: leaseExp,
        heartbeatAt: new Date(),
        progressStage: 'Separating vocal stem with AI',
        progressPercent: 50,
      },
    });
    expect(processingJob.status).toBe(MusicFreeJobStatus.PROCESSING);
    expect(processingJob.workerId).toBe(workerId);

    // 3.4 VALIDATING_OUTPUT
    const validatingOut = await prisma.musicFreeJob.update({
      where: { id: createdJobId },
      data: {
        status: MusicFreeJobStatus.VALIDATING_OUTPUT,
        progressStage: 'Validating output audio integrity',
        progressPercent: 90,
      },
    });
    expect(validatingOut.status).toBe(MusicFreeJobStatus.VALIDATING_OUTPUT);

    // 3.5 COMPLETED (linked to asset)
    const completedJob = await prisma.musicFreeJob.update({
      where: { id: createdJobId },
      data: {
        status: MusicFreeJobStatus.COMPLETED,
        progressStage: 'Vocal separation completed',
        progressPercent: 100,
        resultAssetId: createdAssetId,
        completedAt: new Date(),
      },
      include: {
        resultAsset: true,
      },
    });

    expect(completedJob.status).toBe(MusicFreeJobStatus.COMPLETED);
    expect(completedJob.resultAsset?.id).toBe(createdAssetId);
    expect(completedJob.resultAsset?.sourceTitle).toBe('Test Recitation');
  });

  it('4. should correctly enforce session isolation for private jobs', async () => {
    const privateSessionA = 'session_A_' + Date.now();
    const privateSessionB = 'session_B_' + Date.now();

    const jobA = await prisma.musicFreeJob.create({
      data: {
        sourceType: MusicFreeSourceType.DIRECT_UPLOAD,
        sourceFingerprint: 'private_fp_' + Date.now(),
        cacheKey: 'private_cache_' + Date.now(),
        permissionScope: MusicFreePermissionScope.SESSION_PRIVATE,
        sessionTokenHash: privateSessionA,
        modelPreset: 'Kim_Vocal_2.onnx',
        modelVersion: '0.48.0',
        status: MusicFreeJobStatus.COMPLETED,
      },
    });

    // Session A should find it
    const foundByA = await prisma.musicFreeJob.findFirst({
      where: {
        id: jobA.id,
        sessionTokenHash: privateSessionA,
      },
    });
    expect(foundByA).not.toBeNull();
    expect(foundByA?.id).toBe(jobA.id);

    // Session B should NOT find it
    const foundByB = await prisma.musicFreeJob.findFirst({
      where: {
        id: jobA.id,
        sessionTokenHash: privateSessionB,
      },
    });
    expect(foundByB).toBeNull();

    // Clean up
    await prisma.musicFreeJob.delete({ where: { id: jobA.id } });
  });

  afterAll(async () => {
    // Clean up test records
    if (createdJobId) {
      await prisma.musicFreeJob.deleteMany({ where: { id: createdJobId } });
    }
    if (createdAssetId) {
      await prisma.musicFreeAsset.deleteMany({ where: { id: createdAssetId } });
    }
  });
});
