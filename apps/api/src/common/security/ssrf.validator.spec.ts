import {
  validateIpAddress,
  validateExternalUrl,
} from './ssrf.validator';

describe('SSRF Protection Validator', () => {
  describe('validateIpAddress', () => {
    it('should reject loopback addresses (127.0.0.1, ::1)', () => {
      expect(() => validateIpAddress('127.0.0.1')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('::1')).toThrow(/SSRF Security Policy/);
    });

    it('should reject RFC 1918 private IPv4 ranges', () => {
      expect(() => validateIpAddress('10.0.0.1')).toThrow(/SSRF Security Policy/);
      expect(() => validateIpAddress('192.168.1.254')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('172.16.0.5')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('172.31.255.255')).toThrow(
        /SSRF Security Policy/,
      );
    });

    it('should reject Cloud Instance Metadata & Link-Local (169.254.169.254)', () => {
      expect(() => validateIpAddress('169.254.169.254')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('169.254.1.1')).toThrow(
        /SSRF Security Policy/,
      );
    });

    it('should reject IPv4-mapped IPv6 addresses targeting private/loopback', () => {
      expect(() => validateIpAddress('::ffff:127.0.0.1')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('::ffff:169.254.169.254')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('::ffff:10.1.2.3')).toThrow(
        /SSRF Security Policy/,
      );
    });

    it('should reject Carrier-Grade NAT (100.64.0.0/10)', () => {
      expect(() => validateIpAddress('100.64.0.1')).toThrow(
        /SSRF Security Policy/,
      );
      expect(() => validateIpAddress('100.127.255.255')).toThrow(
        /SSRF Security Policy/,
      );
    });

    it('should allow globally routable public IP addresses', () => {
      expect(() => validateIpAddress('8.8.8.8')).not.toThrow();
      expect(() => validateIpAddress('1.1.1.1')).not.toThrow();
      expect(() => validateIpAddress('2606:4700:4700::1111')).not.toThrow();
    });
  });

  describe('validateExternalUrl', () => {
    it('should reject plain HTTP protocol', async () => {
      await expect(
        validateExternalUrl('http://example.com/audio.mp3'),
      ).rejects.toThrow(/scheme must strictly be HTTPS/);
    });

    it('should reject file:// and other schemes', async () => {
      await expect(
        validateExternalUrl('file:///etc/passwd'),
      ).rejects.toThrow(/scheme must strictly be HTTPS/);
      await expect(
        validateExternalUrl('gopher://127.0.0.1/'),
      ).rejects.toThrow(/scheme must strictly be HTTPS/);
    });

    it('should reject localhost hostname', async () => {
      await expect(
        validateExternalUrl('https://localhost/audio.mp3'),
      ).rejects.toThrow(/SSRF Security Policy/);
    });

    it('should reject 127.0.0.1 IP literal', async () => {
      await expect(
        validateExternalUrl('https://127.0.0.1/audio.mp3'),
      ).rejects.toThrow(/SSRF Security Policy/);
    });
  });
});
