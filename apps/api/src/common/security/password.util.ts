import * as crypto from 'crypto';

export class PasswordUtil {
  private static readonly KEY_LEN = 64;
  private static readonly SALT_LEN = 16;

  /**
   * Hashes a password using Node.js crypto.scrypt with a random salt.
   * Format: <salt_hex>:<hash_hex>
   */
  static hashPassword(password: string): string {
    const salt = crypto.randomBytes(this.SALT_LEN);
    const derivedKey = crypto.scryptSync(password, salt, this.KEY_LEN);
    return `${salt.toString('hex')}:${derivedKey.toString('hex')}`;
  }

  /**
   * Verifies a password against a stored <salt_hex>:<hash_hex> using timingSafeEqual.
   */
  static verifyPassword(password: string, storedHash: string): boolean {
    if (!storedHash || !storedHash.includes(':')) {
      return false;
    }

    const [saltHex, originalHashHex] = storedHash.split(':');
    if (!saltHex || !originalHashHex) {
      return false;
    }

    try {
      const salt = Buffer.from(saltHex, 'hex');
      const originalHash = Buffer.from(originalHashHex, 'hex');
      const derivedKey = crypto.scryptSync(password, salt, this.KEY_LEN);

      if (derivedKey.length !== originalHash.length) {
        return false;
      }

      return crypto.timingSafeEqual(derivedKey, originalHash);
    } catch {
      return false;
    }
  }

  /**
   * Hashes a one-time recovery code using SHA-256 for secure storage.
   */
  static hashRecoveryCode(code: string): string {
    const normalized = code.trim().toUpperCase().replace(/[^A-F0-9]/g, '');
    return crypto.createHash('sha256').update(normalized).digest('hex');
  }

  /**
   * Verifies an entered recovery code against a stored SHA-256 hash.
   */
  static verifyRecoveryCode(enteredCode: string, storedHash: string): boolean {
    const enteredHash = this.hashRecoveryCode(enteredCode);
    if (enteredHash.length !== storedHash.length) return false;
    return crypto.timingSafeEqual(Buffer.from(enteredHash), Buffer.from(storedHash));
  }
}
