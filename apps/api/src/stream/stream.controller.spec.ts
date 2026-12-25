import { Test, TestingModule } from '@nestjs/testing';
import { StreamController } from './stream.controller';
import { StreamService } from './stream.service';
import { AudioSourceType } from '@prisma/client';
import { Request, Response } from 'express';

describe('StreamController', () => {
  let controller: StreamController;
  let streamService: any;

  beforeEach(async () => {
    streamService = {
      resolvePlayableItem: jest.fn(),
      streamDirectUpload: jest.fn(),
      streamExternalUrl: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [StreamController],
      providers: [
        {
          provide: StreamService,
          useValue: streamService,
        },
      ],
    }).compile();

    controller = module.get<StreamController>(StreamController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should route to streamDirectUpload when source is DIRECT_UPLOAD', async () => {
    const mockReq = {} as Request;
    const mockRes = {} as Response;
    streamService.resolvePlayableItem.mockResolvedValue({
      item: { id: 'item-1' },
      source: {
        sourceType: AudioSourceType.DIRECT_UPLOAD,
        storageKey: 'track-1.mp3',
        format: 'audio/mpeg',
      },
    });

    await controller.streamTrack('item-1', 'bytes=0-100', mockReq, mockRes);

    expect(streamService.resolvePlayableItem).toHaveBeenCalledWith('item-1', mockReq);
    expect(streamService.streamDirectUpload).toHaveBeenCalledWith(
      'track-1.mp3',
      'audio/mpeg',
      'bytes=0-100',
      mockRes,
    );
  });

  it('should route to streamExternalUrl when source is EXTERNAL_URL', async () => {
    const mockReq = {} as Request;
    const mockRes = {} as Response;
    streamService.resolvePlayableItem.mockResolvedValue({
      item: { id: 'item-2' },
      source: {
        sourceType: AudioSourceType.EXTERNAL_URL,
        externalUrl: 'https://archive.org/sample.mp3',
        format: 'audio/mpeg',
      },
    });

    await controller.streamTrack('item-2', undefined, mockReq, mockRes);

    expect(streamService.resolvePlayableItem).toHaveBeenCalledWith('item-2', mockReq);
    expect(streamService.streamExternalUrl).toHaveBeenCalledWith(
      'https://archive.org/sample.mp3',
      'audio/mpeg',
      undefined,
      mockRes,
    );
  });
});
