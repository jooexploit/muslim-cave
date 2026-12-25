import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RateLimit, RateLimitGuard } from '../../common/security/rate-limiter.service';
import { AdminAuthGuard, AuthenticatedAdminRequest } from '../auth/admin-auth.guard';
import { AdminAuditService } from '../audit/admin-audit.service';
import { InsightsService } from './insights.service';

@Controller('insights')
@UseGuards(RateLimitGuard)
export class ListenerController {
  constructor(private readonly insights: InsightsService) {}

  @Get('config')
  @Header('Cache-Control', 'no-store')
  config() {
    return this.insights.config();
  }

  @Post('events')
  @RateLimit({ keyPrefix: 'listener-events', limit: 120, ttlSeconds: 60 })
  event(@Body() input: Record<string, unknown>) {
    return this.insights.record(input);
  }

  @Post('feedback')
  @RateLimit({ keyPrefix: 'listener-feedback', limit: 10, ttlSeconds: 600 })
  submit(@Body() input: Record<string, unknown>) {
    return this.insights.submit(input);
  }
}

@Controller('admin/insights')
@UseGuards(AdminAuthGuard)
export class AdminInsightsController {
  constructor(
    private readonly insights: InsightsService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  summary(@Query('days') days = '7', @Query('offset') offset = '0', @Query('status') status = 'all') {
    return this.insights.summary(Number(days), Number(offset), status);
  }

  @Patch('feedback/:id')
  resolve(@Param('id') id: string, @Body('resolved') resolved: unknown) {
    return this.insights.resolve(id, resolved);
  }

  @Patch('donation')
  async update(@Body('donationUrl') url: unknown, @Req() req: AuthenticatedAdminRequest) {
    const config = await this.insights.setLink(url);
    await this.audit.log({
      adminUserId: req.adminUser?.id,
      entityType: 'SystemStatus',
      action: 'UPDATE_DONATION_LINK',
      details: { enabled: !!config.donationUrl },
    });
    return config;
  }
}
