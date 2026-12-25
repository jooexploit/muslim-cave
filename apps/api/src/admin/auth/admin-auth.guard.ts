import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { AdminAuthService } from './admin-auth.service';

export interface AuthenticatedAdminRequest extends Request {
  adminUser?: {
    id: string;
    email: string;
    username: string;
    isTotpEnabled: boolean;
  };
  adminSessionToken?: string;
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(private readonly authService: AdminAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedAdminRequest>();
    const sessionToken = this.extractToken(request);

    if (!sessionToken) {
      throw new UnauthorizedException('Administrative authentication required');
    }

    const adminUser = await this.authService.validateSession(sessionToken);
    if (!adminUser) {
      throw new UnauthorizedException(
        'Invalid, expired, or unverified administrative session. Please authenticate with TOTP.',
      );
    }

    request.adminUser = adminUser;
    request.adminSessionToken = sessionToken;
    return true;
  }

  private extractToken(request: Request): string | null {
    // 1. Try HttpOnly cookie
    if (request.cookies && request.cookies['admin_session']) {
      return request.cookies['admin_session'];
    }

    // 2. Try Authorization header Bearer token
    const authHeader = request.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7).trim();
    }

    // 3. Try fallback x-admin-session header
    const customHeader = request.headers['x-admin-session'];
    if (typeof customHeader === 'string' && customHeader) {
      return customHeader.trim();
    }

    return null;
  }
}
