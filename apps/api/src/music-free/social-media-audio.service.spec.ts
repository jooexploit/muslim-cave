import { Test, TestingModule } from '@nestjs/testing';
import { SocialMediaAudioService } from './social-media-audio.service';
import { BadRequestException } from '@nestjs/common';

describe('SocialMediaAudioService', () => {
  let service: SocialMediaAudioService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SocialMediaAudioService],
    }).compile();

    service = module.get<SocialMediaAudioService>(SocialMediaAudioService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('isSocialMediaUrl', () => {
    it('should identify supported social media platforms', () => {
      expect(service.isSocialMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(true);
      expect(service.isSocialMediaUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true);
      expect(service.isSocialMediaUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT')).toBe(true);
      expect(service.isSocialMediaUrl('https://www.facebook.com/watch/?v=123456789')).toBe(true);
      expect(service.isSocialMediaUrl('https://fb.watch/xyz123')).toBe(true);
      expect(service.isSocialMediaUrl('https://www.instagram.com/reel/C3abc123/')).toBe(true);
      expect(service.isSocialMediaUrl('https://www.tiktok.com/@creator/video/123456789')).toBe(true);
      expect(service.isSocialMediaUrl('https://vm.tiktok.com/ZM8abc/')).toBe(true);
      expect(service.isSocialMediaUrl('https://x.com/user/status/123456789')).toBe(true);
      expect(service.isSocialMediaUrl('https://twitter.com/user/status/123456789')).toBe(true);
      expect(service.isSocialMediaUrl('https://soundcloud.com/artist/track-name')).toBe(true);
    });

    it('should return false for direct audio or generic websites', () => {
      expect(service.isSocialMediaUrl('https://example.com/audio/podcast.mp3')).toBe(false);
      expect(service.isSocialMediaUrl('invalid-url-string')).toBe(false);
    });
  });

  describe('detectPlatform', () => {
    it('should return the correct platform name', () => {
      expect(service.detectPlatform('https://www.youtube.com/watch?v=123')).toBe('YouTube');
      expect(service.detectPlatform('https://open.spotify.com/track/123')).toBe('Spotify');
      expect(service.detectPlatform('https://www.facebook.com/reel/123')).toBe('Facebook');
      expect(service.detectPlatform('https://www.instagram.com/reel/123')).toBe('Instagram');
      expect(service.detectPlatform('https://www.tiktok.com/@user/video/123')).toBe('TikTok');
      expect(service.detectPlatform('https://x.com/user/status/123')).toBe('Twitter/X');
      expect(service.detectPlatform('https://soundcloud.com/user/track')).toBe('SoundCloud');
      expect(service.detectPlatform('https://example.com/stream.mp3')).toBe('Web Audio');
    });
  });

  describe('resolveSpotifyMetadata', () => {
    it('should resolve metadata from Spotify track URL', async () => {
      // Mock fetchSpotifyEmbedPage
      jest.spyOn<any, any>(service, 'fetchSpotifyEmbedPage').mockResolvedValue({
        title: 'Never Gonna Give You Up',
        artist: 'Rick Astley',
        artworkUrl: 'https://i.scdn.co/image/test-art',
        durationSeconds: 213,
      });

      const result = await service.resolveSpotifyMetadata(
        'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
      );

      expect(result.title).toBe('Never Gonna Give You Up');
      expect(result.artist).toBe('Rick Astley');
      expect(result.searchQuery).toBe('Rick Astley - Never Gonna Give You Up');
      expect(result.artworkUrl).toBe('https://i.scdn.co/image/test-art');
      expect(result.durationSeconds).toBe(213);
    });

    it('should fall back to oEmbed if embed page fails', async () => {
      jest.spyOn<any, any>(service, 'fetchSpotifyEmbedPage').mockRejectedValue(new Error('Network error'));
      jest.spyOn<any, any>(service, 'fetchSpotifyOEmbed').mockResolvedValue({
        title: 'Shape of You',
        thumbnail_url: 'https://image.spotify.com/shape.jpg',
      });

      const result = await service.resolveSpotifyMetadata(
        'https://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI3',
      );

      expect(result.title).toBe('Shape of You');
      expect(result.artist).toBe('Spotify');
      expect(result.searchQuery).toBe('Shape of You');
      expect(result.artworkUrl).toBe('https://image.spotify.com/shape.jpg');
    });

    it('should throw BadRequestException if both embed and oEmbed fail', async () => {
      jest.spyOn<any, any>(service, 'fetchSpotifyEmbedPage').mockResolvedValue(null);
      jest.spyOn<any, any>(service, 'fetchSpotifyOEmbed').mockResolvedValue(null);

      await expect(
        service.resolveSpotifyMetadata('https://open.spotify.com/track/nonexistent'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('inspectUrlMetadata', () => {
    it('should inspect Spotify URLs and format duration', async () => {
      jest.spyOn(service, 'resolveSpotifyMetadata').mockResolvedValue({
        title: 'Never Gonna Give You Up',
        artist: 'Rick Astley',
        searchQuery: 'Rick Astley - Never Gonna Give You Up',
        artworkUrl: 'https://i.scdn.co/image/test-art',
        durationSeconds: 213,
      });

      const res = await service.inspectUrlMetadata(
        'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
      );

      expect(res.title).toBe('Never Gonna Give You Up');
      expect(res.artist).toBe('Rick Astley');
      expect(res.platform).toBe('Spotify');
      expect(res.durationFormatted).toBe('3:33');
      expect(res.isDirectAudio).toBe(false);
    });

    it('should inspect direct audio URLs', async () => {
      const res = await service.inspectUrlMetadata('https://example.com/audio/song_peace.mp3');

      expect(res.title).toBe('song peace');
      expect(res.artist).toBe('example.com');
      expect(res.platform).toBe('Direct Audio');
      expect(res.isDirectAudio).toBe(true);
    });

    it('should throw BadRequestException on invalid URL', async () => {
      await expect(service.inspectUrlMetadata('invalid-url')).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
