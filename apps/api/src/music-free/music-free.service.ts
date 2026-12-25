import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { spawn } from 'child_process';
import { Response, Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, STORAGE_SERVICE } from '../storage/storage.interface';
import { AudioValidationService } from './audio-validation.service';
import { ProcessingJobService } from './processing-job.service';
import { downloadAudioWithSsrf } from '../common/security/ssrf.validator';
import {
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
  MusicFreeJobStatus,
  MusicFreeSourceType,
  MusicFreePermissionScope,
  MusicFreeJob,
  MusicFreeAsset,
} from '@prisma/client';
import {
  MUSIC_FREE_CONSTANTS,
  ALLOWED_AUDIO_MIME_TYPES,
  ALLOWED_MEDIA_MIME_TYPES,
} from './music-free.constants';
import { SocialMediaAudioService, UrlMetadataResult } from './social-media-audio.service';
import {
  MusicFreeSearchResultItem,
  WebAudioSearchResult,
  PublicAudioItem,
  MusicFreeAsset as SharedMusicFreeAsset,
  MusicFreeJob as SharedMusicFreeJob,
} from '@muslim-cave/types';

@Injectable()
export class MusicFreeService {
  private readonly logger = new Logger(MusicFreeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validator: AudioValidationService,
    private readonly jobService: ProcessingJobService,
    private readonly socialMediaAudio: SocialMediaAudioService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  /**
   * Resolves or initializes an anonymous, cryptographically opaque browser session.
   */
  resolveSession(
    req: Request,
    res?: Response,
  ): { sessionToken: string; sessionTokenHash: string } {
    let sessionToken =
      req.cookies?.[MUSIC_FREE_CONSTANTS.SESSION_COOKIE_NAME] ||
      (req.headers['x-session-id'] as string);

    if (!sessionToken || typeof sessionToken !== 'string' || sessionToken.length < 16) {
      sessionToken = crypto.randomBytes(32).toString('hex');
      if (res && !res.headersSent) {
        res.cookie(MUSIC_FREE_CONSTANTS.SESSION_COOKIE_NAME, sessionToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
          path: '/',
        });
        res.setHeader('x-session-id', sessionToken);
      }
    }

    const sessionTokenHash = crypto
      .createHash('sha256')
      .update(sessionToken)
      .digest('hex');

    return { sessionToken, sessionTokenHash };
  }

