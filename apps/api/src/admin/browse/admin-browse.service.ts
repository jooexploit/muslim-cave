import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminAuditService } from '../audit/admin-audit.service';
import {
  BrowseSection,
  CreateBrowseSectionDto,
  UpdateBrowseSectionDto,
} from '@muslim-cave/types';

@Injectable()
export class AdminBrowseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
  ) {}

  async findAll(): Promise<BrowseSection[]> {
    const records = await this.prisma.browseSection.findMany({
      orderBy: { displayOrder: 'asc' },
    });

    return records.map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      titleAr: s.titleAr,
      description: s.description,
      descriptionAr: s.descriptionAr,
      coverImageUrl: s.coverImageUrl,
      displayOrder: s.displayOrder,
      isVisible: s.isVisible,
      type: s.type as any,
      targetId: s.targetId,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async findById(id: string): Promise<BrowseSection> {
    const s = await this.prisma.browseSection.findUnique({
      where: { id },
    });

    if (!s) {
      throw new NotFoundException(`Browse section not found with id ${id}`);
    }

    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      titleAr: s.titleAr,
      description: s.description,
      descriptionAr: s.descriptionAr,
      coverImageUrl: s.coverImageUrl,
      displayOrder: s.displayOrder,
      isVisible: s.isVisible,
      type: s.type as any,
      targetId: s.targetId,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    };
  }

  async create(
    dto: CreateBrowseSectionDto,
    adminUserId?: string,
  ): Promise<BrowseSection> {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Section title is required');
    }

    const slug =
      dto.slug?.trim().toLowerCase() ||
      dto.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const existing = await this.prisma.browseSection.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Browse section with slug "${slug}" already exists`);
    }

    // Determine max display order if not specified
    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const maxOrder = await this.prisma.browseSection.aggregate({
        _max: { displayOrder: true },
      });
      displayOrder = (maxOrder._max.displayOrder ?? 0) + 1;
    }

    const record = await this.prisma.browseSection.create({
      data: {
        slug,
        title: dto.title.trim(),
        titleAr: dto.titleAr?.trim() || null,
        description: dto.description?.trim() || null,
        descriptionAr: dto.descriptionAr?.trim() || null,
        coverImageUrl: dto.coverImageUrl?.trim() || null,
        displayOrder,
        isVisible: dto.isVisible ?? true,
        type: dto.type || 'CATEGORY_GRID',
        targetId: dto.targetId || null,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'CREATE_BROWSE_SECTION',
      entityType: 'BrowseSection',
      entityId: record.id,
      details: { slug: record.slug, title: record.title },
    });

    return this.findById(record.id);
  }

  async update(
    id: string,
    dto: UpdateBrowseSectionDto,
    adminUserId?: string,
  ): Promise<BrowseSection> {
    const existing = await this.prisma.browseSection.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Browse section not found with id ${id}`);
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const conflict = await this.prisma.browseSection.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new BadRequestException(`Slug "${dto.slug}" is already in use`);
      }
    }

    const updated = await this.prisma.browseSection.update({
      where: { id },
      data: {
        slug: dto.slug?.trim(),
        title: dto.title?.trim(),
        titleAr: dto.titleAr !== undefined ? dto.titleAr?.trim() || null : undefined,
        description:
          dto.description !== undefined ? dto.description?.trim() || null : undefined,
        descriptionAr:
          dto.descriptionAr !== undefined ? dto.descriptionAr?.trim() || null : undefined,
        coverImageUrl:
          dto.coverImageUrl !== undefined ? dto.coverImageUrl?.trim() || null : undefined,
        displayOrder: dto.displayOrder,
        isVisible: dto.isVisible,
        type: dto.type,
        targetId: dto.targetId !== undefined ? dto.targetId || null : undefined,
      },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UPDATE_BROWSE_SECTION',
      entityType: 'BrowseSection',
      entityId: updated.id,
      details: { ...dto },
    });

    return this.findById(updated.id);
  }

  async delete(id: string, adminUserId?: string): Promise<{ deleted: boolean }> {
    const existing = await this.prisma.browseSection.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Browse section not found with id ${id}`);
    }

    await this.prisma.browseSection.delete({
      where: { id },
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_BROWSE_SECTION',
      entityType: 'BrowseSection',
      entityId: id,
      details: { slug: existing.slug, title: existing.title },
    });

    return { deleted: true };
  }

  async reorder(
    items: { id: string; displayOrder: number }[],
    adminUserId?: string,
  ): Promise<BrowseSection[]> {
    await this.prisma.$transaction(
      items.map((item) =>
        this.prisma.browseSection.update({
          where: { id: item.id },
          data: { displayOrder: item.displayOrder },
        }),
      ),
    );

    await this.auditService.log({
      adminUserId,
      action: 'REORDER_BROWSE_SECTIONS',
      entityType: 'BrowseSection',
      details: { count: items.length },
    });

    return this.findAll();
  }
}
