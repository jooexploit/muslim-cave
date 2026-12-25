import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker, Job } from 'bullmq';
import { AudioProcessingJobData, AudioProcessingJobResult } from './audio-processing.types';
import { AudioIngestionService } from '../../audio-item/audio-ingestion.service';

@Injectable()
export class AudioProcessingWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AudioProcessingWorkerService.name);
  private worker: Worker<AudioProcessingJobData, AudioProcessingJobResult> | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly ingestionService: AudioIngestionService,
  ) {}

  onModuleInit() {
    const isWorkerEnabled =
      this.configService.get<string>('ENABLE_AUDIO_PROCESSING_WORKER', 'true') === 'true';

    if (!isWorkerEnabled) {
      this.logger.log('AudioProcessingWorkerService disabled via environment configuration.');
      return;
    }

    const redisHost = this.configService.get<string>('REDIS_HOST', 'localhost');
    const redisPort = Number(this.configService.get<number>('REDIS_PORT', 6379)) || 6379;
    const redisPassword = this.configService.get<string>('REDIS_PASSWORD');
    const redisDb = Number(this.configService.get<number>('REDIS_DB', 0)) || 0;

    try {
      this.worker = new Worker<AudioProcessingJobData, AudioProcessingJobResult>(
        'audio-processing',
        async (job: Job<AudioProcessingJobData>): Promise<AudioProcessingJobResult> => {
          this.logger.log(`Processing job ${job.id} (${job.data.jobType}) for source ${job.data.audioSourceId}`);
          const result = await this.ingestionService.ingestSource(job.data.audioSourceId);
          return {
            success: true,
            technicalStatus: result.technicalStatus,
            format: result.format,
            durationSeconds: result.durationSeconds ?? undefined,
            bitrateKbps: result.bitrateKbps ?? undefined,
            fileSizeBytes: result.fileSizeBytes ?? undefined,
            acceptsRanges: result.acceptsRanges,
            notes: result.notes,
          };
        },
        {
          concurrency: 10,
          connection: {
            host: redisHost,
            port: redisPort,
            password: redisPassword || undefined,
            db: redisDb,
            maxRetriesPerRequest: null,
            enableOfflineQueue: false,
          },
        },
      );

      this.worker.on('completed', (job) => {
        this.logger.log(`Completed job ${job.id} for source ${job.data.audioSourceId}`);
      });

      this.worker.on('failed', (job, err) => {
        this.logger.error(`Job ${job?.id} failed for source ${job?.data.audioSourceId}: ${err.message}`);
      });

      this.worker.on('error', (err) => {
        this.logger.warn(`BullMQ worker connection warning: ${err.message}`);
      });

      this.logger.log(`AudioProcessingWorkerService listening on 'audio-processing' queue (concurrency: 10)`);
    } catch (err: any) {
      this.logger.warn(`Failed to initialize BullMQ Worker: ${err.message}`);
      this.worker = null;
    }
  }

  async onModuleDestroy() {
    if (this.worker) {
      try {
        await this.worker.close();
      } catch {}
    }
  }
}
