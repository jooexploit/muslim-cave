import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminDashboardStats, AdminAudioItem } from '@muslim-cave/types';

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(): Promise<AdminDashboardStats> {
    const [
      totalTracks,
      publishedTracks,
      draftTracks,
      reviewTracks,
      archivedTracks,
      totalCreators,
      totalSeries,
      totalCategories,
      recentItems,
    ] = await Promise.all([
      this.prisma.audioItem.count(),
      this.prisma.audioItem.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.audioItem.count({ where: { status: 'DRAFT' } }),
      this.prisma.audioItem.count({ where: { status: 'READY_FOR_REVIEW' } }),
      this.prisma.audioItem.count({ where: { status: 'ARCHIVED' } }),
      this.prisma.creator.count(),
      this.prisma.audioSeries.count(),
      this.prisma.category.count({ where: { isArchived: false } }),
      this.prisma.audioItem.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          category: true,
          creator: true,
          series: true,
          audioSource: true,
        },
      }),
    ]);

    const recentTracks: AdminAudioItem[] = recentItems.map((item) => ({
      id: item.id,
      slug: item.slug,
      title: item.title,
      titleAr: item.titleAr,
      description: item.description,
      descriptionAr: item.descriptionAr,
      coverImageUrl: item.coverImageUrl,
      status: item.status,
      categoryId: item.categoryId,
      category: item.category
        ? {
            id: item.category.id,
            slug: item.category.slug,
            name: item.category.name,
            nameAr: item.category.nameAr,
            description: item.category.description,
            descriptionAr: item.category.descriptionAr,
            icon: item.category.icon,
            displayOrder: item.category.displayOrder,
            isVisible: item.category.isVisible,
            isActive: item.category.isActive,
            isArchived: item.category.isArchived,
            layoutType: item.category.layoutType,
            parentId: item.category.parentId,
            createdAt: item.category.createdAt.toISOString(),
            updatedAt: item.category.updatedAt.toISOString(),
          }
        : null,
      creatorId: item.creatorId,
      creator: item.creator
        ? {
            id: item.creator.id,
            slug: item.creator.slug,
            name: item.creator.name,
            nameAr: item.creator.nameAr,
            bio: item.creator.bio,
            bioAr: item.creator.bioAr,
            avatarUrl: item.creator.avatarUrl,
            roles: item.creator.roles,
            createdAt: item.creator.createdAt.toISOString(),
            updatedAt: item.creator.updatedAt.toISOString(),
          }
        : null,
      seriesId: item.seriesId,
      series: item.series
        ? {
            id: item.series.id,
            slug: item.series.slug,
            title: item.series.title,
            titleAr: item.series.titleAr,
            description: item.series.description,
            descriptionAr: item.series.descriptionAr,
            coverImageUrl: item.series.coverImageUrl,
            type: item.series.type,
            creatorId: item.series.creatorId,
            createdAt: item.series.createdAt.toISOString(),
            updatedAt: item.series.updatedAt.toISOString(),
          }
        : null,
      episodeNumber: item.episodeNumber,
      seasonNumber: item.seasonNumber,
      surahNumber: item.surahNumber,
      rewayah: item.rewayah,
      recitationStyle: item.recitationStyle,
      audioSourceId: item.audioSourceId,
      audioSource: item.audioSource
        ? {
            id: item.audioSource.id,
            sourceType: item.audioSource.sourceType,
            storageProvider: item.audioSource.storageProvider,
            storageKey: item.audioSource.storageKey,
            externalUrl: item.audioSource.externalUrl,
            downloadUrl: item.audioSource.downloadUrl,
            format: item.audioSource.format,
            durationSeconds: item.audioSource.durationSeconds,
            bitrateKbps: item.audioSource.bitrateKbps,
            fileSizeBytes: item.audioSource.fileSizeBytes
              ? item.audioSource.fileSizeBytes.toString()
              : null,
            acceptsRanges: item.audioSource.acceptsRanges,
            providerName: item.audioSource.providerName,
            attributionText: item.audioSource.attributionText,
            licenseType: item.audioSource.licenseType,
            licenseProofUrl: item.audioSource.licenseProofUrl,
            isStreamingPermitted: item.audioSource.isStreamingPermitted,
            isDownloadPermitted: item.audioSource.isDownloadPermitted,
            rightsStatus: item.audioSource.rightsStatus,
            rightsVerifiedAt: item.audioSource.rightsVerifiedAt
              ? item.audioSource.rightsVerifiedAt.toISOString()
              : null,
            rightsVerifiedBy: item.audioSource.rightsVerifiedBy,
            takedownReason: item.audioSource.takedownReason,
            technicalStatus: item.audioSource.technicalStatus,
            lastTechnicalCheckAt: item.audioSource.lastTechnicalCheckAt
              ? item.audioSource.lastTechnicalCheckAt.toISOString()
              : null,
            technicalNotes: item.audioSource.technicalNotes,
            createdAt: item.audioSource.createdAt.toISOString(),
            updatedAt: item.audioSource.updatedAt.toISOString(),
          }
        : null,
      publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }));

    return {
      totalTracks,
      publishedTracks,
      draftTracks,
      reviewTracks,
      archivedTracks,
      totalCreators,
      totalSeries,
      totalCategories,
      recentTracks,
    };
  }
}
