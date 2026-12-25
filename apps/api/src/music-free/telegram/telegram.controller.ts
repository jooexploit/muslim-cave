import {
  Controller,
  Post,
  Body,
  Headers,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { TelegramBotService } from './telegram-bot.service';

@Controller('telegram')
export class TelegramController {
  private readonly logger = new Logger(TelegramController.name);

  constructor(private readonly telegramBotService: TelegramBotService) {}

  /**
   * Webhook endpoint called by Telegram servers when updates occur.
   */
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Body() update: any,
    @Headers('x-telegram-bot-api-secret-token') secretToken?: string,
  ): Promise<{ ok: boolean }> {
    if (!this.telegramBotService.validateWebhookSecret(secretToken)) {
      this.logger.warn('Rejected Telegram webhook request with invalid secret token.');
      throw new UnauthorizedException('Invalid Telegram webhook secret token.');
    }

    // Process update asynchronously so Telegram receives 200 OK immediately
    this.telegramBotService.handleUpdate(update).catch((err) => {
      this.logger.error(`Error processing webhook update: ${err.message}`, err.stack);
    });

    return { ok: true };
  }
}
