import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { Request } from 'express';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { AdminAuditService } from '../audit/admin-audit.service';
import { AdminMonitoringService } from './admin-monitoring.service';
import { ServerLoadProtectionService } from '../../common/queue/server-load-protection.service';
import {
  ApiResponse,
  SystemHealthOverview,
  MonitoringChartData,
  AdminJobSummary,
  PaginatedResponse,
} from '@muslim-cave/types';

@Controller('admin/monitoring')
@UseGuards(AdminAuthGuard)
export class AdminMonitoringController {
  constructor(
    private readonly monitoringService: AdminMonitoringService,
    private readonly loadProtectionService: ServerLoadProtectionService,
    private readonly auditService: AdminAuditService,
  ) {}

  /**
   * Returns complete real-time health, load, user, and processing statistics.
   */
  @Get('overview')
  async getOverview(): Promise<ApiResponse<SystemHealthOverview>> {
    const data = await this.monitoringService.getSystemOverview();
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Returns telemetry time series charts for graphs and visual analytics.
   */
  @Get('charts')
  async getCharts(
    @Query('range') range?: 'today' | '7d' | '30d',
  ): Promise<ApiResponse<MonitoringChartData>> {
    const data = await this.monitoringService.getChartData(range || '7d');
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Returns paginated job summaries with search and filtering.
   */
  @Get('jobs')
  async getJobs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ): Promise<ApiResponse<PaginatedResponse<AdminJobSummary>>> {
    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '20', 10)));

    const result = await this.monitoringService.getJobs({
      page: pageNum,
      limit: limitNum,
      status,
      search,
    });

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Manually pause processing.
   */
  @Post('controls/pause')
  async pauseProcessing(
    @Body('reason') reason: string,
    @Req() req: Request,
  ): Promise<ApiResponse<{ paused: boolean }>> {
    await this.loadProtectionService.setManualPause(
      true,
      reason || 'Administrator manually paused processing via dashboard',
    );

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: 'LOAD_PROTECTION_MANUAL_PAUSE',
      entityType: 'QUEUE_SYSTEM',
      entityId: 'global',
      details: { reason },
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: { paused: true },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Manually resume processing.
   */
  @Post('controls/resume')
  async resumeProcessing(@Req() req: Request): Promise<ApiResponse<{ resumed: boolean }>> {
    await this.loadProtectionService.setManualPause(false);

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: 'LOAD_PROTECTION_MANUAL_RESUME',
      entityType: 'QUEUE_SYSTEM',
      entityId: 'global',
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: { resumed: true },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Emergency stop toggle.
   */
  @Post('controls/emergency-stop')
  async toggleEmergencyStop(
    @Body('enabled') enabled: boolean,
    @Body('reason') reason: string,
    @Req() req: Request,
  ): Promise<ApiResponse<{ emergencyStop: boolean }>> {
    if (typeof enabled !== 'boolean') {
      throw new BadRequestException('"enabled" boolean field is required.');
    }

    await this.loadProtectionService.setEmergencyStop(enabled);

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: enabled ? 'EMERGENCY_STOP_ACTIVATED' : 'EMERGENCY_STOP_DEACTIVATED',
      entityType: 'QUEUE_SYSTEM',
      entityId: 'global',
      details: { reason },
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: { emergencyStop: enabled },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Toggle automatic hysteresis load protection.
   */
  @Post('controls/toggle-auto-protection')
  async toggleAutoProtection(
    @Body('enabled') enabled: boolean,
    @Req() req: Request,
  ): Promise<ApiResponse<{ autoProtectionEnabled: boolean }>> {
    if (typeof enabled !== 'boolean') {
      throw new BadRequestException('"enabled" boolean field is required.');
    }

    await this.loadProtectionService.setAutoProtectionEnabled(enabled);

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: 'LOAD_PROTECTION_AUTO_TOGGLE',
      entityType: 'QUEUE_SYSTEM',
      entityId: 'global',
      details: { enabled },
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: { autoProtectionEnabled: enabled },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Trigger storage cleanup sweep.
   */
  @Post('controls/run-cleanup')
  async runStorageCleanup(@Req() req: Request): Promise<ApiResponse<any>> {
    const report = await this.monitoringService.triggerStorageCleanup();

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: 'STORAGE_CLEANUP_TRIGGERED',
      entityType: 'STORAGE',
      entityId: 'global',
      details: report as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: report,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Cancel a specific job.
   */
  @Post('jobs/:id/cancel')
  async cancelJob(
    @Param('id') jobId: string,
    @Req() req: Request,
  ): Promise<ApiResponse<{ cancelled: boolean }>> {
    await this.monitoringService.cancelJob(jobId);

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: 'ADMIN_JOB_CANCEL',
      entityType: 'MUSIC_FREE_JOB',
      entityId: jobId,
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: { cancelled: true },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Administrative control: Re-queue a failed job for retry.
   */
  @Post('jobs/:id/retry')
  async retryJob(
    @Param('id') jobId: string,
    @Req() req: Request,
  ): Promise<ApiResponse<{ retried: boolean }>> {
    await this.monitoringService.retryJob(jobId);

    const admin = (req as any).admin;
    await this.auditService.log({
      adminUserId: admin?.id,
      action: 'ADMIN_JOB_RETRY',
      entityType: 'MUSIC_FREE_JOB',
      entityId: jobId,
      ipAddress: req.ip,
    });

    return {
      success: true,
      data: { retried: true },
      timestamp: new Date().toISOString(),
    };
  }
}