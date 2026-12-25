import { BadRequestException } from '@nestjs/common';
import { AdminAudioItemService } from './admin-audio-item.service';

describe('AdminAudioItemService', () => {
  let service: AdminAudioItemService;
  let mockPrisma: any;
  let mockAudit: any;

  beforeEach(() => {
    mockPrisma = {
      audioItem: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      category: { findUnique: jest.fn() },
      creator: { findUnique: jest.fn() },
      audioSeries: { findUnique: jest.fn() },
      audioSource: { create: jest.fn(), update: jest.fn(), delete: jest.fn() },
      $transaction: jest.fn((cb) => (typeof cb === 'function' ? cb(mockPrisma) : Promise.all(cb))),
    };
    mockAudit = { log: jest.fn() };
    service = new AdminAudioItemService(mockPrisma, mockAudit);
  });

  describe('publish', () => {
    it('throws if item has no audio source', async () => {
      mockPrisma.audioItem.findUnique.mockResolvedValue({
        id: 'item_1',
        title: 'Draft Item',
        audioSource: null,
      });

      await expect(service.publish('item_1')).rejects.toThrow(BadRequestException);
    });

    it('throws if audio source is unverified or not streaming permitted', async () => {
      mockPrisma.audioItem.findUnique.mockResolvedValue({
        id: 'item_1',
        title: 'Draft Item',
        audioSource: {
          id: 'src_1',
          rightsStatus: 'UNVERIFIED',
          technicalStatus: 'HEALTHY',
          isStreamingPermitted: false,
        },
      });

      await expect(service.publish('item_1')).rejects.toThrow(BadRequestException);
    });

    it('successfully publishes item when source is verified, healthy, and permitted', async () => {
      mockPrisma.audioItem.findUnique.mockResolvedValue({
        id: 'item_1',
        title: 'Ready Item',
        audioSource: {
          id: 'src_1',
          rightsStatus: 'VERIFIED_PERMITTED',
          technicalStatus: 'HEALTHY',
          isStreamingPermitted: true,
          durationSeconds: 120,
          format: 'audio/mpeg',
          providerName: 'Test',
        },
      });

      mockPrisma.audioItem.update.mockResolvedValue({
        id: 'item_1',
        slug: 'ready-item',
        title: 'Ready Item',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        categoryId: 'cat_1',
        createdAt: new Date(),
        updatedAt: new Date(),
        audioSource: {
          id: 'src_1',
          sourceType: 'DIRECT_UPLOAD',
          format: 'audio/mpeg',
          durationSeconds: 120,
          providerName: 'Test',
          isStreamingPermitted: true,
          isDownloadPermitted: false,
          rightsStatus: 'VERIFIED_PERMITTED',
          technicalStatus: 'HEALTHY',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      const published = await service.publish('item_1', 'admin_1');
      expect(published.status).toBe('PUBLISHED');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PUBLISH_AUDIO_ITEM' }),
      );
    });
  });

  describe('unpublish', () => {
    it('reverts status to DRAFT and logs audit', async () => {
      mockPrisma.audioItem.findUnique.mockResolvedValue({ id: 'item_1' });
      mockPrisma.audioItem.update.mockResolvedValue({
        id: 'item_1',
        slug: 'published-item',
        title: 'Published Item',
        status: 'DRAFT',
        categoryId: 'cat_1',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.unpublish('item_1', 'admin_1');
      expect(result.status).toBe('DRAFT');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UNPUBLISH_AUDIO_ITEM' }),
      );
    });
  });
});
