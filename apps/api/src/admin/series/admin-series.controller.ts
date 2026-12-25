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
import { AdminSeriesService, EpisodeReorderItem } from './admin-series.service';
import {
  ApiResponse,
  AudioSeries,
  CreateSeriesDto,
  UpdateSeriesDto,
  PaginatedResponse,
} from '@muslim-cave/types';

@Controller('admin/series')
@UseGuards(AdminAuthGuard)
export class AdminSeriesController {
  constructor(private readonly seriesService: AdminSeriesService) {}

  @Get()
  async getSeries(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ): Promise<ApiResponse<PaginatedResponse<AudioSeries>>> {
    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '20', 10)));
    const result = await this.seriesService.findAll(pageNum, limitNum, search);

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Get(':id')
  async getSeriesById(@Param('id') id: string): Promise<ApiResponse<any>> {
    const series = await this.seriesService.findById(id);
    return {
      success: true,
      data: series,
      timestamp: new Date().toISOString(),
    };
  }

  @Post()
  async createSeries(
    @Body() dto: CreateSeriesDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AudioSeries>> {
    const series = await this.seriesService.create(dto, req.adminUser?.id);
    return {
      success: true,
      data: series,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id')
  async updateSeries(
    @Param('id') id: string,
    @Body() dto: UpdateSeriesDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AudioSeries>> {
    const series = await this.seriesService.update(id, dto, req.adminUser?.id);
    return {
      success: true,
      data: series,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id/reorder')
  async reorderEpisodes(
    @Param('id') id: string,
    @Body('episodes') episodes: EpisodeReorderItem[],
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ reordered: number }>> {
    const result = await this.seriesService.reorderEpisodes(
      id,
      episodes,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete(':id')
  async deleteSeries(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const result = await this.seriesService.delete(id, req.adminUser?.id);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }
}
