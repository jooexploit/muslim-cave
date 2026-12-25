import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, STORAGE_SERVICE } from '../storage/storage.interface';
import {
  ContentStatus,
  RightsStatus,
  TechnicalSourceStatus,
  AudioSourceType,
  MusicFreePermissionScope,
} from '@prisma/client';
import { validateExternalUrl, ValidatedUrlTarget } from '../common/security/ssrf.validator';
import * as crypto from 'crypto';
import * as https from 'https';
import * as http from 'http';
import { Request, Response } from 'express';

export interface StreamRange {
  start: number;
  end: number;
}

@Injectable()
export class StreamService {
  private readonly logger = new Logger(StreamService.name);
  private readonly agentPool = new Map<string, https.Agent>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storageService: StorageService,
  ) {}

  /**
   * Resolves and verifies an audio item and its source for public streaming.
   * Enforces strict default-deny policies.
   */
  async resolvePlayableItem(audioItemIdOrSlug: string, req?: Request) {
    const item = await this.prisma.audioItem.findFirst({
      where: {
        OR: [{ id: audioItemIdOrSlug }, { slug: audioItemIdOrSlug }],
      },
      include: {
        audioSource: true,
      },
    });

    if (!item) {
      const asset = await this.prisma.musicFreeAsset.findUnique({
        where: { id: audioItemIdOrSlug },
      });

      if (!asset) {
        throw new NotFoundException(`Audio track "${audioItemIdOrSlug}" not found`);
      }

      if (asset.permissionScope === MusicFreePermissionScope.SESSION_PRIVATE) {
        let authorized = false;
        const mfCookie =
          req?.cookies?.['mc_mf_session'] ||
          (req?.headers?.['x-session-id'] as string | undefined);
        if (mfCookie && typeof mfCookie === 'string' && mfCookie.length >= 16) {
          const hash = crypto.createHash('sha256').update(mfCookie).digest('hex');
          if (hash === asset.sessionTokenHash) {
            authorized = true;
          }
        }

        if (!authorized && asset.userId) {
          const userToken = req?.cookies?.['mc_user_session'];
          if (userToken && typeof userToken === 'string') {
            const session = await this.prisma.userSession.findUnique({
              where: { sessionToken: userToken },
              select: { userId: true, expiresAt: true },
            });
            if (session && session.expiresAt > new Date() && session.userId === asset.userId) {
              authorized = true;
            }
          }
        }

        if (!authorized) {
          throw new ForbiddenException(
            'You do not have permission to stream this private audio asset.',
          );
        }
      }

      return {
        item: null,
        source: {
          sourceType: AudioSourceType.DIRECT_UPLOAD,
          storageKey: asset.storageKey,
          format: asset.format,
          externalUrl: null,
        },
      };
    }

    if (item.status !== ContentStatus.PUBLISHED) {
      throw new NotFoundException(`Audio track "${audioItemIdOrSlug}" is not published`);
    }

    const source = item.audioSource;
    if (!source) {
      throw new NotFoundException(`Audio source for track "${audioItemIdOrSlug}" is unavailable`);
    }

    if (source.rightsStatus !== RightsStatus.VERIFIED_PERMITTED) {
      throw new ForbiddenException('Streaming rights for this content have not been verified');
    }

    if (!source.isStreamingPermitted) {
      throw new ForbiddenException('Streaming is not permitted for this audio source');
    }

    if (source.technicalStatus !== TechnicalSourceStatus.HEALTHY) {
      throw new NotFoundException('Audio source is currently undergoing maintenance or is unavailable');
    }

    return { item, source };
  }

  /**
   * Parses standard HTTP Range header: 'bytes=start-end', 'bytes=start-', 'bytes=-suffix'
   */
  parseRangeHeader(
    rangeHeader: string | undefined,
    totalSize: number,
  ): { range?: StreamRange; isSatisfiable: boolean } {
    if (!rangeHeader || !rangeHeader.startsWith('bytes=')) {
      return { isSatisfiable: true };
    }

    const rawRange = rangeHeader.replace('bytes=', '').trim();
    if (rawRange.includes(',')) {
      const firstRange = rawRange.split(',')[0].trim();
      return this.parseSingleRange(firstRange, totalSize);
    }

    return this.parseSingleRange(rawRange, totalSize);
  }

  private parseSingleRange(
    rangeStr: string,
    totalSize: number,
  ): { range?: StreamRange; isSatisfiable: boolean } {
    const parts = rangeStr.split('-');
    if (parts.length !== 2) {
      return { isSatisfiable: false };
    }

    const rawStart = parts[0].trim();
    const rawEnd = parts[1].trim();

    let start = 0;
    let end = totalSize - 1;

    if (rawStart === '' && rawEnd !== '') {
      // Suffix range: bytes=-500 (last 500 bytes)
      const suffixLength = parseInt(rawEnd, 10);
      if (isNaN(suffixLength) || suffixLength <= 0) {
        return { isSatisfiable: false };
      }
      start = Math.max(0, totalSize - suffixLength);
      end = totalSize - 1;
    } else if (rawStart !== '' && rawEnd === '') {
      // Prefix range: bytes=500-
      start = parseInt(rawStart, 10);
      if (isNaN(start) || start < 0 || start >= totalSize) {
        return { isSatisfiable: false };
      }
      end = totalSize - 1;
    } else if (rawStart !== '' && rawEnd !== '') {
      // Explicit range: bytes=500-999
      start = parseInt(rawStart, 10);
      end = parseInt(rawEnd, 10);
      if (isNaN(start) || isNaN(end) || start < 0 || start > end || start >= totalSize) {
        return { isSatisfiable: false };
      }
      end = Math.min(end, totalSize - 1);
    } else {
      return { isSatisfiable: false };
    }

    return {
      range: { start, end },
      isSatisfiable: true,
    };
  }

  private getOrCreateAgent(target: ValidatedUrlTarget): https.Agent {
    const key = `${target.resolvedIp}:${target.family}`;
    let agent = this.agentPool.get(key);
    if (!agent) {
      agent = new https.Agent({
        keepAlive: true,
        keepAliveMsecs: 30000,
        maxSockets: 50,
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
      this.agentPool.set(key, agent);
    }
    return agent;
  }

  /**
   * Streams direct upload from storage adapter with Range support.
   */
  async streamDirectUpload(
    storageKey: string,
    mimeType: string,
    rangeHeader: string | undefined,
    res: Response,
  ): Promise<void> {
    if (res.destroyed || res.writableEnded) {
      return;
    }

    const stats = await this.storageService.getStats(storageKey);
    if (!stats.exists || stats.size <= 0) {
      throw new NotFoundException('Storage file not found or empty');
    }

    const totalSize = stats.size;
    const { range, isSatisfiable } = this.parseRangeHeader(rangeHeader, totalSize);

    if (!isSatisfiable) {
      res.status(416);
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      res.end();
      return;
    }

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', mimeType || 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');

    const streamResult = await this.storageService.getStream(
      storageKey,
      range ? { start: range.start, end: range.end } : undefined,
    );

    if (res.destroyed || res.writableEnded) {
      if (typeof streamResult.stream.destroy === 'function') {
        streamResult.stream.destroy();
      }
      return;
    }

    if (range) {
      const { start, end } = range;
      const contentLength = end - start + 1;

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', contentLength.toString());
    } else {
      res.status(200);
      res.setHeader('Content-Length', totalSize.toString());
    }

    if (typeof res.on === 'function') {
      res.on('close', () => {
        if (typeof streamResult.stream.destroy === 'function') {
          streamResult.stream.destroy();
        }
      });
    }

    if (typeof streamResult.stream.on === 'function') {
      streamResult.stream.on('error', (err) => {
        this.logger.error(`Stream error: ${err.message}`);
        if (!res.headersSent && typeof res.status === 'function') {
          res.status(500).end();
        }
      });
    }

    streamResult.stream.pipe(res);
  }

  /**
   * Streams external URL source safely with SSRF protection, DNS pinning, and Range forwarding.
   */
  async streamExternalUrl(
    externalUrl: string,
    mimeType: string,
    rangeHeader: string | undefined,
    res: Response,
    redirectHops = 3,
  ): Promise<void> {
    if (res.destroyed || res.writableEnded) {
      return;
    }

    if (redirectHops < 0) {
      res.status(508).json({ error: 'Too many redirects while streaming audio' });
      return;
    }

    const target = await validateExternalUrl(externalUrl);

    // Outbound port validation
    const port = target.url.port ? parseInt(target.url.port, 10) : 443;
    if (port !== 443 && port !== 8443 && port !== 80) {
      throw new ForbiddenException(`SSRF Policy: Port ${port} is not permitted for audio streaming`);
    }

    const agent = this.getOrCreateAgent(target);

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; MuslimCave-Streamer/1.0)',
      Host: target.url.hostname,
    };

    if (rangeHeader) {
      headers['Range'] = rangeHeader;
    }

    let upstreamResRef: http.IncomingMessage | null = null;
    let isRequestDestroyed = false;

    const req = https.request(
      target.url,
      {
        method: 'GET',
        agent,
        headers,
        servername: target.url.hostname,
        timeout: 10000,
      },
      async (upstreamRes: http.IncomingMessage) => {
        upstreamResRef = upstreamRes;

        if (isRequestDestroyed || res.destroyed) {
          upstreamRes.destroy();
          return;
        }

        const statusCode = upstreamRes.statusCode ?? 502;

        if (statusCode >= 300 && statusCode < 400 && upstreamRes.headers.location) {
          upstreamRes.destroy();
          req.destroy();
          const redirectUrl = new URL(upstreamRes.headers.location, target.url).toString();
          return this.streamExternalUrl(redirectUrl, mimeType, rangeHeader, res, redirectHops - 1);
        }

        if (statusCode === 416) {
          res.status(416);
          if (upstreamRes.headers['content-range']) {
            res.setHeader('Content-Range', upstreamRes.headers['content-range']);
          }
          upstreamRes.destroy();
          res.end();
          return;
        }

        res.status(statusCode === 206 ? 206 : 200);
        res.setHeader('Content-Type', mimeType || upstreamRes.headers['content-type'] || 'audio/mpeg');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');

        if (upstreamRes.headers['content-range']) {
          res.setHeader('Content-Range', upstreamRes.headers['content-range']);
        }
        if (upstreamRes.headers['content-length']) {
          res.setHeader('Content-Length', upstreamRes.headers['content-length']);
        }

        upstreamRes.on('error', (err) => {
          this.logger.error(`Upstream read error: ${err.message}`);
        });

        upstreamRes.pipe(res);
      },
    );

    // Register client disconnect listener immediately upon request creation
    if (typeof res.on === 'function') {
      res.on('close', () => {
        isRequestDestroyed = true;
        req.destroy();
        if (upstreamResRef) {
          upstreamResRef.destroy();
        }
      });
    }

    req.on('timeout', () => {
      req.destroy();
      if (!res.headersSent && typeof res.status === 'function') {
        res.status(504).json({ error: 'Gateway Timeout while streaming from source' });
      }
    });

    req.on('error', (err) => {
      req.destroy();
      if (!res.headersSent && typeof res.status === 'function') {
        this.logger.error(`Stream upstream error: ${err.message}`);
        res.status(502).json({ error: 'Bad Gateway while connecting to audio source' });
      }
    });

    req.end();
  }
}
