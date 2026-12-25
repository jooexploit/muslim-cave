import type { MusicFreeAsset, PublicAudioItem } from '@muslim-cave/types';
import {
  autoSaveCreation,
  listCreations,
  getPlayableCreation,
  deleteCreation,
  isCreationSaved,
  type CreationRecord,
} from './creations-storage';

export interface OfflineVocalRecord {
  assetId: string;
  sourceTitle: string;
  sourceTitleAr?: string | null;
  creatorName?: string | null;
  durationSeconds: number;
  separatedDate: string;
  savedAt: string;
  modelPreset: string;
  audioBlob: Blob;
  playableItem: PublicAudioItem;
}

export async function saveOfflineVocal(
  asset: MusicFreeAsset,
  playableItem: PublicAudioItem,
  audioBlob?: Blob,
): Promise<void> {
  await autoSaveCreation(asset, playableItem, audioBlob);
}

export async function isOfflineSaved(assetId: string): Promise<boolean> {
  return isCreationSaved(assetId);
}

export async function getOfflineVocal(
  assetId: string,
): Promise<{ blob?: Blob; objectUrl: string; playableItem: PublicAudioItem } | null> {
  const result = await getPlayableCreation(assetId);
  if (!result) return null;

  return {
    blob: result.record.audioBlob,
    objectUrl: result.objectUrl || result.playableItem.audioSource?.streamUrl || '',
    playableItem: result.playableItem,
  };
}

export async function removeOfflineVocal(assetId: string): Promise<void> {
  await deleteCreation(assetId);
}

export async function listOfflineVocals(): Promise<OfflineVocalRecord[]> {
  const list = await listCreations();
  return list.map((item) => ({
    assetId: item.id,
    sourceTitle: item.title,
    sourceTitleAr: null,
    creatorName: item.creatorName,
    durationSeconds: item.durationSeconds,
    separatedDate: item.createdAt,
    savedAt: item.savedAt,
    modelPreset: 'Default',
    audioBlob: item.audioBlob || new Blob(),
    playableItem: item.playableItem,
  }));
}
