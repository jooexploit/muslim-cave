import * as dns from 'dns/promises';
import * as https from 'https';
import * as http from 'http';
import * as ipaddr from 'ipaddr.js';

export interface ValidatedUrlTarget {
  url: URL;
  resolvedIp: string;
  family: number;
}

export interface ProbeResult {
  isReachable: boolean;
  statusCode?: number;
  contentType?: string;
  contentLengthBytes?: bigint;
  acceptsRanges: boolean;
  durationMs: number;
  error?: string;
}

export interface ExternalAudioSampleResult {
  isReachable: boolean;
  statusCode?: number;
  contentType?: string;
  acceptsRanges: boolean;
  totalSizeBytes?: bigint;
  sampleBuffer?: Buffer;
  error?: string;
}

const BLOCKED_RANGES = [
  'loopback',
  'private',
  'linkLocal',
  'carrierGradeNat',
  'multicast',
  'reserved',
  'broadcast',
  'unspecified',
];

/**
 * Validates a target URL against outbound SSRF policies:
 * - Scheme must strictly be https:
 * - Hostname is resolved via DNS
 * - Resolved IPs are strictly audited using ipaddr.js:
 *   no loopback, private RFC1918, link-local (169.254.169.254 metadata), CGNAT, multicast
 * - Unwraps IPv4-mapped IPv6 addresses to prevent parser bypasses
 */
