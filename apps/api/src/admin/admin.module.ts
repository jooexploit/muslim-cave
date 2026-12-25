import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { AudioItemModule } from '../audio-item/audio-item.module';
import { RadioStationsModule } from '../radio-stations/radio-stations.module';
import { AdminRadioStationsController } from './radio-stations/admin-radio-stations.controller';

import { AdminAuditService } from './audit/admin-audit.service';
import { AdminAuthService } from './auth/admin-auth.service';
import { AdminAuthGuard } from './auth/admin-auth.guard';
import { AdminAuthController } from './auth/admin-auth.controller';

import { AdminDashboardService } from './dashboard/admin-dashboard.service';
import { AdminDashboardController } from './dashboard/admin-dashboard.controller';

import { AdminCategoryService } from './category/admin-category.service';
import { AdminCategoryController } from './category/admin-category.controller';

import { AdminCreatorService } from './creator/admin-creator.service';
import { AdminCreatorController } from './creator/admin-creator.controller';

import { AdminSeriesService } from './series/admin-series.service';
import { AdminSeriesController } from './series/admin-series.controller';

import { AdminAudioItemService } from './audio-item/admin-audio-item.service';
import { AdminAudioItemController } from './audio-item/admin-audio-item.controller';

import { AdminIngestionController } from './ingestion/admin-ingestion.controller';

import { AdminBrowseService } from './browse/admin-browse.service';
import { AdminBrowseController } from './browse/admin-browse.controller';
import { AdminMonitoringService } from './monitoring/admin-monitoring.service';
import { AdminInsightsController, ListenerController } from './monitoring/insights.controller';
import { InsightsService } from './monitoring/insights.service';
import { AdminMonitoringController } from './monitoring/admin-monitoring.controller';
import { MusicFreeModule } from '../music-free/music-free.module';

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    AudioItemModule,
    forwardRef(() => RadioStationsModule),
    forwardRef(() => MusicFreeModule),
  ],
  controllers: [
    ListenerController,
    AdminInsightsController,
    AdminAuthController,
    AdminDashboardController,
    AdminCategoryController,
    AdminCreatorController,
    AdminSeriesController,
    AdminAudioItemController,
    AdminIngestionController,
    AdminBrowseController,
    AdminRadioStationsController,
    AdminMonitoringController,
  ],
  providers: [
    InsightsService,
    AdminAuditService,
    AdminAuthService,
    AdminAuthGuard,
    AdminDashboardService,
    AdminCategoryService,
    AdminCreatorService,
    AdminSeriesService,
    AdminAudioItemService,
    AdminBrowseService,
    AdminMonitoringService,
  ],
  exports: [AdminAuthService, AdminAuthGuard, AdminAuditService],
})
export class AdminModule {}