  private normalizeInviteCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '');
  }

  private hashInviteCode(code: string): string {
    return crypto.createHash('sha256').update(this.normalizeInviteCode(code)).digest('hex');
  }

  async hasInviteAccess(userId?: string): Promise<boolean> {
    if (!userId) return false;
    const invite = await this.prisma.musicFreeInviteCode.findFirst({
      where: {
        redeemedByUserId: userId, isActive: true, redeemedAt: { not: null },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    });
    return !!invite;
  }

  async redeemInviteCode(code: string, userId: string, sessionTokenHash?: string) {
    if (typeof code !== 'string') throw new BadRequestException('Enter a valid invite code.');
    const normalized = this.normalizeInviteCode(code);
    if (normalized.length < 6 || normalized.length > 64) {
      throw new BadRequestException('Enter a valid invite code.');
    }

    const invite = await this.prisma.musicFreeInviteCode.findUnique({
      where: { codeHash: this.hashInviteCode(normalized) },
    });
    if (!invite || !invite.isActive) {
      throw new BadRequestException('This invite code is invalid or disabled.');
    }
    if (invite.expiresAt && invite.expiresAt <= new Date()) {
      throw new BadRequestException('This invite code has expired.');
    }
    if (invite.redeemedAt) {
      throw new BadRequestException('This invite code has already been used.');
    }
    if (await this.hasInviteAccess(userId)) {
      return { hasAccess: true };
    }

    const redemption = await this.prisma.musicFreeInviteCode.updateMany({
      where: { id: invite.id, redeemedAt: null, isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      data: {
        redeemedAt: new Date(),
        redeemedByUserId: userId,
        redeemedSessionHash: sessionTokenHash || null,
      },
    });
    if (redemption.count !== 1) {
      throw new BadRequestException('This invite code has already been used.');
    }

    return { hasAccess: true };
  }

  async requireInviteAccess(userId?: string): Promise<void> {
    if (!(await this.hasInviteAccess(userId))) {
      throw new ForbiddenException('A valid one-time invite code is required to use Music Free.');
    }
  }

  /**
   * Computes SHA-256 fingerprint of audio bytes.
   */
  async computeFingerprint(dataOrPath: Buffer | string): Promise<string> {
    if (Buffer.isBuffer(dataOrPath)) {
      return crypto.createHash('sha256').update(dataOrPath).digest('hex');
    }

    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(dataOrPath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  /**
   * Computes deterministic cache key: SHA-256(fingerprint + model + config).
   */
  computeCacheKey(
    fingerprint: string,
    modelPreset: string,
    config: Record<string, any> = {},
  ): string {
    const canonicalConfig = JSON.stringify(config, Object.keys(config).sort());
    return crypto
      .createHash('sha256')
      .update(`${fingerprint}:${modelPreset}:${canonicalConfig}`)
      .digest('hex');
  }

  /**
   * Helper to initialize secure claim token and auto-link Telegram if user already subscribed.
   */
  async getJobTelegramFields(sessionTokenHash: string) {
    const claimToken = crypto.randomBytes(24).toString('hex');
    const claimTokenExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const sub = this.prisma?.telegramUserSubscription
      ? await this.prisma.telegramUserSubscription.findUnique({
          where: { sessionTokenHash },
        })
      : null;

    if (sub && sub.isEnabled) {
      return {
        claimToken,
        claimTokenExpiresAt,
        telegramChatId: sub.chatId,
        telegramUsername: sub.telegramUsername,
        telegramLanguage: sub.language || 'ar',
      };
    }

    return {
      claimToken,
      claimTokenExpiresAt,
    };
  }

  /**
   * Searches the existing Muslim Cave audio catalog for items eligible for vocal separation.
   */
  async searchEligibleCatalog(query: string): Promise<MusicFreeSearchResultItem[]> {
    const rawSearch = query?.trim();

    const items = await this.prisma.audioItem.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        audioSource: {
          rightsStatus: RightsStatus.VERIFIED_PERMITTED,
          technicalStatus: TechnicalSourceStatus.HEALTHY,
          isStreamingPermitted: true,
        },
        ...(rawSearch
          ? {
              OR: [
                { title: { contains: rawSearch, mode: 'insensitive' } },
                { titleAr: { contains: rawSearch, mode: 'insensitive' } },
                { creator: { name: { contains: rawSearch, mode: 'insensitive' } } },
                { creator: { nameAr: { contains: rawSearch, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        creator: true,
        audioSource: true,
      },
      take: 25,
      orderBy: { createdAt: 'desc' },
    });

    // Check cached assets for these items
    const fingerprints = items
      .map((i) => i.id)
      .filter(Boolean);

    const cachedAssets = await this.prisma.musicFreeAsset.findMany({
      where: {
        sourceCatalogItemId: { in: fingerprints },
        permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
      },
      select: { sourceCatalogItemId: true },
    });

    const cachedSet = new Set(cachedAssets.map((a) => a.sourceCatalogItemId));

    return items.map((item) => ({
      id: item.id,
      type: 'CATALOG_ITEM',
      title: item.title,
      titleAr: item.titleAr,
      creatorName: item.creator?.name || null,
      artworkUrl: item.coverImageUrl || item.creator?.avatarUrl || null,
      durationSeconds: item.audioSource?.durationSeconds || null,
      format: item.audioSource?.format || 'audio/mpeg',
      isEligible: true,
      hasCachedResult: cachedSet.has(item.id),
    }));
  }

  /**
   * Creates or reuses a separation job for a published catalog item.
   */
  async createCatalogJob(
    catalogItemId: string,
    sessionTokenHash: string,
    modelPreset: string = MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
    userId?: string,
  ): Promise<{ job: MusicFreeJob; asset?: MusicFreeAsset | null; isCachedHit: boolean }> {
    const item = await this.prisma.audioItem.findUnique({
      where: { id: catalogItemId },
      include: { audioSource: true, creator: true },
    });

    if (!item) {
      throw new NotFoundException(`Catalog audio item "${catalogItemId}" not found.`);
    }

    if (item.status !== ContentStatus.PUBLISHED) {
      throw new BadRequestException('Audio item is not published for public access.');
    }

    const source = item.audioSource;
    if (!source || !source.isStreamingPermitted) {
      throw new ForbiddenException('Streaming rights for this content have not been permitted.');
    }

    if (source.rightsStatus !== RightsStatus.VERIFIED_PERMITTED) {
      throw new ForbiddenException('Licensing rights for this audio source are unverified.');
    }

    // Resolve audio bytes / storage key to calculate fingerprint
    let fingerprint: string;
    if (source.storageKey) {
      const stats = await this.storage.getStats(source.storageKey);
      if (!stats.exists) {
        throw new NotFoundException('Audio source file not found in storage.');
      }
      const buffer = await this.storage.readBytes(source.storageKey, Math.min(stats.size, 1024 * 1024));
      fingerprint = crypto.createHash('sha256').update(buffer).update(String(stats.size)).digest('hex');
    } else {
      fingerprint = crypto.createHash('sha256').update(source.externalUrl || catalogItemId).digest('hex');
    }

    const config = { format: 'audio/mpeg', bitrate: '256k' };
    const cacheKey = this.computeCacheKey(fingerprint, modelPreset, config);

    // 1. Check if completed asset already exists (Shared Cache Hit!)
    const existingAsset = await this.prisma.musicFreeAsset.findUnique({
      where: { cacheKey },
    });

    if (existingAsset && existingAsset.permissionScope === MusicFreePermissionScope.SHARED_PUBLIC) {
      this.logger.log(`[Cache Hit] Reusing completed vocal asset for catalog item ${catalogItemId}`);
      await this.prisma.musicFreeAsset.update({
        where: { id: existingAsset.id },
        data: {
          accessCount: { increment: 1 },
          lastAccessedAt: new Date(),
        },
      });

      // Find or create synthetic completed job record for UI consistency
      let job = await this.prisma.musicFreeJob.findFirst({
        where: { cacheKey, status: MusicFreeJobStatus.COMPLETED },
      });

      if (!job) {
        job = await this.prisma.musicFreeJob.create({
          data: {
            sourceType: MusicFreeSourceType.CATALOG_ITEM,
            catalogItemId: item.id,
            sourceFingerprint: fingerprint,
            cacheKey,
            permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
            sessionTokenHash,
            userId: userId || null,
            modelPreset,
            modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
            status: MusicFreeJobStatus.COMPLETED,
            progressPercent: 100,
            progressStage: 'Loaded from authorized cache',
            resultAssetId: existingAsset.id,
            completedAt: new Date(),
          },
        });
      }

      return { job, asset: existingAsset, isCachedHit: true };
    }

    // 2. Check if identical job is already running
    const runningJob = await this.prisma.musicFreeJob.findFirst({
      where: {
        cacheKey,
        status: { in: [MusicFreeJobStatus.QUEUED, MusicFreeJobStatus.PROCESSING, MusicFreeJobStatus.VALIDATING, MusicFreeJobStatus.VALIDATING_OUTPUT] },
      },
    });

    if (runningJob) {
      this.logger.log(`[Job Attach] Attaching to existing running job ${runningJob.id}`);
      return { job: runningJob, isCachedHit: false };
    }

    const effectiveUserId =
      userId || (sessionTokenHash ? `usr_${sessionTokenHash.substring(0, 16)}` : undefined);
    if (!effectiveUserId) {
      throw new BadRequestException('Authentication required to queue a separation job.');
    }

    // 3. Create fresh background processing job with atomic queue admission
    const telegramFields = await this.getJobTelegramFields(sessionTokenHash);
    let newJob: MusicFreeJob;
    if (typeof this.jobService.admitJobAtomic === 'function') {
      const result = await this.jobService.admitJobAtomic({
        userId: effectiveUserId,
        sourceType: MusicFreeSourceType.CATALOG_ITEM,
        catalogItemId: item.id,
        sourceFingerprint: fingerprint,
        cacheKey,
        permissionScope: MusicFreePermissionScope.SHARED_PUBLIC, // Catalog derivatives are shared
        sessionTokenHash,
        modelPreset,
        modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
        outputFormat: 'audio/mpeg',
        outputBitrate: '256k',
        originalFilename: item.title,
        originalDurationSeconds: source.durationSeconds || undefined,
        processingConfig: config,
        ...telegramFields,
      });
      newJob = result.job;
    } else {
      newJob = await this.prisma.musicFreeJob.create({
        data: {
          sourceType: MusicFreeSourceType.CATALOG_ITEM,
          catalogItemId: item.id,
          sourceFingerprint: fingerprint,
          cacheKey,
          permissionScope: MusicFreePermissionScope.SHARED_PUBLIC,
          sessionTokenHash,
          userId: effectiveUserId,
          modelPreset,
          modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
          outputFormat: 'audio/mpeg',
          outputBitrate: '256k',
          originalFilename: item.title,
          originalDurationSeconds: source.durationSeconds || null,
          processingConfig: config,
          status: MusicFreeJobStatus.QUEUED,
          progressPercent: 0,
          progressStage: 'Waiting in processing queue',
          ...telegramFields,
        },
      });
    }

    return { job: newJob, isCachedHit: false };
  }

  /**
   * Accepts and validates an uploaded audio file, storing it privately and queueing separation.
   */
  async createUploadJob(
    file: Express.Multer.File,
    sessionTokenHash: string,
    modelPreset: string = MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
    requestedTarget?: 'AUDIO' | 'VIDEO',
    userId?: string,
  ): Promise<{ job: MusicFreeJob; asset?: MusicFreeAsset | null; isCachedHit: boolean }> {
    if (!file || !file.buffer) {
      throw new BadRequestException('No media file uploaded.');
    }

    const effectiveUserId =
      userId || (sessionTokenHash ? `usr_${sessionTokenHash.substring(0, 16)}` : undefined);
    if (!effectiveUserId) {
      throw new BadRequestException('Authentication required to upload media for separation.');
    }

    // Validate MIME type against allowed audio and video types
    if (!ALLOWED_MEDIA_MIME_TYPES.includes(file.mimetype.toLowerCase())) {
      throw new BadRequestException(
        `Unsupported media format (${file.mimetype}). Permitted formats: MP3, WAV, FLAC, OGG, M4A, MP4, MOV, WebM.`,
      );
    }

    // Validate size
    if (file.size > MUSIC_FREE_CONSTANTS.MAX_UPLOAD_SIZE_BYTES) {
      throw new BadRequestException(
        `Upload exceeds max size of ${MUSIC_FREE_CONSTANTS.MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)}MB.`,
      );
    }

    // Validate magic bytes
    if (!this.validator.validateMagicBytes(file.buffer)) {
      throw new BadRequestException(
        'Invalid media file signature. File header does not match a valid audio or video format.',
      );
    }

    const isVideo =
      file.mimetype.toLowerCase().startsWith('video/') ||
      Boolean(file.originalname.match(/\.(mp4|mov|webm|mkv|avi)$/i));
    const outputTarget = requestedTarget || (isVideo ? 'VIDEO' : 'AUDIO');

    // Compute fingerprint from uploaded bytes
    const fingerprint = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const ext = path.extname(file.originalname) || (isVideo ? '.mp4' : '.mp3');
    const uploadStorageKey = `uploads/${fingerprint}${ext}`;

    const config = {
      format: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
      bitrate: '256k',
      outputTarget,
      isVideo,
    };
    const cacheKey = this.computeCacheKey(fingerprint, modelPreset, config);

    // 1. Check if private cache already exists for this session or user
    const existingAsset = await this.prisma.musicFreeAsset.findFirst({
      where: {
        cacheKey,
        OR: [
          { permissionScope: MusicFreePermissionScope.SHARED_PUBLIC },
          { sessionTokenHash },
          { userId },
        ],
      },
    });

    if (existingAsset) {
      this.logger.log(`[Upload Cache Hit] Reusing cached asset for session upload ${fingerprint}`);
      return {
        job: {
          id: `cached_${existingAsset.id}`,
          sourceType: MusicFreeSourceType.DIRECT_UPLOAD,
          sourceFingerprint: fingerprint,
          cacheKey,
          permissionScope: existingAsset.permissionScope,
          sessionTokenHash,
          userId: existingAsset.userId || userId || null,
          modelPreset,
          modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
          outputFormat: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
          outputBitrate: '256k',
          processingConfig: config,
          status: MusicFreeJobStatus.COMPLETED,
          progressPercent: 100,
          progressStage: 'Completed from cache',
          workerId: null,
          leaseExpiresAt: null,
          heartbeatAt: null,
          retryCount: 0,
          maxRetries: 3,
          errorCode: null,
          errorMessage: null,
          inputStorageKey: uploadStorageKey,
          originalFilename: file.originalname,
          originalFileSizeBytes: BigInt(file.size),
          originalDurationSeconds: existingAsset.durationSeconds,
          queuedAt: new Date(),
          startedAt: new Date(),
          completedAt: new Date(),
          expiresAt: null,
          resultAssetId: existingAsset.id,
          createdAt: existingAsset.createdAt,
          updatedAt: existingAsset.updatedAt,
          catalogItemId: null,
          telegramChatId: null,
          telegramUsername: null,
          telegramLanguage: 'ar',
          telegramNotificationSent: false,
          telegramNotificationSentAt: null,
          claimToken: null,
          claimTokenExpiresAt: null,
        },
        asset: existingAsset,
        isCachedHit: true,
      };
    }

    // 2. Check running job
    const runningJob = await this.prisma.musicFreeJob.findFirst({
      where: {
        cacheKey,
        OR: [{ sessionTokenHash }, { userId }],
        status: { in: [MusicFreeJobStatus.QUEUED, MusicFreeJobStatus.PROCESSING, MusicFreeJobStatus.VALIDATING, MusicFreeJobStatus.VALIDATING_OUTPUT] },
      },
    });

    if (runningJob) {
      return { job: runningJob, isCachedHit: false };
    }

    // 3. Atomically admit job into bounded queue BEFORE expensive disk write
    const telegramFields = await this.getJobTelegramFields(sessionTokenHash);
    let newJob: MusicFreeJob;
    if (typeof this.jobService.admitJobAtomic === 'function') {
      const result = await this.jobService.admitJobAtomic({
        userId: effectiveUserId,
        sourceType: MusicFreeSourceType.DIRECT_UPLOAD,
        sourceFingerprint: fingerprint,
        cacheKey,
        permissionScope: MusicFreePermissionScope.SESSION_PRIVATE, // Direct uploads remain strictly private
        sessionTokenHash,
        modelPreset,
        modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
        outputFormat: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
        outputBitrate: '256k',
        inputStorageKey: uploadStorageKey,
        originalFilename: file.originalname,
        originalFileSizeBytes: BigInt(file.size),
        processingConfig: config,
        ...telegramFields,
      });
      newJob = result.job;
    } else {
      newJob = await this.prisma.musicFreeJob.create({
        data: {
          sourceType: MusicFreeSourceType.DIRECT_UPLOAD,
          sourceFingerprint: fingerprint,
          cacheKey,
          permissionScope: MusicFreePermissionScope.SESSION_PRIVATE,
          sessionTokenHash,
          userId: effectiveUserId,
          modelPreset,
          modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
          outputFormat: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
          outputBitrate: '256k',
          inputStorageKey: uploadStorageKey,
          originalFilename: file.originalname,
          originalFileSizeBytes: BigInt(file.size),
          processingConfig: config,
          status: MusicFreeJobStatus.QUEUED,
          progressStage: 'Uploaded file queued for separation',
          progressPercent: 0,
          ...telegramFields,
        },
      });
    }

    // Save input file to private storage now that queue slot has been secured
    await this.storage.save(uploadStorageKey, file.buffer);

    return { job: newJob, isCachedHit: false };
  }

  /**
   * Searches online audio sources (YouTube, web audio) using yt-dlp.
   */
  async searchWebAudio(query: string): Promise<WebAudioSearchResult[]> {
    const cleanQuery = query?.trim();
    if (!cleanQuery || cleanQuery.length < 2) {
      return [];
    }

    return new Promise((resolve) => {
      const searchTarget = `ytsearch6:${cleanQuery}`;
      const args = [
        searchTarget,
        '--dump-single-json',
        '--flat-playlist',
        '--no-warnings',
        '--default-search',
        'ytsearch',
      ];

      const child = spawn('yt-dlp', args);
      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        resolve([]);
      }, 15000);

      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0 || !stdout.trim()) {
          this.logger.warn(`Web search failed for query "${cleanQuery}": ${stderr}`);
          return resolve([]);
        }

        try {
          const parsed = JSON.parse(stdout);
          const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
          const results: WebAudioSearchResult[] = [];

          for (const entry of entries) {
            if (!entry || !entry.title) continue;
            const duration = typeof entry.duration === 'number' ? entry.duration : 0;
            if (duration > MUSIC_FREE_CONSTANTS.MAX_AUDIO_DURATION_SECONDS) {
              continue;
            }

            const minutes = Math.floor(duration / 60);
            const seconds = Math.floor(duration % 60);
            const durationFormatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

            let thumbnail = '';
            if (Array.isArray(entry.thumbnails) && entry.thumbnails.length > 0) {
              thumbnail =
                entry.thumbnails[entry.thumbnails.length - 1]?.url ||
                entry.thumbnails[0]?.url ||
                '';
            }

            results.push({
              id: entry.id || String(Math.random()),
              title: entry.title,
              channel: entry.channel || entry.uploader || 'Online Audio',
              uploader: entry.uploader || null,
              durationSeconds: duration,
              durationFormatted,
              thumbnailUrl: thumbnail || '/artwork/default-audio.png',
              webpageUrl: entry.url || `https://www.youtube.com/watch?v=${entry.id}`,
            });
          }

          resolve(results);
        } catch (e: any) {
          this.logger.warn(`Failed to parse yt-dlp search output: ${e.message}`);
          resolve([]);
        }
      });
    });
  }

  /**
   * Inspects online audio or social media URL to extract song title, artist, artwork, and duration.
   */
  async inspectUrl(rawUrl: string): Promise<UrlMetadataResult> {
    return this.socialMediaAudio.inspectUrlMetadata(rawUrl);
  }

  /**
   * Downloads remote audio stream using yt-dlp and converts to MP3 in temp directory.
   */
  async downloadWebAudio(
    url: string,
    outputDir: string,
  ): Promise<{
    filePath: string;
    duration: number;
    title: string;
    uploader: string;
  }> {
    return new Promise((resolve, reject) => {
      const outputTemplate = path.join(outputDir, 'web_audio_%(id)s.%(ext)s');
      const args = [
        '-x',
        '--audio-format',
        'mp3',
        '--audio-quality',
        '0',
        '--max-filesize',
        '100M',
        '--no-playlist',
        '--no-warnings',
        '-o',
        outputTemplate,
        '--print-json',
        url,
      ];

      const child = spawn('yt-dlp', args);
      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new BadRequestException('Downloading audio from web timed out after 90 seconds.'));
      }, 90000);

      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          return reject(
            new BadRequestException(
              `Failed to download audio from web: ${stderr || 'Unknown extractor error'}`,
            ),
          );
        }

        try {
          const files = fs.readdirSync(outputDir).filter((f) => f.endsWith('.mp3'));
          if (files.length === 0) {
            return reject(new BadRequestException('No audio file produced from web link.'));
          }

          const targetFile = path.join(outputDir, files[0]);
          let meta: any = {};
          try {
            meta = JSON.parse(stdout.trim().split('\n')[0]);
          } catch {
            // Non-critical
          }

          resolve({
            filePath: targetFile,
            duration: meta.duration || 0,
            title: meta.title || 'Web Audio',
            uploader: meta.uploader || meta.channel || 'Online Audio',
          });
        } catch (err: any) {
          reject(new BadRequestException(`Failed to process downloaded audio: ${err.message}`));
        }
      });
    });
  }

  /**
   * Accepts and validates a remote audio URL with SSRF protection or stream extraction,
   * downloads the audio data, saves it privately, and enqueues vocal separation.
   */
  async createExternalUrlJob(
    externalUrl: string,
    sessionTokenHash: string,
    modelPreset = MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
    customTitle?: string,
    outputTarget: 'AUDIO' | 'VIDEO' = 'AUDIO',
    userId?: string,
  ): Promise<{ job: MusicFreeJob; asset?: MusicFreeAsset | null; isCachedHit: boolean }> {
    if (!externalUrl || typeof externalUrl !== 'string') {
      throw new BadRequestException('A valid audio URL is required.');
    }

    const effectiveUserId =
      userId || (sessionTokenHash ? `usr_${sessionTokenHash.substring(0, 16)}` : undefined);
    if (!effectiveUserId) {
      throw new BadRequestException('Authentication required to queue a separation job.');
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(externalUrl);
    } catch {
      throw new BadRequestException('Invalid URL format. Please provide a valid HTTP/HTTPS URL.');
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new BadRequestException('URL must use HTTP or HTTPS protocol.');
    }

    const hostname = parsedUrl.hostname.toLowerCase();

    // Deterministic URL fingerprint
    const urlFingerprint = crypto.createHash('sha256').update(externalUrl).digest('hex');
    const config = {
      format: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
      bitrate: '256k',
      externalUrl,
      customTitle,
      outputTarget,
    };
    const cacheKey = this.computeCacheKey(urlFingerprint, modelPreset, config);
    const targetExt = outputTarget === 'VIDEO' ? '.mp4' : '.mp3';
    let originalFilename = customTitle ? `${customTitle}${targetExt}` : '';
    if (!originalFilename) {
      if (hostname.includes('spotify.com')) {
        originalFilename = `spotify_track${targetExt}`;
      } else if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) {
        originalFilename = outputTarget === 'VIDEO' ? 'youtube_video.mp4' : 'youtube_track.mp3';
      } else if (hostname.includes('facebook.com') || hostname.includes('fb.watch')) {
        originalFilename = outputTarget === 'VIDEO' ? 'facebook_video.mp4' : 'facebook_video.mp3';
      } else if (hostname.includes('instagram.com')) {
        originalFilename = `instagram_reel${targetExt}`;
      } else if (hostname.includes('tiktok.com')) {
        originalFilename = `tiktok_media${targetExt}`;
      } else if (hostname.includes('twitter.com') || hostname.includes('x.com')) {
        originalFilename = `twitter_media${targetExt}`;
      } else if (hostname.includes('soundcloud.com')) {
        originalFilename = `soundcloud_track${targetExt}`;
      } else {
        originalFilename = path.basename(parsedUrl.pathname) || `online_media${targetExt}`;
      }
    }

    // 1. Check if private cache already exists for this session or user
    const existingAsset = await this.prisma.musicFreeAsset.findFirst({
      where: {
        cacheKey,
        OR: [
          { permissionScope: MusicFreePermissionScope.SHARED_PUBLIC },
          { sessionTokenHash },
          { userId },
        ],
      },
    });

    if (existingAsset) {
      this.logger.log(`[URL Cache Hit] Reusing cached asset for remote audio ${urlFingerprint}`);
      return {
        job: {
          id: `cached_${existingAsset.id}`,
          sourceType: MusicFreeSourceType.EXTERNAL_URL,
          sourceFingerprint: urlFingerprint,
          cacheKey,
          permissionScope: existingAsset.permissionScope,
          sessionTokenHash,
          userId: existingAsset.userId || userId || null,
          modelPreset,
          modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
          outputFormat: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
          outputBitrate: '256k',
          processingConfig: config,
          status: MusicFreeJobStatus.COMPLETED,
          progressPercent: 100,
          progressStage: 'Completed from cache',
          workerId: null,
          leaseExpiresAt: null,
          heartbeatAt: null,
          retryCount: 0,
          maxRetries: 3,
          errorCode: null,
          errorMessage: null,
          inputStorageKey: null,
          originalFilename,
          originalFileSizeBytes: BigInt(existingAsset.fileSizeBytes || '0'),
          originalDurationSeconds: existingAsset.durationSeconds,
          queuedAt: new Date(),
          startedAt: new Date(),
          completedAt: new Date(),
          expiresAt: null,
          resultAssetId: existingAsset.id,
          createdAt: existingAsset.createdAt,
          updatedAt: existingAsset.updatedAt,
          catalogItemId: null,
          telegramChatId: null,
          telegramUsername: null,
          telegramLanguage: 'ar',
          telegramNotificationSent: false,
          telegramNotificationSentAt: null,
          claimToken: null,
          claimTokenExpiresAt: null,
        },
        asset: existingAsset,
        isCachedHit: true,
      };
    }

    // 2. Check running job
    const runningJob = await this.prisma.musicFreeJob.findFirst({
      where: {
        cacheKey,
        OR: [{ sessionTokenHash }, { userId }],
        status: {
          in: [
            MusicFreeJobStatus.QUEUED,
            MusicFreeJobStatus.PROCESSING,
            MusicFreeJobStatus.VALIDATING,
            MusicFreeJobStatus.VALIDATING_OUTPUT,
          ],
        },
      },
    });

    if (runningJob) {
      return { job: runningJob, isCachedHit: false };
    }

    // 3. Create fresh private separation job with atomic admission control
    const telegramFields = await this.getJobTelegramFields(sessionTokenHash);
    let newJob: MusicFreeJob;
    if (typeof this.jobService.admitJobAtomic === 'function') {
      const result = await this.jobService.admitJobAtomic({
        userId: effectiveUserId,
        sourceType: MusicFreeSourceType.EXTERNAL_URL,
        sourceFingerprint: urlFingerprint,
        cacheKey,
        permissionScope: MusicFreePermissionScope.SESSION_PRIVATE,
        sessionTokenHash,
        modelPreset,
        modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
        outputFormat: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
        outputBitrate: '256k',
        originalFilename,
        processingConfig: config,
        ...telegramFields,
      });
      newJob = result.job;
    } else {
      newJob = await this.prisma.musicFreeJob.create({
        data: {
          sourceType: MusicFreeSourceType.EXTERNAL_URL,
          sourceFingerprint: urlFingerprint,
          cacheKey,
          permissionScope: MusicFreePermissionScope.SESSION_PRIVATE,
          sessionTokenHash,
          userId: effectiveUserId,
          modelPreset,
          modelVersion: MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_VERSION,
          outputFormat: outputTarget === 'VIDEO' ? 'video/mp4' : 'audio/mpeg',
          outputBitrate: '256k',
          originalFilename,
          processingConfig: config,
          status: MusicFreeJobStatus.QUEUED,
          progressPercent: 0,
          progressStage: 'Queued for downloading and vocal separation',
          ...telegramFields,
        },
      });
    }

    this.logger.log(
      `Enqueued external URL separation job ${newJob.id} atomically for user ${effectiveUserId}...`,
    );
    return { job: newJob, isCachedHit: false };
  }

  /**
   * Retrieves status of a job, enforcing session/user privacy for private jobs.
   */
  async getJobStatus(
    jobId: string,
    sessionTokenHash: string,
    userId?: string,
  ): Promise<{ job: MusicFreeJob; asset: MusicFreeAsset | null }> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
      include: { resultAsset: true },
    });

    if (!job) {
      throw new NotFoundException(`Separation job "${jobId}" not found.`);
    }

    // Enforce default-deny session/user isolation for private jobs
    if (job.permissionScope === MusicFreePermissionScope.SESSION_PRIVATE) {
      const isSessionMatch = job.sessionTokenHash === sessionTokenHash;
      const isUserMatch = Boolean(userId && job.userId === userId);
      if (!isSessionMatch && !isUserMatch) {
        throw new ForbiddenException(
          'You do not have permission to access this private separation job.',
        );
      }
    }

    return { job, asset: job.resultAsset || null };
  }

  /**
   * Retrieves the most recent active or recently completed job for the caller's session or account.
   */
  async getActiveSessionJob(
    sessionTokenHash: string,
    userId?: string,
  ): Promise<(MusicFreeJob & { resultAsset?: MusicFreeAsset | null }) | null> {
    const userOrSessionFilter = userId
      ? [{ userId }, { sessionTokenHash }]
      : [{ sessionTokenHash }];

    const active = await this.prisma.musicFreeJob.findFirst({
      where: {
        OR: userOrSessionFilter,
        status: {
          in: [
            MusicFreeJobStatus.QUEUED,
            MusicFreeJobStatus.VALIDATING,
            MusicFreeJobStatus.PROCESSING,
            MusicFreeJobStatus.VALIDATING_OUTPUT,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      include: { resultAsset: true },
    });

    if (active) return active;

    const recent = await this.prisma.musicFreeJob.findFirst({
      where: {
        OR: userOrSessionFilter,
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: 'desc' },
      include: { resultAsset: true },
    });

    return recent || null;
  }

  /**
   * Securely claims / accesses a job via its secret expiring claimToken.
   * Ensures links sent in Telegram work seamlessly across different devices and browsers.
   */
  async claimJob(
    jobId: string,
    claimToken: string,
    sessionTokenHash: string,
    userId?: string,
  ): Promise<{ job: MusicFreeJob & { resultAsset?: MusicFreeAsset | null }; asset: MusicFreeAsset | null }> {
    if (!jobId || !claimToken) {
      throw new BadRequestException('jobId and claimToken are required.');
    }

    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
      include: { resultAsset: true },
    });

    if (!job || job.claimToken !== claimToken) {
      throw new NotFoundException('Invalid or expired claim token.');
    }

    if (job.claimTokenExpiresAt && job.claimTokenExpiresAt < new Date()) {
      throw new BadRequestException('This access link has expired.');
    }

    if (userId && !job.userId) {
      await this.prisma.musicFreeJob.update({
        where: { id: job.id },
        data: { userId },
      });
    }

    if (job.resultAsset && job.resultAsset.permissionScope === MusicFreePermissionScope.SESSION_PRIVATE) {
      await this.prisma.musicFreeAsset.update({
        where: { id: job.resultAsset.id },
        data: {
          sessionTokenHash,
          ...(userId && !job.resultAsset.userId ? { userId } : {}),
          lastAccessedAt: new Date(),
        },
      });
    }

    return { job, asset: job.resultAsset || null };
  }

  /**
   * Cancels a queued or processing job.
   */
  async cancelJob(
    jobId: string,
    sessionTokenHash: string,
    userId?: string,
  ): Promise<MusicFreeJob> {
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw new NotFoundException(`Separation job "${jobId}" not found.`);
    }

    if (job.permissionScope === MusicFreePermissionScope.SESSION_PRIVATE) {
      const isSessionMatch = job.sessionTokenHash === sessionTokenHash;
      const isUserMatch = Boolean(userId && job.userId === userId);
      if (!isSessionMatch && !isUserMatch) {
        throw new ForbiddenException('You do not have permission to cancel this job.');
      }
    }

    if (
      job.status === MusicFreeJobStatus.COMPLETED ||
      job.status === MusicFreeJobStatus.FAILED ||
      job.status === MusicFreeJobStatus.CANCELLED
    ) {
      return job;
    }

    const updated = await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        status: MusicFreeJobStatus.CANCELLED,
        progressStage: 'Cancelled by user',
        workerId: null,
        leaseExpiresAt: null,
      },
    });

    if (job.userId) {
      const remaining = await this.prisma.musicFreeJob.count({
        where: {
          userId: job.userId,
          status: {
            in: [
              MusicFreeJobStatus.QUEUED,
              MusicFreeJobStatus.PROCESSING,
              MusicFreeJobStatus.VALIDATING,
              MusicFreeJobStatus.VALIDATING_OUTPUT,
            ],
          },
        },
      });
      await this.prisma.userQuota
        .updateMany({
          where: { userId: job.userId },
          data: { activeJobsCount: remaining },
        })
        .catch(() => {});
    }

    return updated;
  }

  /**
   * Cancels all active/queued/validating jobs for the current user or session.
   */
  async cancelAllJobs(
    sessionTokenHash: string,
    userId?: string,
  ): Promise<{ cancelledCount: number; remainingActive: number }> {
    const orClauses: any[] = [{ sessionTokenHash }];
    if (userId) {
      orClauses.push({ userId });
    }

    const activeStatuses = [
      MusicFreeJobStatus.QUEUED,
      MusicFreeJobStatus.PROCESSING,
      MusicFreeJobStatus.VALIDATING,
      MusicFreeJobStatus.VALIDATING_OUTPUT,
    ];

    const result = await this.prisma.musicFreeJob.updateMany({
      where: {
        OR: orClauses,
        status: { in: activeStatuses },
      },
      data: {
        status: MusicFreeJobStatus.CANCELLED,
        progressStage: 'Cancelled by user',
        workerId: null,
        leaseExpiresAt: null,
      },
    });

    if (userId) {
      await this.prisma.userQuota
        .updateMany({
          where: { userId },
          data: { activeJobsCount: 0 },
        })
        .catch(() => {});
    }

    this.logger.log(
      `Cancelled ${result.count} active job(s) for user=${userId || 'session'}.`,
    );

    return { cancelledCount: result.count, remainingActive: 0 };
  }

  /**
   * Resolves completed asset metadata for public playback.
   */
  async getAsset(
    assetId: string,
    sessionTokenHash: string,
    claimToken?: string,
    userId?: string,
  ): Promise<MusicFreeAsset> {
    const asset = await this.prisma.musicFreeAsset.findUnique({
      where: { id: assetId },
    });

    if (!asset) {
      throw new NotFoundException(`Vocals-only asset "${assetId}" not found.`);
    }

    if (asset.permissionScope === MusicFreePermissionScope.SESSION_PRIVATE) {
      const isSessionMatch = asset.sessionTokenHash === sessionTokenHash;
      const isUserMatch = Boolean(userId && asset.userId === userId);
      if (!isSessionMatch && !isUserMatch) {
        if (claimToken) {
          const matchingJob = await this.prisma.musicFreeJob.findFirst({
            where: {
              resultAssetId: assetId,
              claimToken,
              OR: [
                { claimTokenExpiresAt: null },
                { claimTokenExpiresAt: { gt: new Date() } },
              ],
            },
          });

          if (matchingJob) {
            await this.prisma.musicFreeAsset.update({
              where: { id: assetId },
              data: {
                sessionTokenHash,
                ...(userId ? { userId } : {}),
                lastAccessedAt: new Date(),
              },
            });
            return asset;
          }
        }

        throw new ForbiddenException('You do not have permission to access this private vocal asset.');
      }
    }

    return asset;
  }

  /**
   * Streams the generated vocals-only audio file supporting HTTP Range Requests.
   */
  async streamAsset(
    assetId: string,
    rangeHeader: string | undefined,
    sessionTokenHash: string,
    res: Response,
    claimToken?: string,
    userId?: string,
  ): Promise<void> {
    const asset = await this.getAsset(assetId, sessionTokenHash, claimToken, userId);
    const storageKey = asset.storageKey;

    const stats = await this.storage.getStats(storageKey);
    if (!stats.exists) {
      throw new NotFoundException('Vocal audio file not found in storage.');
    }

    const totalSize = stats.size;
    const isVideo = asset.format === 'video/mp4' || asset.storageKey.endsWith('.mp4');
    const contentType = isVideo ? 'video/mp4' : 'audio/mpeg';

    // Parse HTTP Range header
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace('bytes=', '').split('-');
      const start = parseInt(parts[0], 10) || 0;
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;

      if (start >= totalSize || end >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
        res.end();
        return;
      }

      const streamResult = await this.storage.getStream(storageKey, { start, end });

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', streamResult.contentLength);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=86400');

      streamResult.stream.pipe(res);
      return;
    }

    // Full 200 stream
    const streamResult = await this.storage.getStream(storageKey);
    res.status(200);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', streamResult.contentLength);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');

    streamResult.stream.pipe(res);
  }

  /**
   * Downloads the generated vocals-only or music-free video file as an attachment.
   */
  async downloadAsset(
    assetId: string,
    sessionTokenHash: string,
    res: Response,
    claimToken?: string,
    userId?: string,
  ): Promise<void> {
    const asset = await this.getAsset(assetId, sessionTokenHash, claimToken, userId);

    if (!asset.isDownloadPermitted) {
      throw new ForbiddenException('Download is not permitted for this asset.');
    }

    const stats = await this.storage.getStats(asset.storageKey);
    if (!stats.exists) {
      throw new NotFoundException('Asset file not found in storage.');
    }

    const isVideo = asset.format === 'video/mp4' || asset.storageKey.endsWith('.mp4');
    const contentType = isVideo ? 'video/mp4' : 'audio/mpeg';

    const streamResult = await this.storage.getStream(asset.storageKey);
    const safeTitle = (asset.sourceTitle || (isVideo ? 'music_free_video' : 'vocals_only'))
      .replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]/g, '_')
      .substring(0, 50);

    const filename = isVideo
      ? `${safeTitle}_MusicFree_Muslim_Cave.mp4`
      : `${safeTitle}_Vocals_Only_Muslim_Cave.mp3`;
    const asciiSafeTitle =
      safeTitle.replace(/[^\x20-\x7E]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') ||
      (isVideo ? 'music_free_video' : 'vocals_only');
    const asciiFilename = isVideo
      ? `${asciiSafeTitle}_MusicFree_Muslim_Cave.mp4`
      : `${asciiSafeTitle}_Vocals_Only_Muslim_Cave.mp3`;

    res.status(200);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', streamResult.contentLength);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );

    streamResult.stream.pipe(res);
  }

  /**
   * Serializes a MusicFreeAsset Prisma model into a type-safe JSON DTO.
   */
  serializeAsset(asset: MusicFreeAsset): SharedMusicFreeAsset {
    const isVideo = asset.format === 'video/mp4' || asset.storageKey.endsWith('.mp4');
    return {
      id: asset.id,
      cacheKey: asset.cacheKey,
      sourceFingerprint: asset.sourceFingerprint,
      permissionScope: asset.permissionScope,
      sourceType: asset.sourceType,
      sourceCatalogItemId: asset.sourceCatalogItemId,
      sourceTitle: asset.sourceTitle,
      sourceTitleAr: asset.sourceTitleAr,
      creatorName: asset.creatorName,
      artworkUrl: asset.artworkUrl,
      streamUrl: `/api/music-free/stream/${asset.id}`,
      downloadUrl: asset.isDownloadPermitted ? `/api/music-free/download/${asset.id}` : null,
      format: asset.format,
      durationSeconds: asset.durationSeconds,
      fileSizeBytes: String(asset.fileSizeBytes),
      modelPreset: asset.modelPreset,
      modelVersion: asset.modelVersion,
      isDownloadPermitted: asset.isDownloadPermitted,
      isVideo,
      outputTarget: isVideo ? 'VIDEO' : 'AUDIO',
      createdAt: asset.createdAt.toISOString(),
    };
  }

  /**
   * Serializes a MusicFreeJob Prisma model into a type-safe JSON DTO.
   */
  serializeJob(
    job: MusicFreeJob & { resultAsset?: MusicFreeAsset | null },
    isCachedHit = false,
  ): SharedMusicFreeJob {
    const isVideo =
      job.outputFormat === 'video/mp4' ||
      (job.processingConfig as any)?.outputTarget === 'VIDEO';

    return {
      id: job.id,
      sourceType: job.sourceType,
      catalogItemId: job.catalogItemId,
      sourceFingerprint: job.sourceFingerprint,
      cacheKey: job.cacheKey,
      permissionScope: job.permissionScope,
      modelPreset: job.modelPreset,
      modelVersion: job.modelVersion,
      outputTarget: isVideo ? 'VIDEO' : 'AUDIO',
      status: job.status,
      progressStage: job.progressStage,
      progressPercent: job.progressPercent,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
      originalFilename: job.originalFilename,
      originalDurationSeconds: job.originalDurationSeconds,
      queuedAt: job.queuedAt ? job.queuedAt.toISOString() : new Date().toISOString(),
      startedAt: job.startedAt ? job.startedAt.toISOString() : null,
      completedAt: job.completedAt ? job.completedAt.toISOString() : null,
      resultAssetId: job.resultAssetId,
      resultAsset: job.resultAsset ? this.serializeAsset(job.resultAsset) : null,
      isCachedHit,
      telegramConnected: !!job.telegramChatId,
      telegramChatId: job.telegramChatId || null,
      telegramUsername: job.telegramUsername || null,
      telegramNotificationSent: !!job.telegramNotificationSent,
      claimToken: job.claimToken || null,
    };
  }

  /**
   * Formats a MusicFreeAsset into a PublicAudioItem suitable for the existing AudioPlayerContext!
   */
  toPublicAudioItem(asset: MusicFreeAsset): PublicAudioItem {
    return {
      id: asset.id,
      slug: `music-free-${asset.id}`,
      title: `${asset.sourceTitle} (Vocals Only)`,
      titleAr: asset.sourceTitleAr ? `${asset.sourceTitleAr} (صوت بشري فقط)` : null,
      description: `AI-separated vocals-only audio derived using ${asset.modelPreset}. Separated by Muslim Cave. 100% Music-Free.`,
      descriptionAr: 'صوت بشري نقي بدون موسيقى • معالجة بواسطة Muslim Cave',
      coverImageUrl: asset.artworkUrl || '/brand/symbol-green-badge.png',
      status: ContentStatus.PUBLISHED,
      categoryId: 'music-free',
      seasonNumber: 1,
      creator: asset.creatorName
        ? {
            id: 'creator-vocal',
            slug: 'creator-vocal',
            name: asset.creatorName,
            roles: ['SPEAKER'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        : null,
      audioSource: {
        id: `source-${asset.id}`,
        sourceType: 'DIRECT_UPLOAD' as any,
        format: 'audio/mpeg',
        durationSeconds: Math.round(asset.durationSeconds),
        fileSizeBytes: String(asset.fileSizeBytes),
        acceptsRanges: true,
        providerName: 'Muslim Cave • 100% Music-Free',
        streamUrl: `/api/music-free/stream/${asset.id}`,
        downloadUrl: `/api/music-free/download/${asset.id}`,
      },
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString(),
    };
  }
}
