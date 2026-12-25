import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AdminAuthService } from './admin-auth.service';
import { AdminAuthGuard, AuthenticatedAdminRequest } from './admin-auth.guard';
import { ApiResponse, AdminAuthSession } from '@muslim-cave/types';
import { RateLimit, RateLimitGuard } from '../../common/security/rate-limiter.service';

interface LoginBody {
  identifier?: string;
  username?: string;
  email?: string;
  password?: string;
}

interface MfaVerifyBody {
  sessionToken?: string;
  code?: string;
}

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly authService: AdminAuthService) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    keyPrefix: 'admin_login',
    limit: 5,
    ttlSeconds: 900,
    errorMessage: 'Too many administrative login attempts. Please wait 15 minutes before trying again.',
  })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginBody,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<{ requireMfa: boolean; sessionToken: string }>> {
    const identifier = body.identifier || body.username || body.email;
    const password = body.password;

    if (!identifier || !password) {
      throw new BadRequestException('Identifier and password are required');
    }

    const ip = req.ip || (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const result = await this.authService.login(identifier, password, ip, userAgent);

    // Set initial session cookie (HttpOnly, SameSite=Lax, 24 hours)
    res.cookie('admin_session', result.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });

    return {
      success: true,
      data: {
        requireMfa: result.requireMfa,
        sessionToken: result.sessionToken,
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('mfa/verify')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    keyPrefix: 'admin_mfa',
    limit: 5,
    ttlSeconds: 900,
    errorMessage: 'Too many MFA verification attempts. Please wait 15 minutes before trying again.',
  })
  @HttpCode(HttpStatus.OK)
  async verifyMfa(
    @Body() body: MfaVerifyBody,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<AdminAuthSession>> {
    const sessionToken = body.sessionToken || req.cookies?.['admin_session'];
    const code = body.code;

    if (!sessionToken || !code) {
      throw new BadRequestException('Session token and verification code are required');
    }

    const ip = req.ip || (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    const session = await this.authService.verifyMfa(sessionToken, code, ip);

    // Ensure cookie is refreshed
    res.cookie('admin_session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });

    return {
      success: true,
      data: session,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('session')
  @UseGuards(AdminAuthGuard)
  async getSession(
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ adminUser: AuthenticatedAdminRequest['adminUser'] }>> {
    return {
      success: true,
      data: {
        adminUser: req.adminUser,
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<{ loggedOut: boolean }>> {
    const sessionToken = req.cookies?.['admin_session'] || (req.headers['authorization']?.replace('Bearer ', ''));
    if (sessionToken) {
      const ip = req.ip || (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await this.authService.logout(sessionToken, ip);
    }

    res.clearCookie('admin_session', {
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
