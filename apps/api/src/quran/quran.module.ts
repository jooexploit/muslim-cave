import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { QuranService } from './quran.service';
import { QuranSyncService } from './quran-sync.service';
import { QuranController } from './quran.controller';
import { AdminQuranController } from './admin-quran.controller';
import { Mp3QuranProvider } from './providers/mp3quran.provider';
import { AlQuranCloudProvider } from './providers/alquran-cloud.provider';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [PrismaModule, forwardRef(() => AdminModule)],
  controllers: [QuranController, AdminQuranController],
  providers: [
    QuranService,
    QuranSyncService,
    Mp3QuranProvider,
    AlQuranCloudProvider,
  ],
  exports: [QuranService, QuranSyncService],
})
export class QuranModule {}
