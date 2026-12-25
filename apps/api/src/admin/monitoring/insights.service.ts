import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  feedbackKinds,
  listenerDevices,
  listenerEvents,
  listenerPages,
  ListenerSummary,
} from '@muslim-cave/types';
import { PrismaService } from '../../prisma/prisma.service';

const DAY = 86400000;
const key = 'listener_donation_url';
type Input = Record<string, unknown>;

function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== 'string' || !choices.includes(value as T)) {
    throw new BadRequestException('Invalid report field.');
  }
  return value as T;
}

function context(input: Input) {
  return {
    page: choice(input?.page, listenerPages),
    device: choice(input?.device, listenerDevices),
  };
}

export function donationLink(raw: unknown) {
  if (raw === '') return '';
  if (typeof raw === 'string' && raw.length <= 1024 && /^https:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.hostname && !url.username && !url.password) return url.href;
    } catch {
      /* handled below */
    }
  }
  throw new BadRequestException('Enter a valid HTTPS donation link or clear the field.');
}

@Injectable()
export class InsightsService implements OnModuleInit, OnModuleDestroy {
  private cleanup?: NodeJS.Timeout;
  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    const purge = () => {
      const where = { createdAt: { lt: new Date(Date.now() - 30 * DAY) } };
      void Promise.all([
        this.db.listenerEvent.deleteMany({ where }),
        this.db.listenerFeedback.deleteMany({ where }),
      ]).catch(() => Logger.warn('Listener data cleanup failed', 'Insights'));
    };
    purge();
    this.cleanup = setInterval(purge, DAY);
    this.cleanup.unref();
  }

  onModuleDestroy() {
    clearInterval(this.cleanup);
  }

  async record(input: Input) {
    const event = choice(input?.event, listenerEvents);
    const detail = input.detail;
    // No raw messages, URLs, stack traces, or arbitrary metadata.
    if (
      detail != null &&
      (!event.endsWith('_error') ||
        typeof detail !== 'string' ||
        !/^(?:(?:Type|Reference|Syntax|Range|ChunkLoad|Network|Abort)?Error(?:@[a-f0-9-]{1,64}\.js:\d{1,8}:\d{1,8})?|media-[0-4])$/.test(
          detail,
        ))
    ) {
      throw new BadRequestException('Invalid diagnostic code.');
    }
    await this.db.listenerEvent.create({
      data: { ...context(input), event, detail: typeof detail === 'string' ? detail : null },
    });
    return { success: true };
  }

  async submit(input: Input) {
    const kind = choice(input?.kind, feedbackKinds);
    const message = typeof input.message === 'string' ? input.message.trim() : '';
    if (!message || message.length > 1500 || message.includes('\0')) {
      throw new BadRequestException('Please write a message of up to 1,500 characters.');
    }
    await this.db.listenerFeedback.create({ data: { ...context(input), kind, message } });
    return { success: true };
  }

  async resolve(id: string, resolved: unknown) {
    if (typeof resolved !== 'boolean') throw new BadRequestException('Choose a status.');
    const result = await this.db.listenerFeedback.updateMany({ where: { id }, data: { resolved } });
    if (!result.count) throw new NotFoundException('This report is no longer available.');
    return { success: true };
  }

  async config() {
    const row = await this.db.systemStatus.findUnique({ where: { key } });
    return { donationUrl: row?.value || '' };
  }

  async setLink(raw: unknown) {
    const value = donationLink(raw);
    await this.db.systemStatus.upsert({ where: { key }, create: { key, value }, update: { value } });
    return { donationUrl: value };
  }

  async summary(days: number, offset: number, status: string): Promise<ListenerSummary> {
    if (
      ![1, 7, 30].includes(days) ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1000000 ||
      !['all', 'open', 'resolved'].includes(status)
    )
      throw new BadRequestException('Invalid filters.');
    const where = { createdAt: { gte: new Date(Date.now() - days * DAY) } };
    const reportsWhere = { ...where, resolved: status === 'all' ? undefined : status === 'resolved' };
    const [groups, failures, reports, reportCount, config] = await Promise.all([
      this.db.listenerEvent.groupBy({ by: ['event', 'device', 'page'], where, _count: true }),
      this.db.listenerEvent.groupBy({
        by: ['event', 'device', 'page', 'detail'],
        where: { ...where, event: { in: listenerEvents.filter((e) => e.endsWith('_error')) } },
        _count: true,
        _max: { createdAt: true },
        orderBy: { _max: { createdAt: 'desc' } },
        take: 50,
      }),
      this.db.listenerFeedback.findMany({
        where: reportsWhere,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 15,
        skip: offset,
      }),
      this.db.listenerFeedback.count({ where: reportsWhere }),
      this.config(),
    ]);
    const totals: Record<string, number> = {};
    const views: Record<string, number> = {};
    const devices: Record<string, number> = {};
    for (const { event, device, page, _count } of groups) {
      totals[event] = (totals[event] || 0) + _count;
      if (event === 'page_view') {
        views[page] = (views[page] || 0) + _count;
        devices[device] = (devices[device] || 0) + _count;
      }
    }
    return {
      ...config,
      totals,
      views,
      devices,
      reportCount,
      reports: reports.map((row) => ({
        ...row,
        ...context(row),
        kind: choice(row.kind, feedbackKinds),
        createdAt: row.createdAt.toISOString(),
      })),
      errors: failures.map(({ _count, _max, ...fields }) => ({
        ...fields,
        count: _count,
        lastSeen: _max.createdAt!.toISOString(),
      })),
    };
  }
}
