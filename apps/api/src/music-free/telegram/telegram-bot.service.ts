import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import * as net from 'net';
import * as dns from 'dns';

try {
  dns.setDefaultResultOrder('ipv4first');
  if (typeof (net as any).setDefaultAutoSelectFamily === 'function') {
    (net as any).setDefaultAutoSelectFamily(false);
  }
} catch {}

import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService, STORAGE_SERVICE } from '../../storage/storage.interface';
import { Inject, Optional } from '@nestjs/common';
import { TelegramAuthService } from '../../user-auth/telegram-auth.service';
import {
  TelegramLinkTokenResponse,
  TelegramLinkStatusResponse,
  TelegramSubscriptionStatusResponse,
} from '@muslim-cave/types';

interface TelegramSendMessageOptions {
  chat_id: string | number;
  text: string;
  parse_mode?: 'Markdown' | 'MarkdownV2' | 'HTML';
  reply_markup?: {
    inline_keyboard?: Array<Array<{ text: string; url?: string; callback_data?: string }>>;
  };
}

@Injectable()
export class TelegramBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly botToken: string | null;
  private readonly botUsername: string;
  private readonly appBaseUrl: string;
  private readonly webhookUrl: string | null;
  private readonly webhookSecret: string | null;
  private isPollingActive = false;
  private pollingAbortController: AbortController | null = null;
  private pollOffset = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Optional() private readonly userAuthService?: TelegramAuthService,
  ) {
    this.botToken = this.configService.get<string>('TELEGRAM_BOT_TOKEN') || null;
    this.botUsername =
      this.configService.get<string>('TELEGRAM_BOT_USERNAME') || 'Muslim_cave_bot';
    this.appBaseUrl = (
      this.configService.get<string>('APP_BASE_URL') || 'http://localhost:3000'
    ).replace(/\/$/, '');
    this.webhookUrl = this.configService.get<string>('TELEGRAM_WEBHOOK_URL') || null;
    this.webhookSecret =
      this.configService.get<string>('TELEGRAM_WEBHOOK_SECRET') ||
      crypto.randomBytes(16).toString('hex');
  }

  async onModuleInit() {
    if (!this.botToken) {
      this.logger.warn(
        'TELEGRAM_BOT_TOKEN is not configured. Telegram bot notifications are disabled.',
      );
      return;
    }

    try {
      const me = await this.telegramApiCall('getMe');
      if (me?.ok) {
        this.logger.log(
          `Telegram Bot connected successfully: @${me.result.username} (${me.result.first_name})`,
        );
      } else {
        this.logger.error(`Failed to verify Telegram bot credentials: ${JSON.stringify(me)}`);
        return;
      }

      if (this.webhookUrl) {
        await this.setupWebhook();
      } else {
        const pollingEnabled =
          this.configService.get<string>('TELEGRAM_POLLING_ENABLED') !== 'false';
        if (pollingEnabled) {
          // Remove any stale webhook so polling succeeds
          await this.telegramApiCall('deleteWebhook', { drop_pending_updates: false });
          this.startPollingLoop();
        }
      }
    } catch (err: any) {
      this.logger.error(`Error initializing Telegram bot: ${err.message}`, err.stack);
    }
  }

  onModuleDestroy() {
    this.stopPollingLoop();
  }

  /**
   * Raw invocation to Telegram Bot API with retry for rate limits (HTTP 429).
   */
  private async telegramApiCall(
    method: string,
    body?: Record<string, any>,
    attempt = 1,
  ): Promise<any> {
    if (!this.botToken) return null;

    const url = `https://api.telegram.org/bot${this.botToken}/${method}`;
    const maxAttempts = 3;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12000),
      });

      if (res.status === 429) {
        const errJson = await res.json().catch(() => ({}));
        const retryAfter = (errJson?.parameters?.retry_after || 2) * 1000;
        this.logger.warn(
          `Telegram rate limit (429) for ${method}. Retrying after ${retryAfter}ms (Attempt ${attempt}/${maxAttempts})...`,
        );
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, retryAfter));
          return this.telegramApiCall(method, body, attempt + 1);
        }
      }

      const json = await res.json();
      return json;
    } catch (err: any) {
      if (attempt < maxAttempts) {
        const backoff = attempt * 1000;
        await new Promise((r) => setTimeout(r, backoff));
        return this.telegramApiCall(method, body, attempt + 1);
      }
      this.logger.error(`Telegram API error (${method}): ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  /**
   * Sets up production webhook if a public HTTPS URL is provided.
   */
  private async setupWebhook() {
    if (!this.webhookUrl) return;
    this.logger.log(`Registering Telegram webhook: ${this.webhookUrl}`);
    const res = await this.telegramApiCall('setWebhook', {
      url: this.webhookUrl,
      secret_token: this.webhookSecret,
      allowed_updates: ['message'],
    });
    if (res?.ok) {
      this.logger.log('Telegram webhook registered successfully.');
    } else {
      this.logger.error(`Failed to set Telegram webhook: ${JSON.stringify(res)}`);
    }
  }

  /**
   * Starts long-polling background loop for local development or non-webhook environments.
   */
  private startPollingLoop() {
    this.isPollingActive = true;
    this.pollingAbortController = new AbortController();
    this.logger.log('Started Telegram Bot long-polling loop.');

    const poll = async () => {
      while (this.isPollingActive) {
        try {
          const res = await fetch(
            `https://api.telegram.org/bot${this.botToken}/getUpdates?offset=${this.pollOffset}&timeout=20`,
            { signal: this.pollingAbortController?.signal },
          );

          if (!res.ok) {
            await new Promise((r) => setTimeout(r, 3000));
            continue;
          }

          const json = await res.json();
          if (json.ok && Array.isArray(json.result)) {
            for (const update of json.result) {
              this.pollOffset = update.update_id + 1;
              await this.handleUpdate(update).catch((err) =>
                this.logger.error(`Error processing update ${update.update_id}: ${err.message}`),
              );
            }
          }
        } catch (err: any) {
          if (!this.isPollingActive) break;
          // Exponential wait on network glitch
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    };

    poll().catch((err) => this.logger.error(`Polling loop crashed: ${err.message}`));
  }

  private stopPollingLoop() {
    this.isPollingActive = false;
    if (this.pollingAbortController) {
      this.pollingAbortController.abort();
      this.pollingAbortController = null;
    }
    this.logger.log('Stopped Telegram Bot long-polling loop.');
  }

  /**
   * Validates webhook secret token for incoming requests from Telegram servers.
   */
  validateWebhookSecret(tokenHeader: string | undefined): boolean {
    if (!this.webhookSecret) return true;
    return tokenHeader === this.webhookSecret;
  }

  /**
   * Handles incoming update from webhook or polling.
   */
  async handleUpdate(update: any): Promise<void> {
    if (!update || !update.message) return;
    const msg = update.message;
    const text: string = (msg.text || '').trim();
    const chatId: string = String(msg.chat.id);
    const username: string | null = msg.from?.username || msg.from?.first_name || null;

    if (text.startsWith('/start')) {
      const parts = text.split(/\s+/);
      const param = parts[1] || '';

      if (param.startsWith('auth_')) {
        const nonce = param.replace(/^auth_/, '').trim();
        const success = this.userAuthService
          ? await this.userAuthService.confirmBotLogin(
              nonce,
              msg.from?.id,
              msg.from?.first_name,
              msg.from?.username,
            )
          : false;

        if (success) {
          await this.sendMessage({
            chat_id: chatId,
            text:
              '✅ تم تسجيل الدخول بنجاح إلى Muslim Cave!\n' +
              'يمكنك الآن العودة إلى المتصفح لمتابعة استخدام ميزة عزل الموسيقى بحصتك اليومية.\n\n' +
              '✅ Successfully logged into Muslim Cave!\n' +
              'You can now return to your browser to use the Music Removal feature.',
          });
        } else {
          await this.sendMessage({
            chat_id: chatId,
            text:
              '⚠️ رمز تسجيل الدخول غير صالح أو انتهت صلاحيته (الصلاحية 10 دقائق).\n' +
              'يرجى المحاولة مجدداً من موقع Muslim Cave.\n\n' +
              '⚠️ Login token is invalid or has expired. Please try again from Muslim Cave.',
          });
        }
      } else if (param) {
        await this.handleStartWithToken(chatId, username, param);
      } else {
        await this.handleStartGeneric(chatId);
      }
    } else if (text.startsWith('/help')) {
      await this.handleHelp(chatId);
    }
  }

  /**
   * Handles /start <token> deep link connection.
   */
  private async handleStartWithToken(
    chatId: string,
    username: string | null,
    rawParam: string,
  ): Promise<void> {
    const token = rawParam.replace(/^mc_/, '').replace(/^link_/, '').trim();

    const linkTokenRecord = await this.prisma.telegramNotificationToken.findUnique({
      where: { token },
    });

    const now = new Date();
    if (!linkTokenRecord || linkTokenRecord.expiresAt < now) {
      await this.sendMessage({
        chat_id: chatId,
        text:
          '⚠️ عذراً، رابط ربط الحساب غير صالح أو منتهي الصلاحية.\nيرجى المحاولة مرة أخرى من موقع Muslim Cave.\n\n' +
          '⚠️ Sorry, this linking token is invalid or has expired.\nPlease try connecting again from the Muslim Cave website.',
      });
      return;
    }

    // Mark linking token as confirmed
    await this.prisma.telegramNotificationToken.update({
      where: { id: linkTokenRecord.id },
      data: {
        isUsed: true,
        chatId,
      },
    });

    // Upsert user subscription for this session
    await this.prisma.telegramUserSubscription.upsert({
      where: { sessionTokenHash: linkTokenRecord.sessionTokenHash },
      create: {
        sessionTokenHash: linkTokenRecord.sessionTokenHash,
        chatId,
        telegramUsername: username,
        language: linkTokenRecord.language,
        isEnabled: true,
      },
      update: {
        chatId,
        telegramUsername: username,
        language: linkTokenRecord.language,
        isEnabled: true,
        updatedAt: new Date(),
      },
    });

    // Associate chatId with the current job and generate claim token if needed
    const job = await this.prisma.musicFreeJob.findUnique({
      where: { id: linkTokenRecord.jobId },
      include: { resultAsset: true },
    });

    if (job) {
      let claimToken = job.claimToken;
      if (!claimToken) {
        claimToken = crypto.randomBytes(24).toString('hex');
      }

      const claimExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

      await this.prisma.musicFreeJob.update({
        where: { id: job.id },
        data: {
          telegramChatId: chatId,
          telegramUsername: username,
          telegramLanguage: linkTokenRecord.language,
          claimToken,
          claimTokenExpiresAt: claimExpiresAt,
        },
      });

      // Send welcome / confirmation message
      const isEnglish = linkTokenRecord.language === 'en';
      const welcomeText = isEnglish
        ? 'Welcome to *Muslim Cave*! 🎧\n\nYour account has been connected successfully. We will notify you as soon as your audio is ready.'
        : 'مرحباً بك في *Muslim Cave*! 🎧\n\nتم ربط حسابك بنجاح. سنرسل لك إشعاراً فور انتهاء إزالة الموسيقى من ملفك.';

      await this.sendMessage({
        chat_id: chatId,
        text: welcomeText,
        parse_mode: 'Markdown',
      });

      // Special requirement: If user connects Telegram after processing already completed,
      // deliver the ready notification immediately!
      if (job.status === 'COMPLETED' && !job.telegramNotificationSent && job.resultAssetId) {
        this.logger.log(
          `Job ${job.id} was already completed when Telegram was linked. Delivering completion notification now...`,
        );
        await this.sendJobCompletionNotification(job.id);
      }
    } else {
      await this.sendMessage({
        chat_id: chatId,
        text: 'تم ربط حسابك في Muslim Cave بنجاح! 🎧',
      });
    }
  }

  private async handleStartGeneric(chatId: string): Promise<void> {
    const text =
      'مرحباً بك في بوت *Muslim Cave*! 🎧\n\n' +
      'هذا البوت يرسل لك إشعاراً عندما ينتهي الذكاء الاصطناعي من إزالة الموسيقى من ملفاتك الصوتية.\n\n' +
      'لاستخدام البوت، اختر أي ملف صوتي واضغط على زر *"ربط تيليجرام"* في صفحة Music-Free على الموقع.\n\n' +
      '---\n\n' +
      'Welcome to the *Muslim Cave* bot! 🎧\n\n' +
      'This bot notifies you when AI completes music removal from your audio files.\n\n' +
      'To connect, start processing on the Muslim Cave website and click *"Connect Telegram"*.';

    await this.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    });
  }

  private async handleHelp(chatId: string): Promise<void> {
    const text =
      '🎧 *Muslim Cave Bot Help*\n\n' +
      '• هذا البوت يعمل تلقائياً لإرسال إشعارات جاهزية الصوت.\n' +
      '• لربط مهمة معالجة، اضغط "ربط تيليجرام" في الموقع.\n' +
      '• لن نرسل لك أي رسائل دعائية أو غير مرغوب فيها.';

    await this.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    });
  }

  /**
   * Generates a unique, secure, short-lived linking token for the current processing job.
   */
  async createLinkingToken(
    jobId: string,
    sessionTokenHash: string,
    language: 'ar' | 'en' = 'ar',
  ): Promise<TelegramLinkTokenResponse> {
    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await this.prisma.telegramNotificationToken.create({
      data: {
        token,
        jobId,
        sessionTokenHash,
        language,
        expiresAt,
      },
    });

    // Ensure job has a claim token created
    const job = await this.prisma.musicFreeJob.findUnique({ where: { id: jobId } });
    if (job && !job.claimToken) {
      const claimToken = crypto.randomBytes(24).toString('hex');
      const claimTokenExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
      await this.prisma.musicFreeJob.update({
        where: { id: jobId },
        data: { claimToken, claimTokenExpiresAt },
      });
    }

    const deepLink = `https://t.me/${this.botUsername}?start=mc_${token}`;

    return {
      token,
      deepLink,
      botUsername: this.botUsername,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Checks the status of a specific linking token.
   */
  async checkLinkStatus(token: string): Promise<TelegramLinkStatusResponse> {
    const record = await this.prisma.telegramNotificationToken.findUnique({
      where: { token },
    });

    if (!record) {
      return { status: 'EXPIRED' };
    }

    if (record.isUsed && record.chatId) {
      return {
        status: 'CONNECTED',
        chatId: record.chatId,
      };
    }

    if (record.expiresAt < new Date()) {
      return { status: 'EXPIRED' };
    }

    return { status: 'PENDING' };
  }

  /**
   * Retrieves active Telegram subscription for an anonymous session.
   */
  async getSubscriptionStatus(
    sessionTokenHash: string,
  ): Promise<TelegramSubscriptionStatusResponse> {
    const sub = await this.prisma.telegramUserSubscription.findUnique({
      where: { sessionTokenHash },
    });

    if (!sub || !sub.isEnabled) {
      return { isConnected: false };
    }

    return {
      isConnected: true,
      chatId: sub.chatId,
      username: sub.telegramUsername,
      language: sub.language,
    };
  }

  /**
   * Automatically attaches session subscription to an incoming job if user is already connected.
   */
  async attachSubscriptionToJob(
    jobId: string,
    sessionTokenHash: string,
    preferredLanguage = 'ar',
  ): Promise<boolean> {
    const sub = await this.prisma.telegramUserSubscription.findUnique({
      where: { sessionTokenHash },
    });

    if (!sub || !sub.isEnabled) return false;

    let claimToken = crypto.randomBytes(24).toString('hex');
    const claimExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await this.prisma.musicFreeJob.update({
      where: { id: jobId },
      data: {
        telegramChatId: sub.chatId,
        telegramUsername: sub.telegramUsername,
        telegramLanguage: preferredLanguage || sub.language || 'ar',
        claimToken,
        claimTokenExpiresAt: claimExpiresAt,
      },
    });

    return true;
  }

  /**
   * Allows users to disconnect or disable Telegram notifications for their session.
   */
  async disconnectSession(sessionTokenHash: string): Promise<void> {
    await this.prisma.telegramUserSubscription.updateMany({
      where: { sessionTokenHash },
      data: { isEnabled: false },
    });

    // Remove telegramChatId from active jobs for this session that haven't completed
    await this.prisma.musicFreeJob.updateMany({
      where: {
        sessionTokenHash,
        status: { in: ['QUEUED', 'VALIDATING', 'PROCESSING', 'VALIDATING_OUTPUT'] },
      },
      data: {
        telegramChatId: null,
      },
    });
  }

  /**
   * Sends the completion notification when music removal finishes successfully.
   * Safe, idempotent, non-duplicate delivery.
   */
  async sendJobCompletionNotification(jobId: string): Promise<boolean> {
    try {
      const job = await this.prisma.musicFreeJob.findUnique({
        where: { id: jobId },
        include: { resultAsset: true },
      });

      if (!job) {
        this.logger.warn(`Job ${jobId} not found for completion notification.`);
        return false;
      }

      // Check if user has Telegram connected
      if (!job.telegramChatId) {
        return false;
      }

      // Idempotency: Never send duplicate completion notifications
      if (job.telegramNotificationSent) {
        this.logger.log(`Telegram notification for job ${jobId} was already sent. Skipping.`);
        return false;
      }

      // Make sure asset is completed and stored
      if (!job.resultAssetId || !job.resultAsset) {
        this.logger.warn(`Job ${jobId} result asset is not ready yet. Postponing notification.`);
        return false;
      }

      // Verify file is accessible in storage
      const exists = await this.storage.exists(job.resultAsset.storageKey);
      if (!exists) {
        this.logger.error(
          `Vocal asset ${job.resultAsset.storageKey} does not exist in storage! Cannot send notification.`,
        );
        return false;
      }

      // Ensure claim token exists
      let claimToken = job.claimToken;
      if (!claimToken) {
        claimToken = crypto.randomBytes(24).toString('hex');
        await this.prisma.musicFreeJob.update({
          where: { id: jobId },
          data: {
            claimToken,
            claimTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        });
      }

      const filename =
        job.originalFilename ||
        job.resultAsset.sourceTitle ||
        'audio.mp3';

      const targetUrl = `${this.appBaseUrl}/music-free?jobId=${job.id}&claim=${claimToken}`;
      const isEnglish = job.telegramLanguage === 'en';
      const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(this.appBaseUrl);

      let messageText: string;
      let buttonText: string;

      if (isEnglish) {
        messageText =
          `✅ *Your Audio Is Ready!*\n\n` +
          `Music removal has been completed successfully.\n\n` +
          `🎧 *File:* ${this.escapeMarkdown(filename)}\n\n` +
          `Your processed audio is ready to listen to or download on Muslim Cave.`;
        if (isLocalhost) {
          messageText += `\n\n🔗 *Listen to your audio:*\n${targetUrl}`;
        }
        buttonText = '🎧 Open Your Audio';
      } else {
        messageText =
          `✅ *ملفك جاهز!*\n\n` +
          `تم الانتهاء من إزالة الموسيقى من ملفك بنجاح.\n\n` +
          `🎧 *اسم الملف:* ${this.escapeMarkdown(filename)}\n\n` +
          `تقدر دلوقتي تسمع النسخة الجديدة أو تحملها من Muslim Cave.`;
        if (isLocalhost) {
          messageText += `\n\n🔗 *استمع للنتيجة:*\n${targetUrl}`;
        }
        buttonText = '🎧 استمع للنتيجة';
      }

      // Mark notification as sent atomically to prevent any concurrent duplicate sends
      await this.prisma.musicFreeJob.update({
        where: { id: jobId },
        data: {
          telegramNotificationSent: true,
          telegramNotificationSentAt: new Date(),
        },
      });

      const res = await this.sendMessage({
        chat_id: job.telegramChatId,
        text: messageText,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: buttonText,
                url: targetUrl,
              },
            ],
          ],
        },
      });

      if (res?.ok) {
        this.logger.log(
          `Telegram completion notification successfully delivered for job ${jobId} to chat ${job.telegramChatId}.`,
        );
        return true;
      } else {
        // Rollback state so it can be safely retried
        await this.prisma.musicFreeJob.update({
          where: { id: jobId },
          data: {
            telegramNotificationSent: false,
            telegramNotificationSentAt: null,
          },
        });
        this.logger.error(
          `Failed to send Telegram message for job ${jobId}: ${JSON.stringify(res)}`,
        );
        return false;
      }
    } catch (err: any) {
      await this.prisma.musicFreeJob.update({
        where: { id: jobId },
        data: {
          telegramNotificationSent: false,
          telegramNotificationSentAt: null,
        },
      }).catch(() => {});
      this.logger.error(
        `Error sending Telegram completion notification for job ${jobId}: ${err.message}`,
        err.stack,
      );
      return false;
    }
  }

  /**
   * Helper to send a message via Telegram Bot API with automatic resilience against invalid button URLs or parse modes.
   */
  async sendMessage(options: TelegramSendMessageOptions): Promise<any> {
    let res = await this.telegramApiCall('sendMessage', options);

    // If Telegram rejects due to inline keyboard button URL (e.g., localhost in local dev)
    if (!res?.ok && options.reply_markup?.inline_keyboard) {
      this.logger.warn(
        `Telegram rejected message with inline_keyboard (${res?.description || res?.error}). Retrying with fallback text URL...`,
      );
      const firstBtn = options.reply_markup.inline_keyboard[0]?.[0];
      const linkUrl = firstBtn?.url;
      const modifiedText = linkUrl
        ? `${options.text}\n\n🔗 ${firstBtn.text || 'الرابط'}:\n${linkUrl}`
        : options.text;

      res = await this.telegramApiCall('sendMessage', {
        chat_id: options.chat_id,
        text: modifiedText,
        parse_mode: options.parse_mode,
      });
    }

    // If Telegram rejects due to markdown entity parsing
    if (!res?.ok && options.parse_mode) {
      this.logger.warn(
        `Telegram rejected message with parse_mode ${options.parse_mode} (${res?.description || res?.error}). Retrying with plain text...`,
      );
      const plainText = options.text.replace(/[*_`\[\]()~>#+\-=|{}.!]/g, '');
      res = await this.telegramApiCall('sendMessage', {
        chat_id: options.chat_id,
        text: plainText,
      });
    }

    return res;
  }

  /**
   * Escapes special characters for Markdown in Telegram.
   */
  private escapeMarkdown(text: string): string {
    return text.replace(/([_*\[\]()~`>#+\-=|{}.!])/g, '\\$1');
  }
}
