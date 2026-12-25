import { VideoProcessingService } from './video-processing.service';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { spawn, spawnSync } from 'child_process';

// Integration suite: probes/renders real video with ffmpeg/ffprobe.
const hasFfmpeg =
  spawnSync('ffmpeg', ['-version']).status === 0 &&
  spawnSync('ffprobe', ['-version']).status === 0;
const describeVideo = hasFfmpeg ? describe : describe.skip;

describeVideo('VideoProcessingService', () => {
  let service: VideoProcessingService;
  const tempDir = path.join(os.tmpdir(), `video_test_${Date.now()}`);

  beforeAll(async () => {
    service = new VideoProcessingService();
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  });

  afterAll(async () => {
    if (fs.existsSync(tempDir)) {
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    }
  });

  it('should be defined and resolve official logo path', () => {
    expect(service).toBeDefined();
    expect(fs.existsSync(service['defaultLogoPath'])).toBe(true);
  });

  it('should inspect and probe video dimensions, format, and streams', async () => {
    const videoPath = path.join(tempDir, 'test_landscape.mp4');

    // Create a 2-second 640x360 synthetic test video with audio using ffmpeg
    await new Promise<void>((resolve, reject) => {
      const child = spawn('ffmpeg', [
        '-y',
        '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=24',
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
        '-t', '2',
        '-c:v', 'libx264', '-preset', 'ultrafast',
        '-c:a', 'aac',
        videoPath,
      ]);
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Failed to generate test video: code ${code}`));
      });
    });

    const info = await service.inspectVideo(videoPath);
    expect(info.width).toBe(640);
    expect(info.height).toBe(360);
    expect(info.isPortrait).toBe(false);
    expect(info.hasVideo).toBe(true);
    expect(info.hasAudio).toBe(true);
    expect(info.durationSeconds).toBeGreaterThan(1.8);
  });

  it('should extract audio from video as valid MP3', async () => {
    const videoPath = path.join(tempDir, 'test_landscape.mp4');
    const audioOut = path.join(tempDir, 'extracted.mp3');

    const result = await service.extractAudioFromVideo(videoPath, audioOut);
    expect(result).toBe(audioOut);
    expect(fs.existsSync(audioOut)).toBe(true);
    expect(fs.statSync(audioOut).size).toBeGreaterThan(1000);
  });

  it('should recombine portrait video with audio and apply subtle Muslim Cave watermark', async () => {
    const portraitVideo = path.join(tempDir, 'test_portrait.mp4');
    const cleanAudio = path.join(tempDir, 'extracted.mp3');
    const outputVideo = path.join(tempDir, 'recombined_portrait.mp4');

    // Generate portrait video (360x640)
    await new Promise<void>((resolve, reject) => {
      const child = spawn('ffmpeg', [
        '-y',
        '-f', 'lavfi', '-i', 'testsrc=size=360x640:rate=24',
        '-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=44100',
        '-t', '2',
        '-c:v', 'libx264', '-preset', 'ultrafast',
        '-c:a', 'aac',
        portraitVideo,
      ]);
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Failed to generate portrait video: code ${code}`));
      });
    });

    const result = await service.recombineVideoWithCleanAudio({
      sourceVideoPath: portraitVideo,
      cleanAudioPath: cleanAudio,
      outputPath: outputVideo,
      crf: 28, // Fast for tests
    });

    expect(result.outputPath).toBe(outputVideo);
    expect(fs.existsSync(outputVideo)).toBe(true);
    expect(result.width).toBe(360);
    expect(result.height).toBe(640);
    expect(result.durationSeconds).toBeGreaterThan(1.5);
    expect(result.sizeBytes).toBeGreaterThan(5000);
  });
});
