import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { TelegramBotService } from './telegram-bot.service';
import { PrismaService } from '../../prisma/prisma.service';
import { STORAGE_SERVICE } from '../../storage/storage.interface';

describe('TelegramBotService', () => {
  let service: TelegramBotService;
  let prisma: any;
  let storage: any;
  let fetchMock: jest.Mock;

  beforeEach(async () => {
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, result: { message_id: 12345 } }),
    });
    global.fetch = fetchMock;

    prisma = {
      telegramNotificationToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      telegramUserSubscription: {
        upsert: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      musicFreeJob: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      musicFreeAsset: {
        findUnique: jest.fn(),
      },
    };

    storage = {
      exists: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TelegramBotService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: STORAGE_SERVICE,
          useValue: storage,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'TELEGRAM_BOT_TOKEN') return 'test-bot-token-123';
              if (key === 'TELEGRAM_BOT_USERNAME') return 'Muslim_cave_bot';
              if (key === 'APP_BASE_URL') return 'http://localhost:3000';
              if (key === 'TELEGRAM_POLLING_ENABLED') return 'false';
              if (key === 'TELEGRAM_WEBHOOK_SECRET') return 'test-webhook-secret';
              return null;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<TelegramBotService>(TelegramBotService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createLinkingToken', () => {
    it('should generate a secure token and deep link to the bot', async () => {
      prisma.musicFreeJob.findUnique.mockResolvedValue({
        id: 'job-1',
        claimToken: 'existing-claim',
      });

      const res = await service.createLinkingToken('job-1', 'session-hash-1', 'ar');

      expect(res.token).toBeDefined();
      expect(res.token.length).toBeGreaterThanOrEqual(32);
      expect(res.deepLink).toContain('https://t.me/Muslim_cave_bot?start=mc_');
      expect(res.botUsername).toBe('Muslim_cave_bot');
      expect(prisma.telegramNotificationToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jobId: 'job-1',
            sessionTokenHash: 'session-hash-1',
            language: 'ar',
          }),
        }),
      );
    });
  });

  describe('handleUpdate (/start with deep link token)', () => {
    it('should validate token, associate chatId, update job, and send welcome message', async () => {
      const token = 'valid-token-abc';
      prisma.telegramNotificationToken.findUnique.mockResolvedValue({
        id: 'tok-rec-1',
        token,
        jobId: 'job-1',
        sessionTokenHash: 'session-hash-1',
        language: 'ar',
        expiresAt: new Date(Date.now() + 60000),
      });

      prisma.musicFreeJob.findUnique.mockResolvedValue({
        id: 'job-1',
        status: 'PROCESSING',
        claimToken: 'claim-123',
      });

      await service.handleUpdate({
        message: {
          chat: { id: 987654321 },
          from: { username: 'testuser' },
          text: `/start mc_${token}`,
        },
      });

      // Token marked used
      expect(prisma.telegramNotificationToken.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tok-rec-1' },
          data: expect.objectContaining({ isUsed: true, chatId: '987654321' }),
        }),
      );

      // Subscription upserted
      expect(prisma.telegramUserSubscription.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { sessionTokenHash: 'session-hash-1' },
          create: expect.objectContaining({ chatId: '987654321', isEnabled: true }),
        }),
      );

      // Job updated with chat ID
      expect(prisma.musicFreeJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'job-1' },
          data: expect.objectContaining({
            telegramChatId: '987654321',
            telegramUsername: 'testuser',
          }),
        }),
      );

      // Welcome message sent
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/sendMessage'),
        expect.objectContaining({
          body: expect.stringContaining('Muslim Cave'),
        }),
      );
    });

    it('should immediately send completion notification if job was already COMPLETED when user linked Telegram', async () => {
      const token = 'completed-job-token';
      prisma.telegramNotificationToken.findUnique.mockResolvedValue({
        id: 'tok-rec-2',
        token,
        jobId: 'job-already-done',
        sessionTokenHash: 'session-hash-1',
        language: 'en',
        expiresAt: new Date(Date.now() + 60000),
      });

      const completedJob = {
        id: 'job-already-done',
        status: 'COMPLETED',
        originalFilename: 'recitation.mp3',
        telegramChatId: '987654321',
        telegramLanguage: 'en',
        telegramNotificationSent: false,
        resultAssetId: 'asset-1',
        claimToken: 'claim-secret-xyz',
        resultAsset: {
          id: 'asset-1',
          storageKey: 'vocals/asset-1.mp3',
          sourceTitle: 'recitation.mp3',
        },
      };

      prisma.musicFreeJob.findUnique.mockResolvedValue(completedJob);
      storage.exists.mockResolvedValue(true);

      await service.handleUpdate({
        message: {
          chat: { id: 987654321 },
          from: { username: 'testuser' },
          text: `/start mc_${token}`,
        },
      });

      // Notification sent to user
      expect(prisma.musicFreeJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'job-already-done' },
          data: expect.objectContaining({
            telegramNotificationSent: true,
          }),
        }),
      );
    });

    it('should reject expired linking token', async () => {
      prisma.telegramNotificationToken.findUnique.mockResolvedValue({
        id: 'tok-expired',
        token: 'expired-token',
        expiresAt: new Date(Date.now() - 10000),
      });

      await service.handleUpdate({
        message: {
          chat: { id: 11111 },
          text: '/start mc_expired-token',
        },
      });

      expect(prisma.telegramNotificationToken.update).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/sendMessage'),
        expect.objectContaining({
          body: expect.stringContaining('منتهي الصلاحية'),
        }),
      );
    });
  });

  describe('sendJobCompletionNotification', () => {
    it('should format Arabic notification with correct copy, file name, and action button', async () => {
      const job = {
        id: 'job-ar',
        originalFilename: 'Surah_Al_Mulk.mp3',
        telegramChatId: '123456789',
        telegramLanguage: 'ar',
        telegramNotificationSent: false,
        resultAssetId: 'asset-ar',
        claimToken: 'claim-ar-123',
        resultAsset: {
          id: 'asset-ar',
          storageKey: 'vocals/al_mulk.mp3',
          sourceTitle: 'Surah Al Mulk',
        },
      };

      prisma.musicFreeJob.findUnique.mockResolvedValue(job);
      storage.exists.mockResolvedValue(true);

      const sent = await service.sendJobCompletionNotification('job-ar');
      expect(sent).toBe(true);

      // Verify telegramNotificationSent was marked true
      expect(prisma.musicFreeJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'job-ar' },
          data: expect.objectContaining({
            telegramNotificationSent: true,
          }),
        }),
      );

      // Verify payload sent to Telegram
      const lastCall = fetchMock.mock.calls.find((c: any[]) => c[0].includes('/sendMessage'));
      expect(lastCall).toBeDefined();
      const payload = JSON.parse(lastCall[1].body);

      expect(payload.chat_id).toBe('123456789');
      expect(payload.text).toContain('ملفك جاهز');
      expect(payload.text).toContain('تم الانتهاء من إزالة الموسيقى');
      expect(payload.reply_markup.inline_keyboard[0][0].text).toBe('🎧 استمع للنتيجة');
      expect(payload.reply_markup.inline_keyboard[0][0].url).toContain('jobId=job-ar&claim=claim-ar-123');
    });

    it('should format English notification with correct copy, file name, and action button', async () => {
      const job = {
        id: 'job-en',
        originalFilename: 'Nasheed_No_Music.mp3',
        telegramChatId: '987654321',
        telegramLanguage: 'en',
        telegramNotificationSent: false,
        resultAssetId: 'asset-en',
        claimToken: 'claim-en-123',
        resultAsset: {
          id: 'asset-en',
          storageKey: 'vocals/nasheed.mp3',
          sourceTitle: 'Nasheed',
        },
      };

      prisma.musicFreeJob.findUnique.mockResolvedValue(job);
      storage.exists.mockResolvedValue(true);

      const sent = await service.sendJobCompletionNotification('job-en');
      expect(sent).toBe(true);

      const lastCall = fetchMock.mock.calls.find((c: any[]) => c[0].includes('/sendMessage'));
      const payload = JSON.parse(lastCall[1].body);

      expect(payload.chat_id).toBe('987654321');
      expect(payload.text).toContain('Your Audio Is Ready');
      expect(payload.reply_markup.inline_keyboard[0][0].text).toBe('🎧 Open Your Audio');
    });

    it('should never send duplicate notifications if already sent', async () => {
      const job = {
        id: 'job-already-sent',
        telegramChatId: '123456789',
        telegramNotificationSent: true,
        resultAssetId: 'asset-1',
        resultAsset: { storageKey: 'vocals/1.mp3' },
      };

      prisma.musicFreeJob.findUnique.mockResolvedValue(job);

      const sent = await service.sendJobCompletionNotification('job-already-sent');
      expect(sent).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('disconnectSession', () => {
    it('should disable subscription and remove telegramChatId from active jobs', async () => {
      await service.disconnectSession('session-hash-1');

      expect(prisma.telegramUserSubscription.updateMany).toHaveBeenCalledWith({
        where: { sessionTokenHash: 'session-hash-1' },
        data: { isEnabled: false },
      });

      expect(prisma.musicFreeJob.updateMany).toHaveBeenCalledWith({
        where: {
          sessionTokenHash: 'session-hash-1',
          status: { in: ['QUEUED', 'VALIDATING', 'PROCESSING', 'VALIDATING_OUTPUT'] },
        },
        data: { telegramChatId: null },
      });
    });
  });

  describe('validateWebhookSecret', () => {
    it('should return true for matching secret token header', () => {
      expect(service.validateWebhookSecret('test-webhook-secret')).toBe(true);
      expect(service.validateWebhookSecret('wrong-secret')).toBe(false);
    });
  });
});
