import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import {
  ContentStatus,
  RadioStationType,
  RadioStreamProtocol,
  StreamingPermissionStatus,
  TechnicalSourceStatus,
  RadioStation as RadioStationEntity,
  Category as CategoryEntity,
  Prisma,
} from '@prisma/client';
import {
  PublicRadioStation,
  AdminRadioStation,
  CreateRadioStationDto,
  UpdateRadioStationDto,
  TestRadioSourceResult,
  GetRadioStationsQuery,
} from '@muslim-cave/types';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from '../admin/audit/admin-audit.service';
import { RadioStationValidatorService } from './radio-station-validator.service';
import { RedisCacheService, CACHE_TTL } from '../common/cache/redis-cache.service';

@Injectable()
export class RadioStationsService {
  private readonly logger = new Logger(RadioStationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
    private readonly validatorService: RadioStationValidatorService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  /**
   * Public Catalog: Strictly returns only active, visible, published stations with APPROVED streaming permissions.
   */
  async findAllPublic(query?: GetRadioStationsQuery): Promise<PublicRadioStation[]> {
    const fetcher = async () => {
      const where: Prisma.RadioStationWhereInput = {
        status: ContentStatus.PUBLISHED,
        isActive: true,
        isVisible: true,
        streamingPermissionStatus: StreamingPermissionStatus.APPROVED,
      };

      if (query?.categorySlug) {
        where.category = { slug: query.categorySlug };
      }

      if (query?.country) {
        where.countryCode = query.country.toUpperCase();
      }

      if (query?.stationType) {
        where.stationType = query.stationType;
      }

      if (query?.q && query.q.trim().length > 0) {
        const searchTerm = query.q.trim();
        where.OR = [
          { name: { contains: searchTerm, mode: 'insensitive' } },
          { nameAr: { contains: searchTerm, mode: 'insensitive' } },
          { broadcasterName: { contains: searchTerm, mode: 'insensitive' } },
          { city: { contains: searchTerm, mode: 'insensitive' } },
          { cityAr: { contains: searchTerm, mode: 'insensitive' } },
          { countryName: { contains: searchTerm, mode: 'insensitive' } },
          { countryNameAr: { contains: searchTerm, mode: 'insensitive' } },
        ];
      }

      const records = await this.prisma.radioStation.findMany({
        where,
        orderBy: [
          { isFeatured: 'desc' },
          { displayOrder: 'asc' },
          { createdAt: 'asc' },
        ],
      });

      return records.map((record) => this.mapToPublicDto(record));
    };

    if (this.cache) {
      const queryKey = JSON.stringify(query || {});
      return this.cache.getOrSet(`mc:radio:all:${queryKey}`, CACHE_TTL.RADIO_STATIONS, fetcher);
    }
    return fetcher();
  }

  /**
   * Public Single Station lookup by Slug
   */
  async findBySlugPublic(slug: string): Promise<PublicRadioStation | null> {
    const fetcher = async () => {
      const record = await this.prisma.radioStation.findFirst({
        where: {
          slug,
          status: ContentStatus.PUBLISHED,
          isActive: true,
          isVisible: true,
          streamingPermissionStatus: StreamingPermissionStatus.APPROVED,
        },
      });

      return record ? this.mapToPublicDto(record) : null;
    };

    if (this.cache) {
      return this.cache.getOrSet(`mc:radio:slug:${slug}`, CACHE_TTL.RADIO_STATIONS, fetcher);
    }
    return fetcher();
  }

  /**
   * Admin Station List: returns all records with administrative rights & technical metadata.
   */
  async findAllAdmin(query?: {
    status?: ContentStatus;
    country?: string;
    stationType?: RadioStationType;
    q?: string;
  }): Promise<AdminRadioStation[]> {
    const where: Prisma.RadioStationWhereInput = {};

    if (query?.status) {
      where.status = query.status;
    }
    if (query?.country) {
      where.countryCode = query.country.toUpperCase();
    }
    if (query?.stationType) {
      where.stationType = query.stationType;
    }
    if (query?.q && query.q.trim().length > 0) {
      const searchTerm = query.q.trim();
      where.OR = [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { nameAr: { contains: searchTerm, mode: 'insensitive' } },
        { broadcasterName: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.radioStation.findMany({
      where,
      include: { category: true },
      orderBy: [
        { isFeatured: 'desc' },
        { displayOrder: 'asc' },
        { createdAt: 'desc' },
      ],
    });

    return records.map((record) => this.mapToAdminDto(record, record.category));
  }

  /**
   * Admin find by ID
   */
  async findByIdAdmin(id: string): Promise<AdminRadioStation> {
    const record = await this.prisma.radioStation.findUnique({
      where: { id },
      include: { category: true },
    });

    if (!record) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    return this.mapToAdminDto(record, record.category);
  }

  /**
   * Admin Create Station
   */
  async create(
    dto: CreateRadioStationDto,
    adminUserId?: string,
  ): Promise<AdminRadioStation> {
    if (!dto.name || dto.name.trim().length === 0) {
      throw new BadRequestException('Station English name is required');
    }
    if (!dto.broadcasterName || dto.broadcasterName.trim().length === 0) {
      throw new BadRequestException('Broadcaster name is required');
    }
    if (!dto.streamUrl || dto.streamUrl.trim().length === 0) {
      throw new BadRequestException('Stream URL is required');
    }

    // Resolve category
    let categoryId = dto.categoryId;
    if (!categoryId) {
      const radioCat = await this.prisma.category.findUnique({
        where: { slug: 'islamic-radio' },
      });
      if (!radioCat) {
        throw new BadRequestException('Default Islamic Radio category not found');
      }
      categoryId = radioCat.id;
    }

    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw new NotFoundException(`Category not found with id ${categoryId}`);
    }

    // Resolve slug
    const slug =
      dto.slug?.trim().toLowerCase() ||
      dto.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const existingSlug = await this.prisma.radioStation.findUnique({
      where: { slug },
    });
    if (existingSlug) {
      throw new BadRequestException(`Slug "${slug}" is already taken`);
    }

    // Determine stream protocol if not specified
    let streamProtocol = dto.streamProtocol || RadioStreamProtocol.HLS;
    if (!dto.streamProtocol) {
      if (dto.streamUrl.includes('.m3u8')) {
        streamProtocol = RadioStreamProtocol.HLS;
      } else if (dto.streamUrl.includes('.mp3')) {
        streamProtocol = RadioStreamProtocol.MP3;
      } else if (dto.streamUrl.includes('.aac')) {
        streamProtocol = RadioStreamProtocol.AAC;
      }
    }

    const station = await this.prisma.radioStation.create({
      data: {
        slug,
        name: dto.name.trim(),
        nameAr: dto.nameAr?.trim() || null,
        description: dto.description?.trim() || null,
        descriptionAr: dto.descriptionAr?.trim() || null,
        countryCode: (dto.countryCode || 'EG').toUpperCase(),
        countryName: dto.countryName?.trim() || null,
        countryNameAr: dto.countryNameAr?.trim() || null,
        city: dto.city?.trim() || null,
        cityAr: dto.cityAr?.trim() || null,
        broadcasterName: dto.broadcasterName.trim(),
        stationType: dto.stationType || RadioStationType.QURAN,
        streamUrl: dto.streamUrl.trim(),
        fallbackStreamUrls: dto.fallbackStreamUrls || [],
        streamProtocol,
        mimeType: dto.mimeType?.trim() || null,
        officialPageUrl: dto.officialPageUrl?.trim() || null,
        sourceProvider: dto.sourceProvider?.trim() || 'OFFICIAL_BROADCASTER',
        sourceReferenceUrl: dto.sourceReferenceUrl?.trim() || null,
        streamingPermissionStatus:
          dto.streamingPermissionStatus || StreamingPermissionStatus.PENDING,
        streamingPermissionEvidence: dto.streamingPermissionEvidence?.trim() || null,
        downloadPermitted: false, // Strictly false for radio
        publicAttribution: dto.publicAttribution?.trim() || null,
        publicAttributionAr: dto.publicAttributionAr?.trim() || null,
        rightsReviewedAt:
          dto.streamingPermissionStatus === StreamingPermissionStatus.APPROVED
            ? new Date()
            : null,
        rightsReviewedBy:
          dto.streamingPermissionStatus === StreamingPermissionStatus.APPROVED
            ? adminUserId || 'Super Admin'
            : null,
        categoryId: category.id,
        coverImageUrl: dto.coverImageUrl?.trim() || null,
        displayOrder: dto.displayOrder ?? 0,
        isFeatured: dto.isFeatured ?? false,
        status: dto.status || ContentStatus.DRAFT,
        isActive: dto.isActive ?? true,
        isVisible: dto.isVisible ?? true,
        technicalStatus: TechnicalSourceStatus.UNCHECKED,
      },
      include: { category: true },
    });

    await this.auditService.log({
      adminUserId,
      action: 'CREATE_RADIO_STATION',
      entityType: 'RadioStation',
      entityId: station.id,
      details: { slug: station.slug, name: station.name, streamUrl: station.streamUrl },
    });

    await this.invalidateRadioCache();

    return this.mapToAdminDto(station, station.category);
  }

  /**
   * Admin Update Station
   */
  async update(
    id: string,
    dto: UpdateRadioStationDto,
    adminUserId?: string,
  ): Promise<AdminRadioStation> {
    const existing = await this.prisma.radioStation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const slugConflict = await this.prisma.radioStation.findUnique({
        where: { slug: dto.slug },
      });
      if (slugConflict) {
        throw new BadRequestException(`Slug "${dto.slug}" is already taken`);
      }
    }

    if (dto.categoryId && dto.categoryId !== existing.categoryId) {
      const cat = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        throw new NotFoundException(`Category not found with id ${dto.categoryId}`);
      }
    }

    const permissionChanged =
      dto.streamingPermissionStatus !== undefined &&
      dto.streamingPermissionStatus !== existing.streamingPermissionStatus;

    const updated = await this.prisma.radioStation.update({
      where: { id },
      data: {
        slug: dto.slug?.trim(),
        name: dto.name?.trim(),
        nameAr: dto.nameAr !== undefined ? dto.nameAr?.trim() || null : undefined,
        description: dto.description !== undefined ? dto.description?.trim() || null : undefined,
        descriptionAr: dto.descriptionAr !== undefined ? dto.descriptionAr?.trim() || null : undefined,
        countryCode: dto.countryCode ? dto.countryCode.toUpperCase() : undefined,
        countryName: dto.countryName !== undefined ? dto.countryName?.trim() || null : undefined,
        countryNameAr: dto.countryNameAr !== undefined ? dto.countryNameAr?.trim() || null : undefined,
        city: dto.city !== undefined ? dto.city?.trim() || null : undefined,
        cityAr: dto.cityAr !== undefined ? dto.cityAr?.trim() || null : undefined,
        broadcasterName: dto.broadcasterName?.trim(),
        stationType: dto.stationType,
        streamUrl: dto.streamUrl?.trim(),
        fallbackStreamUrls: dto.fallbackStreamUrls,
        streamProtocol: dto.streamProtocol,
        mimeType: dto.mimeType !== undefined ? dto.mimeType?.trim() || null : undefined,
        officialPageUrl: dto.officialPageUrl !== undefined ? dto.officialPageUrl?.trim() || null : undefined,
        sourceProvider: dto.sourceProvider?.trim(),
        sourceReferenceUrl: dto.sourceReferenceUrl !== undefined ? dto.sourceReferenceUrl?.trim() || null : undefined,
        streamingPermissionStatus: dto.streamingPermissionStatus,
        streamingPermissionEvidence: dto.streamingPermissionEvidence !== undefined ? dto.streamingPermissionEvidence?.trim() || null : undefined,
        downloadPermitted: false, // Strictly non-downloadable
        publicAttribution: dto.publicAttribution !== undefined ? dto.publicAttribution?.trim() || null : undefined,
        publicAttributionAr: dto.publicAttributionAr !== undefined ? dto.publicAttributionAr?.trim() || null : undefined,
        rightsReviewedAt: permissionChanged && dto.streamingPermissionStatus === StreamingPermissionStatus.APPROVED ? new Date() : undefined,
        rightsReviewedBy: permissionChanged && dto.streamingPermissionStatus === StreamingPermissionStatus.APPROVED ? (adminUserId || 'Super Admin') : undefined,
        categoryId: dto.categoryId,
        coverImageUrl: dto.coverImageUrl !== undefined ? dto.coverImageUrl?.trim() || null : undefined,
        displayOrder: dto.displayOrder,
        isFeatured: dto.isFeatured,
        status: dto.status,
        isActive: dto.isActive,
        isVisible: dto.isVisible,
      },
      include: { category: true },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UPDATE_RADIO_STATION',
      entityType: 'RadioStation',
      entityId: updated.id,
      details: { ...dto },
    });

    await this.invalidateRadioCache();

    return this.mapToAdminDto(updated, updated.category);
  }

  /**
   * Technical Stream Source Check
   */
  async testSource(id: string, streamUrlOverride?: string): Promise<TestRadioSourceResult> {
    const station = await this.prisma.radioStation.findUnique({
      where: { id },
    });
    if (!station) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    const testUrl = streamUrlOverride?.trim() || station.streamUrl;
    const probe = await this.validatorService.testRadioStream(testUrl);

    // Update technical status record safely
    await this.prisma.radioStation.update({
      where: { id },
      data: {
        technicalStatus: probe.isReachable
          ? TechnicalSourceStatus.HEALTHY
          : TechnicalSourceStatus.UNAVAILABLE,
        lastCheckedAt: new Date(),
        lastErrorCode: probe.error ? probe.error.slice(0, 255) : null,
      },
    });

    return probe;
  }

  /**
   * Test arbitrary URL without saving
   */
  async testRawUrl(streamUrl: string): Promise<TestRadioSourceResult> {
    return this.validatorService.testRadioStream(streamUrl);
  }

  /**
   * Publish Station: strictly validates legal streaming permission before publishing
   */
  async publish(id: string, adminUserId?: string): Promise<AdminRadioStation> {
    const station = await this.prisma.radioStation.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!station) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    if (station.streamingPermissionStatus !== StreamingPermissionStatus.APPROVED) {
      throw new BadRequestException(
        `Cannot publish station "${station.name}" because its streaming permission status is "${station.streamingPermissionStatus}". Legal rights must explicitly be APPROVED prior to publication.`,
      );
    }

    const updated = await this.prisma.radioStation.update({
      where: { id },
      data: {
        status: ContentStatus.PUBLISHED,
        isVisible: true,
        isActive: true,
      },
      include: { category: true },
    });

    await this.auditService.log({
      adminUserId,
      action: 'PUBLISH_RADIO_STATION',
      entityType: 'RadioStation',
      entityId: id,
      details: { name: station.name, slug: station.slug },
    });

    await this.invalidateRadioCache();

    return this.mapToAdminDto(updated, updated.category);
  }

