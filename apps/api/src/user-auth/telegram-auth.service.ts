import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisCacheService } from '../common/cache/redis-cache.service';
import { UserRole } from '@prisma/client';
import {
  PublicUser,
  TelegramAuthPayload,
  TelegramAuthResponse,
  UserQuotaDetails,
} from '@muslim-cave/types';

interface NonceRecord {
  nonce: string;
  sessionToken?: string;
  user?: PublicUser;
  quota?: UserQuotaDetails;
  isConfirmed: boolean;
  expiresAt: number;
}

@Injectable()
export class TelegramAuthService {
  private readonly logger = new Logger(TelegramAuthService.name);
  private readonly botToken: string | null;
  private readonly botUsername: string;
  private readonly SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
  private readonly AUTH_MAX_AGE_SECONDS = 900; // 15 minutes

  // In-memory sliding window replay protection for verified hashes
  private readonly consumedAuthHashes = new Map<string, number>();

  // In-memory storage for bot-link / QR nonces
  private readonly botNonces = new Map<string, NonceRecord>();

  private readonly cleanupInterval: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly redisCache?: RedisCacheService,
  ) {
    this.botToken = this.configService.get<string>('TELEGRAM_BOT_TOKEN') || null;
    this.botUsername =
      this.configService.get<string>('TELEGRAM_BOT_USERNAME') || 'Muslim_cave_bot';

    // Sweep consumed hashes every 10 minutes (unref so it doesn't block process exit)
    this.cleanupInterval = setInterval(() => this.cleanupCaches(), 10 * 60 * 1000);
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  /**
   * Cryptographically verifies Telegram Login Widget payload.
   * Algorithm per official Telegram documentation:
   * 1. Secret key = SHA256(bot_token)
   * 2. check_string = sorted alphabetically 'key=value\n' (excluding hash)
   * 3. HMAC-SHA256(check_string, secret_key) === hash
   */
  async verifyTelegramAuth(
    payload: TelegramAuthPayload,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<TelegramAuthResponse> {
    if (!payload || !payload.id || !payload.auth_date || !payload.hash) {
      throw new BadRequestException('Incomplete Telegram authentication payload');
    }

    if (!this.botToken) {
      throw new BadRequestException(
        'Telegram bot authentication is not configured on this server (TELEGRAM_BOT_TOKEN is missing).',
      );
    }

    // 1. Expiration check: Reject if auth_date is older than 15 minutes
    const nowSeconds = Math.floor(Date.now() / 1000);
    const authDate = Number(payload.auth_date);
    if (isNaN(authDate) || nowSeconds - authDate > this.AUTH_MAX_AGE_SECONDS) {
      throw new UnauthorizedException(
        'Telegram authentication session has expired. Please log in again.',
      );
    }

    // 2. Replay protection: Ensure this hash was not already consumed
    const hash = payload.hash.trim().toLowerCase();
    const redis = this.redisCache?.getClient();
    if (redis) {
      const alreadyConsumed = await redis.get(`mc:tg:hash:${hash}`).catch(() => null);
      if (alreadyConsumed) {
        throw new UnauthorizedException(
          'Authentication token has already been consumed. Please re-authenticate.',
        );
      }
    } else {
      if (this.consumedAuthHashes.has(hash)) {
        throw new UnauthorizedException(
          'Authentication token has already been consumed. Please re-authenticate.',
        );
      }
    }

    // 3. Construct check_string
    const dataCheckArr: string[] = [];
    const keys = Object.keys(payload)
      .filter((k) => k !== 'hash' && (payload as any)[k] !== undefined && (payload as any)[k] !== null)
      .sort();

    for (const key of keys) {
      dataCheckArr.push(`${key}=${(payload as any)[key]}`);
    }
    const checkString = dataCheckArr.join('\n');

    // 4. Calculate secret key & HMAC-SHA256
    const secretKey = crypto.createHash('sha256').update(this.botToken).digest();
    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(checkString)
      .digest('hex');

    // 5. Timing-safe verification
    let isHashValid = false;
    try {
      const calcBuf = Buffer.from(calculatedHash, 'hex');
      const recvBuf = Buffer.from(hash, 'hex');
      if (calcBuf.length === recvBuf.length) {
        isHashValid = crypto.timingSafeEqual(calcBuf, recvBuf);
      }
    } catch {
      isHashValid = false;
    }

    if (!isHashValid) {
      this.logger.warn(`Rejected invalid Telegram authentication signature for ID: ${payload.id}`);
      throw new UnauthorizedException('Invalid Telegram authentication signature.');
    }

    // Record hash in replay protection map
    this.consumedAuthHashes.set(hash, Date.now() + this.AUTH_MAX_AGE_SECONDS * 1000);
    if (redis) {
      await redis.set(`mc:tg:hash:${hash}`, '1', 'EX', this.AUTH_MAX_AGE_SECONDS).catch(() => {});
    }

    // 6. Upsert user in database
    const telegramId = BigInt(payload.id);
    let user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: { quota: true },
    });

    const isNewUser = !user;

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          telegramId,
          username: payload.username || null,
          firstName: payload.first_name || null,
          lastName: payload.last_name || null,
          photoUrl: payload.photo_url || null,
          role: UserRole.USER,
          lastLoginAt: new Date(),
          lastActiveAt: new Date(),
          quota: {
            create: {
              dailyDurationSecondsLimit: parseInt(
                process.env.USER_DAILY_QUOTA_SECONDS || '1800',
                10,
              ),
              dailyDurationSecondsUsed: 0,
              maxConcurrentJobs: 1,
            },
          },
        },
        include: { quota: true },
      });

      this.logger.log(`Created new Telegram user account: ${user.id} (@${user.username || user.firstName})`);

      // Update daily platform metric
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      await this.prisma.dailyPlatformMetric
        .upsert({
          where: { date: today },
          create: {
            date: today,
            newTelegramRegistrations: 1,
            activeTelegramUsers: 1,
          },
          update: {
            newTelegramRegistrations: { increment: 1 },
            activeTelegramUsers: { increment: 1 },
          },
        })
        .catch(() => {});
    } else {
      if (!user.isActive || user.isSuspended) {
        throw new ForbiddenException(
          user.suspensionReason || 'Account is suspended or deactivated.',
        );
      }

      // Update user metadata
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          username: payload.username || user.username,
          firstName: payload.first_name || user.firstName,
          lastName: payload.last_name || user.lastName,
          photoUrl: payload.photo_url || user.photoUrl,
          lastLoginAt: new Date(),
          lastActiveAt: new Date(),
        },
        include: { quota: true },
      });
    }

    // Ensure quota exists
    let quota = user.quota;
    if (!quota) {
      quota = await this.prisma.userQuota.create({
        data: {
          userId: user.id,
          dailyDurationSecondsLimit: parseInt(
            process.env.USER_DAILY_QUOTA_SECONDS || '1800',
            10,
          ),
          dailyDurationSecondsUsed: 0,
          maxConcurrentJobs: 1,
        },
      });
    }

    // 7. Create user session
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.SESSION_TTL_MS);

    await this.prisma.userSession.create({
      data: {
        sessionToken,
        userId: user.id,
        ipAddress,
        userAgent,
        expiresAt,
      },
    });

    return {
      user: this.serializeUser(user),
      quota: this.serializeQuota(quota),
      sessionToken,
    };
  }

  /**
   * Generates a deep-link QR token for Telegram Bot authentication (/start auth_<nonce>).
   */
  generateBotLoginToken(): { nonce: string; deepLink: string; botUsername: string; expiresAt: string } {
    const nonce = crypto.randomBytes(20).toString('hex');
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    this.botNonces.set(nonce, {
      nonce,
      isConfirmed: false,
      expiresAt,
    });

    const redis = this.redisCache?.getClient();
    if (redis) {
      redis
        .set(
          `mc:tg:nonce:${nonce}`,
          JSON.stringify({ nonce, isConfirmed: false, expiresAt }),
          'EX',
          600,
        )
        .catch(() => {});
    }

    const deepLink = `https://t.me/${this.botUsername}?start=auth_${nonce}`;

    return {
      nonce,
      deepLink,
      botUsername: this.botUsername,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  /**
   * Confirms a bot login token when the user sends /start auth_<nonce> to the bot.
   */
  async confirmBotLogin(
    nonce: string,
    telegramIdNum: number | string,
    firstName?: string,
    username?: string,
    photoUrl?: string,
  ): Promise<boolean> {
    let record = this.botNonces.get(nonce);
    const redis = this.redisCache?.getClient();
    if (!record && redis) {
      try {
        const raw = await redis.get(`mc:tg:nonce:${nonce}`);
        if (raw) {
          record = JSON.parse(raw);
        }
      } catch {}
    }

    if (!record || record.expiresAt < Date.now() || record.isConfirmed) {
      return false;
    }

    const telegramId = BigInt(telegramIdNum);
    let user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: { quota: true },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          telegramId,
          username: username || null,
          firstName: firstName || null,
          photoUrl: photoUrl || null,
          role: UserRole.USER,
          lastLoginAt: new Date(),
          lastActiveAt: new Date(),
          quota: {
            create: {
              dailyDurationSecondsLimit: parseInt(
                process.env.USER_DAILY_QUOTA_SECONDS || '1800',
                10,
              ),
              dailyDurationSecondsUsed: 0,
              maxConcurrentJobs: 1,
            },
          },
        },
        include: { quota: true },
      });
    } else {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          username: username || user.username,
          firstName: firstName || user.firstName,
          photoUrl: photoUrl || user.photoUrl,
          lastLoginAt: new Date(),
          lastActiveAt: new Date(),
        },
        include: { quota: true },
      });
    }

    let quota = user.quota;
    if (!quota) {
      quota = await this.prisma.userQuota.create({
        data: {
          userId: user.id,
          dailyDurationSecondsLimit: parseInt(
            process.env.USER_DAILY_QUOTA_SECONDS || '1800',
            10,
          ),
          dailyDurationSecondsUsed: 0,
          maxConcurrentJobs: 1,
        },
      });
    }

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.SESSION_TTL_MS);

    await this.prisma.userSession.create({
      data: {
        sessionToken,
        userId: user.id,
        userAgent: 'Telegram Bot DeepLink',
        expiresAt,
      },
    });

    record.isConfirmed = true;
    record.sessionToken = sessionToken;
    record.user = this.serializeUser(user);
    record.quota = this.serializeQuota(quota);

    if (redis) {
      await redis
        .set(`mc:tg:nonce:${nonce}`, JSON.stringify(record), 'EX', 600)
        .catch(() => {});
    }

    return true;
  }

  /**
   * Polls confirmation status of a bot login nonce.
   */
  async pollBotLoginStatus(nonce: string): Promise<{
    status: 'PENDING' | 'CONFIRMED' | 'EXPIRED';
    sessionToken?: string;
    user?: PublicUser;
    quota?: UserQuotaDetails;
  }> {
    const redis = this.redisCache?.getClient();
    let record = this.botNonces.get(nonce);

    if (!record && redis) {
      try {
        const raw = await redis.get(`mc:tg:nonce:${nonce}`);
        if (raw) {
          record = JSON.parse(raw);
        }
      } catch {}
    }

    if (!record || record.expiresAt < Date.now()) {
      return { status: 'EXPIRED' };
    }

    if (record.isConfirmed && record.sessionToken && record.user) {
      const response = {
        status: 'CONFIRMED' as const,
        sessionToken: record.sessionToken,
        user: record.user,
        quota: record.quota,
      };
      this.botNonces.delete(nonce);
      if (redis) {
        await redis.del(`mc:tg:nonce:${nonce}`).catch(() => {});
      }
      return response;
    }

    return { status: 'PENDING' };
  }

  /**
   * Validates an active user session token.
   */
  async validateSession(sessionToken: string): Promise<{ user: PublicUser; quota: UserQuotaDetails } | null> {
    if (!sessionToken) return null;

    const session = await this.prisma.userSession.findUnique({
      where: { sessionToken },
      include: {
        user: {
          include: { quota: true },
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    const user = session.user;
    if (!user || !user.isActive || user.isSuspended) {
      return null;
    }

    // Refresh quota reset if past UTC midnight
    const quota = await this.ensureDailyQuotaFreshness(user.id, user.quota);

    // Update last active in background
    this.prisma.user
      .update({
        where: { id: user.id },
        data: { lastActiveAt: new Date() },
      })
      .catch(() => {});

    return {
      user: this.serializeUser(user),
      quota: this.serializeQuota(quota),
    };
  }

  /**
   * Invalidates a user session.
   */
  async logout(sessionToken: string): Promise<void> {
    if (!sessionToken) return;
    await this.prisma.userSession.deleteMany({
      where: { sessionToken },
    });
  }

  /**
   * Ensures daily quota resets at 00:00 UTC.
   */
  private async ensureDailyQuotaFreshness(userId: string, currentQuota: any) {
    if (!currentQuota) {
      return this.prisma.userQuota.create({
        data: {
          userId,
          dailyDurationSecondsLimit: parseInt(
            process.env.USER_DAILY_QUOTA_SECONDS || '1800',
            10,
          ),
          dailyDurationSecondsUsed: 0,
          maxConcurrentJobs: 1,
        },
      });
    }

    const now = new Date();
    const resetAt = new Date(currentQuota.dailyResetAt);
    const isNextDay =
      now.getUTCFullYear() !== resetAt.getUTCFullYear() ||
      now.getUTCMonth() !== resetAt.getUTCMonth() ||
      now.getUTCDate() !== resetAt.getUTCDate();

    if (isNextDay) {
      return this.prisma.userQuota.update({
        where: { id: currentQuota.id },
        data: {
          dailyDurationSecondsUsed: 0,
          dailyResetAt: now,
        },
      });
    }

    return currentQuota;
  }

  private serializeUser(user: any): PublicUser {
    return {
      id: user.id,
      telegramId: user.telegramId.toString(),
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      photoUrl: user.photoUrl,
      role: user.role as UserRole,
      isActive: user.isActive,
      isSuspended: user.isSuspended,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  private serializeQuota(quota: any): UserQuotaDetails {
    const limit = quota.dailyDurationSecondsLimit;
    const used = quota.dailyDurationSecondsUsed;
    return {
      dailyDurationSecondsLimit: limit,
      dailyDurationSecondsUsed: used,
      dailyRemainingSeconds: Math.max(0, limit - used),
      dailyResetAt: quota.dailyResetAt ? new Date(quota.dailyResetAt).toISOString() : new Date().toISOString(),
      maxConcurrentJobs: quota.maxConcurrentJobs,
      activeJobsCount: quota.activeJobsCount,
      totalJobsCompleted: quota.totalJobsCompleted,
      totalAudioSecondsProcessed: quota.totalAudioSecondsProcessed,
    };
  }

  private cleanupCaches(): void {
    const now = Date.now();
    for (const [hash, expiry] of this.consumedAuthHashes.entries()) {
      if (expiry <= now) this.consumedAuthHashes.delete(hash);
    }
    for (const [nonce, record] of this.botNonces.entries()) {
      if (record.expiresAt <= now) this.botNonces.delete(nonce);
    }
  }
}
