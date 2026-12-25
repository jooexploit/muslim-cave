import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { TelegramAuthService } from './telegram-auth.service';
import { PublicUser, UserQuotaDetails } from '@muslim-cave/types';

export interface AuthenticatedUserRequest extends Request {
  user?: PublicUser;
  userQuota?: UserQuotaDetails;
  userSessionToken?: string;
}

@Injectable()
export class UserAuthGuard implements CanActivate {
  constructor(private readonly authService: TelegramAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedUserRequest>();
    const sessionToken = this.extractToken(request);

    if (!sessionToken) {
      throw new UnauthorizedException(
        'Telegram authentication is required to access the Music Removal feature. Please log in with Telegram.',
      );
    }

    const authResult = await this.authService.validateSession(sessionToken);
    if (!authResult) {
      throw new UnauthorizedException(
        'Invalid or expired Telegram session. Please authenticate again.',
      );
    }

    request.user = authResult.user;
    request.userQuota = authResult.quota;
    request.userSessionToken = sessionToken;
    return true;
  }

  private extractToken(request: Request): string | null {
    // 1. HttpOnly cookie
    if (request.cookies && request.cookies['mc_user_session']) {
      return request.cookies['mc_user_session'];
    }

    // 2. Authorization header Bearer token
    const authHeader = request.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7).trim();
    }

    // 3. Fallback custom header
    const customHeader = request.headers['x-user-session'];
    if (typeof customHeader === 'string' && customHeader) {
      return customHeader.trim();
    }

    return null;
  }
}

@Injectable()
export class OptionalUserAuthGuard implements CanActivate {
  constructor(private readonly authService: TelegramAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedUserRequest>();
    let sessionToken: string | null = null;

    if (request.cookies && request.cookies['mc_user_session']) {
      sessionToken = request.cookies['mc_user_session'];
    } else if (
      request.headers['authorization'] &&
      request.headers['authorization'].startsWith('Bearer ')
    ) {
      sessionToken = request.headers['authorization'].substring(7).trim();
    }

    if (sessionToken) {
      try {
        const authResult = await this.authService.validateSession(sessionToken);
        if (authResult) {
          request.user = authResult.user;
          request.userQuota = authResult.quota;
          request.userSessionToken = sessionToken;
        }
      } catch {}
    }

    return true;
  }
}
