import { Injectable, Logger } from '@nestjs/common';
import * as http from 'http';
import * as https from 'https';
import {
  RadioStreamProtocol,
  TestRadioSourceResult,
} from '@muslim-cave/types';
import {
  validateExternalUrl,
  ValidatedUrlTarget,
} from '../common/security/ssrf.validator';

@Injectable()
export class RadioStationValidatorService {
  private readonly logger = new Logger(RadioStationValidatorService.name);

  /**
   * Tests and audits a radio stream URL against security, protocol, and live-playback standards:
   * 1. SSRF prevention (IP validation, loopback/private range rejection, DNS rebinding mitigation)
   * 2. Short timeout and strictly bounded payload consumption (never streams indefinitely)
   * 3. Protocol and format detection (HLS live playlist vs MP3/AAC audio)
   * 4. HLS live verification (verifies #EXTM3U and absence of #EXT-X-ENDLIST)
   * 5. CORS validation for web browser playback
   */
  async testRadioStream(rawUrl: string, maxRedirects = 3): Promise<TestRadioSourceResult> {
    const startTime = Date.now();

    if (!rawUrl || typeof rawUrl !== 'string') {
      return {
        isReachable: false,
        streamProtocol: 'UNKNOWN',
        corsAllowed: false,
        isLiveStream: false,
        durationMs: 0,
        error: 'Stream URL is required and must be a valid string',
      };
    }

    if (maxRedirects < 0) {
      return {
        isReachable: false,
        streamProtocol: 'UNKNOWN',
        corsAllowed: false,
        isLiveStream: false,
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
        streamProtocol: 'UNKNOWN',
        corsAllowed: false,
        isLiveStream: false,
        durationMs: Date.now() - startTime,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    return new Promise<TestRadioSourceResult>((resolve) => {
      const timeoutMs = 6000;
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

      const isLikelyHls =
        target.url.pathname.endsWith('.m3u8') ||
        target.url.search.includes('.m3u8') ||
        target.url.pathname.includes('/hls');

      const requestHeaders: Record<string, string> = {
        'User-Agent': 'MuslimCave-RadioValidator/1.0',
        Host: target.url.hostname,
        Accept: isLikelyHls
          ? 'application/vnd.apple.mpegurl, application/x-mpegURL, */*'
          : 'audio/*, */*',
      };

      if (!isLikelyHls) {
        requestHeaders['Range'] = 'bytes=0-8191';
      }

      const requestOptions: https.RequestOptions = {
        method: 'GET',
        agent,
        headers: requestHeaders,
        servername: target.url.hostname,
        timeout: timeoutMs,
      };

      const finish = (result: TestRadioSourceResult) => {
        if (!isSettled) {
          isSettled = true;
          resolve(result);
        }
      };

      const req = https.request(target.url, requestOptions, async (res: http.IncomingMessage) => {
        const statusCode = res.statusCode ?? 0;
        const headers = res.headers;

        // Follow HTTPS redirects securely
        if (statusCode >= 300 && statusCode < 400 && headers.location) {
          req.destroy();
          try {
            const nextUrl = new URL(headers.location, target.url).toString();
            const redirectResult = await this.testRadioStream(nextUrl, maxRedirects - 1);
            finish(redirectResult);
          } catch (redirErr) {
            finish({
              isReachable: false,
              streamProtocol: 'UNKNOWN',
              corsAllowed: false,
              isLiveStream: false,
              durationMs: Date.now() - startTime,
              error: `Invalid redirect location: ${redirErr instanceof Error ? redirErr.message : String(redirErr)}`,
            });
          }
          return;
        }

        const contentType = (headers['content-type'] ?? '').toLowerCase();
        const corsHeader = headers['access-control-allow-origin'];
        const corsAllowed =
          corsHeader === '*' ||
          (typeof corsHeader === 'string' && corsHeader.length > 0);

        const chunks: Buffer[] = [];
        let receivedBytes = 0;
        const maxSampleBytes = isLikelyHls ? 32768 : 8192;

        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          receivedBytes += chunk.length;
          if (receivedBytes >= maxSampleBytes) {
            // Immediately disconnect to prevent downloading indefinite stream
            res.destroy();
            req.destroy();
          }
        });

        const processPayload = () => {
          const sampleBuffer = Buffer.concat(chunks);
          const sampleText = sampleBuffer.toString('utf-8');

          let streamProtocol: RadioStreamProtocol = 'UNKNOWN';
          let isLiveStream = false;
          let codecs: string[] | undefined;
          let errorMessage: string | undefined;

          const isHlsContent =
            sampleText.includes('#EXTM3U') ||
            contentType.includes('application/vnd.apple.mpegurl') ||
            contentType.includes('application/x-mpegurl');

          if (isHlsContent) {
            streamProtocol = 'HLS';

            // Verify live playlist vs finite VOD
            const hasEndList = sampleText.includes('#EXT-X-ENDLIST');
            if (hasEndList) {
              isLiveStream = false;
              errorMessage = 'The provided HLS playlist contains #EXT-X-ENDLIST and is a finite VOD, not a continuous live broadcast.';
            } else {
              isLiveStream = true;
            }

            if (sampleText.includes('CODECS=')) {
              const match = sampleText.match(/CODECS="([^"]+)"/);
              if (match) {
                codecs = match[1].split(',').map((c) => c.trim());
              }
            }
          } else if (
            contentType.includes('audio/mpeg') ||
            contentType.includes('audio/mp3') ||
            target.url.pathname.endsWith('.mp3')
          ) {
            streamProtocol = 'MP3';
            isLiveStream = true; // Radio streams over MP3/Icecast have no finite duration
          } else if (
            contentType.includes('audio/aac') ||
            contentType.includes('audio/x-aac') ||
            contentType.includes('audio/aacp') ||
            target.url.pathname.endsWith('.aac')
          ) {
            streamProtocol = 'AAC';
            isLiveStream = true;
          } else if (statusCode >= 200 && statusCode < 400) {
            streamProtocol = 'UNKNOWN';
            isLiveStream = true;
          }

          const isReachable = statusCode >= 200 && statusCode < 400 && (!errorMessage || isLiveStream);

          finish({
            isReachable,
            streamProtocol,
            statusCode,
            contentType,
            corsAllowed,
            isLiveStream,
            durationMs: Date.now() - startTime,
            codecs,
            error: errorMessage,
          });
        };

        res.on('end', processPayload);
        res.on('close', processPayload);
      });

      req.on('timeout', () => {
        req.destroy();
        finish({
          isReachable: false,
          streamProtocol: 'UNKNOWN',
          corsAllowed: false,
          isLiveStream: false,
          durationMs: Date.now() - startTime,
          error: `Stream probe timed out after ${timeoutMs}ms`,
        });
      });

      req.on('error', (err) => {
        req.destroy();
        finish({
          isReachable: false,
          streamProtocol: 'UNKNOWN',
          corsAllowed: false,
          isLiveStream: false,
          durationMs: Date.now() - startTime,
          error: err.message,
        });
      });

      req.end();
    });
  }
}
