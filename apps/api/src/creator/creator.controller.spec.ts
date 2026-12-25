import { Test, TestingModule } from '@nestjs/testing';
import { CreatorController } from './creator.controller';
import { CreatorService } from './creator.service';

describe('CreatorController', () => {
  let controller: CreatorController;
  let service: CreatorService;

  const mockCreatorService = {
    findAllPublic: jest.fn(),
    findBySlugPublic: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CreatorController],
      providers: [
        {
          provide: CreatorService,
          useValue: mockCreatorService,
        },
      ],
    }).compile();

    controller = module.get<CreatorController>(CreatorController);
    service = module.get<CreatorService>(CreatorService);
    jest.clearAllMocks();
  });

  it('should return creators list', async () => {
    mockCreatorService.findAllPublic.mockResolvedValue([]);
    const result = await controller.getCreators();
    expect(result).toEqual([]);
    expect(service.findAllPublic).toHaveBeenCalled();
  });

  it('should return creator by slug', async () => {
    const mockDetails = { id: 'c1', name: 'Test' };
    mockCreatorService.findBySlugPublic.mockResolvedValue(mockDetails);
    const result = await controller.getCreatorBySlug('test');
    expect(result).toEqual(mockDetails);
    expect(service.findBySlugPublic).toHaveBeenCalledWith('test');
  });
});
