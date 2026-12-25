import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';
import {
  StorageService,
  StorageFileStats,
  StorageStreamResult,
} from './storage.interface';

@Injectable()
export class S3StorageService implements StorageService, OnModuleInit {
  private readonly logger = new Logger(S3StorageService.name);
  private client!: S3Client;
  private bucket!: string;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    this.bucket = this.configService.get<string>('STORAGE_S3_BUCKET', 'muslim-cave-audio');
    const endpoint = this.configService.get<string>('STORAGE_S3_ENDPOINT');
    const region = this.configService.get<string>('STORAGE_S3_REGION', 'us-east-1');
    const forcePathStyle =
      this.configService.get<string>('STORAGE_S3_FORCE_PATH_STYLE', 'true') === 'true';
    const accessKeyId = this.configService.get<string>('STORAGE_S3_ACCESS_KEY', 'minioadmin');
    const secretAccessKey = this.configService.get<string>('STORAGE_S3_SECRET_KEY', 'minioadmin');

    this.client = new S3Client({
      region,
      endpoint: endpoint || undefined,
      forcePathStyle,
      credentials:
        accessKeyId && secretAccessKey
          ? {
              accessKeyId,
              secretAccessKey,
            }
          : undefined,
    });

    this.logger.log(
      `Initialized S3StorageService [Bucket: ${this.bucket}, Region: ${region}, Endpoint: ${endpoint || 'AWS-Default'}, PathStyle: ${forcePathStyle}]`,
    );
  }

  private sanitizeKey(key: string): string {
    if (!key || typeof key !== 'string') {
      throw new BadRequestException('Invalid storage key');
    }
    if (key.includes('\0') || key.includes('..')) {
      throw new BadRequestException('Illegal characters or path traversal in S3 storage key');
    }
    return key.replace(/^\/+/, '');
  }

  async exists(key: string): Promise<boolean> {
    const cleanKey = this.sanitizeKey(key);
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
        }),
      );
      return true;
    } catch (err: any) {
      if (err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
        return false;
      }
      this.logger.warn(`S3 exists check error for key ${cleanKey}: ${err.message}`);
      return false;
    }
  }

  async getStats(key: string): Promise<StorageFileStats> {
    const cleanKey = this.sanitizeKey(key);
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
        }),
      );
      return {
        size: response.ContentLength ?? 0,
        exists: true,
        mimeType: response.ContentType || 'audio/mpeg',
      };
    } catch (err: any) {
      if (err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
        return { size: 0, exists: false };
      }
      this.logger.warn(`S3 getStats error for key ${cleanKey}: ${err.message}`);
      return { size: 0, exists: false };
    }
  }

  async readBytes(key: string, length: number, offset = 0): Promise<Buffer> {
    const cleanKey = this.sanitizeKey(key);
    const rangeHeader = `bytes=${offset}-${offset + length - 1}`;

    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
          Range: rangeHeader,
        }),
      );

      if (!response.Body) {
        throw new NotFoundException(`Empty response body from S3 for "${cleanKey}"`);
      }

      const stream = response.Body as Readable;
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } catch (err: any) {
      if (err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
        throw new NotFoundException(`S3 storage item "${cleanKey}" not found`);
      }
      throw err;
    }
  }

  async getStream(
    key: string,
    range?: { start: number; end: number },
  ): Promise<StorageStreamResult> {
    const cleanKey = this.sanitizeKey(key);
    const rangeHeader = range ? `bytes=${range.start}-${range.end}` : undefined;

    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
          Range: rangeHeader,
        }),
      );

      if (!response.Body) {
        throw new NotFoundException(`S3 item "${cleanKey}" body stream is empty`);
      }

      const stream = response.Body as Readable;
      const contentLength = response.ContentLength ?? 0;
      let totalSize = contentLength;

      if (response.ContentRange) {
        const parts = response.ContentRange.split('/');
        if (parts.length === 2) {
          totalSize = parseInt(parts[1], 10) || contentLength;
        }
      }

      return {
        stream,
        contentLength,
        totalSize,
        contentType: response.ContentType || 'audio/mpeg',
      };
    } catch (err: any) {
      if (err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
        throw new NotFoundException(`S3 item "${cleanKey}" not found`);
      }
      throw err;
    }
  }

  async save(key: string, data: Buffer, contentType = 'audio/mpeg'): Promise<string> {
    const cleanKey = this.sanitizeKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: cleanKey,
        Body: data,
        ContentType: contentType,
      }),
    );
    return cleanKey;
  }

  async delete(key: string): Promise<boolean> {
    const cleanKey = this.sanitizeKey(key);
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: cleanKey,
        }),
      );
      return true;
    } catch (err: any) {
      this.logger.warn(`Failed to delete S3 item "${cleanKey}": ${err.message}`);
      return false;
    }
  }

  async getPresignedPlaybackUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    const cleanKey = this.sanitizeKey(key);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: cleanKey,
    });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }
}