  /**
   * Unpublish Station
   */
  async unpublish(id: string, adminUserId?: string): Promise<AdminRadioStation> {
    const station = await this.prisma.radioStation.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!station) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    const updated = await this.prisma.radioStation.update({
      where: { id },
      data: {
        status: ContentStatus.DRAFT,
      },
      include: { category: true },
    });

    await this.auditService.log({
      adminUserId,
      action: 'UNPUBLISH_RADIO_STATION',
      entityType: 'RadioStation',
      entityId: id,
      details: { name: station.name, slug: station.slug },
    });

    await this.invalidateRadioCache();

    return this.mapToAdminDto(updated, updated.category);
  }

  /**
   * Archive Station
   */
  async archive(id: string, adminUserId?: string): Promise<AdminRadioStation> {
    const station = await this.prisma.radioStation.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!station) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    const updated = await this.prisma.radioStation.update({
      where: { id },
      data: {
        status: ContentStatus.ARCHIVED,
        isVisible: false,
      },
      include: { category: true },
    });

    await this.auditService.log({
      adminUserId,
      action: 'ARCHIVE_RADIO_STATION',
      entityType: 'RadioStation',
      entityId: id,
      details: { name: station.name, slug: station.slug },
    });

    await this.invalidateRadioCache();

    return this.mapToAdminDto(updated, updated.category);
  }

  /**
   * Delete Station
   */
  async delete(id: string, adminUserId?: string): Promise<{ deleted: boolean }> {
    const station = await this.prisma.radioStation.findUnique({
      where: { id },
    });
    if (!station) {
      throw new NotFoundException(`Radio station not found with id ${id}`);
    }

    await this.prisma.radioStation.delete({
      where: { id },
    });

    await this.auditService.log({
      adminUserId,
      action: 'DELETE_RADIO_STATION',
      entityType: 'RadioStation',
      entityId: id,
      details: { name: station.name, slug: station.slug },
    });

    await this.invalidateRadioCache();

    return { deleted: true };
  }

  private async invalidateRadioCache(): Promise<void> {
    if (this.cache) {
      await Promise.all([
        this.cache.invalidatePattern('mc:radio:*'),
        this.cache.invalidatePattern('mc:cat:*'),
        this.cache.invalidatePattern('mc:browse:*'),
      ]);
    }
  }

  /**
   * Safe mapping for Public consumption (zero private rights notes or tokens)
   */
  private mapToPublicDto(record: RadioStationEntity): PublicRadioStation {
    return {
      id: record.id,
      slug: record.slug,
      name: record.name,
      nameAr: record.nameAr,
      description: record.description,
      descriptionAr: record.descriptionAr,
      countryCode: record.countryCode,
      countryName: record.countryName,
      countryNameAr: record.countryNameAr,
      city: record.city,
      cityAr: record.cityAr,
      broadcasterName: record.broadcasterName,
      stationType: record.stationType as any,
      streamUrl: record.streamUrl,
      streamProtocol: record.streamProtocol as any,
      mimeType: record.mimeType,
      officialPageUrl: record.officialPageUrl,
      publicAttribution: record.publicAttribution,
      publicAttributionAr: record.publicAttributionAr,
      coverImageUrl: record.coverImageUrl,
      displayOrder: record.displayOrder,
      isFeatured: record.isFeatured,
      technicalStatus: record.technicalStatus as any,
      isLive: true,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  /**
   * Full mapping for Admin review & audit
   */
  private mapToAdminDto(
    record: RadioStationEntity,
    category?: CategoryEntity | null,
  ): AdminRadioStation {
    const publicDto = this.mapToPublicDto(record);
    return {
      ...publicDto,
      fallbackStreamUrls: record.fallbackStreamUrls,
      sourceProvider: record.sourceProvider,
      sourceReferenceUrl: record.sourceReferenceUrl,
      streamingPermissionStatus: record.streamingPermissionStatus as any,
      streamingPermissionEvidence: record.streamingPermissionEvidence,
      downloadPermitted: record.downloadPermitted,
      rightsReviewedAt: record.rightsReviewedAt?.toISOString() || null,
      rightsReviewedBy: record.rightsReviewedBy,
      categoryId: record.categoryId,
      category: category
        ? {
            id: category.id,
            slug: category.slug,
            name: category.name,
            nameAr: category.nameAr,
            description: category.description,
            descriptionAr: category.descriptionAr,
            icon: category.icon,
            coverImageUrl: category.coverImageUrl,
            displayOrder: category.displayOrder,
            isVisible: category.isVisible,
            isActive: category.isActive,
            isArchived: category.isArchived,
            contentKind: category.contentKind as any,
            layoutType: category.layoutType as any,
            parentId: category.parentId,
            createdAt: category.createdAt.toISOString(),
            updatedAt: category.updatedAt.toISOString(),
          }
        : undefined,
      status: record.status as any,
      isActive: record.isActive,
      isVisible: record.isVisible,
      lastCheckedAt: record.lastCheckedAt?.toISOString() || null,
      lastErrorCode: record.lastErrorCode,
    };
  }
}
