import { Injectable, Logger, InternalServerErrorException, BadRequestException, NotFoundException } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
import { spawn } from 'child_process';

export interface VideoInspectionResult {
  width: number;
  height: number;
  durationSeconds: number;
  format: string;
  hasAudio: boolean;
  hasVideo: boolean;
  isPortrait: boolean;
  codec: string;
  sizeBytes: number;
}

export interface RecombineVideoOptions {
  sourceVideoPath: string;
  cleanAudioPath: string;
  outputPath: string;
  watermarkPath?: string;
  watermarkOpacity?: number; // Default: 0.65 (65%)
  watermarkScaleRatio?: number; // Default: 0.065 (6.5% of video width)
  crf?: number; // Default: 22
  audioBitrate?: string; // Default: 192k
}

export interface RecombineVideoResult {
  outputPath: string;
  durationSeconds: number;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
}

@Injectable()
export class VideoProcessingService {
  private readonly logger = new Logger(VideoProcessingService.name);
  private readonly defaultLogoPath: string;

  constructor() {
    this.defaultLogoPath = this.resolveOfficialLogoPath();
    this.logger.log(`VideoProcessingService initialized with logo asset: ${this.defaultLogoPath}`);
  }

  private resolveOfficialLogoPath(): string {
    const workspaceRoot = this.findWorkspaceRoot();
    const candidatePaths = [
      path.join(workspaceRoot, 'assets', 'logo.png'),
      path.join(workspaceRoot, 'apps', 'api', 'assets', 'logo.png'),
      path.join(workspaceRoot, 'apps', 'web', 'public', 'brand', 'logo-stacked-on-dark.png'),
      path.join(workspaceRoot, 'apps', 'web', 'public', 'brand', 'logo-horizontal-on-dark.png'),
    ];

    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        return p;
      }
    }

    throw new NotFoundException(
      'Official Muslim Cave logo asset not found. Watermarking cannot proceed without the authentic brand logo.',
    );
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

  /**
   * Inspects a video file and retrieves dimensions, duration, format, and stream availability.
   */
  async inspectVideo(filePath: string): Promise<VideoInspectionResult> {
    if (!fs.existsSync(filePath)) {
      throw new BadRequestException(`Video file does not exist: ${filePath}`);
    }

    return new Promise((resolve, reject) => {
      const args = [
        '-v', 'quiet',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        filePath,
      ];

      const child = spawn('ffprobe', args);
      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', (code) => {
        if (code !== 0) {
          return reject(
            new BadRequestException(`Failed to probe video file: ${stderr.trim()}`),
          );
        }

        try {
          const data = JSON.parse(stdout);
          const videoStream = data.streams?.find(
            (s: any) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1,
          );
          const audioStream = data.streams?.find((s: any) => s.codec_type === 'audio');

          const width = parseInt(videoStream?.width || '0', 10);
          const height = parseInt(videoStream?.height || '0', 10);
          const durationSeconds = parseFloat(
            data.format?.duration || videoStream?.duration || audioStream?.duration || '0',
          );
          const sizeBytes = parseInt(data.format?.size || '0', 10);
          const format = data.format?.format_name || 'mp4';
          const codec = videoStream?.codec_name || 'unknown';

          resolve({
            width,
            height,
            durationSeconds,
            format,
            hasAudio: Boolean(audioStream),
            hasVideo: Boolean(videoStream),
            isPortrait: height > width,
            codec,
            sizeBytes,
          });
        } catch (err: any) {
          reject(new BadRequestException(`Failed to parse video metadata: ${err.message}`));
        }
      });
    });
  }

  /**
   * Extracts audio from a video file as high-quality MP3 for AI vocal separation.
   */
  async extractAudioFromVideo(videoPath: string, outputAudioPath: string): Promise<string> {
    if (!fs.existsSync(videoPath)) {
      throw new BadRequestException(`Source video not found: ${videoPath}`);
    }

    osEnsureDir(path.dirname(outputAudioPath));

    return new Promise((resolve, reject) => {
      const args = [
        '-y',
        '-i', videoPath,
        '-vn',
        '-codec:a', 'libmp3lame',
        '-b:a', '256k',
        outputAudioPath,
      ];

      this.logger.log(`Extracting audio from video: ${path.basename(videoPath)} -> ${path.basename(outputAudioPath)}`);
      const child = spawn('ffmpeg', args);
      let stderr = '';

      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', (code) => {
        if (code !== 0 || !fs.existsSync(outputAudioPath)) {
          return reject(
            new InternalServerErrorException(
              `Failed to extract audio from video (code ${code}): ${stderr.trim()}`,
            ),
          );
        }
        resolve(outputAudioPath);
      });
    });
  }

  /**
   * Recombines original video visuals with clean vocal audio, applying the subtle Muslim Cave watermark.
   * Exports in web- and mobile-optimized MP4 (H.264 High Profile, AAC 192k, faststart).
   */
  async recombineVideoWithCleanAudio(options: RecombineVideoOptions): Promise<RecombineVideoResult> {
    const {
      sourceVideoPath,
      cleanAudioPath,
      outputPath,
      watermarkPath = this.defaultLogoPath,
      watermarkOpacity = 0.65,
      watermarkScaleRatio = 0.065,
      crf = 22,
      audioBitrate = '192k',
    } = options;

    if (!fs.existsSync(sourceVideoPath)) {
      throw new BadRequestException(`Source video file not found: ${sourceVideoPath}`);
    }
    if (!fs.existsSync(cleanAudioPath)) {
      throw new BadRequestException(`Clean audio file not found: ${cleanAudioPath}`);
    }
    if (!fs.existsSync(watermarkPath)) {
      throw new NotFoundException(`Watermark asset file not found: ${watermarkPath}`);
    }

    osEnsureDir(path.dirname(outputPath));

    // Inspect video to calculate proportional watermark scaling
    const inspection = await this.inspectVideo(sourceVideoPath);
    if (!inspection.hasVideo || inspection.width <= 0) {
      throw new BadRequestException('Source file contains no valid video stream to recombine.');
    }

    // Proportional watermark: ~5-7% of video width, bounded between 48px and 220px, even integer
    const targetLogoWidth = Math.max(
      48,
      Math.min(220, Math.round(inspection.width * watermarkScaleRatio)),
    ) & ~1;

    // Filtergraph:
    // [2:v] is watermark -> scale to targetLogoWidth -> format rgba -> colorchannelmixer opacity
    // [0:v] is main video -> overlay watermark in bottom-right with 4% margin
    const filterComplex = [
      `[2:v]scale=${targetLogoWidth}:-1,format=rgba,colorchannelmixer=aa=${watermarkOpacity}[wm]`,
      `[0:v][wm]overlay=x=W-w-(W*0.04):y=H-h-(H*0.04):format=auto[vout]`,
    ].join(';');

    const args = [
      '-y',
      '-i', sourceVideoPath,
      '-i', cleanAudioPath,
      '-i', watermarkPath,
      '-filter_complex', filterComplex,
      '-map', '[vout]',
      '-map', '1:a',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', String(crf),
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', audioBitrate,
      '-ar', '44100',
      '-movflags', '+faststart',
      outputPath,
    ];

    this.logger.log(
      `Recombining video with watermark: input=${path.basename(sourceVideoPath)}, targetWidth=${inspection.width}px, logoWidth=${targetLogoWidth}px`,
    );

    return new Promise((resolve, reject) => {
      const child = spawn('ffmpeg', args);
      let stderr = '';

      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('error', (err) => {
        reject(
          new InternalServerErrorException(
            `Failed to start FFmpeg video reconstruction process: ${err.message}`,
          ),
        );
      });

      child.on('close', async (code) => {
        if (code !== 0 || !fs.existsSync(outputPath)) {
          this.logger.error(`FFmpeg video recombine failed (code ${code}): ${stderr.trim()}`);
          return reject(
            new InternalServerErrorException(
              `Video reconstruction and watermarking failed: ${stderr.trim().split('\n').pop()}`,
            ),
          );
        }

        try {
          const outInspection = await this.inspectVideo(outputPath);
          resolve({
            outputPath,
            durationSeconds: outInspection.durationSeconds,
            width: outInspection.width,
            height: outInspection.height,
            sizeBytes: outInspection.sizeBytes,
            format: 'video/mp4',
          });
        } catch (inspectErr: any) {
          reject(inspectErr);
        }
      });
    });
  }
}

function osEnsureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
