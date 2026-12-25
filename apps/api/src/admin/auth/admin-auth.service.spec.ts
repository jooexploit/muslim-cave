import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { AdminAuthService } from './admin-auth.service';
import { PasswordUtil } from '../../common/security/password.util';
import { TotpUtil } from '../../common/security/totp.util';

describe('AdminAuthService', () => {
  let service: AdminAuthService;
  let mockPrisma: any;
  let mockAudit: any;

  const validPassword = 'AdminSecretPass#2026';
  const passwordHash = PasswordUtil.hashPassword(validPassword);
  const totpSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const recoveryCode = 'A1B2-C3D4-E5F6';
  const hashedRecoveryCode = PasswordUtil.hashRecoveryCode(recoveryCode);

  const mockAdminUser = {
    id: 'admin_1',
    email: 'admin@muslimcave.internal',
    username: 'admin',
    passwordHash,
    totpSecret,
    isTotpEnabled: true,
    recoveryCodes: [hashedRecoveryCode],
    failedLoginAttempts: 0,
    lockoutUntil: null,
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    mockPrisma = {
      adminUser: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      adminSession: {
        create: jest.fn().mockResolvedValue({ id: 'sess_1', sessionToken: 'token123' }),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn((promises) => Promise.all(promises)),
    };

    mockAudit = {
      log: jest.fn().mockResolvedValue(undefined),
    };

    service = new AdminAuthService(mockPrisma, mockAudit);
  });

  describe('login', () => {
    it('throws UnauthorizedException if user not found', async () => {
      mockPrisma.adminUser.findFirst.mockResolvedValue(null);
      await expect(service.login('unknown', validPassword)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws ForbiddenException if account is locked', async () => {
      mockPrisma.adminUser.findFirst.mockResolvedValue({
        ...mockAdminUser,
        lockoutUntil: new Date(Date.now() + 600000), // 10 mins in future
      });

      await expect(service.login('admin', validPassword)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('increments failed attempts and throws on wrong password', async () => {
      mockPrisma.adminUser.findFirst.mockResolvedValue({
        ...mockAdminUser,
        failedLoginAttempts: 2,
      });

      await expect(service.login('admin', 'WrongPass')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(mockPrisma.adminUser.update).toHaveBeenCalledWith({
        where: { id: mockAdminUser.id },
        data: { failedLoginAttempts: 3, lockoutUntil: null },
      });
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_FAILED' }),
      );
    });

    it('locks account after 5 failed attempts', async () => {
      mockPrisma.adminUser.findFirst.mockResolvedValue({
        ...mockAdminUser,
        failedLoginAttempts: 4,
      });

      await expect(service.login('admin', 'WrongPass')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(mockPrisma.adminUser.update).toHaveBeenCalledWith({
        where: { id: mockAdminUser.id },
        data: {
          failedLoginAttempts: 5,
          lockoutUntil: expect.any(Date),
        },
      });
    });

    it('creates unverified session and returns requireMfa on valid credentials', async () => {
      mockPrisma.adminUser.findFirst.mockResolvedValue(mockAdminUser);

      const result = await service.login('admin', validPassword);

      expect(result.requireMfa).toBe(true);
      expect(result.sessionToken).toBeDefined();
      expect(result.adminUser.username).toBe('admin');
      expect(mockPrisma.adminSession.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            adminUserId: mockAdminUser.id,
            isMfaVerified: false,
          }),
        }),
      );
    });
  });

  describe('verifyMfa', () => {
    it('throws UnauthorizedException if session is invalid or expired', async () => {
      mockPrisma.adminSession.findUnique.mockResolvedValue(null);
      await expect(service.verifyMfa('badToken', '123456')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('verifies valid TOTP code and marks session verified', async () => {
      const code = TotpUtil.generateTotp(totpSecret);
      mockPrisma.adminSession.findUnique.mockResolvedValue({
        id: 'sess_1',
        sessionToken: 'token123',
        adminUserId: mockAdminUser.id,
        isMfaVerified: false,
        expiresAt: new Date(Date.now() + 3600000),
        adminUser: mockAdminUser,
      });

      const session = await service.verifyMfa('token123', code);

      expect(session.isMfaVerified).toBe(true);
      expect(session.adminUser.username).toBe('admin');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_SUCCESS' }),
      );
    });

    it('accepts recovery code, consumes it, and marks session verified', async () => {
      mockPrisma.adminSession.findUnique.mockResolvedValue({
        id: 'sess_1',
        sessionToken: 'token123',
        adminUserId: mockAdminUser.id,
        isMfaVerified: false,
        expiresAt: new Date(Date.now() + 3600000),
        adminUser: mockAdminUser,
      });

      const session = await service.verifyMfa('token123', recoveryCode);

      expect(session.isMfaVerified).toBe(true);
      // Recovery code should be removed from database
      expect(mockPrisma.adminUser.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { recoveryCodes: [] },
        }),
      );
    });

    it('throws UnauthorizedException on invalid code', async () => {
      mockPrisma.adminSession.findUnique.mockResolvedValue({
        id: 'sess_1',
        sessionToken: 'token123',
        adminUserId: mockAdminUser.id,
        isMfaVerified: false,
        expiresAt: new Date(Date.now() + 3600000),
        adminUser: mockAdminUser,
      });

      await expect(service.verifyMfa('token123', '000000')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('validateSession', () => {
    it('returns null if session does not exist or is not verified', async () => {
      mockPrisma.adminSession.findUnique.mockResolvedValue(null);
      expect(await service.validateSession('fake')).toBeNull();

      mockPrisma.adminSession.findUnique.mockResolvedValue({
        isMfaVerified: false,
        expiresAt: new Date(Date.now() + 100000),
        adminUser: mockAdminUser,
      });
      expect(await service.validateSession('unverified')).toBeNull();
    });

    it('returns user if session is valid and verified', async () => {
      mockPrisma.adminSession.findUnique.mockResolvedValue({
        isMfaVerified: true,
        expiresAt: new Date(Date.now() + 100000),
        adminUser: mockAdminUser,
      });
      const user = await service.validateSession('valid');
      expect(user).toBeDefined();
      expect(user?.username).toBe('admin');
    });
  });
});
