import {
  Injectable,
  Logger,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import * as https from 'https';
import * as path from 'path';
import * as fs from 'fs';
import { spawn } from 'child_process';
import { downloadAudioWithSsrf, validateExternalUrl } from '../common/security/ssrf.validator';
import { MUSIC_FREE_CONSTANTS } from './music-free.constants';

export interface ExtractedMediaAudio {
  filePath: string;
  videoPath?: string;
  title: string;
  uploader: string;
  artworkUrl?: string;
  durationSeconds: number;
  platform: string;
  hasVideo?: boolean;
  width?: number;
  height?: number;
}

export interface ResolvedSpotifyTrack {
  title: string;
  artist: string;
  searchQuery: string;
  artworkUrl?: string;
  durationSeconds?: number;
}

export interface UrlMetadataResult {
  title: string;
  artist: string;
  artworkUrl?: string;
  durationSeconds?: number;
  durationFormatted?: string;
  platform: string;
  isDirectAudio: boolean;
  hasVideo: boolean;
  videoWidth?: number;
  videoHeight?: number;
}

@Injectable()
export class SocialMediaAudioService {
  private readonly logger = new Logger(SocialMediaAudioService.name);

  /**
   * Checks whether a URL points to a supported social media or streaming platform.
   */
  isSocialMediaUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      return (
        host.includes('youtube.com') ||
        host.includes('youtu.be') ||
        host.includes('spotify.com') ||
        host.includes('facebook.com') ||
        host.includes('fb.watch') ||
        host.includes('fb.com') ||
        host.includes('instagram.com') ||
        host.includes('tiktok.com') ||
        host.includes('twitter.com') ||
        host.includes('x.com') ||
        host.includes('soundcloud.com') ||
        host.includes('reddit.com') ||
        host.includes('v.redd.it') ||
        host.includes('vimeo.com') ||
        host.includes('dailymotion.com') ||
        host.includes('threads.net') ||
        host.includes('pinterest.com')
      );
    } catch {
      return false;
    }
  }

  /**
   * Detects the user-friendly platform name from a URL.
   */
  detectPlatform(rawUrl: string): string {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      if (host.includes('youtube.com') || host.includes('youtu.be')) return 'YouTube';
      if (host.includes('spotify.com')) return 'Spotify';
      if (host.includes('facebook.com') || host.includes('fb.watch') || host.includes('fb.com')) return 'Facebook';
      if (host.includes('instagram.com')) return 'Instagram';
      if (host.includes('tiktok.com')) return 'TikTok';
      if (host.includes('twitter.com') || host.includes('x.com')) return 'Twitter/X';
      if (host.includes('soundcloud.com')) return 'SoundCloud';
      if (host.includes('reddit.com') || host.includes('v.redd.it')) return 'Reddit';
      if (host.includes('vimeo.com')) return 'Vimeo';
      return 'Web Audio';
    } catch {
      return 'Online Audio';
    }
  }

  /**
   * Fast metadata inspection for any URL (Spotify, YouTube, TikTok, Facebook, Instagram, Twitter/X, SoundCloud, or direct audio).
   */
  async inspectUrlMetadata(rawUrl: string): Promise<UrlMetadataResult> {
    if (!rawUrl || typeof rawUrl !== 'string') {
      throw new BadRequestException('A valid URL is required.');
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      throw new BadRequestException('Invalid URL format.');
    }

    // SSRF Security Policy: audit scheme, DNS resolution, and block all private/internal/loopback ranges
    try {
      await validateExternalUrl(rawUrl.trim());
    } catch (err: any) {
      this.logger.warn(`SSRF Security Policy blocked URL "${rawUrl}": ${err.message}`);
      throw new BadRequestException(`URL rejected by security policy: ${err.message}`);
    }

    const platform = this.detectPlatform(rawUrl);

    // 1. Spotify URL
    if (platform === 'Spotify') {
      try {
        const spotify = await this.resolveSpotifyMetadata(rawUrl);
        const durationSeconds = spotify.durationSeconds || 0;
        const minutes = Math.floor(durationSeconds / 60);
        const seconds = Math.floor(durationSeconds % 60);
        const durationFormatted =
          durationSeconds > 0
            ? `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`
            : undefined;

        return {
          title: spotify.title,
          artist: spotify.artist,
          artworkUrl: spotify.artworkUrl || '/brand/symbol-green-badge.png',
          durationSeconds,
          durationFormatted,
          platform: 'Spotify',
          isDirectAudio: false,
          hasVideo: false,
        };
      } catch (err: any) {
        this.logger.warn(`Spotify inspect failed: ${err.message}`);
        return {
          title: 'Spotify Track',
          artist: 'Spotify',
          artworkUrl: '/brand/symbol-green-badge.png',
          durationSeconds: 0,
          platform: 'Spotify',
          isDirectAudio: false,
          hasVideo: false,
        };
      }
    }

    // 2. Direct video or audio file
    const hasVideoExt = Boolean(parsed.pathname.match(/\.(mp4|mov|webm|mkv|avi)(\?.*)?$/i));
    const hasAudioExt = Boolean(parsed.pathname.match(/\.(mp3|wav|flac|m4a|ogg|aac)(\?.*)?$/i));
    if ((hasVideoExt || hasAudioExt) && !this.isSocialMediaUrl(rawUrl)) {
      const rawName = path.parse(parsed.pathname).name || (hasVideoExt ? 'Direct Video' : 'Direct Audio');
      const cleanTitle = decodeURIComponent(rawName).replace(/[_\\-]/g, ' ');
      return {
        title: cleanTitle,
        artist: parsed.hostname,
        artworkUrl: '/artwork/default-audio.png',
        durationSeconds: 0,
        platform: hasVideoExt ? 'Direct Video' : 'Direct Audio',
        isDirectAudio: hasAudioExt,
        hasVideo: hasVideoExt,
      };
    }

    // 3. YouTube / Facebook / TikTok / Instagram / Twitter / SoundCloud via yt-dlp dump-json
    return new Promise((resolve) => {
      const args = [
        '--dump-single-json',
        '--no-playlist',
        '--no-warnings',
        '--force-ipv4',
        '--user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        '--geo-bypass',
        rawUrl,
      ];

      const child = spawn('yt-dlp', args);
      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        resolve({
          title: `${platform} Media`,
          artist: platform,
          artworkUrl: '/artwork/default-audio.png',
          durationSeconds: 0,
          platform,
          isDirectAudio: false,
          hasVideo: platform !== 'SoundCloud',
        });
      }, 10000);

      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0 || !stdout.trim()) {
          this.logger.warn(`yt-dlp inspect failed (code ${code}): ${stderr}`);
          return resolve({
            title: `${platform} Media`,
            artist: platform,
            artworkUrl: '/artwork/default-audio.png',
            durationSeconds: 0,
            platform,
            isDirectAudio: false,
            hasVideo: platform !== 'SoundCloud',
          });
        }

        try {
          const lines = stdout.trim().split('\n');
          let data: any = {};
          for (let i = lines.length - 1; i >= 0; i--) {
            try {
              const p = JSON.parse(lines[i]);
              if (p && (p.title || p.entries)) {
                data = Array.isArray(p.entries) && p.entries[0] ? p.entries[0] : p;
                break;
              }
            } catch {}
          }

          const durationSeconds = typeof data.duration === 'number' ? data.duration : 0;
          const minutes = Math.floor(durationSeconds / 60);
          const seconds = Math.floor(durationSeconds % 60);
          const durationFormatted =
            durationSeconds > 0
              ? `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`
              : undefined;

          let artworkUrl = data.thumbnail;
          if (!artworkUrl && Array.isArray(data.thumbnails) && data.thumbnails.length > 0) {
            artworkUrl = data.thumbnails[data.thumbnails.length - 1].url;
          }

          const hasVideo =
            platform !== 'SoundCloud' &&
            Boolean(
              (data.vcodec && data.vcodec !== 'none') ||
                (data.width && data.width > 0) ||
                (Array.isArray(data.formats) &&
                  data.formats.some((f: any) => f.vcodec && f.vcodec !== 'none')),
            );

          resolve({
            title: data.title || data.track || `${platform} Audio`,
            artist: data.uploader || data.channel || data.artist || data.creator || platform,
            artworkUrl: artworkUrl || '/artwork/default-audio.png',
            durationSeconds,
            durationFormatted,
            platform,
            isDirectAudio: false,
            hasVideo,
            videoWidth: data.width || undefined,
            videoHeight: data.height || undefined,
          });
        } catch {
          resolve({
            title: `${platform} Audio`,
            artist: platform,
            artworkUrl: '/artwork/default-audio.png',
            durationSeconds: 0,
            platform,
            isDirectAudio: false,
            hasVideo: platform !== 'SoundCloud',
          });
        }
      });
    });
  }

  /**
   * Resolves track metadata (Title, Artist, Artwork, Duration) from a Spotify URL using IPv4 HTTPS.
   */
  async resolveSpotifyMetadata(spotifyUrl: string): Promise<ResolvedSpotifyTrack> {
    const parsed = new URL(spotifyUrl);
    const pathname = parsed.pathname; // e.g. /track/4cOdK2wGLETKBW3PvgPWqT or /intl-ar/track/...
    const segments = pathname.split('/').filter(Boolean);
    // Find entity type and id (e.g. ['track', '4cOdK...'] or ['intl-en', 'track', '4cOdK...'])
    let entityType = 'track';
    let entityId = '';

    for (let i = 0; i < segments.length; i++) {
      if (['track', 'album', 'playlist', 'episode'].includes(segments[i]) && segments[i + 1]) {
        entityType = segments[i];
        entityId = segments[i + 1].split('?')[0];
        break;
      }
    }

    // Try embed page first to get NextData JSON
    if (entityId) {
      try {
        const embedUrl = `https://open.spotify.com/embed/${entityType}/${entityId}`;
        const embedData = await this.fetchSpotifyEmbedPage(embedUrl);
        if (embedData && embedData.title) {
          const artist = embedData.artist || 'Spotify Artist';
          return {
            title: embedData.title,
            artist,
            searchQuery: `${artist} - ${embedData.title}`,
            artworkUrl: embedData.artworkUrl,
            durationSeconds: embedData.durationSeconds,
          };
        }
      } catch (err: any) {
        this.logger.warn(`Spotify embed fetch failed: ${err.message}. Trying oEmbed fallback.`);
      }
    }

    // Fallback: oEmbed endpoint
    try {
      const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`;
      const oembedData = await this.fetchSpotifyOEmbed(oembedUrl);
      if (oembedData && oembedData.title) {
        // oembed title is often "Song Title"
        return {
          title: oembedData.title,
          artist: 'Spotify',
          searchQuery: oembedData.title,
          artworkUrl: oembedData.thumbnail_url,
          durationSeconds: 0,
        };
      }
    } catch (err: any) {
      this.logger.warn(`Spotify oEmbed fallback failed: ${err.message}`);
    }

    throw new BadRequestException(
      'Could not extract song information from Spotify link. Please verify the URL or search for the title directly.',
    );
  }

  private fetchSpotifyEmbedPage(embedUrl: string): Promise<{
    title: string;
    artist?: string;
    artworkUrl?: string;
    durationSeconds?: number;
  } | null> {
    return new Promise((resolve, reject) => {
      const req = https.get(
        embedUrl,
        {
          family: 4,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          timeout: 6000,
        },
        (res) => {
          if (res.statusCode && res.statusCode >= 400) {
            return reject(new Error(`HTTP ${res.statusCode} from Spotify embed`));
          }

          let body = '';
          res.on('data', (d) => (body += d));
          res.on('end', () => {
            try {
              const match = body.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
              if (!match) {
                // Fallback to title tag
                const titleTag = body.match(/<title>(.*?)<\/title>/)?.[1];
                if (titleTag) {
                  return resolve({ title: titleTag.replace(' | Spotify', '').trim() });
                }
                return resolve(null);
              }

              const nextData = JSON.parse(match[1]);
              const entity = nextData.props?.pageProps?.state?.data?.entity;
              if (!entity) return resolve(null);

              let title = entity.title || entity.name || 'Spotify Track';
              let artist =
                entity.artists?.map((a: any) => a.name).join(', ') ||
                entity.subtitle ||
                '';

              // If album and has tracklist
              if (entity.type === 'album' && Array.isArray(entity.trackList) && entity.trackList.length > 0) {
                const first = entity.trackList[0];
                if (first && first.title) {
                  title = `${first.title} (${entity.name})`;
                }
              }

              let artworkUrl: string | undefined;
              if (entity.visualIdentity?.image && Array.isArray(entity.visualIdentity.image)) {
                artworkUrl = entity.visualIdentity.image[0]?.url;
              }

              const durationSeconds = entity.duration ? Math.round(entity.duration / 1000) : undefined;

              resolve({
                title,
                artist,
                artworkUrl,
                durationSeconds,
              });
            } catch (parseErr: any) {
              reject(parseErr);
            }
          });
        },
      );

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Spotify embed request timed out'));
      });
    });
  }

  private fetchSpotifyOEmbed(oembedUrl: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const req = https.get(
        oembedUrl,
        {
          family: 4,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          timeout: 6000,
        },
        (res) => {
          let body = '';
          res.on('data', (d) => (body += d));
          res.on('end', () => {
            try {
              resolve(JSON.parse(body));
            } catch (e) {
              reject(e);
            }
          });
        },
      );

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Spotify oEmbed request timed out'));
      });
    });
  }

  /**
   * Downloads remote social media or web audio/video.
   * If target === 'VIDEO', downloads the source video and extracts its audio track.
   * If target === 'AUDIO', extracts audio only.
   */
  async extractMedia(
    url: string,
    outputDir: string,
    target: 'AUDIO' | 'VIDEO' = 'AUDIO',
  ): Promise<ExtractedMediaAudio> {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // SSRF Security Policy: audit scheme, DNS resolution, and block all private/internal/loopback ranges
    try {
      await validateExternalUrl(url.trim());
    } catch (err: any) {
      this.logger.warn(`SSRF Security Policy blocked URL "${url}": ${err.message}`);
      throw new BadRequestException(`URL rejected by security policy: ${err.message}`);
    }

    const platform = this.detectPlatform(url);
    this.logger.log(`Extracting media (target=${target}) for platform: ${platform} from URL: ${url}`);

    // Spotify is audio only
    if (platform === 'Spotify') {
      const spotify = await this.resolveSpotifyMetadata(url);
      this.logger.log(
        `[Spotify] Resolved metadata: "${spotify.title}" by "${spotify.artist}". Search target: "${spotify.searchQuery}"`,
      );

      const downloadResult = await this.downloadViaYtDlp(
        `ytsearch1:${spotify.searchQuery} audio`,
        outputDir,
      );

      return {
        filePath: downloadResult.filePath,
        title: spotify.title,
        uploader: spotify.artist,
        artworkUrl: spotify.artworkUrl || downloadResult.artworkUrl,
        durationSeconds: spotify.durationSeconds || downloadResult.durationSeconds,
        platform: 'Spotify',
        hasVideo: false,
      };
    }

    // Direct audio or video files not on streaming platforms
    const parsed = new URL(url);
    const hasVideoExtension = Boolean(parsed.pathname.match(/\.(mp4|mov|webm|mkv|avi)(\?.*)?$/i));
    const hasAudioExtension = Boolean(parsed.pathname.match(/\.(mp3|wav|flac|m4a|ogg|aac)(\?.*)?$/i));
    const isMajorSocialPlatform = [
      'YouTube',
      'Facebook',
      'Instagram',
      'TikTok',
      'Twitter/X',
      'SoundCloud',
      'Reddit',
      'Vimeo',
    ].includes(platform);

    if ((hasVideoExtension || hasAudioExtension) && !isMajorSocialPlatform) {
      this.logger.log(`Downloading direct media file via SSRF validator: ${url}`);
      const direct = await downloadAudioWithSsrf(
        url,
        MUSIC_FREE_CONSTANTS.MAX_UPLOAD_SIZE_BYTES,
      );

      const rawName = path.parse(parsed.pathname).name || (hasVideoExtension ? 'Direct Video' : 'Direct Audio');
      const cleanTitle = decodeURIComponent(rawName).replace(/[_\\-]/g, ' ');

      if (hasVideoExtension && target === 'VIDEO') {
        const videoTarget = path.join(outputDir, `direct_video_${Date.now()}.mp4`);
        await fs.promises.writeFile(videoTarget, direct.buffer);

        const audioTarget = path.join(outputDir, `extracted_audio_${Date.now()}.mp3`);
        await new Promise<void>((resolve, reject) => {
          const ffmpeg = spawn('ffmpeg', [
            '-y',
            '-i', videoTarget,
            '-vn',
            '-codec:a', 'libmp3lame',
            '-b:a', '256k',
            audioTarget,
          ]);
          ffmpeg.on('close', (code) => {
            if (code !== 0) return reject(new Error('Failed to extract audio from direct video'));
            resolve();
          });
        });

        return {
          filePath: audioTarget,
          videoPath: videoTarget,
          title: cleanTitle,
          uploader: parsed.hostname,
          durationSeconds: 0,
          platform: 'Direct Video',
          hasVideo: true,
        };
      }

      const targetFile = path.join(outputDir, `direct_audio_${Date.now()}.mp3`);
      await fs.promises.writeFile(targetFile, direct.buffer);

      return {
        filePath: targetFile,
        title: cleanTitle,
        uploader: parsed.hostname,
        durationSeconds: 0,
        platform: 'Direct Audio',
        hasVideo: false,
      };
    }

    // Video output requested from social platform
    if (target === 'VIDEO') {
      const vidResult = await this.downloadVideoViaYtDlp(url, outputDir);
      return {
        filePath: vidResult.audioPath,
        videoPath: vidResult.videoPath,
        title: vidResult.title,
        uploader: vidResult.uploader,
        artworkUrl: vidResult.artworkUrl,
        durationSeconds: vidResult.durationSeconds,
        platform,
        hasVideo: true,
        width: vidResult.width,
        height: vidResult.height,
      };
    }

    // Audio output requested from social platform
    const dlResult = await this.downloadViaYtDlp(url, outputDir);
    return {
      filePath: dlResult.filePath,
      title: dlResult.title,
      uploader: dlResult.uploader,
      artworkUrl: dlResult.artworkUrl,
      durationSeconds: dlResult.durationSeconds,
      platform,
      hasVideo: false,
    };
  }

  /**
   * Downloads remote social media audio (backward compatibility wrapper).
   */
  async extractAudio(url: string, outputDir: string): Promise<ExtractedMediaAudio> {
    return this.extractMedia(url, outputDir, 'AUDIO');
  }

  private downloadVideoViaYtDlp(
    targetUrl: string,
    outputDir: string,
  ): Promise<{
    videoPath: string;
    audioPath: string;
    title: string;
    uploader: string;
    artworkUrl?: string;
    durationSeconds: number;
    width?: number;
    height?: number;
  }> {
    return new Promise((resolve, reject) => {
      const outputTemplate = path.join(outputDir, 'video_source_%(id)s.%(ext)s');
      const args = [
        '--force-ipv4',
        '-f',
        'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best',
        '--merge-output-format',
        'mp4',
        '--max-filesize',
        '150M',
        '--no-playlist',
        '--no-warnings',
        '--user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        '--geo-bypass',
        '-o',
        outputTemplate,
        '--print-json',
        targetUrl,
      ];

      const child = spawn('yt-dlp', args);
      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 2000);
        reject(
          new BadRequestException(
            'Downloading source video timed out after 180 seconds. The video may be too large or unavailable.',
          ),
        );
      }, 180000);

      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', async (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          this.logger.error(`yt-dlp video download failed (code ${code}): ${stderr}`);
          return reject(
            new BadRequestException(
              `Failed to download video from link: ${stderr.split('\n')[0] || 'Unknown video extractor error'}`,
            ),
          );
        }

        try {
          const files = fs
            .readdirSync(outputDir)
            .filter((f) => f.match(/\.(mp4|mkv|webm|mov)$/i))
            .map((f) => path.join(outputDir, f));

          if (files.length === 0) {
            return reject(
              new BadRequestException(
                'No video stream could be downloaded from the provided link.',
              ),
            );
          }

          files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
          const videoPath = files[0];

          let meta: any = {};
          try {
            const lines = stdout.trim().split('\n');
            for (let i = lines.length - 1; i >= 0; i--) {
              try {
                const parsed = JSON.parse(lines[i]);
                if (parsed && (parsed.title || parsed.entries)) {
                  meta = parsed;
                  if (Array.isArray(meta.entries) && meta.entries[0]) {
                    meta = meta.entries[0];
                  }
                  break;
                }
              } catch {}
            }
          } catch {}

          const title = meta.title || meta.track || 'Social Media Video';
          const uploader = meta.uploader || meta.channel || meta.artist || meta.creator || 'Online Creator';
          const artworkUrl =
            meta.thumbnail ||
            (Array.isArray(meta.thumbnails) && meta.thumbnails.length > 0
              ? meta.thumbnails[meta.thumbnails.length - 1].url
              : undefined);
          const durationSeconds = typeof meta.duration === 'number' ? meta.duration : 0;

          // Extract audio track from the downloaded video for AI vocal separation
          const extractedAudioPath = path.join(outputDir, `audio_extracted_${Date.now()}.mp3`);
          await new Promise<void>((resExtract, rejExtract) => {
            const ffmpegChild = spawn('ffmpeg', [
              '-y',
              '-i', videoPath,
              '-vn',
              '-codec:a', 'libmp3lame',
              '-b:a', '256k',
              extractedAudioPath,
            ]);
            let ffmpegErr = '';
            ffmpegChild.stderr.on('data', (d) => (ffmpegErr += d.toString()));
            ffmpegChild.on('close', (fCode) => {
              if (fCode !== 0 || !fs.existsSync(extractedAudioPath)) {
                return rejExtract(
                  new InternalServerErrorException(`Audio track extraction failed: ${ffmpegErr}`),
                );
              }
              resExtract();
            });
          });

          resolve({
            videoPath,
            audioPath: extractedAudioPath,
            title,
            uploader,
            artworkUrl,
            durationSeconds,
            width: meta.width || undefined,
            height: meta.height || undefined,
          });
        } catch (err: any) {
          reject(new BadRequestException(`Failed to process downloaded video: ${err.message}`));
        }
      });
    });
  }

  private downloadViaYtDlp(
    targetUrl: string,
    outputDir: string,
  ): Promise<{
    filePath: string;
    title: string;
    uploader: string;
    artworkUrl?: string;
    durationSeconds: number;
  }> {
    return new Promise((resolve, reject) => {
      const outputTemplate = path.join(outputDir, 'media_%(id)s.%(ext)s');
      const args = [
        '--force-ipv4',
        '-x',
        '--audio-format',
        'mp3',
        '--audio-quality',
        '0',
        '--max-filesize',
        '100M',
        '--no-playlist',
        '--no-warnings',
        '--user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        '--geo-bypass',
        '-o',
        outputTemplate,
        '--print-json',
        targetUrl,
      ];

      const child = spawn('yt-dlp', args);
      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 2000);
        reject(
          new BadRequestException(
            'Downloading media audio timed out after 180 seconds. The source video may be too long or unavailable.',
          ),
        );
      }, 180000);

      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          this.logger.error(`yt-dlp failed (code ${code}): ${stderr}`);
          return reject(
            new BadRequestException(
              `Failed to extract audio from link: ${stderr.split('\n')[0] || 'Unknown extractor error'}`,
            ),
          );
        }

        try {
          const files = fs
            .readdirSync(outputDir)
            .filter((f) => f.endsWith('.mp3'))
            .map((f) => path.join(outputDir, f));

          if (files.length === 0) {
            return reject(
              new BadRequestException(
                'No audio stream could be extracted from the provided social media link.',
              ),
            );
          }

          // Pick most recently modified file if multiple
          files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
          const targetFile = files[0];

          let meta: any = {};
          try {
            const lines = stdout.trim().split('\n');
            // Try last json line or first json line
            for (let i = lines.length - 1; i >= 0; i--) {
              try {
                const parsed = JSON.parse(lines[i]);
                if (parsed && (parsed.title || parsed.entries)) {
                  meta = parsed;
                  if (Array.isArray(meta.entries) && meta.entries[0]) {
                    meta = meta.entries[0];
                  }
                  break;
                }
              } catch {}
            }
          } catch {}

          const title = meta.title || meta.track || 'Social Media Audio';
          const uploader = meta.uploader || meta.channel || meta.artist || meta.creator || 'Online Creator';
          const artworkUrl =
            meta.thumbnail ||
            (Array.isArray(meta.thumbnails) && meta.thumbnails.length > 0
              ? meta.thumbnails[meta.thumbnails.length - 1].url
              : undefined);
          const durationSeconds = typeof meta.duration === 'number' ? meta.duration : 0;

          resolve({
            filePath: targetFile,
            title,
            uploader,
            artworkUrl,
            durationSeconds,
          });
        } catch (err: any) {
          reject(new BadRequestException(`Failed to process extracted audio: ${err.message}`));
        }
      });
    });
  }
}
