import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { Category } from '@muslim-cave/types';
import { AdminCategoryController } from './admin-category.controller';
import { CategoryService } from './category.service';

describe('AdminCategoryController', () => {
  let controller: AdminCategoryController;
  let categoryService: jest.Mocked<Partial<CategoryService>>;
  let configService: jest.Mocked<Partial<ConfigService>>;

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

    configService = {
      get: jest.fn().mockReturnValue('dev-admin-secret'),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminCategoryController],
      providers: [
        {
          provide: CategoryService,
          useValue: categoryService,
        },
        {
          provide: ConfigService,
          useValue: configService,
        },
      ],
    }).compile();

    controller = module.get<AdminCategoryController>(AdminCategoryController);
  });

  it('should reject requests without administrative credentials', async () => {
    await expect(controller.getCategories(undefined)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(categoryService.findAll).not.toHaveBeenCalled();
  });

  it('should reject requests with invalid administrative credentials', async () => {
    await expect(controller.getCategories('invalid-secret')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(categoryService.findAll).not.toHaveBeenCalled();
  });

  it('should permit access with valid administrative key and default to includeHidden: true', async () => {
    const result = await controller.getCategories('dev-admin-secret');

    expect(categoryService.findAll).toHaveBeenCalledWith({ includeHidden: true });
    expect(result).toEqual(mockCategories);
  });

  it('should respect explicit includeHidden: false parameter for admin', async () => {
    const result = await controller.getCategories('dev-admin-secret', 'false');

    expect(categoryService.findAll).toHaveBeenCalledWith({ includeHidden: false });
    expect(result).toEqual(mockCategories);
  });
});
