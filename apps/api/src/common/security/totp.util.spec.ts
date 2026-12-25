import { TotpUtil } from './totp.util';

describe('TotpUtil', () => {
  // Standard RFC 6238 test secret: "12345678901234567890" in ASCII is "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" in Base32
  const rfcBase32Secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

  it('correctly encodes and decodes Base32 buffers', () => {
    const raw = Buffer.from('MuslimCave-Security-2026');
    const encoded = TotpUtil.encodeBase32(raw);
    const decoded = TotpUtil.decodeBase32(encoded);
    expect(decoded.toString()).toBe('MuslimCave-Security-2026');
  });

  it('generates reproducible 6-digit TOTP codes for given timestamps', () => {
    // Standard RFC test timestamp: 59s = 59000ms (counter = 1)
    const code1 = TotpUtil.generateTotp(rfcBase32Secret, 59000);
    expect(code1).toHaveLength(6);
    expect(/^\d{6}$/.test(code1)).toBe(true);

    // Code matches within the same 30s window
    const code2 = TotpUtil.generateTotp(rfcBase32Secret, 59500);
    expect(code1).toBe(code2);

    // Code changes on next 30s step
    const code3 = TotpUtil.generateTotp(rfcBase32Secret, 60000);
    expect(code3).not.toBe(code1);
  });

  it('verifies TOTP code within +-1 step tolerance', () => {
    const now = 1000000000000;
    const currentCode = TotpUtil.generateTotp(rfcBase32Secret, now);

    // Exact match
    expect(TotpUtil.verifyTotp(currentCode, rfcBase32Secret, 1, now)).toBe(true);

    // Previous step match (29s earlier)
    expect(TotpUtil.verifyTotp(currentCode, rfcBase32Secret, 1, now + 29000)).toBe(true);

    // Next step match (29s later)
    expect(TotpUtil.verifyTotp(currentCode, rfcBase32Secret, 1, now - 29000)).toBe(true);

    // Far drift fails (65s away)
    expect(TotpUtil.verifyTotp(currentCode, rfcBase32Secret, 1, now + 65000)).toBe(false);

    // Wrong code fails
    expect(TotpUtil.verifyTotp('000000', rfcBase32Secret, 1, now)).toBe(false);
    expect(TotpUtil.verifyTotp('invalid', rfcBase32Secret, 1, now)).toBe(false);
  });

  it('generates recovery codes in standard format', () => {
    const codes = TotpUtil.generateRecoveryCodes(8);
    expect(codes).toHaveLength(8);
    for (const code of codes) {
      expect(code).toMatch(/^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
    }
  });

  it('generates otpauth URL', () => {
    const url = TotpUtil.generateOtpAuthUrl('Muslim Cave', 'admin', 'JBSWY3DPEHPK3PXP');
    expect(url).toContain('otpauth://totp/Muslim%20Cave:admin?secret=JBSWY3DPEHPK3PXP');
    expect(url).toContain('issuer=Muslim%20Cave');
  });
});
