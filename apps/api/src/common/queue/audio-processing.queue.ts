import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { AudioProcessingJobData } from './audio-processing.types';
import { RedisCacheService } from '../cache/redis-cache.service';
import { AudioIngestionService } from '../../audio-item/audio-ingestion.service';

@Injectable()
export class AudioProcessingQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AudioProcessingQueueService.name);
  private queue: Queue<AudioProcessingJobData> | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly ingestionService: AudioIngestionService,
    @Optional() private readonly cacheService?: RedisCacheService,
  ) {}

  onModuleInit() {
    const redisHost = this.configService.get<string>('REDIS_HOST', 'localhost');
    const redisPort = Number(this.configService.get<number>('REDIS_PORT', 6379)) || 6379;
    const redisPassword = this.configService.get<string>('REDIS_PASSWORD');
    const redisDb = Number(this.configService.get<number>('REDIS_DB', 0)) || 0;

    try {
      this.queue = new Queue<AudioProcessingJobData>('audio-processing', {
        connection: {
          host: redisHost,
          port: redisPort,
          password: redisPassword || undefined,
          db: redisDb,
          maxRetriesPerRequest: null,
          enableOfflineQueue: false,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: {
            count: 1000,
            age: 86400,
          },
          removeOnFail: {
            count: 5000,
          },
        },
      });

      this.logger.log(`Initialized BullMQ AudioProcessingQueue connected to Redis at ${redisHost}:${redisPort}`);
    } catch (err: any) {
      this.logger.warn(`BullMQ Queue initialization failed: ${err.message}. Operating in direct async fallback mode.`);
      this.queue = null;
    }
  }

  async onModuleDestroy() {
    if (this.queue) {
      try {
        await this.queue.close();
      } catch {}
    }
  }

  async enqueueProbe(data: AudioProcessingJobData): Promise<string> {
    if (this.queue && this.cacheService?.isCacheOnline()) {
      try {
        const job = await this.queue.add(data.jobType, data);
        return job.id || 'queued';
      } catch (err: any) {
        this.logger.warn(`Failed to enqueue job to BullMQ: ${err.message}. Running asynchronously in-process.`);
      }
    }

    // Direct asynchronous execution fallback
    setImmediate(async () => {
      try {
        await this.ingestionService.ingestSource(data.audioSourceId);
      } catch (err: any) {
        this.logger.error(`Direct fallback ingestion error for source ${data.audioSourceId}: ${err.message}`);
      }
    });

    return 'executed_direct_async';
  }

  async getQueueStats() {
    if (!this.queue) {
      return { status: 'offline', counts: null };
    }

    try {
      const counts = await this.queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
      return { status: 'online', counts };
    } catch {
      return { status: 'unreachable', counts: null };
    }
  }
}
