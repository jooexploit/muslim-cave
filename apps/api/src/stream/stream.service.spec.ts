import { Test, TestingModule } from '@nestjs/testing';
import { StreamService } from './stream.service';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_SERVICE } from '../storage/storage.interface';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import {
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
} from '@prisma/client';
import { Response } from 'express';
import { Readable } from 'stream';

describe('StreamService', () => {
  let service: StreamService;
  let prismaService: any;
  let storageService: any;

  beforeEach(async () => {
    prismaService = {
      audioItem: {
        findFirst: jest.fn(),
      },
      musicFreeAsset: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };

    storageService = {
      getStats: jest.fn(),
      getStream: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StreamService,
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

    service = module.get<StreamService>(StreamService);
  });

  describe('resolvePlayableItem', () => {
    it('should throw NotFoundException if audio item does not exist', async () => {
      prismaService.audioItem.findFirst.mockResolvedValue(null);

      await expect(service.resolvePlayableItem('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException if audio item is in DRAFT status', async () => {
      prismaService.audioItem.findFirst.mockResolvedValue({
        id: 'item-1',
        status: ContentStatus.DRAFT,
        audioSource: { id: 'source-1' },
      });

      await expect(service.resolvePlayableItem('item-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException if audio item has no audio source', async () => {
      prismaService.audioItem.findFirst.mockResolvedValue({
        id: 'item-1',
        status: ContentStatus.PUBLISHED,
        audioSource: null,
      });

      await expect(service.resolvePlayableItem('item-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException if rightsStatus is UNVERIFIED', async () => {
      prismaService.audioItem.findFirst.mockResolvedValue({
        id: 'item-1',
        status: ContentStatus.PUBLISHED,
        audioSource: {
          id: 'source-1',
          rightsStatus: RightsStatus.UNVERIFIED,
          isStreamingPermitted: true,
          technicalStatus: TechnicalSourceStatus.HEALTHY,
        },
      });

      await expect(service.resolvePlayableItem('item-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException if isStreamingPermitted is false', async () => {
      prismaService.audioItem.findFirst.mockResolvedValue({
        id: 'item-1',
        status: ContentStatus.PUBLISHED,
        audioSource: {
          id: 'source-1',
          rightsStatus: RightsStatus.VERIFIED_PERMITTED,
          isStreamingPermitted: false,
          technicalStatus: TechnicalSourceStatus.HEALTHY,
        },
      });

      await expect(service.resolvePlayableItem('item-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw NotFoundException if technicalStatus is not HEALTHY', async () => {
      prismaService.audioItem.findFirst.mockResolvedValue({
        id: 'item-1',
        status: ContentStatus.PUBLISHED,
        audioSource: {
          id: 'source-1',
          rightsStatus: RightsStatus.VERIFIED_PERMITTED,
          isStreamingPermitted: true,
          technicalStatus: TechnicalSourceStatus.DEGRADED,
        },
      });

      await expect(service.resolvePlayableItem('item-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return item and source when valid and published', async () => {
      const mockItem = {
        id: 'item-1',
        status: ContentStatus.PUBLISHED,
        audioSource: {
          id: 'source-1',
          rightsStatus: RightsStatus.VERIFIED_PERMITTED,
          isStreamingPermitted: true,
          technicalStatus: TechnicalSourceStatus.HEALTHY,
        },
      };
      prismaService.audioItem.findFirst.mockResolvedValue(mockItem);

      const result = await service.resolvePlayableItem('item-1');
      expect(result.item?.id).toBe('item-1');
      expect(result.source).toMatchObject({ id: 'source-1' });
    });
  });

  describe('parseRangeHeader', () => {
    const totalSize = 1000;

    it('should return isSatisfiable: true without range when header is missing', () => {
      const result = service.parseRangeHeader(undefined, totalSize);
      expect(result.isSatisfiable).toBe(true);
      expect(result.range).toBeUndefined();
    });

    it('should parse explicit range bytes=0-499', () => {
      const result = service.parseRangeHeader('bytes=0-499', totalSize);
      expect(result.isSatisfiable).toBe(true);
      expect(result.range).toEqual({ start: 0, end: 499 });
    });

    it('should parse prefix range bytes=500-', () => {
      const result = service.parseRangeHeader('bytes=500-', totalSize);
      expect(result.isSatisfiable).toBe(true);
      expect(result.range).toEqual({ start: 500, end: 999 });
    });

    it('should parse suffix range bytes=-200 (last 200 bytes)', () => {
      const result = service.parseRangeHeader('bytes=-200', totalSize);
      expect(result.isSatisfiable).toBe(true);
      expect(result.range).toEqual({ start: 800, end: 999 });
    });

    it('should reject invalid inverted range bytes=500-100', () => {
      const result = service.parseRangeHeader('bytes=500-100', totalSize);
      expect(result.isSatisfiable).toBe(false);
    });

    it('should reject out of bounds range bytes=1500-', () => {
      const result = service.parseRangeHeader('bytes=1500-', totalSize);
      expect(result.isSatisfiable).toBe(false);
    });
  });

  describe('streamDirectUpload', () => {
    let mockRes: Partial<Response>;
    let headers: Record<string, string>;

    beforeEach(() => {
      headers = {};
      mockRes = {
        status: jest.fn().mockImplementation(() => {
          return mockRes;
        }),
        setHeader: jest.fn().mockImplementation((k, v) => {
          headers[k] = v;
          return mockRes;
        }),
        end: jest.fn(),
        on: jest.fn(),
      };
    });

    it('should stream full file with 200 OK when no range header supplied', async () => {
      storageService.getStats.mockResolvedValue({ exists: true, size: 5000 });
      const readable = new Readable({
        read() {
          this.push(Buffer.from('audio-data'));
          this.push(null);
        },
      });
      storageService.getStream.mockResolvedValue({
        stream: readable,
        contentLength: 5000,
        totalSize: 5000,
        contentType: 'audio/mpeg',
      });
      readable.pipe = jest.fn() as any;

      await service.streamDirectUpload('key-1', 'audio/mpeg', undefined, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(headers['Content-Length']).toBe('5000');
      expect(headers['Accept-Ranges']).toBe('bytes');
      expect(headers['Content-Type']).toBe('audio/mpeg');
      expect(readable.pipe).toHaveBeenCalledWith(mockRes);
    });

    it('should stream 206 Partial Content when valid Range header supplied', async () => {
      storageService.getStats.mockResolvedValue({ exists: true, size: 5000 });
      const readable = new Readable({
        read() {
          this.push(Buffer.from('chunk'));
          this.push(null);
        },
      });
      storageService.getStream.mockResolvedValue({
        stream: readable,
        contentLength: 500,
        totalSize: 5000,
        contentType: 'audio/mpeg',
      });
      readable.pipe = jest.fn() as any;

      await service.streamDirectUpload('key-1', 'audio/mpeg', 'bytes=0-499', mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(206);
      expect(headers['Content-Range']).toBe('bytes 0-499/5000');
      expect(headers['Content-Length']).toBe('500');
      expect(readable.pipe).toHaveBeenCalledWith(mockRes);
    });

    it('should return 416 Range Not Satisfiable when range is out of bounds', async () => {
      storageService.getStats.mockResolvedValue({ exists: true, size: 5000 });

      await service.streamDirectUpload('key-1', 'audio/mpeg', 'bytes=6000-7000', mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(416);
      expect(headers['Content-Range']).toBe('bytes */5000');
      expect(mockRes.end).toHaveBeenCalled();
    });

    it('should throw NotFoundException if storage file does not exist', async () => {
      storageService.getStats.mockResolvedValue({ exists: false, size: 0 });

      await expect(
        service.streamDirectUpload('missing-key', 'audio/mpeg', undefined, mockRes as Response),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
