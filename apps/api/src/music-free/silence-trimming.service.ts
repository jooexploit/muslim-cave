import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import * as fs from 'fs';
import { spawn } from 'child_process';
import { MUSIC_FREE_CONSTANTS } from './music-free.constants';

export interface SilenceTrimOptions {
  minGapSeconds?: number;
  targetPauseSeconds?: number;
  noiseThresholdDb?: number;
  paddingStartSeconds?: number;
  paddingEndSeconds?: number;
  fadeDurationSeconds?: number;
  bitrate?: string;
  outputDir?: string;
}

export interface SilenceTrimResult {
  success: boolean;
  wasTrimmed: boolean;
  reason: string;
  originalDuration: number;
  trimmedDuration: number;
  trimmedSilenceSeconds: number;
  gapsTrimmedCount: number;
  outputPath: string;
}

@Injectable()
export class SilenceTrimmingService {
  private readonly logger = new Logger(SilenceTrimmingService.name);
  private readonly pythonExecutable: string;
  private readonly scriptPath: string;

  constructor(private readonly configService: ConfigService) {
    this.pythonExecutable = this.resolvePythonExecutable();
    this.scriptPath = this.resolveScriptPath();
    this.logger.log(
      `SilenceTrimmingService initialized with Python: ${this.pythonExecutable}, Script: ${this.scriptPath}`,
    );
  }

  private resolvePythonExecutable(): string {
    const configured = this.configService.get<string>('PYTHON_EXECUTABLE') ||
      this.configService.get<string>('SEPARATION_PYTHON_PATH');
    if (configured && fs.existsSync(configured)) {
      return configured;
    }

    const workspaceRoot = this.findWorkspaceRoot();
    const venvPython = path.join(workspaceRoot, 'scratch', 'ai-poc', 'venv', 'bin', 'python');
    if (fs.existsSync(venvPython)) {
      return venvPython;
    }

    const localPy = '/home/jooexploit/.local/bin/python3.11';
    if (fs.existsSync(localPy)) {
      return localPy;
    }

    return 'python3';
  }

