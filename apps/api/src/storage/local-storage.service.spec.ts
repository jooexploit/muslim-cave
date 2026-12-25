import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('LocalStorageService', () => {
  let service: LocalStorageService;
  let tempDir: string;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'muslim-cave-storage-test-'));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LocalStorageService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'STORAGE_LOCAL_DIR') {
                return tempDir;
              }
              return null;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<LocalStorageService>(LocalStorageService);
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should save a file and verify its existence and stats', async () => {
    const testData = Buffer.from('hello audio world');
    const key = 'test-track.mp3';

    await service.save(key, testData);

    const exists = await service.exists(key);
    expect(exists).toBe(true);

    const stats = await service.getStats(key);
    expect(stats.exists).toBe(true);
    expect(stats.size).toBe(testData.length);
    expect(stats.mimeType).toBe('audio/mpeg');
  });

  it('should read a slice of bytes without loading full file', async () => {
    const testData = Buffer.from('0123456789ABCDEF');
    const key = 'slice-test.mp3';

    await service.save(key, testData);

    const header = await service.readBytes(key, 4, 0);
    expect(header.toString()).toBe('0123');

    const middle = await service.readBytes(key, 4, 4);
    expect(middle.toString()).toBe('4567');
  });

  it('should stream a range correctly', async () => {
    const testData = Buffer.from('0123456789ABCDEF');
    const key = 'range-test.mp3';

    await service.save(key, testData);

    const result = await service.getStream(key, { start: 2, end: 5 });
    expect(result.contentLength).toBe(4);
    expect(result.totalSize).toBe(16);
    expect(result.contentType).toBe('audio/mpeg');

    const chunks: Buffer[] = [];
    for await (const chunk of result.stream) {
      chunks.push(chunk as Buffer);
    }
    const streamedData = Buffer.concat(chunks).toString();
    expect(streamedData).toBe('2345');
  });

  it('should block directory traversal attempts', async () => {
    await expect(service.exists('../../../etc/passwd')).rejects.toThrow(BadRequestException);
    await expect(service.getStats('sub/../../../../secret')).rejects.toThrow(BadRequestException);
    await expect(service.save('../evil.txt', Buffer.from('bad'))).rejects.toThrow(BadRequestException);
  });

  it('should throw NotFoundException for non-existent files', async () => {
    await expect(service.getStream('nonexistent.mp3')).rejects.toThrow(NotFoundException);
    await expect(service.readBytes('nonexistent.mp3', 10)).rejects.toThrow(NotFoundException);
  });
});
