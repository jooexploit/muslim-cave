import {
  AudioItem as PrismaAudioItem,
  AudioSource as PrismaAudioSource,
  Creator as PrismaCreator,
  AudioSeries as PrismaAudioSeries,
  AudioSourceType,
  ContentStatus,
  CreatorRole,
  SeriesType,
} from '@prisma/client';
import {
  PublicAudioItem,
  PublicAudioSource,
  Creator,
  AudioSeries,
} from '@muslim-cave/types';

export type AudioItemWithRelations = PrismaAudioItem & {
  creator: PrismaCreator | null;
  series: PrismaAudioSeries | null;
  audioSource: PrismaAudioSource | null;
};

export function toPublicCreatorDto(creator: PrismaCreator): Creator {
  return {
    id: creator.id,
    slug: creator.slug,
    name: creator.name,
    nameAr: creator.nameAr,
    bio: creator.bio,
    bioAr: creator.bioAr,
    avatarUrl: creator.avatarUrl,
    roles: creator.roles as CreatorRole[],
    searchAliases: (creator as any).searchAliases ?? [],
    isFeatured: (creator as any).isFeatured ?? false,
    displayOrder: (creator as any).displayOrder ?? 0,
    createdAt: creator.createdAt.toISOString(),
    updatedAt: creator.updatedAt.toISOString(),
  };
}

export function toPublicSeriesDto(series: PrismaAudioSeries): AudioSeries {
  return {
    id: series.id,
    slug: series.slug,
    title: series.title,
    titleAr: series.titleAr,
    description: series.description,
    descriptionAr: series.descriptionAr,
    coverImageUrl: series.coverImageUrl,
    type: series.type as SeriesType,
    creatorId: series.creatorId,
    createdAt: series.createdAt.toISOString(),
    updatedAt: series.updatedAt.toISOString(),
  };
}

export function toPublicAudioSourceDto(
  source: PrismaAudioSource,
  audioItemId?: string,
): PublicAudioSource {
  // Compute streamUrl dynamically pointing to secure streaming endpoint
  let streamUrl: string | null = null;
  if (source.isStreamingPermitted && audioItemId) {
    streamUrl = `/api/stream/${audioItemId}`;
  } else if (source.isStreamingPermitted && source.sourceType === AudioSourceType.EXTERNAL_URL) {
    streamUrl = source.externalUrl;
  }

  // Only expose downloadUrl if download is explicitly verified and permitted
  let downloadUrl: string | null = null;
  if (source.isDownloadPermitted) {
    downloadUrl =
      source.downloadUrl ??
      (source.sourceType === AudioSourceType.EXTERNAL_URL
        ? source.externalUrl
        : null);
  }

  return {
    id: source.id,
    sourceType: source.sourceType,
    format: source.format,
    durationSeconds: source.durationSeconds,
    bitrateKbps: source.bitrateKbps,
    // Explicit BigInt to string conversion
    fileSizeBytes: source.fileSizeBytes ? source.fileSizeBytes.toString() : null,
    acceptsRanges: source.acceptsRanges,
    providerName: source.providerName,
    attributionText: source.attributionText,
    streamUrl,
    downloadUrl,
    // Note: storageKey, licenseProofUrl, rightsVerifiedBy, and technicalNotes are strictly REDACTED
  };
}

export function toPublicAudioItemDto(
  item: AudioItemWithRelations,
): PublicAudioItem {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    titleAr: item.titleAr,
    description: item.description,
    descriptionAr: item.descriptionAr,
    coverImageUrl: item.coverImageUrl,
    status: item.status as ContentStatus,
    categoryId: item.categoryId,
    creatorId: item.creatorId,
    creator: item.creator ? toPublicCreatorDto(item.creator) : null,
    seriesId: item.seriesId,
    series: item.series ? toPublicSeriesDto(item.series) : null,
    episodeNumber: item.episodeNumber,
    seasonNumber: item.seasonNumber,
    surahNumber: item.surahNumber,
    rewayah: item.rewayah,
    recitationStyle: item.recitationStyle,
    audioSource: item.audioSource
      ? toPublicAudioSourceDto(item.audioSource, item.id)
      : null,
    publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
