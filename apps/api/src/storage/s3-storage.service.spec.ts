import { ConfigService } from '@nestjs/config';
import { S3StorageService } from './s3-storage.service';
import { BadRequestException } from '@nestjs/common';

describe('S3StorageService', () => {
  let service: S3StorageService;
  let configService: ConfigService;

  beforeEach(() => {
    configService = new ConfigService({
      STORAGE_S3_BUCKET: 'test-bucket',
      STORAGE_S3_REGION: 'us-east-1',
      STORAGE_S3_ENDPOINT: 'http://localhost:9000',
      STORAGE_S3_ACCESS_KEY: 'test-key',
      STORAGE_S3_SECRET_KEY: 'test-secret',
      STORAGE_S3_FORCE_PATH_STYLE: 'true',
    });
    service = new S3StorageService(configService);
    service.onModuleInit();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should sanitize keys and prevent directory traversal', () => {
    expect(() => (service as any).sanitizeKey('../secret.txt')).toThrow(BadRequestException);
    expect(() => (service as any).sanitizeKey('/etc/passwd\0')).toThrow(BadRequestException);
    expect((service as any).sanitizeKey('/audio/surah1.mp3')).toBe('audio/surah1.mp3');
  });
});
