import { Test, TestingModule } from '@nestjs/testing';
import { TelegramAuthService } from './telegram-auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { RedisCacheService } from '../common/cache/redis-cache.service';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { UserRole } from '@prisma/client';

import { TelegramAuthPayload } from '@muslim-cave/types';

describe('TelegramAuthService Security & Lifecycle Verification', () => {
  let service: TelegramAuthService;
  let prisma: any;
  let configService: any;
  let redisCache: any;
  let mockRedisClient: any;

  const BOT_TOKEN = '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ';
  const BOT_USERNAME = 'Muslim_cave_bot';

  function createValidTelegramPayload(fields: Record<string, any>, botToken: string = BOT_TOKEN): TelegramAuthPayload {
    const dataCheckArr: string[] = [];
    const keys = Object.keys(fields).sort();

    for (const key of keys) {
      dataCheckArr.push(`${key}=${fields[key]}`);
    }
    const checkString = dataCheckArr.join('\n');

    const secretKey = crypto.createHash('sha256').update(botToken).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');

    return {
      ...fields,
      hash,
    } as unknown as TelegramAuthPayload;
  }

  beforeEach(async () => {
    mockRedisClient = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
    };

    redisCache = {
      getClient: jest.fn().mockReturnValue(mockRedisClient),
    };

    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      userQuota: {
        create: jest.fn(),
      },
      userSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
        update: jest.fn(),
      },
      dailyPlatformMetric: {
        upsert: jest.fn().mockResolvedValue({}),
      },
    };

    configService = {
      get: jest.fn((key: string) => {
        if (key === 'TELEGRAM_BOT_TOKEN') return BOT_TOKEN;
        if (key === 'TELEGRAM_BOT_USERNAME') return BOT_USERNAME;
        if (key === 'USER_DAILY_QUOTA_SECONDS') return '1800';
        return null;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TelegramAuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
        { provide: RedisCacheService, useValue: redisCache },
      ],
    }).compile();

    service = module.get<TelegramAuthService>(TelegramAuthService);
  });

  describe('HMAC-SHA256 Signature Verification', () => {
    it('should successfully verify a valid Telegram authentication payload and create new user', async () => {
      const authDate = Math.floor(Date.now() / 1000);
      const payload = createValidTelegramPayload({
        id: 987654321,
        first_name: 'Ahmad',
        username: 'ahmad_dev',
        auth_date: authDate,
      });

      // No existing user in DB
      prisma.user.findUnique.mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValueOnce({
        id: 'user-new-1',
        telegramId: BigInt(987654321),
        username: 'ahmad_dev',
        firstName: 'Ahmad',
        lastName: null,
        photoUrl: null,
        role: UserRole.USER,
        isActive: true,
        isSuspended: false,
        createdAt: new Date(),
        quota: {
          dailyDurationSecondsLimit: 1800,
          dailyDurationSecondsUsed: 0,
          maxConcurrentJobs: 1,
        },
      });
      prisma.userSession.create.mockResolvedValueOnce({});

      const result = await service.verifyTelegramAuth(payload, '127.0.0.1', 'JestTest');

      expect(result).toBeDefined();
      expect(result.user.telegramId).toBe('987654321');
      expect(result.user.username).toBe('ahmad_dev');
      expect(result.sessionToken).toHaveLength(64);
      expect(prisma.user.create).toHaveBeenCalled();
      expect(prisma.userSession.create).toHaveBeenCalled();
    });

    it('should reject tampered auth data where signature does not match payload', async () => {
      const authDate = Math.floor(Date.now() / 1000);
      const payload = createValidTelegramPayload({
        id: 987654321,
        first_name: 'Ahmad',
        username: 'ahmad_dev',
        auth_date: authDate,
      });

      // Attacker tampers with user ID
      const tamperedPayload = {
        ...payload,
        id: 111111111,
      };

      await expect(
        service.verifyTelegramAuth(tamperedPayload as any, '127.0.0.1', 'JestTest'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject payload with completely forged hash', async () => {
      const authDate = Math.floor(Date.now() / 1000);
      const forgedPayload = {
        id: 987654321,
        first_name: 'Forged',
        auth_date: authDate,
        hash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      };

      await expect(
        service.verifyTelegramAuth(forgedPayload as any, '127.0.0.1', 'JestTest'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('Timestamp Expiration Protection', () => {
    it('should reject authentication payload older than 15 minutes', async () => {
      // 16 minutes ago
      const expiredAuthDate = Math.floor(Date.now() / 1000) - 960;
      const payload = createValidTelegramPayload({
        id: 987654321,
        first_name: 'Ahmad',
        auth_date: expiredAuthDate,
      });

      await expect(
        service.verifyTelegramAuth(payload, '127.0.0.1', 'JestTest'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('Replay Protection', () => {
    it('should reject the exact same payload when submitted a second time (in-memory & distributed)', async () => {
      const authDate = Math.floor(Date.now() / 1000);
      const payload = createValidTelegramPayload({
        id: 987654321,
        first_name: 'Ahmad',
        auth_date: authDate,
      });

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-new-1',
        telegramId: BigInt(987654321),
        username: 'ahmad',
        firstName: 'Ahmad',
        role: UserRole.USER,
        isActive: true,
        isSuspended: false,
        createdAt: new Date(),
        quota: { dailyDurationSecondsLimit: 1800, dailyDurationSecondsUsed: 0 },
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-new-1',
        telegramId: BigInt(987654321),
        username: 'ahmad',
        firstName: 'Ahmad',
        role: UserRole.USER,
        isActive: true,
        isSuspended: false,
        createdAt: new Date(),
        quota: { dailyDurationSecondsLimit: 1800, dailyDurationSecondsUsed: 0 },
      });
      prisma.userSession.create.mockResolvedValue({});

      // First authentication succeeds
      await service.verifyTelegramAuth(payload, '127.0.0.1', 'JestTest');

      // Second attempt with same hash must be rejected
      mockRedisClient.get.mockResolvedValueOnce('1'); // Redis records it consumed
      await expect(
        service.verifyTelegramAuth(payload, '127.0.0.1', 'JestTest'),
      ).rejects.toThrow('Authentication token has already been consumed. Please re-authenticate.');
    });
  });

  describe('Bot Login Nonce Lifecycle', () => {
    it('should generate deep-link token and allow successful confirmation & polling', async () => {
      const tokenData = service.generateBotLoginToken();
      expect(tokenData.nonce).toBeDefined();
      expect(tokenData.deepLink).toContain(`https://t.me/${BOT_USERNAME}?start=auth_${tokenData.nonce}`);

      // Initially poll should return PENDING
      const initialPoll = await service.pollBotLoginStatus(tokenData.nonce);
      expect(initialPoll.status).toBe('PENDING');

      // User confirms in bot
      prisma.user.findUnique.mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValueOnce({
        id: 'user-bot-1',
        telegramId: BigInt(555666777),
        username: 'bot_user',
        firstName: 'BotUser',
        role: UserRole.USER,
        isActive: true,
        isSuspended: false,
        createdAt: new Date(),
        quota: { dailyDurationSecondsLimit: 1800, dailyDurationSecondsUsed: 0 },
      });
      prisma.userSession.create.mockResolvedValueOnce({});

      const confirmed = await service.confirmBotLogin(
        tokenData.nonce,
        555666777,
        'BotUser',
        'bot_user',
      );
      expect(confirmed).toBe(true);

      // Subsequent poll should return CONFIRMED with user details and session token
      const confirmedPoll = await service.pollBotLoginStatus(tokenData.nonce);
      expect(confirmedPoll.status).toBe('CONFIRMED');
      expect(confirmedPoll.user?.telegramId).toBe('555666777');
      expect(confirmedPoll.sessionToken).toBeDefined();

      // Polling again after consumption should return EXPIRED (nonce deleted on first poll)
      const consumedPoll = await service.pollBotLoginStatus(tokenData.nonce);
      expect(consumedPoll.status).toBe('EXPIRED');
    });
  });

  describe('Payload & Account Edge Cases', () => {
    it('should reject missing required fields with BadRequestException', async () => {
      await expect(
        service.verifyTelegramAuth({} as any, '127.0.0.1', 'JestTest'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject login for suspended account with ForbiddenException', async () => {
      const authDate = Math.floor(Date.now() / 1000);
      const payload = createValidTelegramPayload({
        id: 987654321,
        first_name: 'SuspendedUser',
        auth_date: authDate,
      });

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-suspended-1',
        telegramId: BigInt(987654321),
        isActive: true,
        isSuspended: true,
        suspensionReason: 'Abuse detected',
      });

      await expect(
        service.verifyTelegramAuth(payload, '127.0.0.1', 'JestTest'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
