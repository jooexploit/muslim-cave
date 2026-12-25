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
  Creator,
  CreateCreatorDto,
  UpdateCreatorDto,
  PaginatedResponse,
} from '@muslim-cave/types';

@Injectable()
export class AdminCreatorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async findAll(
    page = 1,
    limit = 20,
    search?: string,
  ): Promise<PaginatedResponse<Creator>> {
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search?.trim()) {
      where.OR = [
        { name: { contains: search.trim(), mode: 'insensitive' } },
        { nameAr: { contains: search.trim(), mode: 'insensitive' } },
        { slug: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.creator.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: { items: true, series: true },
          },
        },
      }),
      this.prisma.creator.count({ where }),
    ]);

    return {
      items: items.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        nameAr: c.nameAr,
        bio: c.bio,
        bioAr: c.bioAr,
        avatarUrl: c.avatarUrl,
        roles: c.roles,
        itemsCount: c._count.items,
        seriesCount: c._count.series,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findById(id: string): Promise<Creator> {
    const creator = await this.prisma.creator.findUnique({
      where: { id },
      include: {
        _count: { select: { items: true, series: true } },
      },
    });

    if (!creator) {
      throw new NotFoundException(`Creator not found with id ${id}`);
    }

    return {
      id: creator.id,
      slug: creator.slug,
      name: creator.name,
      nameAr: creator.nameAr,
      bio: creator.bio,
      bioAr: creator.bioAr,
      avatarUrl: creator.avatarUrl,
      roles: creator.roles,
      itemsCount: creator._count.items,
      seriesCount: creator._count.series,
      createdAt: creator.createdAt.toISOString(),
      updatedAt: creator.updatedAt.toISOString(),
    };
  }

  async create(dto: CreateCreatorDto, adminUserId?: string): Promise<Creator> {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Creator name is required');
    }

    const slug =
      dto.slug?.trim().toLowerCase() ||
      dto.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const existing = await this.prisma.creator.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Creator with slug "${slug}" already exists`);
    }

    const creator = await this.prisma.creator.create({
      data: {
        name: dto.name.trim(),
        nameAr: dto.nameAr?.trim() || null,
        slug,
        bio: dto.bio?.trim() || null,
        bioAr: dto.bioAr?.trim() || null,
        avatarUrl: dto.avatarUrl?.trim() || null,
        roles: dto.roles?.length ? dto.roles : ['SPEAKER'],
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'CREATE_CREATOR',
      entityType: 'Creator',
      entityId: creator.id,
      details: { name: creator.name, slug: creator.slug, roles: creator.roles },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return this.findById(creator.id);
  }

  async update(
    id: string,
    dto: UpdateCreatorDto,
    adminUserId?: string,
  ): Promise<Creator> {
    const existing = await this.prisma.creator.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Creator not found with id ${id}`);
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const conflict = await this.prisma.creator.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new BadRequestException(`Slug "${dto.slug}" is already taken`);
      }
    }

    const updated = await this.prisma.creator.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        nameAr: dto.nameAr !== undefined ? dto.nameAr?.trim() || null : undefined,
        slug: dto.slug?.trim(),
        bio: dto.bio !== undefined ? dto.bio?.trim() || null : undefined,
        bioAr: dto.bioAr !== undefined ? dto.bioAr?.trim() || null : undefined,
        avatarUrl:
          dto.avatarUrl !== undefined ? dto.avatarUrl?.trim() || null : undefined,
        roles: dto.roles,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UPDATE_CREATOR',
      entityType: 'Creator',
      entityId: updated.id,
      details: { ...dto },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return this.findById(updated.id);
  }

  async delete(id: string, adminUserId?: string): Promise<{ deleted: boolean }> {
    const existing = await this.prisma.creator.findUnique({
      where: { id },
      include: {
        _count: { select: { items: true, series: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Creator not found with id ${id}`);
    }

    if (existing._count.items > 0) {
      throw new BadRequestException(
        `Cannot delete creator "${existing.name}" because they have ${existing._count.items} audio item(s). Reassign or delete the items first.`,
      );
    }

    if (existing._count.series > 0) {
      throw new BadRequestException(
        `Cannot delete creator "${existing.name}" because they have ${existing._count.series} audio series. Reassign or delete the series first.`,
      );
    }

    await this.prisma.creator.delete({
      where: { id },
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_CREATOR',
      entityType: 'Creator',
      entityId: id,
      details: { name: existing.name, slug: existing.slug },
    });

    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:creator:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }

    return { deleted: true };
  }
}
