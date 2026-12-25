import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminAuditService } from '../audit/admin-audit.service';
import { ApiResponse, AdminDashboardStats, PaginatedResponse, AdminAuditLog } from '@muslim-cave/types';

@Controller('admin/dashboard')
@UseGuards(AdminAuthGuard)
export class AdminDashboardController {
  constructor(
    private readonly dashboardService: AdminDashboardService,
    private readonly auditService: AdminAuditService,
  ) {}

  @Get('stats')
  async getStats(): Promise<ApiResponse<AdminDashboardStats>> {
    const stats = await this.dashboardService.getStats();
    return {
      success: true,
      data: stats,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('audit-logs')
  async getAuditLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<ApiResponse<PaginatedResponse<AdminAuditLog>>> {
    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '50', 10)));
    const logs = await this.auditService.getRecentLogs(limitNum, pageNum);

    return {
      success: true,
      data: logs,
      timestamp: new Date().toISOString(),
    };
  }
}
