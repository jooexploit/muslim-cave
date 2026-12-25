import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from '../admin/auth/admin-auth.guard';
import { QuranService } from './quran.service';
import { QuranSyncService } from './quran-sync.service';
import { QuranSyncRequest } from '@muslim-cave/types';

@Controller('admin/quran')
@UseGuards(AdminAuthGuard)
export class AdminQuranController {
  constructor(
    private readonly quranService: QuranService,
    private readonly quranSyncService: QuranSyncService,
  ) {}

  @Get('providers')
  async getProviders() {
    const data = await this.quranService.getProviders();
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch('providers/:key/toggle')
  async toggleProvider(
    @Param('key') key: string,
    @Body('isEnabled') isEnabled: boolean,
  ) {
    const data = await this.quranService.toggleProvider(key, isEnabled);
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('sync')
  async triggerSync(@Body() syncRequest: QuranSyncRequest) {
    const data = await this.quranSyncService.syncCatalog(syncRequest);
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('cleanup-preview')
  async getCleanupPreview() {
    const data = await this.quranService.getCleanupPreview();
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('cleanup/archive')
  async archiveTestItems(@Body('itemIds') itemIds: string[]) {
    const data = await this.quranService.archiveTestItems(itemIds);
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }
}
