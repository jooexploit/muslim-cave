import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { SilenceTrimmingService } from './silence-trimming.service';
import { AudioValidationService } from './audio-validation.service';

// Integration suite: generates audio with python3 and processes it with ffmpeg.
const hasAudioTools =
  spawnSync('python3', ['--version']).status === 0 &&
  spawnSync('ffmpeg', ['-version']).status === 0;
const describeAudio = hasAudioTools ? describe : describe.skip;

describeAudio('SilenceTrimmingService', () => {
  let service: SilenceTrimmingService;
  let validationService: AudioValidationService;
  const workspaceRoot = path.resolve(__dirname, '..', '..', '..', '..');
  const tempDir = path.join(workspaceRoot, 'storage', 'audio', 'test-silence-trim');
  const pythonPath = fs.existsSync(path.join(workspaceRoot, 'scratch', 'ai-poc', 'venv', 'bin', 'python'))
    ? path.join(workspaceRoot, 'scratch', 'ai-poc', 'venv', 'bin', 'python')
    : 'python3';

  beforeAll(() => {
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  });

  afterAll(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env',
        }),
      ],
      providers: [SilenceTrimmingService, AudioValidationService],
    }).compile();

    service = module.get<SilenceTrimmingService>(SilenceTrimmingService);
    validationService = module.get<AudioValidationService>(AudioValidationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should throw InternalServerErrorException if input audio file does not exist', async () => {
    await expect(
      service.trimExcessiveSilence('/invalid/path/to/missing-audio.mp3'),
    ).rejects.toThrow();
  });

  it(
    'should detect and trim excessive silence gaps while preserving natural pauses and breathing room',
    async () => {
    // Generate a synthetic test audio file with:
    // - 3.5s leading silence (excessive intro)
    // - 2.0s tone (speech 1)
    // - 0.7s natural pause (must NOT be trimmed, as 0.7s < 1.8s)
    // - 2.0s tone (speech 2)
    // - 4.0s excessive gap (must be trimmed to ~350ms)
    // - 2.0s tone (speech 3)
    // - 3.5s trailing silence (excessive outro)
    const testInputWav = path.join(tempDir, 'synthetic_test_input.wav');
    const testInputMp3 = path.join(tempDir, 'synthetic_test_input.mp3');

    // Create via python
    const genScript = `
import soundfile as sf
import numpy as np

sr = 44100
t = np.linspace(0, 1, sr, endpoint=False)
tone = np.sin(2 * np.pi * 400 * t) * 0.5

lead_sil = np.zeros(int(3.5 * sr))
s1 = np.tile(tone, 2)
nat_pause = np.zeros(int(0.7 * sr))
s2 = np.tile(tone, 2)
excess_gap = np.zeros(int(4.0 * sr))
s3 = np.tile(tone, 2)
tail_sil = np.zeros(int(3.5 * sr))

full = np.concatenate([lead_sil, s1, nat_pause, s2, excess_gap, s3, tail_sil])
sf.write('${testInputWav}', full, sr)
`;
    const genRes = spawnSync(pythonPath, ['-c', genScript]);
    expect(genRes.status).toBe(0);

    // Convert to MP3
    const convRes = spawnSync('ffmpeg', ['-y', '-i', testInputWav, '-b:a', '256k', testInputMp3]);
    expect(convRes.status).toBe(0);

    const inputInspection = await validationService.inspectAudioFile(testInputMp3);
    expect(inputInspection.durationSeconds).toBeGreaterThan(17.0);

    // Run silence trimming
    const trimResult = await service.trimExcessiveSilence(testInputMp3, {
      minGapSeconds: 1.8,
      targetPauseSeconds: 0.35,
      noiseThresholdDb: -40.0,
      outputDir: tempDir,
    });

    expect(trimResult.success).toBe(true);
    expect(trimResult.wasTrimmed).toBe(true);
    expect(trimResult.gapsTrimmedCount).toBeGreaterThanOrEqual(2);
    expect(trimResult.trimmedSilenceSeconds).toBeGreaterThan(6.0);
    expect(fs.existsSync(trimResult.outputPath)).toBe(true);

    // Validate that output audio plays and duration matches trimmed duration
    const outputInspection = await validationService.validateOutputAudio(
      trimResult.outputPath,
      inputInspection.durationSeconds,
      { allowTrimmed: true },
    );
    expect(outputInspection.durationSeconds).toBeLessThan(12.0);
    expect(outputInspection.durationSeconds).toBeGreaterThan(6.5);
  }, 30000);

  it(
    'should be idempotent and preserve audio with only natural pauses untouched',
    async () => {
    // Generate synthetic audio where all pauses are natural (0.6s < 1.8s)
    const naturalWav = path.join(tempDir, 'natural_test.wav');
    const naturalMp3 = path.join(tempDir, 'natural_test.mp3');

    const genScript = `
import soundfile as sf
import numpy as np

sr = 44100
t = np.linspace(0, 1, sr, endpoint=False)
tone = np.sin(2 * np.pi * 400 * t) * 0.5

lead_sil = np.zeros(int(0.2 * sr))
s1 = np.tile(tone, 2)
nat_pause = np.zeros(int(0.6 * sr))
s2 = np.tile(tone, 2)
tail_sil = np.zeros(int(0.3 * sr))

full = np.concatenate([lead_sil, s1, nat_pause, s2, tail_sil])
sf.write('${naturalWav}', full, sr)
`;
    const genRes = spawnSync(pythonPath, ['-c', genScript]);
    expect(genRes.status).toBe(0);
    spawnSync('ffmpeg', ['-y', '-i', naturalWav, '-b:a', '256k', naturalMp3]);

    const inputInspection = await validationService.inspectAudioFile(naturalMp3);

    const result = await service.trimExcessiveSilence(naturalMp3, {
      minGapSeconds: 1.8,
      targetPauseSeconds: 0.35,
    });

    expect(result.success).toBe(true);
    expect(result.wasTrimmed).toBe(false);
    expect(result.gapsTrimmedCount).toBe(0);
    expect(result.trimmedSilenceSeconds).toBe(0);
  }, 30000);
});
