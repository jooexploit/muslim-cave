import { Injectable, Logger, NotFoundException, Inject } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TechnicalSourceStatus, AudioSourceType } from '@prisma/client';
import { fetchAudioSampleWithSsrf } from '../common/security/ssrf.validator';
import { AudioMetadataInspector } from './audio-metadata.inspector';
import { StorageService, STORAGE_SERVICE } from '../storage/storage.interface';

export interface IngestionResult {
  audioSourceId: string;
  sourceType: AudioSourceType;
  technicalStatus: TechnicalSourceStatus;
  format: string;
  durationSeconds: number | null;
  bitrateKbps: number | null;
  fileSizeBytes: string | null;
  acceptsRanges: boolean;
  notes: string;
}

@Injectable()
export class AudioIngestionService {
  private readonly logger = new Logger(AudioIngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storageService: StorageService,
  ) {}

  /**
   * Validates and ingests an audio source (either EXTERNAL_URL or DIRECT_UPLOAD)
   * without loading or downloading the entire audio file into memory.
   */
  async ingestSource(audioSourceId: string): Promise<IngestionResult> {
    const source = await this.prisma.audioSource.findUnique({
      where: { id: audioSourceId },
    });

    if (!source) {
      throw new NotFoundException(`AudioSource with id "${audioSourceId}" not found`);
    }

    this.logger.log(`Starting ingestion check for source ${audioSourceId} (type: ${source.sourceType})`);

    let technicalStatus: TechnicalSourceStatus = TechnicalSourceStatus.UNAVAILABLE;
    let format = source.format || 'audio/mpeg';
    let durationSeconds = source.durationSeconds;
    let bitrateKbps = source.bitrateKbps;
    let fileSizeBytes = source.fileSizeBytes;
    let acceptsRanges = source.acceptsRanges ?? false;
    let notes = '';

    try {
      if (source.sourceType === AudioSourceType.DIRECT_UPLOAD) {
        if (!source.storageKey) {
          throw new Error('DIRECT_UPLOAD source requires a valid storageKey');
        }

        const directResult = await this.inspectDirectFile(source.storageKey);
        technicalStatus = directResult.technicalStatus;
        format = directResult.format;
        durationSeconds = directResult.durationSeconds ?? durationSeconds;
        bitrateKbps = directResult.bitrateKbps ?? bitrateKbps;
        fileSizeBytes = directResult.fileSizeBytes ?? fileSizeBytes;
        acceptsRanges = directResult.acceptsRanges;
        notes = directResult.notes;
      } else if (source.sourceType === AudioSourceType.EXTERNAL_URL) {
        if (!source.externalUrl) {
          throw new Error('EXTERNAL_URL source requires a valid externalUrl');
        }

        const remoteResult = await this.inspectExternalUrl(source.externalUrl);
        technicalStatus = remoteResult.technicalStatus;
        format = remoteResult.format;
        durationSeconds = remoteResult.durationSeconds ?? durationSeconds;
        bitrateKbps = remoteResult.bitrateKbps ?? bitrateKbps;
        fileSizeBytes = remoteResult.fileSizeBytes ?? fileSizeBytes;
        acceptsRanges = remoteResult.acceptsRanges;
        notes = remoteResult.notes;
      }
    } catch (err) {
      technicalStatus = TechnicalSourceStatus.UNAVAILABLE;
      notes = `Ingestion error: ${err instanceof Error ? err.message : String(err)}`;
      this.logger.warn(`Ingestion failed for source ${audioSourceId}: ${notes}`);
    }

    // Persist updated technical state
    const updated = await this.prisma.audioSource.update({
      where: { id: audioSourceId },
      data: {
        technicalStatus,
        format,
        durationSeconds,
        bitrateKbps,
        fileSizeBytes,
        acceptsRanges,
        lastTechnicalCheckAt: new Date(),
        technicalNotes: notes,
      },
    });

    return {
      audioSourceId: updated.id,
      sourceType: updated.sourceType,
      technicalStatus: updated.technicalStatus,
      format: updated.format,
      durationSeconds: updated.durationSeconds,
      bitrateKbps: updated.bitrateKbps,
      fileSizeBytes: updated.fileSizeBytes?.toString() ?? null,
      acceptsRanges: updated.acceptsRanges ?? false,
      notes,
    };
  }

