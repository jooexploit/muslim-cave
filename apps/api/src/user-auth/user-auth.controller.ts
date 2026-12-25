import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { TelegramAuthService } from './telegram-auth.service';
import { UserAuthGuard, AuthenticatedUserRequest } from './user-auth.guard';
import { RateLimit, RateLimitGuard } from '../common/security/rate-limiter.service';
import {
  ApiResponse,
  TelegramAuthPayload,
  TelegramAuthResponse,
  PublicUser,
  UserQuotaDetails,
} from '@muslim-cave/types';

@Controller('auth/telegram')
export class UserAuthController {
  constructor(private readonly authService: TelegramAuthService) {}

  /**
   * Verifies Telegram Login Widget payload and establishes user session.
   */
  @Post('verify')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    keyPrefix: 'telegram_auth_verify',
    limit: 10,
    ttlSeconds: 60,
    errorMessage: 'Too many authentication attempts. Please wait a moment before trying again.',
  })
  @HttpCode(HttpStatus.OK)
  async verifyAuth(
    @Body() payload: TelegramAuthPayload,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<TelegramAuthResponse>> {
    if (!payload) {
      throw new BadRequestException('Payload is required');
    }

    const ip =
      req.ip ||
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const result = await this.authService.verifyTelegramAuth(payload, ip, userAgent);

    // Set HttpOnly, Secure, SameSite=Lax cookie (30 days)
    res.cookie('mc_user_session', result.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Generates a deep link token for Telegram Bot QR / mobile authorization.
   */
  @Post('bot-token')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    keyPrefix: 'telegram_bot_token',
    limit: 15,
    ttlSeconds: 60,
  })
  @HttpCode(HttpStatus.OK)
  async getBotToken(): Promise<
    ApiResponse<{ nonce: string; deepLink: string; botUsername: string; expiresAt: string }>
  > {
    const tokenData = this.authService.generateBotLoginToken();
    return {
      success: true,
      data: tokenData,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Polls confirmation status of a deep-link bot token.
   */
  @Get('bot-status')
  async pollBotStatus(
    @Query('nonce') nonce: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<
    ApiResponse<{
      status: 'PENDING' | 'CONFIRMED' | 'EXPIRED';
      user?: PublicUser;
      quota?: UserQuotaDetails;
    }>
  > {
    if (!nonce) {
      throw new BadRequestException('nonce query parameter is required');
    }

    const result = await this.authService.pollBotLoginStatus(nonce);

    if (result.status === 'CONFIRMED' && result.sessionToken) {
      // Set session cookie
      res.cookie('mc_user_session', result.sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
    }

    return {
      success: true,
      data: {
        status: result.status,
        user: result.user,
        quota: result.quota,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Returns current authenticated user and quota details.
   */
  @Get('me')
  @UseGuards(UserAuthGuard)
  async getMe(
    @Req() req: AuthenticatedUserRequest,
  ): Promise<ApiResponse<{ user: PublicUser; quota: UserQuotaDetails }>> {
    return {
      success: true,
      data: {
        user: req.user!,
        quota: req.userQuota!,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Invalidate session and clear user cookie.
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<{ loggedOut: boolean }>> {
    const sessionToken =
      req.cookies?.['mc_user_session'] ||
      (req.headers['authorization']?.startsWith('Bearer ')
        ? req.headers['authorization'].substring(7).trim()
        : null);

    if (sessionToken) {
      await this.authService.logout(sessionToken);
    }

    res.clearCookie('mc_user_session', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return {
      success: true,
      data: { loggedOut: true },
      timestamp: new Date().toISOString(),
    };
  }
}
