import { BadRequestException } from '@nestjs/common';
import { AdminCategoryService } from './admin-category.service';

describe('AdminCategoryService', () => {
  let service: AdminCategoryService;
  let mockPrisma: any;
  let mockAudit: any;

  beforeEach(() => {
    mockPrisma = {
      category: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    mockAudit = { log: jest.fn() };
    service = new AdminCategoryService(mockPrisma, mockAudit);
  });

  it('prevents deletion if category contains audio items', async () => {
    mockPrisma.category.findUnique.mockResolvedValue({
      id: 'cat_1',
      name: 'Quran Recitations',
      slug: 'quran-recitations',
      _count: { audioItems: 5, children: 0 },
    });

    await expect(service.delete('cat_1')).rejects.toThrow(BadRequestException);
    expect(mockPrisma.category.delete).not.toHaveBeenCalled();
  });

  it('prevents deletion if category has child categories', async () => {
    mockPrisma.category.findUnique.mockResolvedValue({
      id: 'cat_1',
      name: 'Parent Cat',
      slug: 'parent-cat',
      _count: { audioItems: 0, children: 2 },
    });

    await expect(service.delete('cat_1')).rejects.toThrow(BadRequestException);
  });

  it('deletes empty category and logs audit', async () => {
    mockPrisma.category.findUnique.mockResolvedValue({
      id: 'cat_empty',
      name: 'Empty Cat',
      slug: 'empty-cat',
      _count: { audioItems: 0, children: 0 },
    });
    mockPrisma.category.delete.mockResolvedValue({ id: 'cat_empty' });

    const result = await service.delete('cat_empty', 'admin_1');
    expect(result.deleted).toBe(true);
    expect(mockPrisma.category.delete).toHaveBeenCalledWith({ where: { id: 'cat_empty' } });
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DELETE_CATEGORY' }),
    );
  });
});
