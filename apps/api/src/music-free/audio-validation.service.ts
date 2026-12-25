import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import { spawn } from 'child_process';
import {
  MUSIC_FREE_CONSTANTS,
  AUDIO_SIGNATURES,
} from './music-free.constants';

export interface AudioInspectionResult {
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  format: string;
  bitrateKbps: number;
  sizeBytes: number;
}

@Injectable()
export class AudioValidationService {
  private readonly logger = new Logger(AudioValidationService.name);

  /**
   * Verifies file signature magic bytes to prevent MIME spoofing.
   */
  validateMagicBytes(buffer: Buffer): boolean {
    if (!buffer || buffer.length < 12) {
      return false;
    }

    for (const sig of AUDIO_SIGNATURES) {
      if (buffer.length < sig.offset + sig.magic.length) continue;
      let match = true;
      for (let i = 0; i < sig.magic.length; i++) {
        if (buffer[sig.offset + i] !== sig.magic[i]) {
          match = false;
          break;
        }
      }
      if (match) {
        return true;
      }
    }

    return false;
  }

  /**
   * Executes ffprobe to inspect audio stream properties.
   */
  async inspectAudioFile(filePath: string): Promise<AudioInspectionResult> {
    if (!fs.existsSync(filePath)) {
      throw new BadRequestException(`Audio file does not exist: ${filePath}`);
    }

    return new Promise((resolve, reject) => {
      const ffprobe = spawn('ffprobe', [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ]);

      let stdout = '';
      let stderr = '';

      ffprobe.stdout.on('data', (chunk) => {
        stdout += chunk;
      });

      ffprobe.stderr.on('data', (chunk) => {
        stderr += chunk;
      });

      ffprobe.on('close', (code) => {
        if (code !== 0) {
          this.logger.error(`ffprobe failed with code ${code}: ${stderr}`);
          return reject(
            new BadRequestException(
              'Failed to parse or inspect audio file. File may be corrupted or unsupported.',
            ),
          );
        }

        try {
          const data = JSON.parse(stdout);
          const streams = data.streams || [];
          const audioStream = streams.find(
            (s: any) => s.codec_type === 'audio',
          );

          if (!audioStream) {
            return reject(
              new BadRequestException(
                'No valid audio stream detected in the provided file.',
              ),
            );
          }

          const durationSeconds = parseFloat(
            data.format?.duration || audioStream.duration || '0',
          );
          const sampleRate = parseInt(audioStream.sample_rate || '0', 10);
          const channels = parseInt(audioStream.channels || '0', 10);
          const format = data.format?.format_name || audioStream.codec_name;
          const bitrateKbps = Math.round(
            parseInt(data.format?.bit_rate || '0', 10) / 1000,
          );
          const sizeBytes = parseInt(data.format?.size || '0', 10);

          resolve({
            durationSeconds,
            sampleRate,
            channels,
            format,
            bitrateKbps,
            sizeBytes,
          });
        } catch (err: any) {
          reject(
            new BadRequestException(
              `Failed to parse audio metadata: ${err.message}`,
            ),
          );
        }
      });
    });
  }

  /**
   * Validates input source constraints (duration, size, readability).
   */
  async validateInputAudio(
    filePath: string,
    fileBufferHeader?: Buffer,
  ): Promise<AudioInspectionResult> {
    if (fileBufferHeader && !this.validateMagicBytes(fileBufferHeader)) {
      throw new BadRequestException(
        'Invalid media file signature. Only authentic audio and video formats (MP3, WAV, FLAC, OGG, M4A, MP4, MOV, WebM) are permitted.',
      );
    }

    const stats = await fs.promises.stat(filePath);
    if (stats.size > MUSIC_FREE_CONSTANTS.MAX_UPLOAD_SIZE_BYTES) {
      throw new BadRequestException(
        `Audio file exceeds maximum upload size of ${MUSIC_FREE_CONSTANTS.MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)}MB`,
      );
    }

    if (stats.size < 1024) {
      throw new BadRequestException(
        'Audio file is too small or empty to be valid audio content.',
      );
    }

    const inspection = await this.inspectAudioFile(filePath);

    if (inspection.durationSeconds <= 0) {
      throw new BadRequestException('Audio file duration is zero or invalid.');
    }

    if (
      inspection.durationSeconds >
      MUSIC_FREE_CONSTANTS.MAX_AUDIO_DURATION_SECONDS
    ) {
      throw new BadRequestException(
        `Audio duration (${Math.round(inspection.durationSeconds)}s) exceeds allowed limit of ${MUSIC_FREE_CONSTANTS.MAX_AUDIO_DURATION_SECONDS}s.`,
      );
    }

    return inspection;
  }

  /**
   * Validates generated vocals-only output file.
   */
  async validateOutputAudio(
    outputPath: string,
    expectedDurationSeconds: number,
    options?: { allowTrimmed?: boolean },
  ): Promise<AudioInspectionResult> {
    if (!fs.existsSync(outputPath)) {
      throw new BadRequestException(
        'Generated output audio file was not found on disk.',
      );
    }

    const stats = await fs.promises.stat(outputPath);
    if (stats.size < 2048) {
      throw new BadRequestException(
        'Generated vocals file is truncated or empty.',
      );
    }

    const inspection = await this.inspectAudioFile(outputPath);

    if (options?.allowTrimmed) {
      if (inspection.durationSeconds <= 0) {
        throw new BadRequestException('Generated vocal file duration is zero.');
      }
      if (
        inspection.durationSeconds > expectedDurationSeconds + 2.0 &&
        expectedDurationSeconds > 0
      ) {
        throw new BadRequestException(
          `Generated vocal file duration (${inspection.durationSeconds}s) unexpectedly exceeds source duration (${expectedDurationSeconds}s).`,
        );
      }
      if (inspection.durationSeconds < expectedDurationSeconds) {
        this.logger.log(
          `Validated trimmed vocal audio: original=${expectedDurationSeconds}s -> trimmed=${inspection.durationSeconds}s (saved ${(expectedDurationSeconds - inspection.durationSeconds).toFixed(2)}s)`,
        );
      }
    } else {
      // Verify duration is within 1.5 seconds of source
      const diff = Math.abs(inspection.durationSeconds - expectedDurationSeconds);
      if (diff > 1.5 && expectedDurationSeconds > 0) {
        this.logger.warn(
          `Duration difference detected: source=${expectedDurationSeconds}s, output=${inspection.durationSeconds}s`,
        );
        if (diff > 5.0) {
          throw new BadRequestException(
            `Generated vocal file duration (${inspection.durationSeconds}s) differs excessively from source (${expectedDurationSeconds}s).`,
          );
        }
      }
    }

    return inspection;
  }
}
