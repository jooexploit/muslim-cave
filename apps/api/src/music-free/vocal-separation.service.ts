import { Injectable, Logger, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import * as fs from 'fs';
import { spawn, ChildProcess } from 'child_process';
import { MUSIC_FREE_CONSTANTS } from './music-free.constants';

export interface SeparationExecutionOptions {
  inputPath: string;
  outputDir: string;
  modelPreset?: string;
  outputFormat?: string;
  outputBitrate?: string;
  onProgress?: (percent: number, etaText: string) => void;
  signal?: AbortSignal;
}

export interface SeparationExecutionResult {
  outputFile: string;
  outputPath: string;
  duration: number;
  sizeBytes: number;
  sampleRate: number;
  channels: number;
  codec: string;
  elapsedSeconds: number;
  model: string;
}

@Injectable()
export class VocalSeparationService {
  private readonly logger = new Logger(VocalSeparationService.name);
  private readonly pythonExecutable: string;
  private readonly scriptPath: string;
  private readonly modelsDir: string;

  constructor(private readonly configService: ConfigService) {
    this.pythonExecutable = this.resolvePythonExecutable();
    this.scriptPath = this.resolveScriptPath();
    this.modelsDir = this.resolveModelsDir();
    this.logger.log(
      `VocalSeparationService initialized with Python: ${this.pythonExecutable}, Script: ${this.scriptPath}, Models: ${this.modelsDir}`,
    );
  }

  private resolvePythonExecutable(): string {
    const configured = this.configService.get<string>('PYTHON_EXECUTABLE') ||
      this.configService.get<string>('SEPARATION_PYTHON_PATH');
    if (configured && fs.existsSync(configured)) {
      return configured;
    }

    // Check virtualenv in repo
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
    const script = path.join(workspaceRoot, 'apps', 'api', 'scripts', 'separate-audio.py');
    if (fs.existsSync(script)) {
      return script;
    }
    return path.join(workspaceRoot, 'scripts', 'separate-audio.py');
  }

  private resolveModelsDir(): string {
    const configured = this.configService.get<string>('STORAGE_MODELS_DIR') ||
      this.configService.get<string>('SEPARATION_MODEL_CACHE_DIR');
    if (configured) {
      const resolved = path.resolve(configured);
      if (!fs.existsSync(resolved)) fs.mkdirSync(resolved, { recursive: true });
      return resolved;
    }

    const workspaceRoot = this.findWorkspaceRoot();
    const scratchModels = path.join(workspaceRoot, 'scratch', 'ai-poc', 'models');
    if (fs.existsSync(scratchModels)) {
      return scratchModels;
    }

    const defaultDir = path.join(workspaceRoot, 'storage', 'models');
    if (!fs.existsSync(defaultDir)) fs.mkdirSync(defaultDir, { recursive: true });
    return defaultDir;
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
   * Executes audio separation in an isolated subprocess.
   */
  async separateVocals(
    options: SeparationExecutionOptions,
  ): Promise<SeparationExecutionResult> {
    const {
      inputPath,
      outputDir,
      modelPreset = MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
      outputFormat = 'MP3',
      outputBitrate = MUSIC_FREE_CONSTANTS.DEFAULT_OUTPUT_BITRATE,
    } = options;

    if (!fs.existsSync(inputPath)) {
      throw new InternalServerErrorException(
        `Input audio file for separation does not exist: ${inputPath}`,
      );
    }

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    this.logger.log(
      `Starting vocal separation: input=${path.basename(inputPath)}, model=${modelPreset}, format=${outputFormat}`,
    );

    return new Promise((resolve, reject) => {
      const args = [
        this.scriptPath,
        '--input',
        inputPath,
        '--output-dir',
        outputDir,
        '--models-dir',
        this.modelsDir,
        '--model',
        modelPreset,
        '--output-format',
        outputFormat,
        '--output-bitrate',
        outputBitrate,
      ];

      const child: ChildProcess = spawn(this.pythonExecutable, args, {
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
        },
      });

      let stdout = '';
      let stderr = '';

      const timeoutTimer = setTimeout(() => {
        this.logger.error(
          `Vocal separation subprocess timed out after ${MUSIC_FREE_CONSTANTS.PROCESSING_TIMEOUT_MS}ms. Terminating.`,
        );
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 2000);
        reject(
          new InternalServerErrorException(
            'Audio separation timed out. Processing limit exceeded.',
          ),
        );
      }, MUSIC_FREE_CONSTANTS.PROCESSING_TIMEOUT_MS);

      let abortedByUser = false;
      const onAbort = () => {
        abortedByUser = true;
        this.logger.warn('Vocal separation aborted because job was cancelled.');
        clearTimeout(timeoutTimer);
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 1500);
        reject(new InternalServerErrorException('Audio separation cancelled by user.'));
      };
      if (options.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr?.on('data', (data) => {
        const str = data.toString();
        stderr += str;

        // Parse tqdm progress, e.g. " 71%|███████   | 32/45 [04:39<01:53,  8.77s/it]"
        const match = str.match(/(\d+)%\|.*\[.*?<(\d+:\d+)/);
        if (match && options.onProgress) {
          const percent = parseInt(match[1], 10);
          const eta = match[2];
          try {
            options.onProgress(percent, eta);
          } catch {
            // Ignore error from progress callback
          }
        }
      });

      child.on('close', (code) => {
        clearTimeout(timeoutTimer);
        options.signal?.removeEventListener('abort', onAbort);
        if (abortedByUser) return;

        if (code !== 0) {
          this.logger.error(
            `Separation process exited with code ${code}. Stderr: ${stderr}, Stdout: ${stdout}`,
          );

          // Try parsing stdout for error json
          try {
            const parsed = JSON.parse(stdout.trim());
            if (parsed.error) {
              return reject(new InternalServerErrorException(parsed.error));
            }
          } catch {
            // Ignore parse error
          }

          return reject(
            new InternalServerErrorException(
              `AI audio separation failed (exit code ${code}).`,
            ),
          );
        }

        try {
          const lines = stdout.trim().split('\n');
          const lastLine = lines[lines.length - 1];
          const result = JSON.parse(lastLine);

          if (!result.success) {
            return reject(
              new InternalServerErrorException(
                result.error || 'Separation failed',
              ),
            );
          }

          resolve({
            outputFile: result.output_file,
            outputPath: result.output_path,
            duration: result.duration,
            sizeBytes: result.size_bytes,
            sampleRate: result.sample_rate,
            channels: result.channels,
            codec: result.codec,
            elapsedSeconds: result.elapsed_seconds,
            model: result.model,
          });
        } catch (err: any) {
          this.logger.error(`Failed to parse separator output: ${stdout}`);
          reject(
            new InternalServerErrorException(
              `Invalid output returned by separator engine: ${err.message}`,
            ),
          );
        }
      });
    });
  }

  /**
   * Downloads remote audio stream using yt-dlp with android player client fallback.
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
        '--force-ipv4',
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
        reject(new BadRequestException('Downloading audio from web timed out after 120 seconds.'));
      }, 120000);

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
            const lines = stdout.trim().split('\n');
            meta = JSON.parse(lines[0]);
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
}
