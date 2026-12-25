import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard, AuthenticatedAdminRequest } from '../auth/admin-auth.guard';
import { AdminAudioItemService } from './admin-audio-item.service';
import {
  ApiResponse,
  AdminAudioItem,
  CreateAudioItemDto,
  UpdateAudioItemDto,
  PaginatedResponse,
  ContentStatus,
} from '@muslim-cave/types';

@Controller('admin/audio-items')
@UseGuards(AdminAuthGuard)
export class AdminAudioItemController {
  constructor(private readonly audioItemService: AdminAudioItemService) {}

  @Get()
  async getAudioItems(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('seriesId') seriesId?: string,
    @Query('status') status?: ContentStatus,
  ): Promise<ApiResponse<PaginatedResponse<AdminAudioItem>>> {
    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '20', 10)));
    const result = await this.audioItemService.findAll({
      page: pageNum,
      limit: limitNum,
      search,
      categoryId,
      creatorId,
      seriesId,
      status,
    });

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Get(':id')
  async getAudioItem(@Param('id') id: string): Promise<ApiResponse<AdminAudioItem>> {
    const item = await this.audioItemService.findById(id);
    return {
      success: true,
      data: item,
      timestamp: new Date().toISOString(),
    };
  }

  @Post()
  async createAudioItem(
    @Body() dto: CreateAudioItemDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminAudioItem>> {
    const item = await this.audioItemService.create(dto, req.adminUser?.id);
    return {
      success: true,
      data: item,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id')
  async updateAudioItem(
    @Param('id') id: string,
    @Body() dto: UpdateAudioItemDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminAudioItem>> {
    const item = await this.audioItemService.update(id, dto, req.adminUser?.id);
    return {
      success: true,
      data: item,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/publish')
  async publishAudioItem(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminAudioItem>> {
    const item = await this.audioItemService.publish(id, req.adminUser?.id);
    return {
      success: true,
      data: item,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/unpublish')
  async unpublishAudioItem(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminAudioItem>> {
    const item = await this.audioItemService.unpublish(id, req.adminUser?.id);
    return {
      success: true,
      data: item,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/archive')
  async archiveAudioItem(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminAudioItem>> {
    const item = await this.audioItemService.archive(id, req.adminUser?.id);
    return {
      success: true,
      data: item,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete(':id')
  async deleteAudioItem(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const result = await this.audioItemService.delete(id, req.adminUser?.id);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }
}
