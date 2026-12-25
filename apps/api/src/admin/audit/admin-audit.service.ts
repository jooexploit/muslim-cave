import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogParams {
  adminUserId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(params: AuditLogParams): Promise<void> {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          adminUserId: params.adminUserId,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId,
          details: params.details ? JSON.parse(JSON.stringify(params.details)) : undefined,
          ipAddress: params.ipAddress,
        },
      });
      this.logger.log(`Audit: ${params.action} on ${params.entityType}:${params.entityId || 'N/A'}`);
    } catch (err) {
      this.logger.error(`Failed to record audit log: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async getRecentLogs(limit = 50, page = 1) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          adminUser: {
            select: { id: true, username: true, email: true },
          },
        },
      }),
      this.prisma.adminAuditLog.count(),
    ]);

    return {
      items: items.map((log) => ({
        id: log.id,
        adminUserId: log.adminUserId,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        details: log.details as Record<string, unknown> | null,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
