import * as dns from 'dns';
import * as https from 'https';
import * as http from 'http';

/**
 * Fetches JSON over HTTP/HTTPS enforcing IPv4 DNS resolution to prevent
 * IPv6 network unreachable hangs on systems without IPv6 default gateways.
 * Transparently follows 3xx redirects.
 */
export async function fetchJsonIpv4<T = any>(
  rawUrl: string,
  options: {
    timeoutMs?: number;
    headers?: Record<string, string>;
    maxRedirects?: number;
  } = {},
): Promise<T> {
  const { timeoutMs = 15000, headers = {}, maxRedirects = 3 } = options;

  return new Promise<T>((resolve, reject) => {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return reject(new Error(`Invalid URL format: "${rawUrl}"`));
    }

    const client = url.protocol === 'https:' ? https : http;

    const agent = new client.Agent({
      lookup: (hostname, opts, cb) => {
        dns.lookup(hostname, { all: true, family: 4 }, (err, addresses) => {
          if (err) return cb(err, '' as any, 4);
          const callback = typeof opts === 'function' ? opts : cb;
          const optionsObj = typeof opts === 'object' && opts ? opts : {};
          if (optionsObj.all) {
            callback(null, addresses as any);
          } else {
            callback(null, addresses[0]?.address, 4);
          }
        });
      },
    });

    const req = client.get(
      url,
      {
        agent,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MuslimCave-AudioEngine/1.0)',
          Accept: 'application/json, text/plain, */*',
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res: http.IncomingMessage) => {
        const statusCode = res.statusCode ?? 0;

        if (statusCode >= 300 && statusCode < 400 && res.headers.location) {
          if (maxRedirects <= 0) {
            return reject(new Error(`Too many redirects fetching ${rawUrl}`));
          }
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(
            fetchJsonIpv4<T>(nextUrl, {
              timeoutMs,
              headers,
              maxRedirects: maxRedirects - 1,
            }),
          );
        }

        if (statusCode < 200 || statusCode >= 300) {
          return reject(
            new Error(`HTTP ${statusCode} ${res.statusMessage} fetching ${rawUrl}`),
          );
        }

        let rawData = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(rawData));
          } catch (parseErr) {
            reject(
              new Error(
                `Failed to parse JSON response from ${rawUrl}: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
              ),
            );
          }
        });
      },
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timed out after ${timeoutMs}ms fetching ${rawUrl}`));
    });

    req.on('error', (err) => {
      req.destroy();
      reject(err);
    });
  });
}