  async inspectDirectFile(storageKey: string): Promise<{
    technicalStatus: TechnicalSourceStatus;
    format: string;
    durationSeconds: number | null;
    bitrateKbps: number | null;
    fileSizeBytes: bigint | null;
    acceptsRanges: boolean;
    notes: string;
  }> {
    const exists = await this.storageService.exists(storageKey);
    if (!exists) {
      return {
        technicalStatus: TechnicalSourceStatus.UNAVAILABLE,
        format: 'audio/mpeg',
        durationSeconds: null,
        bitrateKbps: null,
        fileSizeBytes: null,
        acceptsRanges: false,
        notes: `Direct upload storage key "${storageKey}" was not found in storage`,
      };
    }

    const stats = await this.storageService.getStats(storageKey);
    let sampleBuffer = await this.storageService.readBytes(storageKey, 65536, 0);

    if (
      sampleBuffer.length >= 10 &&
      sampleBuffer[0] === 0x49 &&
      sampleBuffer[1] === 0x44 &&
      sampleBuffer[2] === 0x33
    ) {
      const id3Size =
        ((sampleBuffer[6] & 0x7f) << 21) |
        ((sampleBuffer[7] & 0x7f) << 14) |
        ((sampleBuffer[8] & 0x7f) << 7) |
        (sampleBuffer[9] & 0x7f);
      const tagEnd = id3Size + 10;
      if (sampleBuffer.length < tagEnd + 4096 && stats.size > tagEnd) {
        const frameBuffer = await this.storageService.readBytes(storageKey, 8192, tagEnd);
        sampleBuffer = Buffer.concat([sampleBuffer, frameBuffer]);
      }
    }

    const inspection = AudioMetadataInspector.inspect(sampleBuffer, stats.size);

    if (!inspection.isAudio) {
      return {
        technicalStatus: TechnicalSourceStatus.DEGRADED,
        format: inspection.format ?? stats.mimeType ?? 'audio/mpeg',
        durationSeconds: null,
        bitrateKbps: null,
        fileSizeBytes: BigInt(stats.size),
        acceptsRanges: true,
        notes: `Audio verification rejected: ${inspection.notes}`,
      };
    }

    return {
      technicalStatus: TechnicalSourceStatus.HEALTHY,
      format: inspection.format ?? stats.mimeType ?? 'audio/mpeg',
      durationSeconds: inspection.durationSeconds ?? null,
      bitrateKbps: inspection.bitrateKbps ?? null,
      fileSizeBytes: BigInt(stats.size),
      acceptsRanges: true,
      notes: `Direct upload verified: ${inspection.notes}`,
    };
  }

  async inspectExternalUrl(externalUrl: string): Promise<{
    technicalStatus: TechnicalSourceStatus;
    format: string;
    durationSeconds: number | null;
    bitrateKbps: number | null;
    fileSizeBytes: bigint | null;
    acceptsRanges: boolean;
    notes: string;
  }> {
    const sampleResult = await fetchAudioSampleWithSsrf(externalUrl, 65536);

    if (!sampleResult.isReachable || !sampleResult.sampleBuffer) {
      return {
        technicalStatus: TechnicalSourceStatus.UNAVAILABLE,
        format: 'audio/mpeg',
        durationSeconds: null,
        bitrateKbps: null,
        fileSizeBytes: null,
        acceptsRanges: false,
        notes: `Remote source unreachable: ${sampleResult.error || `HTTP ${sampleResult.statusCode}`}`,
      };
    }

    const inspection = AudioMetadataInspector.inspect(
      sampleResult.sampleBuffer,
      sampleResult.totalSizeBytes,
    );

    if (!inspection.isAudio) {
      return {
        technicalStatus: TechnicalSourceStatus.DEGRADED,
        format: inspection.format ?? sampleResult.contentType ?? 'audio/mpeg',
        durationSeconds: null,
        bitrateKbps: null,
        fileSizeBytes: sampleResult.totalSizeBytes ?? null,
        acceptsRanges: sampleResult.acceptsRanges,
        notes: `Audio verification rejected: ${inspection.notes}`,
      };
    }

    return {
      technicalStatus: TechnicalSourceStatus.HEALTHY,
      format: inspection.format ?? sampleResult.contentType ?? 'audio/mpeg',
      durationSeconds: inspection.durationSeconds ?? null,
      bitrateKbps: inspection.bitrateKbps ?? null,
      fileSizeBytes: sampleResult.totalSizeBytes ?? null,
      acceptsRanges: sampleResult.acceptsRanges,
      notes: `Remote source verified: ${inspection.notes} (Ranges: ${sampleResult.acceptsRanges ? 'supported' : 'unsupported'})`,
    };
  }
}