  private resolveScriptPath(): string {
    const workspaceRoot = this.findWorkspaceRoot();
    const script = path.join(workspaceRoot, 'apps', 'api', 'scripts', 'trim-silence.py');
    if (fs.existsSync(script)) {
      return script;
    }
    return path.join(workspaceRoot, 'scripts', 'trim-silence.py');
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
   * Intelligently detects and trims excessive silence from separated vocal audio
   * while preserving natural speech pauses, breathing room, and intentional pauses.
   */
  async trimExcessiveSilence(
    inputPath: string,
    options?: SilenceTrimOptions,
  ): Promise<SilenceTrimResult> {
    if (!fs.existsSync(inputPath)) {
      throw new InternalServerErrorException(
        `Input audio file for silence trimming does not exist: ${inputPath}`,
      );
    }

    const minGap = options?.minGapSeconds ?? MUSIC_FREE_CONSTANTS.SILENCE_TRIM_MIN_GAP_SECONDS;
    const targetPause = options?.targetPauseSeconds ?? MUSIC_FREE_CONSTANTS.SILENCE_TRIM_TARGET_PAUSE_SECONDS;
    const noiseThreshold = options?.noiseThresholdDb ?? MUSIC_FREE_CONSTANTS.SILENCE_TRIM_NOISE_THRESHOLD_DB;
    const paddingStart = options?.paddingStartSeconds ?? MUSIC_FREE_CONSTANTS.SILENCE_TRIM_PADDING_START_SECONDS;
    const paddingEnd = options?.paddingEndSeconds ?? MUSIC_FREE_CONSTANTS.SILENCE_TRIM_PADDING_END_SECONDS;
    const fadeDuration = options?.fadeDurationSeconds ?? MUSIC_FREE_CONSTANTS.SILENCE_TRIM_FADE_DURATION_SECONDS;
    const bitrate = options?.bitrate ?? MUSIC_FREE_CONSTANTS.DEFAULT_OUTPUT_BITRATE;

    const outputDir = options?.outputDir ?? path.dirname(inputPath);
    const parsed = path.parse(inputPath);
    const outputPath = path.join(outputDir, `${parsed.name}_trimmed${parsed.ext || '.mp3'}`);

    const args = [
      this.scriptPath,
      '--input', inputPath,
      '--output', outputPath,
      '--min-gap', String(minGap),
      '--target-pause', String(targetPause),
      '--noise-threshold', String(noiseThreshold),
      '--padding-start', String(paddingStart),
      '--padding-end', String(paddingEnd),
      '--fade-duration', String(fadeDuration),
      '--bitrate', bitrate,
    ];

    this.logger.log(
      `Running intelligent silence trimming: file=${path.basename(inputPath)}, minGap=${minGap}s, targetPause=${targetPause}s`,
    );

    return new Promise((resolve, reject) => {
      let stdout = '';
      let stderr = '';

      const child = spawn(this.pythonExecutable, args, {
        cwd: path.dirname(this.scriptPath),
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
        },
      });

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString();
      });

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });

      child.on('error', (err) => {
        this.logger.error(`Silence trimming subprocess error: ${err.message}`, err.stack);
        reject(
          new InternalServerErrorException(
            `Failed to start silence trimming subprocess: ${err.message}`,
          ),
        );
      });

      child.on('close', (code) => {
        if (code !== 0) {
          this.logger.error(
            `Silence trimming process failed with code ${code}. Stderr: ${stderr.trim()}`,
          );
          // Return non-trimmed fallback instead of aborting whole job if trimming fails non-fatally
          return resolve({
            success: true,
            wasTrimmed: false,
            reason: `Trimming process exited with code ${code}, falling back to original`,
            originalDuration: 0,
            trimmedDuration: 0,
            trimmedSilenceSeconds: 0,
            gapsTrimmedCount: 0,
            outputPath: inputPath,
          });
        }

        try {
          const lines = stdout.trim().split('\n');
          const jsonLine = lines[lines.length - 1];
          const raw = JSON.parse(jsonLine);
          const result: SilenceTrimResult = {
            success: Boolean(raw.success),
            wasTrimmed: Boolean(raw.was_trimmed ?? raw.wasTrimmed),
            reason: String(raw.reason ?? ''),
            originalDuration: Number(raw.original_duration ?? raw.originalDuration ?? 0),
            trimmedDuration: Number(raw.trimmed_duration ?? raw.trimmedDuration ?? 0),
            trimmedSilenceSeconds: Number(raw.trimmed_silence_seconds ?? raw.trimmedSilenceSeconds ?? 0),
            gapsTrimmedCount: Number(raw.gaps_trimmed_count ?? raw.gapsTrimmedCount ?? 0),
            outputPath: String(raw.output_path ?? raw.outputPath ?? inputPath),
          };

          if (!result.success) {
            this.logger.warn(`Silence trimming reported non-success: ${result.reason}`);
            return resolve({
              success: true,
              wasTrimmed: false,
              reason: result.reason || 'Trimming failed gracefully',
              originalDuration: result.originalDuration || 0,
              trimmedDuration: result.trimmedDuration || 0,
              trimmedSilenceSeconds: 0,
              gapsTrimmedCount: 0,
              outputPath: inputPath,
            });
          }

          if (result.wasTrimmed) {
            this.logger.log(
              `Silence trimming completed: reduced by ${result.trimmedSilenceSeconds}s (${result.gapsTrimmedCount} gaps). New duration: ${result.trimmedDuration}s`,
            );
          } else {
            this.logger.log(
              `Silence trimming skipped: ${result.reason}. Duration unchanged (${result.originalDuration}s).`,
            );
          }

          resolve(result);
        } catch (parseErr: any) {
          this.logger.error(
            `Failed to parse silence trimming output: ${parseErr.message}. Output was: ${stdout}`,
          );
          resolve({
            success: true,
            wasTrimmed: false,
            reason: 'Failed to parse JSON result, keeping original audio',
            originalDuration: 0,
            trimmedDuration: 0,
            trimmedSilenceSeconds: 0,
            gapsTrimmedCount: 0,
            outputPath: inputPath,
          });
        }
      });
    });
  }
}
