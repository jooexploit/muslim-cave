import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { SecurityModule } from './common/security/security.module';
import { UserAuthModule } from './user-auth/user-auth.module';
import { CacheModule } from './common/cache/cache.module';
import { QueueModule } from './common/queue/queue.module';
import { HealthModule } from './health/health.module';
import { CategoryModule } from './category/category.module';
import { AudioItemModule } from './audio-item/audio-item.module';
import { StorageModule } from './storage/storage.module';
import { StreamModule } from './stream/stream.module';
import { CreatorModule } from './creator/creator.module';
import { SeriesModule } from './series/series.module';
import { AdminModule } from './admin/admin.module';
import { BrowseModule } from './browse/browse.module';
import { QuranModule } from './quran/quran.module';
import { RadioStationsModule } from './radio-stations/radio-stations.module';
import { MusicFreeModule } from './music-free/music-free.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    SecurityModule,
    UserAuthModule,
    CacheModule,
    QueueModule,
    StorageModule,
    HealthModule,
    CategoryModule,
    AudioItemModule,
    StreamModule,
    CreatorModule,
    SeriesModule,
    AdminModule,
    BrowseModule,
    QuranModule,
    RadioStationsModule,
    MusicFreeModule,
  ],
})
export class AppModule {}
