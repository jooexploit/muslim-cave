import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordUtil } from '../../common/security/password.util';
import { TotpUtil } from '../../common/security/totp.util';
import { AdminAuditService } from '../audit/admin-audit.service';
import { AdminUserPublic, AdminAuthSession } from '@muslim-cave/types';

export interface LoginResult {
  requireMfa: boolean;
  sessionToken: string;
  adminUser: { id: string; email: string; username: string };
}

@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name);
  private readonly MAX_FAILED_ATTEMPTS = 5;
  private readonly LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
  private readonly SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
  ) {}

  /**
   * Phase 1: Verify username/email and password, issue unverified MFA session token.
   */
  async login(
    identifier: string,
    password: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<LoginResult> {
    const cleanedIdentifier = identifier?.trim().toLowerCase();
    if (!cleanedIdentifier || !password) {
      throw new BadRequestException('Identifier and password are required');
    }

    const admin = await this.prisma.adminUser.findFirst({
      where: {
        OR: [{ email: cleanedIdentifier }, { username: cleanedIdentifier }],
      },
    });

    if (!admin) {
      this.logger.warn(`Failed login attempt for unknown admin: ${cleanedIdentifier}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check account lockout
    if (admin.lockoutUntil && admin.lockoutUntil > new Date()) {
      const remainingMinutes = Math.ceil(
        (admin.lockoutUntil.getTime() - Date.now()) / 60000,
      );
      throw new ForbiddenException(
        `Account temporarily locked due to excessive failed attempts. Please try again in ${remainingMinutes} minute(s).`,
      );
    }

    // Verify password
    const isPasswordValid = PasswordUtil.verifyPassword(password, admin.passwordHash);
    if (!isPasswordValid) {
      const attempts = admin.failedLoginAttempts + 1;
      const lockoutUntil =
        attempts >= this.MAX_FAILED_ATTEMPTS
          ? new Date(Date.now() + this.LOCKOUT_DURATION_MS)
          : null;

      await this.prisma.adminUser.update({
        where: { id: admin.id },
        data: {
          failedLoginAttempts: attempts,
          lockoutUntil,
        },
      });

      await this.auditService.log({
        adminUserId: admin.id,
        action: 'LOGIN_FAILED',
        entityType: 'Auth',
        entityId: admin.id,
        details: { reason: 'Invalid password', attemptCount: attempts },
        ipAddress,
      });

      throw new UnauthorizedException('Invalid credentials');
    }

    // Reset failed login attempts on valid password
    if (admin.failedLoginAttempts > 0 || admin.lockoutUntil) {
      await this.prisma.adminUser.update({
        where: { id: admin.id },
        data: {
          failedLoginAttempts: 0,
          lockoutUntil: null,
        },
      });
    }

    // Create session token with isMfaVerified = false
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.SESSION_TTL_MS);

    await this.prisma.adminSession.create({
      data: {
        sessionToken,
        adminUserId: admin.id,
        ipAddress,
        userAgent,
        isMfaVerified: false,
        expiresAt,
      },
    });

    return {
      requireMfa: true,
      sessionToken,
      adminUser: { id: admin.id, email: admin.email, username: admin.username },
    };
  }

  /**
   * Phase 2: Verify TOTP or recovery code and upgrade session to MFA verified.
   */
  async verifyMfa(
    sessionToken: string,
    code: string,
    ipAddress?: string,
  ): Promise<AdminAuthSession> {
    if (!sessionToken || !code) {
      throw new BadRequestException('Session token and verification code are required');
    }

    const session = await this.prisma.adminSession.findUnique({
      where: { sessionToken },
      include: { adminUser: true },
    });

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired or invalid. Please log in again.');
    }

    const admin = session.adminUser;
    const cleanedCode = code.trim();

    // Check TOTP code
    let isCodeValid = TotpUtil.verifyTotp(cleanedCode, admin.totpSecret);
    let usedRecoveryCode = false;
    const currentCounter = BigInt(Math.floor(Date.now() / 1000 / 30));

    // Prevent TOTP code replay attacks within the 30-second window
    if (isCodeValid && admin.lastTotpCounter && currentCounter <= admin.lastTotpCounter) {
      await this.auditService.log({
        adminUserId: admin.id,
        action: 'MFA_REPLAY_ATTEMPT',
        entityType: 'Auth',
        entityId: admin.id,
        details: { reason: 'Attempted reuse of consumed TOTP token' },
        ipAddress,
      });
      throw new UnauthorizedException(
        'Authentication code has already been consumed. Please wait for the next 30-second code from your authenticator app.',
      );
    }

    // Check recovery codes if TOTP failed
    if (!isCodeValid && admin.recoveryCodes.length > 0) {
      const matchIndex = admin.recoveryCodes.findIndex((hashedCode) =>
        PasswordUtil.verifyRecoveryCode(cleanedCode, hashedCode),
      );

      if (matchIndex !== -1) {
        isCodeValid = true;
        usedRecoveryCode = true;
        // Consume one-time recovery code
        const updatedCodes = [...admin.recoveryCodes];
        updatedCodes.splice(matchIndex, 1);
        await this.prisma.adminUser.update({
          where: { id: admin.id },
          data: { recoveryCodes: updatedCodes },
        });
      }
    }

    if (!isCodeValid) {
      await this.auditService.log({
        adminUserId: admin.id,
        action: 'MFA_FAILED',
        entityType: 'Auth',
        entityId: admin.id,
        details: { reason: 'Invalid TOTP/recovery code' },
        ipAddress,
      });
      throw new UnauthorizedException('Invalid authentication code');
    }

    // Mark session verified and update admin last login
    await this.prisma.$transaction([
      this.prisma.adminSession.update({
        where: { id: session.id },
        data: { isMfaVerified: true },
      }),
      this.prisma.adminUser.update({
        where: { id: admin.id },
        data: {
          lastLoginAt: new Date(),
          failedLoginAttempts: 0,
          ...(usedRecoveryCode ? {} : { lastTotpCounter: currentCounter }),
        },
      }),
    ]);

    await this.auditService.log({
      adminUserId: admin.id,
      action: 'LOGIN_SUCCESS',
      entityType: 'Auth',
      entityId: admin.id,
      details: { usedRecoveryCode },
      ipAddress,
    });

    return {
      adminUser: {
        id: admin.id,
        email: admin.email,
        username: admin.username,
        isTotpEnabled: admin.isTotpEnabled,
        lastLoginAt: admin.lastLoginAt ? admin.lastLoginAt.toISOString() : null,
        createdAt: admin.createdAt.toISOString(),
      },
      isMfaVerified: true,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  /**
   * Validates an active session token for the AdminAuthGuard.
   */
  async validateSession(sessionToken: string): Promise<AdminUserPublic | null> {
    if (!sessionToken) return null;

    const session = await this.prisma.adminSession.findUnique({
      where: { sessionToken },
      include: { adminUser: true },
    });

    if (!session || !session.isMfaVerified || session.expiresAt < new Date()) {
      return null;
    }

    return {
      id: session.adminUser.id,
      email: session.adminUser.email,
      username: session.adminUser.username,
      isTotpEnabled: session.adminUser.isTotpEnabled,
      lastLoginAt: session.adminUser.lastLoginAt
        ? session.adminUser.lastLoginAt.toISOString()
        : null,
      createdAt: session.adminUser.createdAt.toISOString(),
    };
  }

  /**
   * Invalidates a session on logout.
   */
  async logout(sessionToken: string, ipAddress?: string): Promise<void> {
    if (!sessionToken) return;

    const session = await this.prisma.adminSession.findUnique({
      where: { sessionToken },
    });

    if (session) {
      await this.prisma.adminSession.delete({
        where: { id: session.id },
      });

      await this.auditService.log({
        adminUserId: session.adminUserId,
        action: 'LOGOUT',
        entityType: 'Auth',
        entityId: session.adminUserId,
        ipAddress,
      });
    }
  }
}