export async function validateExternalUrl(
  rawUrl: string,
): Promise<ValidatedUrlTarget> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  // Enforce HTTPS
  if (parsedUrl.protocol !== 'https:') {
    throw new Error('SSRF Security Policy: Outbound URL scheme must strictly be HTTPS');
  }

  const hostname = parsedUrl.hostname;
  if (!hostname) {
    throw new Error('SSRF Security Policy: Missing hostname');
  }

  // Pre-flight DNS resolution
  let lookupResults: { address: string; family: number }[];
  try {
    lookupResults = await dns.lookup(hostname, { all: true });
  } catch (err) {
    throw new Error(`DNS resolution failed for hostname "${hostname}": ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!lookupResults || lookupResults.length === 0) {
    throw new Error(`No IP addresses found for hostname "${hostname}"`);
  }

  // Audit all resolved addresses
  for (const { address } of lookupResults) {
    validateIpAddress(address);
  }

  return {
    url: parsedUrl,
    resolvedIp: lookupResults[0].address,
    family: lookupResults[0].family,
  };
}

/**
 * Validates an IP string using ipaddr.js against all non-public address blocks
 */
export function validateIpAddress(ipString: string): void {
  let addr: ipaddr.IPv4 | ipaddr.IPv6;

  try {
    addr = ipaddr.parse(ipString);
  } catch {
    throw new Error(`Invalid IP address syntax: ${ipString}`);
  }

  // Unwrap IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) {
    addr = (addr as ipaddr.IPv6).toIPv4Address();
  }

  const range = addr.range();
  if (BLOCKED_RANGES.includes(range) || ipString === '169.254.169.254') {
    throw new Error(`SSRF Security Policy: Destination IP ${ipString} belongs to restricted range "${range}"`);
  }
}

/**
 * Probes an external audio source securely:
 * - Pins socket to pre-validated IP to eliminate DNS Rebinding (TOCTOU)
 * - Passes Host header and TLS SNI
 * - Sends Range: bytes=0-1
 * - Aborts stream immediately after reading headers to prevent file downloads
 * - Supports max 3 redirects with re-validation on each hop
 */
export async function probeExternalAudioUrl(
  rawUrl: string,
  maxRedirects = 3,
): Promise<ProbeResult> {
  const startTime = Date.now();

  if (maxRedirects < 0) {
    return {
      isReachable: false,
      acceptsRanges: false,
      durationMs: Date.now() - startTime,
      error: 'Exceeded maximum allowed redirects (3)',
    };
  }

  let target: ValidatedUrlTarget;
  try {
    target = await validateExternalUrl(rawUrl);
  } catch (err) {
    return {
      isReachable: false,
      acceptsRanges: false,
      durationMs: Date.now() - startTime,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  return new Promise<ProbeResult>((resolve) => {
    const timeoutMs = 5000;
    let isSettled = false;

    // Pin connection to validated IP while preserving SNI and Host header
    const agent = new https.Agent({
      lookup: (_hostname, options, callback) => {
        const cb = typeof options === 'function' ? options : callback;
        const opts = typeof options === 'object' && options ? options : {};
        if (opts.all) {
          cb(null, [{ address: target.resolvedIp, family: target.family }]);
        } else {
          cb(null, target.resolvedIp, target.family);
        }
      },
    });

    const requestOptions: https.RequestOptions = {
      method: 'GET',
      agent,
      headers: {
        'User-Agent': 'MuslimCave-AudioProbe/1.0',
        Range: 'bytes=0-1',
        Host: target.url.hostname,
      },
      servername: target.url.hostname,
      timeout: timeoutMs,
    };

    const req = https.request(target.url, requestOptions, async (res: http.IncomingMessage) => {
      // Abort payload streaming immediately after headers
      const statusCode = res.statusCode ?? 0;
      const headers = res.headers;

      // Handle 3xx Redirects safely
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        req.destroy();
        const nextUrl = new URL(headers.location, target.url).toString();
        const redirectResult = await probeExternalAudioUrl(nextUrl, maxRedirects - 1);
        if (!isSettled) {
          isSettled = true;
          resolve(redirectResult);
        }
        return;
      }

      // Check range support and content type
      const contentType = headers['content-type'] ?? '';
      const acceptRangesHeader = headers['accept-ranges'];
      const contentRangeHeader = headers['content-range'];
      const contentLengthHeader = headers['content-length'];

      const acceptsRanges =
        statusCode === 206 ||
        acceptRangesHeader === 'bytes' ||
        (typeof contentRangeHeader === 'string' && contentRangeHeader.startsWith('bytes'));

      let contentLengthBytes: bigint | undefined;
      if (contentLengthHeader) {
        try {
          contentLengthBytes = BigInt(contentLengthHeader);
        } catch {
          // Ignored if unparseable
        }
      }

      // Destroy socket so response body is never downloaded
      res.destroy();
      req.destroy();

      if (!isSettled) {
        isSettled = true;
        resolve({
          isReachable: statusCode >= 200 && statusCode < 400,
          statusCode,
          contentType,
          contentLengthBytes,
          acceptsRanges,
          durationMs: Date.now() - startTime,
        });
      }
    });

    req.on('timeout', () => {
      req.destroy();
      if (!isSettled) {
        isSettled = true;
        resolve({
          isReachable: false,
          acceptsRanges: false,
          durationMs: Date.now() - startTime,
          error: `Request timed out after ${timeoutMs}ms`,
        });
      }
    });

    req.on('error', (err) => {
      req.destroy();
      if (!isSettled) {
        isSettled = true;
        resolve({
          isReachable: false,
          acceptsRanges: false,
          durationMs: Date.now() - startTime,
          error: err.message,
        });
      }
    });

    req.end();
  });
}


/**
 * Fetches an initial sample buffer (up to sampleBytes, default 8192) from an external audio URL
 * with strict SSRF validation, IP pinning, redirect checking, and immediate connection destruction.
 * Never downloads full audio payloads.
 */
export async function fetchAudioSampleWithSsrf(
  rawUrl: string,
  sampleBytes = 8192,
  maxRedirects = 3,
): Promise<ExternalAudioSampleResult> {
  if (maxRedirects < 0) {
    return {
      isReachable: false,
      acceptsRanges: false,
      error: 'Exceeded maximum allowed redirects (3)',
    };
  }

  let target: ValidatedUrlTarget;
  try {
    target = await validateExternalUrl(rawUrl);
  } catch (err) {
    return {
      isReachable: false,
      acceptsRanges: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  return new Promise<ExternalAudioSampleResult>((resolve) => {
    const timeoutMs = 8000;
    let isSettled = false;

    const agent = new https.Agent({
      lookup: (_hostname, options, callback) => {
        const cb = typeof options === 'function' ? options : callback;
        const opts = typeof options === 'object' && options ? options : {};
        if (opts.all) {
          cb(null, [{ address: target.resolvedIp, family: target.family }]);
        } else {
          cb(null, target.resolvedIp, target.family);
        }
      },
    });

    const requestOptions: https.RequestOptions = {
      method: 'GET',
      agent,
      headers: {
        'User-Agent': 'MuslimCave-AudioIngestion/1.0',
        Range: `bytes=0-${sampleBytes - 1}`,
        Host: target.url.hostname,
      },
      servername: target.url.hostname,
      timeout: timeoutMs,
    };

    const req = https.request(target.url, requestOptions, async (res: http.IncomingMessage) => {
      const statusCode = res.statusCode ?? 0;
      const headers = res.headers;

      // Handle Redirects safely
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        req.destroy();
        const nextUrl = new URL(headers.location, target.url).toString();
        const redirectResult = await fetchAudioSampleWithSsrf(nextUrl, sampleBytes, maxRedirects - 1);
        if (!isSettled) {
          isSettled = true;
          resolve(redirectResult);
        }
        return;
      }

      const contentType = headers['content-type'] ?? '';
      const acceptRangesHeader = headers['accept-ranges'];
      const contentRangeHeader = headers['content-range'];
      const contentLengthHeader = headers['content-length'];

      const acceptsRanges =
        statusCode === 206 ||
        acceptRangesHeader === 'bytes' ||
        (typeof contentRangeHeader === 'string' && contentRangeHeader.startsWith('bytes'));

      let totalSizeBytes: bigint | undefined;
      if (typeof contentRangeHeader === 'string') {
        const match = contentRangeHeader.match(/\/(\d+|\*)$/);
        if (match && match[1] !== '*') {
          try {
            totalSizeBytes = BigInt(match[1]);
          } catch {
            // Ignored
          }
        }
      }

      if (!totalSizeBytes && contentLengthHeader && statusCode === 200) {
        try {
          totalSizeBytes = BigInt(contentLengthHeader);
        } catch {
          // Ignored
        }
      }

      const chunks: Buffer[] = [];
      let receivedBytes = 0;

      res.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        receivedBytes += chunk.length;
        if (receivedBytes >= sampleBytes) {
          // Got enough sample bytes, abort connection immediately
          res.destroy();
          req.destroy();
        }
      });

      res.on('end', () => {
        if (!isSettled) {
          isSettled = true;
          const sampleBuffer = Buffer.concat(chunks).subarray(0, sampleBytes);
          resolve({
            isReachable: statusCode >= 200 && statusCode < 400,
            statusCode,
            contentType,
            acceptsRanges,
            totalSizeBytes,
            sampleBuffer,
          });
        }
      });

      res.on('close', () => {
        if (!isSettled) {
          isSettled = true;
          const sampleBuffer = Buffer.concat(chunks).subarray(0, sampleBytes);
          resolve({
            isReachable: statusCode >= 200 && statusCode < 400,
            statusCode,
            contentType,
            acceptsRanges,
            totalSizeBytes,
            sampleBuffer,
          });
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      if (!isSettled) {
        isSettled = true;
        resolve({
          isReachable: false,
          acceptsRanges: false,
          error: `Request timed out after ${timeoutMs}ms`,
        });
      }
    });

    req.on('error', (err) => {
      req.destroy();
      if (!isSettled) {
        isSettled = true;
        resolve({
          isReachable: false,
          acceptsRanges: false,
          error: err.message,
        });
      }
    });

    req.end();
  });
}

/**
 * Safely downloads an audio payload up to maxBytes with strict SSRF validation,
 * IP pinning to prevent DNS rebinding, redirect validation, and stream size limiting.
 */
export async function downloadAudioWithSsrf(
  rawUrl: string,
  maxBytes = 100 * 1024 * 1024,
  maxRedirects = 3,
): Promise<{ buffer: Buffer; contentType: string; totalBytes: number }> {
  if (maxRedirects < 0) {
    throw new Error('Exceeded maximum allowed redirects (3)');
  }

  const target = await validateExternalUrl(rawUrl);

  return new Promise((resolve, reject) => {
    const timeoutMs = 25000;
    let isSettled = false;

    const agent = new https.Agent({
      lookup: (_hostname, options, callback) => {
        const cb = typeof options === 'function' ? options : callback;
        const opts = typeof options === 'object' && options ? options : {};
        if (opts.all) {
          cb(null, [{ address: target.resolvedIp, family: target.family }]);
        } else {
          cb(null, target.resolvedIp, target.family);
        }
      },
    });

    const requestOptions: https.RequestOptions = {
      method: 'GET',
      agent,
      headers: {
        'User-Agent': 'MuslimCave-MusicFree/1.0',
        Host: target.url.hostname,
      },
      servername: target.url.hostname,
      timeout: timeoutMs,
    };

    const req = https.request(target.url, requestOptions, async (res: http.IncomingMessage) => {
      const statusCode = res.statusCode ?? 0;
      const headers = res.headers;

      // Handle Redirects safely
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        req.destroy();
        try {
          const nextUrl = new URL(headers.location, target.url).toString();
          const redirectResult = await downloadAudioWithSsrf(nextUrl, maxBytes, maxRedirects - 1);
          if (!isSettled) {
            isSettled = true;
            resolve(redirectResult);
          }
        } catch (err) {
          if (!isSettled) {
            isSettled = true;
            reject(err);
          }
        }
        return;
      }

      if (statusCode < 200 || statusCode >= 300) {
        req.destroy();
        if (!isSettled) {
          isSettled = true;
          reject(new Error(`Remote server responded with HTTP status ${statusCode}`));
        }
        return;
      }

      const contentType = headers['content-type'] ?? '';
      const contentLengthHeader = headers['content-length'];
      if (contentLengthHeader && parseInt(contentLengthHeader, 10) > maxBytes) {
        req.destroy();
        if (!isSettled) {
          isSettled = true;
          reject(new Error(`Remote audio file exceeds max allowed size of ${maxBytes / (1024 * 1024)}MB`));
        }
        return;
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;

      res.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          req.destroy();
          if (!isSettled) {
            isSettled = true;
            reject(new Error(`Audio payload exceeded max size limit of ${maxBytes / (1024 * 1024)}MB`));
          }
          return;
        }
        chunks.push(chunk);
      });

      res.on('end', () => {
        if (!isSettled) {
          isSettled = true;
          const buffer = Buffer.concat(chunks);
          resolve({ buffer, contentType, totalBytes });
        }
      });

      res.on('error', (err) => {
        if (!isSettled) {
          isSettled = true;
          reject(err);
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      if (!isSettled) {
        isSettled = true;
        reject(new Error(`Connection to remote audio host timed out after ${timeoutMs}ms`));
      }
    });

    req.on('error', (err) => {
      if (!isSettled) {
        isSettled = true;
        reject(err);
      }
    });

    req.end();
  });
}

