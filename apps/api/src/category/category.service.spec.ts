import { Test, TestingModule } from '@nestjs/testing';
import { CategoryService } from './category.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CategoryService', () => {
  let service: CategoryService;
  let prismaService: {
    category: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
    };
  };

  const mockDate = new Date('2026-11-14T12:00:00.000Z');

  const mockCategoryRecords = [
    {
      id: 'cat-1',
      slug: 'quran-recitations',
      name: 'Quran Recitations',
      nameAr: 'تلاوات القرآن الكريم',
      description: 'Quran recitation audio',
      descriptionAr: 'تلاوات قرآنية',
      icon: 'book-open',
      displayOrder: 1,
      isVisible: true,
      isActive: true,
      parentId: null,
      createdAt: mockDate,
      updatedAt: mockDate,
    },
    {
      id: 'cat-2',
      slug: 'islamic-lectures',
      name: 'Islamic Lectures',
      nameAr: 'محاضرات ودروس إسلامية',
      description: 'Lectures and lessons',
      descriptionAr: 'دروس ومحاضرات',
      icon: 'mic',
      displayOrder: 2,
      isVisible: false,
      isActive: true,
      parentId: null,
      createdAt: mockDate,
      updatedAt: mockDate,
    },
  ];

  beforeEach(async () => {
    prismaService = {
      category: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryService,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    }).compile();

    service = module.get<CategoryService>(CategoryService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should filter by isVisible: true and isActive: true by default, ordered by displayOrder asc', async () => {
      prismaService.category.findMany.mockResolvedValue([mockCategoryRecords[0]]);

      const result = await service.findAll();

      expect(prismaService.category.findMany).toHaveBeenCalledWith({
        where: { isVisible: true, isActive: true },
        orderBy: { displayOrder: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        id: 'cat-1',
        slug: 'quran-recitations',
        name: 'Quran Recitations',
        nameAr: 'تلاوات القرآن الكريم',
        description: 'Quran recitation audio',
        descriptionAr: 'تلاوات قرآنية',
        icon: 'book-open',
        displayOrder: 1,
        isVisible: true,
        isActive: true,
        parentId: null,
        createdAt: '2026-11-14T12:00:00.000Z',
        updatedAt: '2026-11-14T12:00:00.000Z',
      });
    });

    it('should filter only by isActive: true when includeHidden is true', async () => {
      prismaService.category.findMany.mockResolvedValue(mockCategoryRecords);

      const result = await service.findAll({ includeHidden: true });

      expect(prismaService.category.findMany).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      });
      expect(result).toHaveLength(2);
      expect(result[1].isVisible).toBe(false);
    });

    it('should filter by isVisible: true when includeHidden is false', async () => {
      prismaService.category.findMany.mockResolvedValue([mockCategoryRecords[0]]);

      const result = await service.findAll({ includeHidden: false });

      expect(prismaService.category.findMany).toHaveBeenCalledWith({
        where: { isVisible: true, isActive: true },
        orderBy: { displayOrder: 'asc' },
      });
      expect(result).toHaveLength(1);
    });
  });

  describe('findBySlug', () => {
    it('should return mapped category if found', async () => {
      prismaService.category.findUnique.mockResolvedValue(mockCategoryRecords[0]);

      const result = await service.findBySlug('quran-recitations');

      expect(prismaService.category.findUnique).toHaveBeenCalledWith({
        where: { slug: 'quran-recitations' },
      });
      expect(result?.slug).toBe('quran-recitations');
      expect(result?.createdAt).toBe('2026-11-14T12:00:00.000Z');
    });

    it('should return null if category not found', async () => {
      prismaService.category.findUnique.mockResolvedValue(null);

      const result = await service.findBySlug('non-existent');

      expect(result).toBeNull();
    });
  });
});
