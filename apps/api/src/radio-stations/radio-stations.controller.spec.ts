import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { RadioStationsController } from './radio-stations.controller';
import { RadioStationsService } from './radio-stations.service';
import { PublicRadioStation } from '@muslim-cave/types';

describe('RadioStationsController', () => {
  let controller: RadioStationsController;
  let service: RadioStationsService;

  const mockPublicStation: PublicRadioStation = {
    id: 'station-1',
    slug: 'holy-quran-radio-cairo',
    name: 'Holy Quran Radio Cairo',
    nameAr: 'إذاعة القرآن الكريم من القاهرة',
    countryCode: 'EG',
    countryName: 'Egypt',
    broadcasterName: 'National Media Authority',
    stationType: 'QURAN',
    streamUrl: 'https://service.webvideocore.net/.../a.m3u8',
    streamProtocol: 'HLS',
    officialPageUrl: 'https://misrquran.gov.eg/',
    displayOrder: 1,
    isFeatured: true,
    technicalStatus: 'HEALTHY',
    isLive: true,
    createdAt: '2026-11-19T12:00:00Z',
    updatedAt: '2026-11-19T12:00:00Z',
  };

  const mockService = {
    findAllPublic: jest.fn().mockResolvedValue([mockPublicStation]),
    findBySlugPublic: jest.fn().mockResolvedValue(mockPublicStation),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RadioStationsController],
      providers: [{ provide: RadioStationsService, useValue: mockService }],
    }).compile();

    controller = module.get<RadioStationsController>(RadioStationsController);
    service = module.get<RadioStationsService>(RadioStationsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return all public radio stations', async () => {
    const result = await controller.getRadioStations('islamic-radio');
    expect(result).toEqual([mockPublicStation]);
    expect(mockService.findAllPublic).toHaveBeenCalledWith({
      categorySlug: 'islamic-radio',
      q: undefined,
      country: undefined,
      stationType: undefined,
    });
  });

  it('should return station by slug', async () => {
    const result = await controller.getRadioStationBySlug('holy-quran-radio-cairo');
    expect(result).toEqual(mockPublicStation);
  });

  it('should throw NotFoundException if station slug is not found', async () => {
    mockService.findBySlugPublic.mockResolvedValueOnce(null);
    await expect(controller.getRadioStationBySlug('nonexistent')).rejects.toThrow(
      NotFoundException,
    );
  });
});
