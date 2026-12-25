import { Test, TestingModule } from '@nestjs/testing';
import { SeriesController } from './series.controller';
import { SeriesService } from './series.service';

describe('SeriesController', () => {
  let controller: SeriesController;
  let service: SeriesService;

  const mockSeriesService = {
    findAllPublic: jest.fn(),
    findBySlugPublic: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SeriesController],
      providers: [
        {
          provide: SeriesService,
          useValue: mockSeriesService,
        },
      ],
    }).compile();

    controller = module.get<SeriesController>(SeriesController);
    service = module.get<SeriesService>(SeriesService);
    jest.clearAllMocks();
  });

  it('should return series list', async () => {
    mockSeriesService.findAllPublic.mockResolvedValue([]);
    const result = await controller.getSeries();
    expect(result).toEqual([]);
    expect(service.findAllPublic).toHaveBeenCalled();
  });

  it('should return series by slug', async () => {
    const mockDetails = { id: 's1', title: 'Test' };
    mockSeriesService.findBySlugPublic.mockResolvedValue(mockDetails);
    const result = await controller.getSeriesBySlug('test');
    expect(result).toEqual(mockDetails);
    expect(service.findBySlugPublic).toHaveBeenCalledWith('test');
  });
});
