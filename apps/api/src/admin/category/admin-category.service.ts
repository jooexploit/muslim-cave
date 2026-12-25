import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminAuditService } from '../audit/admin-audit.service';
import { RedisCacheService } from '../../common/cache/redis-cache.service';
import {
  Category,
  CreateCategoryDto,
  UpdateCategoryDto,
} from '@muslim-cave/types';

@Injectable()
export class AdminCategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async findAll(includeArchived = true): Promise<Category[]> {
    const categories = await this.prisma.category.findMany({
      where: includeArchived ? undefined : { isArchived: false },
      orderBy: { displayOrder: 'asc' },
      include: {
        children: {
          orderBy: { displayOrder: 'asc' },
        },
        _count: {
          select: { audioItems: true, radioStations: true },
        },
      },
    });

    return categories.map((cat) => ({
      id: cat.id,
      slug: cat.slug,
      name: cat.name,
      nameAr: cat.nameAr,
      description: cat.description,
      descriptionAr: cat.descriptionAr,
      icon: cat.icon,
      coverImageUrl: cat.coverImageUrl,
      displayOrder: cat.displayOrder,
      isVisible: cat.isVisible,
      isActive: cat.isActive,
      isArchived: cat.isArchived,
      contentKind: cat.contentKind,
      layoutType: cat.layoutType,
      parentId: cat.parentId,
      children: cat.children.map((child) => ({
        id: child.id,
        slug: child.slug,
        name: child.name,
        nameAr: child.nameAr,
        description: child.description,
        descriptionAr: child.descriptionAr,
        icon: child.icon,
        coverImageUrl: child.coverImageUrl,
        displayOrder: child.displayOrder,
        isVisible: child.isVisible,
        isActive: child.isActive,
        isArchived: child.isArchived,
        contentKind: child.contentKind,
        layoutType: child.layoutType,
        parentId: child.parentId,
        createdAt: child.createdAt.toISOString(),
        updatedAt: child.updatedAt.toISOString(),
      })),
      audioItemsCount: cat._count.audioItems,
      radioStationsCount: cat._count.radioStations,
      createdAt: cat.createdAt.toISOString(),
      updatedAt: cat.updatedAt.toISOString(),
    }));
  }

  async findById(id: string): Promise<Category> {
    const cat = await this.prisma.category.findUnique({
      where: { id },
      include: {
        children: true,
        _count: { select: { audioItems: true, radioStations: true } },
      },
    });

    if (!cat) {
      throw new NotFoundException(`Category not found with id ${id}`);
    }

    return {
      id: cat.id,
      slug: cat.slug,
      name: cat.name,
      nameAr: cat.nameAr,
      description: cat.description,
      descriptionAr: cat.descriptionAr,
      icon: cat.icon,
      coverImageUrl: cat.coverImageUrl,
      displayOrder: cat.displayOrder,
      isVisible: cat.isVisible,
      isActive: cat.isActive,
      isArchived: cat.isArchived,
      contentKind: cat.contentKind,
      layoutType: cat.layoutType,
      parentId: cat.parentId,
      children: cat.children.map((child) => ({
        id: child.id,
        slug: child.slug,
        name: child.name,
        nameAr: child.nameAr,
        description: child.description,
        descriptionAr: child.descriptionAr,
        icon: child.icon,
        coverImageUrl: child.coverImageUrl,
        displayOrder: child.displayOrder,
        isVisible: child.isVisible,
        isActive: child.isActive,
        isArchived: child.isArchived,
        contentKind: child.contentKind,
        layoutType: child.layoutType,
        parentId: child.parentId,
        createdAt: child.createdAt.toISOString(),
        updatedAt: child.updatedAt.toISOString(),
      })),
      audioItemsCount: cat._count.audioItems,
      radioStationsCount: cat._count.radioStations,
      createdAt: cat.createdAt.toISOString(),
      updatedAt: cat.updatedAt.toISOString(),
    };
  }

  async create(dto: CreateCategoryDto, adminUserId?: string): Promise<Category> {
    if (!dto.name) {
      throw new BadRequestException('Category name is required');
    }

    const slug =
      dto.slug?.trim().toLowerCase() ||
      dto.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const existing = await this.prisma.category.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Category with slug "${slug}" already exists`);
    }

    const category = await this.prisma.category.create({
      data: {
        name: dto.name.trim(),
        nameAr: dto.nameAr?.trim() || null,
        slug,
        description: dto.description?.trim() || null,
        descriptionAr: dto.descriptionAr?.trim() || null,
        icon: dto.icon?.trim() || null,
        coverImageUrl: dto.coverImageUrl?.trim() || null,
        displayOrder: dto.displayOrder ?? 0,
        isVisible: dto.isVisible ?? true,
        isActive: dto.isActive ?? true,
        isArchived: false,
        contentKind: dto.contentKind || (dto.layoutType === 'RADIO_STATIONS' ? 'RADIO_STATIONS' : 'AUDIO_ITEMS'),
        layoutType: dto.layoutType || 'GENERIC_AUDIO',
        parentId: dto.parentId || null,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'CREATE_CATEGORY',
      entityType: 'Category',
      entityId: category.id,
      details: { slug: category.slug, name: category.name },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:cat:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return this.findById(category.id);
  }

  async update(
    id: string,
    dto: UpdateCategoryDto,
    adminUserId?: string,
  ): Promise<Category> {
    const existing = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Category not found with id ${id}`);
    }

    // Check slug conflict if slug is being updated
    if (dto.slug && dto.slug !== existing.slug) {
      const slugConflict = await this.prisma.category.findUnique({
        where: { slug: dto.slug },
      });
      if (slugConflict) {
        throw new BadRequestException(`Slug "${dto.slug}" is already taken`);
      }
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        nameAr: dto.nameAr !== undefined ? dto.nameAr?.trim() || null : undefined,
        slug: dto.slug?.trim(),
        description:
          dto.description !== undefined ? dto.description?.trim() || null : undefined,
        descriptionAr:
          dto.descriptionAr !== undefined
            ? dto.descriptionAr?.trim() || null
            : undefined,
        icon: dto.icon !== undefined ? dto.icon?.trim() || null : undefined,
        coverImageUrl:
          dto.coverImageUrl !== undefined
            ? dto.coverImageUrl?.trim() || null
            : undefined,
        displayOrder: dto.displayOrder,
        isVisible: dto.isVisible,
        isActive: dto.isActive,
        isArchived: dto.isArchived,
        contentKind: dto.contentKind !== undefined ? dto.contentKind : (dto.layoutType === 'RADIO_STATIONS' ? 'RADIO_STATIONS' : undefined),
        layoutType: dto.layoutType,
        parentId: dto.parentId !== undefined ? dto.parentId || null : undefined,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UPDATE_CATEGORY',
      entityType: 'Category',
      entityId: updated.id,
      details: { ...dto },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:cat:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return this.findById(updated.id);
  }

  async delete(id: string, adminUserId?: string): Promise<{ deleted: boolean }> {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: { audioItems: true, children: true, radioStations: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Category not found with id ${id}`);
    }

    if (existing._count.audioItems > 0) {
      throw new BadRequestException(
        `Cannot delete category "${existing.name}" because it contains ${existing._count.audioItems} audio item(s). Reassign or delete the items first, or archive this category.`,
      );
    }

    if (existing._count.radioStations > 0) {
      throw new BadRequestException(
        `Cannot delete category "${existing.name}" because it contains ${existing._count.radioStations} radio station(s). Reassign or delete the stations first, or archive this category.`,
      );
    }

    if (existing._count.children > 0) {
      throw new BadRequestException(
        `Cannot delete category "${existing.name}" because it has ${existing._count.children} child sub-categories. Remove or reassign the sub-categories first.`,
      );
    }

    await this.prisma.category.delete({
      where: { id },
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_CATEGORY',
      entityType: 'Category',
      entityId: id,
      details: { name: existing.name, slug: existing.slug },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:cat:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return { deleted: true };
  }
}
