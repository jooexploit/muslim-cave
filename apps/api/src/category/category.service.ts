import { Injectable, Optional } from '@nestjs/common';
import { Category as CategoryEntity } from '@prisma/client';
import { Category, GetCategoriesQuery } from '@muslim-cave/types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService, CACHE_TTL } from '../common/cache/redis-cache.service';

@Injectable()
export class CategoryService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async findAll(query?: GetCategoriesQuery): Promise<Category[]> {
    const fetcher = async () => {
      const includeHidden = query?.includeHidden === true;
      const where = includeHidden
        ? { isActive: true }
        : { isVisible: true, isActive: true };

      const records = await this.prisma.category.findMany({
        where,
        orderBy: { displayOrder: 'asc' },
      });

      return records.map((record) => this.mapToCategory(record));
    };

    if (this.cache) {
      const cacheKey = `mc:cat:all:hidden_${query?.includeHidden === true}`;
      return this.cache.getOrSet(cacheKey, CACHE_TTL.CATEGORIES, fetcher);
    }
    return fetcher();
  }

  async findBySlug(slug: string): Promise<Category | null> {
    const fetcher = async () => {
      const record = await this.prisma.category.findUnique({
        where: { slug },
      });

      return record ? this.mapToCategory(record) : null;
    };

    if (this.cache) {
      const cacheKey = `mc:cat:slug:${slug}`;
      return this.cache.getOrSet(cacheKey, CACHE_TTL.CATEGORIES, fetcher);
    }
    return fetcher();
  }

  private mapToCategory(record: CategoryEntity): Category {
    const dto: Category = {
      id: record.id,
      slug: record.slug,
      name: record.name,
      nameAr: record.nameAr,
      description: record.description,
      descriptionAr: record.descriptionAr,
      icon: record.icon,
      displayOrder: record.displayOrder,
      isVisible: record.isVisible,
      isActive: record.isActive,
      contentKind: record.contentKind,
      layoutType: record.layoutType,
      parentId: record.parentId,
      createdAt: record.createdAt instanceof Date ? record.createdAt.toISOString() : String(record.createdAt),
      updatedAt: record.updatedAt instanceof Date ? record.updatedAt.toISOString() : String(record.updatedAt),
    };

    if (record.coverImageUrl !== undefined) {
      dto.coverImageUrl = record.coverImageUrl;
    }

    return dto;
  }
}
