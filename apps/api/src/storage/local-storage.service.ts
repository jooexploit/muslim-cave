import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { StorageService, StorageFileStats, StorageStreamResult } from './storage.interface';

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly logger = new Logger(LocalStorageService.name);
  private readonly baseDir: string;

  constructor(private readonly configService: ConfigService) {
    const configuredPath = this.configService.get<string>('STORAGE_LOCAL_DIR');
    const workspaceRoot = this.findWorkspaceRoot() || process.cwd();

    if (configuredPath) {
      this.baseDir = path.isAbsolute(configuredPath)
        ? configuredPath
        : path.resolve(workspaceRoot, configuredPath);
    } else {
      this.baseDir = path.resolve(workspaceRoot, 'storage', 'audio');
    }

    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
    this.logger.log(`Initialized local storage directory at: ${this.baseDir}`);
  }

  private findWorkspaceRoot(): string | null {
    let cur = path.resolve(process.cwd());
    while (cur !== path.parse(cur).root) {
      if (fs.existsSync(path.join(cur, 'pnpm-workspace.yaml'))) {
        return cur;
      }
      cur = path.dirname(cur);
    }
    return null;
  }

  private resolveDefaultStorageDir(): string {
    const root = this.findWorkspaceRoot() || process.cwd();
    return path.join(root, 'storage', 'audio');
  }

  /**
   * Resolves and verifies that the storage key stays strictly inside baseDir.
   * Throws BadRequestException on directory traversal attempts.
   */
  private resolveSafePath(key: string): string {
    if (!key || typeof key !== 'string') {
      throw new BadRequestException('Invalid storage key');
    }

    // Reject null bytes
    if (key.includes('\0')) {
      throw new BadRequestException('Storage key contains illegal characters');
    }

    // Check for directory traversal attempts
    const parts = key.split(/[\/\\]/);
    if (parts.some((part) => part === '..')) {
      throw new BadRequestException('Directory traversal attempt detected in storage key');
    }

    const resolvedPath = path.resolve(this.baseDir, key);

    // Verify boundary confinement
    if (!resolvedPath.startsWith(this.baseDir + path.sep) && resolvedPath !== this.baseDir) {
      throw new BadRequestException('Directory traversal attempt detected in storage key');
    }

    return resolvedPath;
  }

  private detectContentType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    switch (ext) {
      case '.mp3':
        return 'audio/mpeg';
      case '.m4a':
      case '.aac':
        return 'audio/mp4';
      case '.ogg':
      case '.oga':
        return 'audio/ogg';
      case '.wav':
        return 'audio/wav';
      case '.flac':
        return 'audio/flac';
      default:
        return 'audio/mpeg';
    }
  }

  async exists(key: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(key);
    return fs.existsSync(fullPath);
  }

  async getStats(key: string): Promise<StorageFileStats> {
    const fullPath = this.resolveSafePath(key);
    try {
      const stat = await fs.promises.stat(fullPath);
      return {
        size: stat.size,
        exists: stat.isFile(),
        mimeType: this.detectContentType(fullPath),
      };
    } catch {
      return {
        size: 0,
        exists: false,
      };
    }
  }

  async readBytes(key: string, length: number, offset = 0): Promise<Buffer> {
    const fullPath = this.resolveSafePath(key);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException(`Storage item "${key}" not found`);
    }

    const fd = await fs.promises.open(fullPath, 'r');
    try {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await fd.read(buffer, 0, length, offset);
      return buffer.subarray(0, bytesRead);
    } finally {
      await fd.close();
    }
  }

  async getStream(
    key: string,
    range?: { start: number; end: number },
  ): Promise<StorageStreamResult> {
    const fullPath = this.resolveSafePath(key);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException(`Storage item "${key}" not found`);
    }

    const stat = await fs.promises.stat(fullPath);
    const totalSize = stat.size;
    const contentType = this.detectContentType(fullPath);

    if (range) {
      const { start, end } = range;
      const contentLength = end - start + 1;
      const stream = fs.createReadStream(fullPath, { start, end });
      return {
        stream,
        contentLength,
        totalSize,
        contentType,
      };
    }

    const stream = fs.createReadStream(fullPath);
    return {
      stream,
      contentLength: totalSize,
      totalSize,
      contentType,
    };
  }

  async save(key: string, data: Buffer): Promise<string> {
    const fullPath = this.resolveSafePath(key);
    const parentDir = path.dirname(fullPath);

    if (!fs.existsSync(parentDir)) {
      await fs.promises.mkdir(parentDir, { recursive: true });
    }

    await fs.promises.writeFile(fullPath, data);
    return key;
  }

  async delete(key: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(key);
    try {
      if (fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath);
        return true;
      }
      return false;
    } catch (err) {
      this.logger.warn(`Failed to delete storage item "${key}": ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }
}
