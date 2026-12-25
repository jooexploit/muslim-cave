import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service';
import { S3StorageService } from './s3-storage.service';
import { StorageCleanupService } from './storage-cleanup.service';
import { STORAGE_SERVICE } from './storage.interface';
import { PrismaModule } from '../prisma/prisma.module';

@Global()
@Module({
  imports: [ConfigModule, PrismaModule],
  providers: [
    LocalStorageService,
    S3StorageService,
    StorageCleanupService,
    {
      provide: STORAGE_SERVICE,
      useFactory: (
        configService: ConfigService,
        localService: LocalStorageService,
        s3Service: S3StorageService,
      ) => {
        const driver = configService.get<string>('STORAGE_DRIVER', 'local').toLowerCase();
        if (driver === 's3') {
          return s3Service;
        }
        return localService;
      },
      inject: [ConfigService, LocalStorageService, S3StorageService],
    },
  ],
  exports: [STORAGE_SERVICE, LocalStorageService, S3StorageService, StorageCleanupService],
})
export class StorageModule {}
