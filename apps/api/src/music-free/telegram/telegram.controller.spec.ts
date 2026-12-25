import { Test, TestingModule } from '@nestjs/testing';
import { TelegramController } from './telegram.controller';
import { TelegramBotService } from './telegram-bot.service';
import { UnauthorizedException } from '@nestjs/common';

describe('TelegramController', () => {
  let controller: TelegramController;
  let botService: jest.Mocked<Partial<TelegramBotService>>;

  beforeEach(async () => {
    botService = {
      validateWebhookSecret: jest.fn().mockReturnValue(true),
      handleUpdate: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TelegramController],
      providers: [
        {
          provide: TelegramBotService,
          useValue: botService,
        },
      ],
    }).compile();

    controller = module.get<TelegramController>(TelegramController);
  });

  it('should accept valid webhook update and return { ok: true }', async () => {
    const update = { update_id: 123, message: { text: '/start' } };
    const res = await controller.webhook(update, 'valid-secret');

    expect(res).toEqual({ ok: true });
    expect(botService.validateWebhookSecret).toHaveBeenCalledWith('valid-secret');
    expect(botService.handleUpdate).toHaveBeenCalledWith(update);
  });

  it('should throw UnauthorizedException when webhook secret is invalid', async () => {
    (botService.validateWebhookSecret as jest.Mock).mockReturnValue(false);

    await expect(
      controller.webhook({ update_id: 123 }, 'wrong-secret'),
    ).rejects.toThrow(UnauthorizedException);
  });
});
