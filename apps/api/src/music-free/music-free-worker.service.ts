import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  Inject,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import * as crypto from 'crypto';
import { spawn } from 'child_process';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, STORAGE_SERVICE } from '../storage/storage.interface';
import { ProcessingJobService } from './processing-job.service';
import { VocalSeparationService } from './vocal-separation.service';
import { SilenceTrimmingService } from './silence-trimming.service';
import { VideoProcessingService } from './video-processing.service';
import { AudioValidationService } from './audio-validation.service';
import { SocialMediaAudioService } from './social-media-audio.service';
import { TelegramBotService } from './telegram/telegram-bot.service';
import { downloadAudioWithSsrf } from '../common/security/ssrf.validator';
import {
  MusicFreeJobStatus,
  MusicFreeSourceType,
  MusicFreeJob,
} from '@prisma/client';
import { MUSIC_FREE_CONSTANTS } from './music-free.constants';
import { QUEUE_ADMISSION_CONFIG } from '../common/queue/queue-admission.config';
import { ServerLoadProtectionService } from '../common/queue/server-load-protection.service';

@Injectable()
export class MusicFreeWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MusicFreeWorkerService.name);
  private readonly workerId = `worker_${os.hostname()}_${process.pid}_${Math.random().toString(36).substring(2, 7)}`;
  private isRunning = false;
  private activeJobsCount = 0;
  private pollTimer: NodeJS.Timeout | null = null;
  private hasLoggedPause = false;
  private readonly isWorkerEnabled: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobService: ProcessingJobService,
    private readonly separator: VocalSeparationService,
    private readonly silenceTrimmer: SilenceTrimmingService,
    private readonly videoProcessor: VideoProcessingService,
    private readonly validator: AudioValidationService,
    private readonly socialMediaAudio: SocialMediaAudioService,
    private readonly telegramBotService: TelegramBotService,
    private readonly loadProtection: ServerLoadProtectionService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly configService: ConfigService,
  ) {
    this.isWorkerEnabled =
      (this.configService.get<string>('MUSIC_FREE_WORKER_ENABLED') ??
        this.configService.get<string>('ENABLE_MUSIC_FREE_WORKER')) !== 'false';
  }

  async onModuleInit() {
    if (!this.isWorkerEnabled) {
      this.logger.log('MusicFreeWorkerService is disabled via environment configuration.');
      return;
    }

    this.logger.log(`Starting MusicFreeWorkerService with ID: ${this.workerId}`);
    this.isRunning = true;

    // Recover stale jobs left by previous crashes
    await this.jobService.recoverStaleJobs();

    // Start background polling loop
    this.startWorkerLoop();
  }

  onModuleDestroy() {
    this.logger.log(`Stopping MusicFreeWorkerService (${this.workerId})...`);
    this.isRunning = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async recordWorkerHeartbeat(): Promise<void> {
    try {
      const payload = JSON.stringify({
        workerId: this.workerId,
        activeJobs: this.activeJobsCount,
        lastHeartbeat: new Date().toISOString(),
        concurrencyLimit: QUEUE_ADMISSION_CONFIG.MAX_CONCURRENT_PROCESSING_JOBS,
      });
      await this.prisma.systemStatus.upsert({
        where: { key: 'worker:heartbeat' },
        create: { key: 'worker:heartbeat', value: payload },
        update: { value: payload },
      });
    } catch {}
  }

  private startWorkerLoop() {
    const poll = async () => {
      if (!this.isRunning) return;

      try {
        await this.recordWorkerHeartbeat();

        const claimCheck = this.loadProtection.canClaimJob();
        if (!claimCheck.allowed) {
          if (!this.hasLoggedPause) {
            this.logger.warn(`Worker claiming paused: ${claimCheck.reason}`);
            this.hasLoggedPause = true;
          }
        } else {
          this.hasLoggedPause = false;
          if (
            this.activeJobsCount <
            QUEUE_ADMISSION_CONFIG.MAX_CONCURRENT_PROCESSING_JOBS
          ) {
            const job = await this.jobService.claimNextJob(this.workerId);
            if (job) {
              this.activeJobsCount++;
              // Execute asynchronously without blocking the loop
              this.processJob(job).finally(() => {
                this.activeJobsCount--;
              });
            }
          }
        }
      } catch (err: any) {
        this.logger.error(`Error in worker claiming loop: ${err.message}`);
      }

      // Schedule next poll interval (1s if idle, 500ms if active)
      const nextDelay = this.activeJobsCount > 0 ? 500 : 1500;
      this.pollTimer = setTimeout(poll, nextDelay);
    };

    this.pollTimer = setTimeout(poll, 1000);
  }

  /**
   * Processes a single claimed vocal separation job end-to-end.
   */
  async processJob(job: MusicFreeJob): Promise<void> {
    const jobId = job.id;
    this.logger.log(`[Worker ${this.workerId}] Processing job ${jobId} (Source: ${job.sourceType})...`);

    const tempDir = path.join(
      os.tmpdir(),
      'muslim_cave_separation',
      `job_${jobId}_${Date.now()}`,
    );
    let heartbeatTimer: NodeJS.Timeout | null = null;

    try {
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      // 1. Resolve source audio & optional video input path
      await this.jobService.updateHeartbeat(jobId, 'Preparing source media', 15);
      const inputMedia = await this.resolveInputPath(job, tempDir);
      const inputFilePath = inputMedia.audioPath;

      // 2. Validate input audio with ffprobe
      await this.jobService.updateHeartbeat(jobId, 'Validating audio integrity', 25);
      const inputInspection = await this.validator.validateInputAudio(inputFilePath);

      let currentAiProgress = 30;
      let lastStageMessage = 'Separating vocal stem with AI engine';
      const abortController = new AbortController();

      // 3. Start Heartbeat timer during AI processing (also checks for user cancellation)
      heartbeatTimer = setInterval(async () => {
        try {
          const current = await this.prisma.musicFreeJob.findUnique({
            where: { id: jobId },
            select: { status: true },
          });
          if (!current || current.status === MusicFreeJobStatus.CANCELLED) {
            this.logger.warn(`[Worker] Job ${jobId} was cancelled. Aborting separation.`);
            abortController.abort();
            return;
          }
          await this.jobService.updateHeartbeat(jobId, lastStageMessage, currentAiProgress);
        } catch (err: any) {
          this.logger.warn(`Failed to update heartbeat for job ${jobId}: ${err.message}`);
        }
      }, 4000);

      // 4. Run AI separation
      this.logger.log(`[Worker] Running AI separation for job ${jobId}...`);
      const separationResult = await this.separator.separateVocals({
        inputPath: inputFilePath,
        outputDir: tempDir,
        modelPreset: job.modelPreset,
        outputFormat: 'MP3',
        outputBitrate: job.outputBitrate || '256k',
        signal: abortController.signal,
        onProgress: async (percent, eta) => {
          // Map Python 0-100% to overall job progress 30% -> 92%
          currentAiProgress = Math.min(92, 30 + Math.round((percent / 100) * 62));
          lastStageMessage = `Separating vocal stem (${percent}%) • ETA: ${eta}`;
          await this.jobService
            .updateHeartbeat(jobId, lastStageMessage, currentAiProgress)
            .catch(() => {});
        },
      });

      // Clear heartbeat timer once separation finished
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      // Check if this job requested Video Export and has an authentic video source
      const config = (typeof job.processingConfig === 'object' && job.processingConfig ? job.processingConfig : {}) as any;
      const requestedVideo = job.outputFormat === 'video/mp4' || config.outputTarget === 'VIDEO';
      const isVideoJob = requestedVideo && inputMedia.isVideo && Boolean(inputMedia.videoPath);

      if (isVideoJob) {
        // VIDEO EXPORT BRANCH:
        // IMPORTANT: We do NOT apply silence trimming to video exports to guarantee exact 1:1 AV synchronization!
        await this.jobService.updateHeartbeat(
          jobId,
          'Recombining video with music-free audio & watermark',
          80,
        );
        this.logger.log(
          `[Worker] Recombining video for job ${jobId} (Source video: ${inputMedia.videoPath})`,
        );

        const recombinedVideoPath = path.join(tempDir, 'output_music_free.mp4');
        const recombineResult = await this.videoProcessor.recombineVideoWithCleanAudio({
          sourceVideoPath: inputMedia.videoPath!,
          cleanAudioPath: separationResult.outputPath,
          outputPath: recombinedVideoPath,
        });

        await this.jobService.updateHeartbeat(jobId, 'Saving music-free video', 92);
        const finalStorageKey = `videos/${job.cacheKey}.mp4`;
        const videoBuffer = await fs.promises.readFile(recombineResult.outputPath);
        await this.storage.save(finalStorageKey, videoBuffer);

        const meta = await this.resolveAssetMetadata(job);

        const asset = await this.prisma.musicFreeAsset.upsert({
          where: { cacheKey: job.cacheKey },
          create: {
            cacheKey: job.cacheKey,
            sourceFingerprint: job.sourceFingerprint,
            permissionScope: job.permissionScope,
            sessionTokenHash: job.sessionTokenHash,
            sourceType: job.sourceType,
            sourceCatalogItemId: job.catalogItemId,
            sourceTitle: meta.title,
            sourceTitleAr: meta.titleAr,
            creatorName: meta.creatorName,
            artworkUrl: meta.artworkUrl,
            storageKey: finalStorageKey,
            format: 'video/mp4',
            durationSeconds: recombineResult.durationSeconds,
            fileSizeBytes: BigInt(recombineResult.sizeBytes),
            sampleRate: 44100,
            channels: 2,
            modelPreset: separationResult.model,
            modelVersion: job.modelVersion,
            processingConfig: {
              ...config,
              isVideo: true,
              outputTarget: 'VIDEO',
              width: recombineResult.width,
              height: recombineResult.height,
            },
            isDownloadPermitted: true,
          },
          update: {
            storageKey: finalStorageKey,
            format: 'video/mp4',
            durationSeconds: recombineResult.durationSeconds,
            fileSizeBytes: BigInt(recombineResult.sizeBytes),
            lastAccessedAt: new Date(),
          },
        });

        await this.jobService.completeJob(jobId, asset.id);
        this.logger.log(
          `[Worker] Job ${jobId} (Video) COMPLETED in ${separationResult.elapsedSeconds}s! Asset: ${asset.id}`,
        );
      } else {
        // AUDIO-ONLY EXPORT BRANCH:
        // 5. Intelligent Silence Trimming (compress excessive music gaps > 1.8s down to natural 350ms pauses)
        let finalAudioPath = separationResult.outputPath;
        if (MUSIC_FREE_CONSTANTS.SILENCE_TRIMMING_ENABLED) {
          await this.jobService.updateHeartbeat(
            jobId,
            'Detecting & trimming excessive silence',
            78,
          );
          try {
            const trimResult = await this.silenceTrimmer.trimExcessiveSilence(
              finalAudioPath,
              {
                minGapSeconds: MUSIC_FREE_CONSTANTS.SILENCE_TRIM_MIN_GAP_SECONDS,
                targetPauseSeconds: MUSIC_FREE_CONSTANTS.SILENCE_TRIM_TARGET_PAUSE_SECONDS,
                noiseThresholdDb: MUSIC_FREE_CONSTANTS.SILENCE_TRIM_NOISE_THRESHOLD_DB,
                paddingStartSeconds: MUSIC_FREE_CONSTANTS.SILENCE_TRIM_PADDING_START_SECONDS,
                paddingEndSeconds: MUSIC_FREE_CONSTANTS.SILENCE_TRIM_PADDING_END_SECONDS,
                fadeDurationSeconds: MUSIC_FREE_CONSTANTS.SILENCE_TRIM_FADE_DURATION_SECONDS,
                bitrate: job.outputBitrate || '256k',
                outputDir: tempDir,
              },
            );

            if (trimResult.wasTrimmed && trimResult.outputPath) {
              finalAudioPath = trimResult.outputPath;
              this.logger.log(
                `[Worker] Job ${jobId}: Trimmed ${trimResult.trimmedSilenceSeconds}s of excessive silence across ${trimResult.gapsTrimmedCount} gap(s). Duration: ${trimResult.originalDuration}s -> ${trimResult.trimmedDuration}s`,
              );
            }
          } catch (trimErr: any) {
            this.logger.warn(
              `[Worker] Silence trimming failed non-fatally for job ${jobId}: ${trimErr.message}. Proceeding with original vocal audio.`,
            );
          }
        }

        // 6. Resolve metadata for the asset (and for MP3 ID3 tagging)
        const meta = await this.resolveAssetMetadata(job);

        // 7. Embed Muslim Cave ID3 Tags & Logo Metadata into output MP3 file
        await this.jobService.updateHeartbeat(jobId, 'Embedding Muslim Cave metadata & logo', 85);
        await this.tagOutputFileWithBranding(finalAudioPath, meta);

        // 8. Validate generated output audio
        await this.jobService.updateHeartbeat(jobId, 'Validating vocals output', 92);
        const outputInspection = await this.validator.validateOutputAudio(
          finalAudioPath,
          inputInspection.durationSeconds,
          { allowTrimmed: true },
        );

        // 9. Persist generated vocals to permanent storage
        const finalStorageKey = `vocals/${job.cacheKey}.mp3`;
        const outputBuffer = await fs.promises.readFile(finalAudioPath);
        await this.storage.save(finalStorageKey, outputBuffer);

        // 10. Create or update MusicFreeAsset
        const asset = await this.prisma.musicFreeAsset.upsert({
          where: { cacheKey: job.cacheKey },
          create: {
            cacheKey: job.cacheKey,
            sourceFingerprint: job.sourceFingerprint,
            permissionScope: job.permissionScope,
            sessionTokenHash: job.sessionTokenHash,
            userId: job.userId || null,
            sourceType: job.sourceType,
            sourceCatalogItemId: job.catalogItemId,
            sourceTitle: meta.title,
            sourceTitleAr: meta.titleAr,
            creatorName: meta.creatorName,
            artworkUrl: meta.artworkUrl,
            storageKey: finalStorageKey,
            format: 'audio/mpeg',
            durationSeconds: outputInspection.durationSeconds,
            fileSizeBytes: BigInt(outputInspection.sizeBytes),
            sampleRate: outputInspection.sampleRate,
            channels: outputInspection.channels,
            modelPreset: separationResult.model,
            modelVersion: job.modelVersion,
            processingConfig: job.processingConfig as any,
            isDownloadPermitted: true,
          },
          update: {
            storageKey: finalStorageKey,
            userId: job.userId || undefined,
            durationSeconds: outputInspection.durationSeconds,
            fileSizeBytes: BigInt(outputInspection.sizeBytes),
            sampleRate: outputInspection.sampleRate,
            channels: outputInspection.channels,
            lastAccessedAt: new Date(),
          },
        });

        // 11. Mark job completed
        await this.jobService.completeJob(
          jobId,
          asset.id,
          outputInspection.durationSeconds,
        );
        this.logger.log(
          `[Worker] Job ${jobId} COMPLETED in ${separationResult.elapsedSeconds}s! Asset: ${asset.id}`,
        );
      }

      // 10. Deliver Telegram notification if connected (async, non-blocking)
      try {
        await this.telegramBotService.sendJobCompletionNotification(jobId);
      } catch (notifyErr: any) {
        this.logger.error(
          `Failed to send Telegram notification for job ${jobId}: ${notifyErr.message}`,
        );
      }
    } catch (err: any) {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
      }
      this.logger.error(`[Worker] Error processing job ${jobId}: ${err.message}`, err.stack);
      await this.jobService.failJob(
        jobId,
        err.message,
        String(err.status || err.code || 'WORKER_ERROR'),
      );
    } finally {
      // 10. Clean up temporary files
      try {
        if (fs.existsSync(tempDir)) {
          await fs.promises.rm(tempDir, { recursive: true, force: true });
        }
      } catch (cleanErr: any) {
        this.logger.warn(`Failed to clean temp dir ${tempDir}: ${cleanErr.message}`);
      }
    }
  }

  private async resolveInputPath(
    job: MusicFreeJob,
    tempDir: string,
  ): Promise<{ audioPath: string; videoPath?: string; isVideo: boolean }> {
    if (job.sourceType === MusicFreeSourceType.CATALOG_ITEM && job.catalogItemId) {
      const item = await this.prisma.audioItem.findUnique({
        where: { id: job.catalogItemId },
        include: { audioSource: true },
      });

      if (!item || !item.audioSource) {
        throw new Error(`Catalog item ${job.catalogItemId} or its audio source does not exist`);
      }

      const source = item.audioSource;
      if (source.storageKey) {
        // Resolve from local storage
        const streamResult = await this.storage.getStream(source.storageKey);
        const tempInput = path.join(tempDir, `input_${path.basename(source.storageKey)}`);
        const writeStream = fs.createWriteStream(tempInput);

        await new Promise<void>((resolve, reject) => {
          streamResult.stream.pipe(writeStream);
          streamResult.stream.on('error', reject);
          writeStream.on('finish', () => resolve());
          writeStream.on('error', reject);
        });

        return { audioPath: tempInput, isVideo: false };
      }

      throw new Error(`Catalog item source storage key is missing for item ${job.catalogItemId}`);
    }

    if (
      (job.sourceType === MusicFreeSourceType.DIRECT_UPLOAD ||
        job.sourceType === MusicFreeSourceType.EXTERNAL_URL) &&
      job.inputStorageKey
    ) {
      const streamResult = await this.storage.getStream(job.inputStorageKey);
      const ext = path.extname(job.originalFilename || job.inputStorageKey || '.mp3') || '.mp3';
      const tempInput = path.join(tempDir, `input_stored${ext}`);
      const writeStream = fs.createWriteStream(tempInput);

      await new Promise<void>((resolve, reject) => {
        streamResult.stream.pipe(writeStream);
        streamResult.stream.on('error', reject);
        writeStream.on('finish', () => resolve());
        writeStream.on('error', reject);
      });

      // Check if this stored file contains a video stream
      try {
        const probe = await this.videoProcessor.inspectVideo(tempInput);
        if (probe.hasVideo && probe.hasAudio) {
          const extractedAudio = path.join(tempDir, `extracted_audio_${Date.now()}.mp3`);
          await this.videoProcessor.extractAudioFromVideo(tempInput, extractedAudio);
          return { audioPath: extractedAudio, videoPath: tempInput, isVideo: true };
        }
      } catch {
        // Not a video file, treat as audio
      }

      return { audioPath: tempInput, isVideo: false };
    }

    if (job.sourceType === MusicFreeSourceType.EXTERNAL_URL && !job.inputStorageKey) {
      const externalUrl = (job.processingConfig as any)?.externalUrl;
      if (!externalUrl) {
        throw new Error(`Missing external audio URL in job ${job.id}`);
      }

      const platform = this.socialMediaAudio.detectPlatform(externalUrl);
      const config = (typeof job.processingConfig === 'object' && job.processingConfig ? job.processingConfig : {}) as any;
      const requestedTarget: 'AUDIO' | 'VIDEO' =
        config.outputTarget || (job.outputFormat === 'video/mp4' ? 'VIDEO' : 'AUDIO');

      await this.jobService.updateHeartbeat(job.id, `Extracting media from ${platform}`, 10);
      this.logger.log(
        `[Worker] Extracting media for platform ${platform} from URL: ${externalUrl} (Target: ${requestedTarget})`,
      );

      const extracted = await this.socialMediaAudio.extractMedia(externalUrl, tempDir, requestedTarget);

      if (extracted.hasVideo && extracted.videoPath) {
        // Read video bytes and save to private storage
        const vidBytes = await fs.promises.readFile(extracted.videoPath);
        const vidFingerprint = crypto.createHash('sha256').update(vidBytes).digest('hex');
        const uploadStorageKey = `uploads/${vidFingerprint}.mp4`;
        await this.storage.save(uploadStorageKey, vidBytes);

        // Merge extracted metadata into job processingConfig
        const updatedConfig = {
          ...config,
          extractedTitle: extracted.title,
          extractedUploader: extracted.uploader,
          extractedArtwork: extracted.artworkUrl,
          extractedPlatform: extracted.platform,
          videoWidth: extracted.width,
          videoHeight: extracted.height,
        };

        // Update job with storageKey and extracted metadata
        await this.prisma.musicFreeJob.update({
          where: { id: job.id },
          data: {
            inputStorageKey: uploadStorageKey,
            originalFileSizeBytes: BigInt(vidBytes.length),
            originalDurationSeconds: extracted.durationSeconds > 0 ? extracted.durationSeconds : null,
            originalFilename: `${extracted.title}.mp4`,
            processingConfig: updatedConfig,
          },
        });

        return {
          audioPath: extracted.filePath,
          videoPath: extracted.videoPath,
          isVideo: true,
        };
      }

      // Audio-only source
      const fileBytes = await fs.promises.readFile(extracted.filePath);
      const realFingerprint = crypto.createHash('sha256').update(fileBytes).digest('hex');
      const uploadStorageKey = `uploads/${realFingerprint}.mp3`;
      await this.storage.save(uploadStorageKey, fileBytes);

      // Merge extracted metadata into job processingConfig
      const updatedConfig = {
        ...config,
        extractedTitle: extracted.title,
        extractedUploader: extracted.uploader,
        extractedArtwork: extracted.artworkUrl,
        extractedPlatform: extracted.platform,
      };

      // Update job with storageKey and extracted metadata
      await this.prisma.musicFreeJob.update({
        where: { id: job.id },
        data: {
          inputStorageKey: uploadStorageKey,
          originalFileSizeBytes: BigInt(fileBytes.length),
          originalDurationSeconds: extracted.durationSeconds > 0 ? extracted.durationSeconds : null,
          originalFilename: `${extracted.title}.mp3`,
          processingConfig: updatedConfig,
        },
      });

      return {
        audioPath: extracted.filePath,
        isVideo: false,
      };
    }

    throw new Error(`Unsupported source type or missing audio input for job ${job.id}`);
  }

  private async resolveAssetMetadata(job: MusicFreeJob): Promise<{
    title: string;
    titleAr?: string | null;
    creatorName?: string | null;
    artworkUrl?: string | null;
  }> {
    if (job.sourceType === MusicFreeSourceType.CATALOG_ITEM && job.catalogItemId) {
      const item = await this.prisma.audioItem.findUnique({
        where: { id: job.catalogItemId },
        include: { creator: true },
      });
      if (item) {
        return {
          title: item.title,
          titleAr: item.titleAr,
          creatorName: item.creator?.name || null,
          artworkUrl: item.coverImageUrl || item.creator?.avatarUrl || null,
        };
      }
    }

    const config = job.processingConfig as any;
    const extractedTitle = config?.extractedTitle;
    const extractedUploader = config?.extractedUploader;
    const extractedArtwork = config?.extractedArtwork;
    const customTitle = config?.customTitle;

    const isGenericPlaceholder =
      !customTitle ||
      customTitle.startsWith('Spotify Track') ||
      customTitle.startsWith('YouTube Video') ||
      customTitle.startsWith('Facebook Video') ||
      customTitle.startsWith('Instagram Reel') ||
      customTitle.startsWith('TikTok Sound') ||
      customTitle.startsWith('Twitter / X') ||
      customTitle.startsWith('Online Audio') ||
      customTitle === 'remote_audio' ||
      customTitle === 'online_audio' ||
      customTitle.includes('Audio Stream');

    const finalTitle =
      extractedTitle ||
      (!isGenericPlaceholder ? customTitle : null) ||
      (job.originalFilename ? path.parse(job.originalFilename).name : 'Audio (Music-Free)');

    const rawCreator =
      extractedUploader ||
      (!isGenericPlaceholder && customTitle ? 'Online Creator' : null) ||
      (job.sourceType === MusicFreeSourceType.EXTERNAL_URL ? 'Online Audio' : 'User Upload');

    const brandedCreator = rawCreator.includes('Muslim Cave')
      ? rawCreator
      : `${rawCreator} • Separated by Muslim Cave`;

    return {
      title: finalTitle,
      titleAr: null,
      creatorName: brandedCreator,
      artworkUrl: extractedArtwork || '/brand/symbol-green-badge.png',
    };
  }

  /**
   * Embeds Muslim Cave ID3v2 metadata, copyright notices, and the official logo cover art into the separated MP3 file.
   */
  private async tagOutputFileWithBranding(
    outputPath: string,
    meta: { title: string; creatorName?: string | null; artworkUrl?: string | null },
  ): Promise<void> {
    const tempTagged = `${outputPath}.tagged.mp3`;
    const workspaceRoot = this.findWorkspaceRoot();
    const logoCandidates = [
      path.join(workspaceRoot, 'apps', 'api', 'assets', 'logo.png'),
      path.join(workspaceRoot, 'apps', 'web', 'public', 'favicon-512x512.png'),
      path.join(workspaceRoot, 'apps', 'web', 'public', 'brand', 'symbol-green-badge.png'),
    ];

    let logoPath: string | null = null;
    for (const cand of logoCandidates) {
      if (fs.existsSync(cand)) {
        logoPath = cand;
        break;
      }
    }

    const cleanTitle = `${meta.title} (Vocals Only)`;
    const cleanArtist = meta.creatorName || 'Vocalist • Separated by Muslim Cave';
    const album = 'Muslim Cave — Music-Free Vocals';
    const copyright =
      '© Muslim Cave (https://muslimcave.com). All rights reserved. Isolated human vocal stem (100% music-free).';
    const comment =
      'Vocal stem separated by Muslim Cave. Free of musical instruments for halal, contemplative listening.';

    const args = [
      '-y',
      '-i',
      outputPath,
      ...(logoPath
        ? [
            '-i',
            logoPath,
            '-map',
            '0:a',
            '-map',
            '1:0',
            '-c:v',
            'mjpeg',
            '-metadata:s:v',
            'title=Album cover',
            '-metadata:s:v',
            'comment=Cover (front)',
          ]
        : ['-map', '0:a']),
      '-c:a',
      'copy',
      '-id3v2_version',
      '3',
      '-metadata',
      `title=${cleanTitle}`,
      '-metadata',
      `artist=${cleanArtist}`,
      '-metadata',
      `album=${album}`,
      '-metadata',
      'album_artist=Muslim Cave',
      '-metadata',
      'composer=Muslim Cave AI Stem Separator',
      '-metadata',
      'publisher=Muslim Cave',
      '-metadata',
      `copyright=${copyright}`,
      '-metadata',
      `comment=${comment}`,
      tempTagged,
    ];

    await new Promise<void>((resolve) => {
      const child = spawn('ffmpeg', args);
      child.on('close', async (code: number | null) => {
        if (code === 0 && fs.existsSync(tempTagged)) {
          try {
            await fs.promises.rename(tempTagged, outputPath);
            this.logger.log(
              `[Worker] Successfully tagged MP3 with Muslim Cave metadata and logo: ${outputPath}`,
            );
          } catch (err: any) {
            this.logger.warn(`Failed to replace tagged file: ${err.message}`);
          }
        } else {
          this.logger.warn(`ffmpeg tagging exited with code ${code}. Leaving untagged file intact.`);
          if (fs.existsSync(tempTagged)) {
            try {
              await fs.promises.unlink(tempTagged);
            } catch {}
          }
        }
        resolve();
      });
      child.on('error', (err: any) => {
        this.logger.warn(`ffmpeg tagging process error: ${err.message}`);
        resolve();
      });
    });
  }

  private findWorkspaceRoot(): string {
    let cur = path.resolve(process.cwd());
    while (cur !== path.parse(cur).root) {
      if (fs.existsSync(path.join(cur, 'pnpm-workspace.yaml'))) {
        return cur;
      }
      cur = path.dirname(cur);
    }
    return process.cwd();
  }
}
