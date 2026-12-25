import * as crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export class TotpUtil {
  /**
   * Decodes a RFC 4648 Base32 string into a Buffer.
   */
  static decodeBase32(input: string): Buffer {
    const cleaned = input.toUpperCase().replace(/[\s=-]/g, '');
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];

    for (let i = 0; i < cleaned.length; i++) {
      const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
      if (idx === -1) {
        continue;
      }
      value = (value << 5) | idx;
      bits += 5;

      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }

    return Buffer.from(bytes);
  }

  /**
   * Encodes a Buffer to a RFC 4648 Base32 string.
   */
  static encodeBase32(buffer: Buffer): string {
    let bits = 0;
    let value = 0;
    let output = '';

    for (let i = 0; i < buffer.length; i++) {
      value = (value << 8) | buffer[i];
      bits += 8;

      while (bits >= 5) {
        output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }

    if (bits > 0) {
      output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }

    return output;
  }

  /**
   * Generates a random Base32 secret (default 20 bytes = 160 bits, standard for SHA-1 TOTP).
   */
  static generateSecret(byteLength = 20): string {
    const buf = crypto.randomBytes(byteLength);
    return this.encodeBase32(buf);
  }

  /**
   * Generates a 6-digit TOTP code for a given timestamp (RFC 6238).
   */
  static generateTotp(
    secret: string,
    timestampMs: number = Date.now(),
    stepSeconds = 30,
    digits = 6,
  ): string {
    const key = this.decodeBase32(secret);
    const counter = Math.floor(timestampMs / 1000 / stepSeconds);

    const counterBuffer = Buffer.alloc(8);
    counterBuffer.writeBigUInt64BE(BigInt(counter), 0);

    const hmac = crypto.createHmac('sha1', key).update(counterBuffer).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;

    const binaryCode =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);

    const otp = binaryCode % 10 ** digits;
    return otp.toString().padStart(digits, '0');
  }

  /**
   * Verifies a TOTP code within a drift window (+- window steps).
   */
  static verifyTotp(
    token: string,
    secret: string,
    window = 1,
    timestampMs: number = Date.now(),
    stepSeconds = 30,
    digits = 6,
  ): boolean {
    if (!token || typeof token !== 'string') return false;
    const cleanedToken = token.trim();
    if (cleanedToken.length !== digits || !/^\d+$/.test(cleanedToken)) {
      return false;
    }

    const counter = Math.floor(timestampMs / 1000 / stepSeconds);

    for (let errorStep = -window; errorStep <= window; errorStep++) {
      const stepTime = (counter + errorStep) * stepSeconds * 1000;
      const expectedCode = this.generateTotp(secret, stepTime, stepSeconds, digits);
      if (crypto.timingSafeEqual(Buffer.from(cleanedToken), Buffer.from(expectedCode))) {
        return true;
      }
    }

    return false;
  }

  /**
   * Generates formatted one-time recovery codes (e.g. "A1B2-C3D4-E5F6").
   */
  static generateRecoveryCodes(count = 8): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
      const formatted = `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
      codes.push(formatted);
    }
    return codes;
  }

  /**
   * Generates standard otpauth:// URL for authenticator apps.
   */
  static generateOtpAuthUrl(issuer: string, accountName: string, secret: string): string {
    const encodedIssuer = encodeURIComponent(issuer);
    const encodedAccount = encodeURIComponent(accountName);
    return `otpauth://totp/${encodedIssuer}:${encodedAccount}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
  }
}
