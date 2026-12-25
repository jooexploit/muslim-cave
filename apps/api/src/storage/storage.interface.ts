import { Readable } from 'stream';

export interface StorageFileStats {
  size: number;
  exists: boolean;
  mimeType?: string;
}

export interface StorageStreamResult {
  stream: Readable;
  contentLength: number;
  totalSize: number;
  contentType: string;
}

export interface StorageService {
  exists(key: string): Promise<boolean>;
  getStats(key: string): Promise<StorageFileStats>;
  readBytes(key: string, length: number, offset?: number): Promise<Buffer>;
  getStream(key: string, range?: { start: number; end: number }): Promise<StorageStreamResult>;
  save(key: string, data: Buffer): Promise<string>;
  delete(key: string): Promise<boolean>;
}

export const STORAGE_SERVICE = 'STORAGE_SERVICE';
