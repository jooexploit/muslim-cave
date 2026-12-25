import { Test, TestingModule } from '@nestjs/testing';
import { Category } from '@muslim-cave/types';
import { CategoryController } from './category.controller';
import { CategoryService } from './category.service';

describe('CategoryController', () => {
  let controller: CategoryController;
  let categoryService: jest.Mocked<Partial<CategoryService>>;

  const mockCategories: Category[] = [
    {
      id: 'cat-1',
      slug: 'quran-recitations',
      name: 'Quran Recitations',
      nameAr: 'تلاوات القرآن الكريم',
      description: 'Recitations',
      descriptionAr: 'تلاوات',
      icon: 'book-open',
      displayOrder: 1,
      isVisible: true,
      isActive: true,
      parentId: null,
      createdAt: '2026-11-14T12:00:00.000Z',
      updatedAt: '2026-11-14T12:00:00.000Z',
    },
  ];

  beforeEach(async () => {
    categoryService = {
      findAll: jest.fn().mockResolvedValue(mockCategories),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CategoryController],
      providers: [
        {
          provide: CategoryService,
          useValue: categoryService,
        },
      ],
    }).compile();

    controller = module.get<CategoryController>(CategoryController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getCategories', () => {
    it('should always call findAll with includeHidden: false to protect hidden categories', async () => {
      const result = await controller.getCategories();

      expect(categoryService.findAll).toHaveBeenCalledWith({ includeHidden: false });
      expect(result).toEqual(mockCategories);
    });
  });
});
