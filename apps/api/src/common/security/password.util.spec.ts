import { PasswordUtil } from './password.util';

describe('PasswordUtil', () => {
  it('hashes and successfully verifies matching passwords', () => {
    const password = 'SuperSecret#Admin2026!';
    const hash = PasswordUtil.hashPassword(password);
    expect(hash).toContain(':');

    expect(PasswordUtil.verifyPassword(password, hash)).toBe(true);
    expect(PasswordUtil.verifyPassword('WrongPassword', hash)).toBe(false);
  });

  it('generates distinct salts for identical passwords', () => {
    const password = 'IdenticalPassword123';
    const hash1 = PasswordUtil.hashPassword(password);
    const hash2 = PasswordUtil.hashPassword(password);

    expect(hash1).not.toBe(hash2);
    expect(PasswordUtil.verifyPassword(password, hash1)).toBe(true);
    expect(PasswordUtil.verifyPassword(password, hash2)).toBe(true);
  });

  it('hashes and verifies recovery codes regardless of formatting hyphens', () => {
    const code = 'A1B2-C3D4-E5F6';
    const hashed = PasswordUtil.hashRecoveryCode(code);

    expect(PasswordUtil.verifyRecoveryCode('A1B2-C3D4-E5F6', hashed)).toBe(true);
    expect(PasswordUtil.verifyRecoveryCode('a1b2c3d4e5f6', hashed)).toBe(true);
    expect(PasswordUtil.verifyRecoveryCode('A1B2C3D4E5F6', hashed)).toBe(true);
    expect(PasswordUtil.verifyRecoveryCode('F1B2-C3D4-E5F6', hashed)).toBe(false);
  });
});
