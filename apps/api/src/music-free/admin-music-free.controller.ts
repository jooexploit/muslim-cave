import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard, AuthenticatedAdminRequest } from '../admin/auth/admin-auth.guard';
import { AdminMusicFreeService, AdminMusicFreeStats, AdminMusicFreeInviteCode } from './admin-music-free.service';
import { MusicFreeJobStatus, MusicFreeSourceType } from '@prisma/client';
import {
  ApiResponse,
  MusicFreeJob as SharedMusicFreeJob,
  PaginatedResponse,
} from '@muslim-cave/types';

@Controller('admin/music-free')
@UseGuards(AdminAuthGuard)
export class AdminMusicFreeController {
  constructor(private readonly adminMusicFreeService: AdminMusicFreeService) {}

  @Get('invites')
  async getInvites(): Promise<ApiResponse<AdminMusicFreeInviteCode[]>> {
    return { success: true, data: await this.adminMusicFreeService.getInviteCodes(), timestamp: new Date().toISOString() };
  }

  @Post('invites')
  async createInvite(@Body() dto: { code?: string; label?: string; expiresAt?: string | null }, @Req() req: AuthenticatedAdminRequest) {
    return { success: true, data: await this.adminMusicFreeService.createInviteCode(dto, req.adminUser?.id, req.ip), timestamp: new Date().toISOString() };
  }

  @Patch('invites/:id')
  async updateInvite(@Param('id') id: string, @Body() dto: { label?: string; isActive?: boolean; expiresAt?: string | null }, @Req() req: AuthenticatedAdminRequest) {
    return { success: true, data: await this.adminMusicFreeService.updateInviteCode(id, dto, req.adminUser?.id, req.ip), timestamp: new Date().toISOString() };
  }

  @Delete('invites/:id')
  async deleteInvite(@Param('id') id: string, @Req() req: AuthenticatedAdminRequest) {
    return { success: true, data: await this.adminMusicFreeService.deleteInviteCode(id, req.adminUser?.id, req.ip), timestamp: new Date().toISOString() };
  }

  @Get('jobs')
  async getJobs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: MusicFreeJobStatus,
    @Query('sourceType') sourceType?: MusicFreeSourceType,
  ): Promise<ApiResponse<PaginatedResponse<SharedMusicFreeJob>>> {
    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '20', 10)));

    const result = await this.adminMusicFreeService.getJobs({
      page: pageNum,
      limit: limitNum,
      status,
      sourceType,
    });

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('stats')
  async getStats(): Promise<ApiResponse<AdminMusicFreeStats>> {
    const stats = await this.adminMusicFreeService.getStats();
    return {
      success: true,
      data: stats,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('jobs/:jobId')
  async getJobDetails(
    @Param('jobId') jobId: string,
  ): Promise<ApiResponse<SharedMusicFreeJob>> {
    const job = await this.adminMusicFreeService.getJobDetails(jobId);
    return {
      success: true,
      data: job,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('jobs/:jobId/retry')
  async retryJob(
    @Param('jobId') jobId: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<SharedMusicFreeJob>> {
    const adminUserId = req.adminUser?.id;
    const ipAddress = req.ip || (req.headers['x-forwarded-for'] as string);

    const job = await this.adminMusicFreeService.retryJob(jobId, adminUserId, ipAddress);
    return {
      success: true,
      data: job,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete('assets/:assetId')
  async deleteAsset(
    @Param('assetId') assetId: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const adminUserId = req.adminUser?.id;
    const ipAddress = req.ip || (req.headers['x-forwarded-for'] as string);

    const result = await this.adminMusicFreeService.deleteAsset(assetId, adminUserId, ipAddress);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }
}
