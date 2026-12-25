import { Test, TestingModule } from '@nestjs/testing';
import { AudioIngestionService } from './audio-ingestion.service';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE } from '../storage/storage.interface';
import { AudioSourceType, TechnicalSourceStatus } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';
import * as ssrfValidator from '../common/security/ssrf.validator';

describe('AudioIngestionService', () => {
  let service: AudioIngestionService;
  let prismaService: any;
  let storageService: any;

  beforeEach(async () => {
    prismaService = {
      audioSource: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    storageService = {
      exists: jest.fn(),
      getStats: jest.fn(),
      readBytes: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AudioIngestionService,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
        {
          provide: STORAGE_SERVICE,
          useValue: storageService,
        },
      ],
    }).compile();

    service = module.get<AudioIngestionService>(AudioIngestionService);
  });

  it('should throw NotFoundException if source does not exist', async () => {
    prismaService.audioSource.findUnique.mockResolvedValue(null);
    await expect(service.ingestSource('nonexistent')).rejects.toThrow(NotFoundException);
  });

  describe('DIRECT_UPLOAD ingestion', () => {
    it('should set UNAVAILABLE if file does not exist in storage', async () => {
      prismaService.audioSource.findUnique.mockResolvedValue({
        id: 'source-1',
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        storageKey: 'missing.mp3',
      });
      storageService.exists.mockResolvedValue(false);
      prismaService.audioSource.update.mockImplementation(({ data }: any) => ({
        id: 'source-1',
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        ...data,
      }));

      const result = await service.ingestSource('source-1');
      expect(result.technicalStatus).toBe(TechnicalSourceStatus.UNAVAILABLE);
      expect(result.notes).toContain('not found in storage');
    });

    it('should set HEALTHY and extract metadata for valid MP3 file', async () => {
      prismaService.audioSource.findUnique.mockResolvedValue({
        id: 'source-1',
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        storageKey: 'valid.mp3',
        format: 'audio/mpeg',
      });
      storageService.exists.mockResolvedValue(true);
      storageService.getStats.mockResolvedValue({ exists: true, size: 320000, mimeType: 'audio/mpeg' });

      // Valid MP3 header with ID3 and MPEG frame
      const id3Header = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
      const mpegFrame = Buffer.from([0xff, 0xfb, 0x90, 0x64]);
      const sample = Buffer.concat([id3Header, mpegFrame, Buffer.alloc(500)]);

      storageService.readBytes.mockResolvedValue(sample);
      prismaService.audioSource.update.mockImplementation(({ data }: any) => ({
        id: 'source-1',
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        ...data,
      }));

      const result = await service.ingestSource('source-1');
      expect(result.technicalStatus).toBe(TechnicalSourceStatus.HEALTHY);
      expect(result.format).toBe('audio/mpeg');
      expect(result.bitrateKbps).toBe(128);
      expect(result.durationSeconds).toBe(20);
      expect(result.acceptsRanges).toBe(true);
    });

    it('should set DEGRADED if file contains invalid non-audio data', async () => {
      prismaService.audioSource.findUnique.mockResolvedValue({
        id: 'source-1',
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        storageKey: 'corrupted.mp3',
      });
      storageService.exists.mockResolvedValue(true);
      storageService.getStats.mockResolvedValue({ exists: true, size: 500 });
      storageService.readBytes.mockResolvedValue(Buffer.from('not an audio file at all'));

      prismaService.audioSource.update.mockImplementation(({ data }: any) => ({
        id: 'source-1',
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        ...data,
      }));

      const result = await service.ingestSource('source-1');
      expect(result.technicalStatus).toBe(TechnicalSourceStatus.DEGRADED);
      expect(result.notes).toContain('Audio verification rejected');
    });
  });

  describe('EXTERNAL_URL ingestion', () => {
    it('should set HEALTHY and extract metadata for reachable external stream', async () => {
      prismaService.audioSource.findUnique.mockResolvedValue({
        id: 'source-2',
        sourceType: AudioSourceType.EXTERNAL_URL,
        externalUrl: 'https://example.com/stream.mp3',
      });

      const mpegFrame = Buffer.from([0xff, 0xfb, 0x90, 0x64]);
      const sample = Buffer.concat([mpegFrame, Buffer.alloc(100)]);

      jest.spyOn(ssrfValidator, 'fetchAudioSampleWithSsrf').mockResolvedValue({
        isReachable: true,
        statusCode: 206,
        contentType: 'audio/mpeg',
        acceptsRanges: true,
        totalSizeBytes: BigInt(160000),
        sampleBuffer: sample,
      });

      prismaService.audioSource.update.mockImplementation(({ data }: any) => ({
        id: 'source-2',
        sourceType: AudioSourceType.EXTERNAL_URL,
        ...data,
      }));

      const result = await service.ingestSource('source-2');
      expect(result.technicalStatus).toBe(TechnicalSourceStatus.HEALTHY);
      expect(result.format).toBe('audio/mpeg');
      expect(result.bitrateKbps).toBe(128);
      expect(result.durationSeconds).toBe(10);
      expect(result.acceptsRanges).toBe(true);
    });
  });
});
