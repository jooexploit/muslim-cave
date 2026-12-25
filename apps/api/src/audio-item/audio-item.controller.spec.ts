import { Test, TestingModule } from '@nestjs/testing';
import { AudioItemController } from './audio-item.controller';
import { AudioItemService } from './audio-item.service';
import { PaginatedResponse, PublicAudioItem } from '@muslim-cave/types';

describe('AudioItemController', () => {
  let controller: AudioItemController;
  let service: jest.Mocked<Partial<AudioItemService>>;

  const mockItem: PublicAudioItem = {
    id: 'item-1',
    slug: 'al-fatihah',
    title: 'Surah Al-Fatihah',
    titleAr: 'سورة الفاتحة',
    description: 'The Opening',
    descriptionAr: null,
    coverImageUrl: null,
    status: 'PUBLISHED',
    categoryId: 'cat-1',
    creatorId: null,
    creator: null,
    seriesId: null,
    series: null,
    episodeNumber: null,
    seasonNumber: 1,
    surahNumber: 1,
    rewayah: 'Hafs',
    recitationStyle: 'Murattal',
    audioSource: null,
    publishedAt: '2026-11-14T12:00:00.000Z',
    createdAt: '2026-11-14T12:00:00.000Z',
    updatedAt: '2026-11-14T12:00:00.000Z',
  };

  const mockResponse: PaginatedResponse<PublicAudioItem> = {
    items: [mockItem],
    total: 1,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  beforeEach(async () => {
    service = {
      findAllPublic: jest.fn().mockResolvedValue(mockResponse),
      findBySlugPublic: jest.fn().mockResolvedValue(mockItem),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AudioItemController],
      providers: [
        {
          provide: AudioItemService,
          useValue: service,
        },
      ],
    }).compile();

    controller = module.get<AudioItemController>(AudioItemController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getAudioItems', () => {
    it('should parse query parameters and call service.findAllPublic', async () => {
      const result = await controller.getAudioItems(
        'cat-1',
        'creator-1',
        undefined,
        '1',
        '2',
        '10',
      );

      expect(service.findAllPublic).toHaveBeenCalledWith({
        categoryId: 'cat-1',
        creatorId: 'creator-1',
        seriesId: undefined,
        surahNumber: 1,
        page: 2,
        limit: 10,
      });

      expect(result).toEqual(mockResponse);
    });

    it('should parse search and q parameters correctly', async () => {
      await controller.getAudioItems(
        undefined,
        undefined,
        undefined,
        undefined,
        '1',
        '20',
        'Al-Fatihah',
      );

      expect(service.findAllPublic).toHaveBeenCalledWith({
        categoryId: undefined,
        creatorId: undefined,
        seriesId: undefined,
        surahNumber: undefined,
        search: 'Al-Fatihah',
        page: 1,
        limit: 20,
      });

      // Verify q fallback when search is not provided
      await controller.getAudioItems(
        undefined,
        undefined,
        undefined,
        undefined,
        '1',
        '20',
        undefined,
        'Husary',
      );

      expect(service.findAllPublic).toHaveBeenCalledWith({
        categoryId: undefined,
        creatorId: undefined,
        seriesId: undefined,
        surahNumber: undefined,
        search: 'Husary',
        page: 1,
        limit: 20,
      });
    });
  });

  describe('getAudioItemBySlug', () => {
    it('should call service.findBySlugPublic with slug', async () => {
      const result = await controller.getAudioItemBySlug('al-fatihah');
      expect(service.findBySlugPublic).toHaveBeenCalledWith('al-fatihah');
      expect(result).toEqual(mockItem);
    });
  });
});
