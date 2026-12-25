import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminSeriesService } from './admin-series.service';

describe('AdminSeriesService', () => {
  let service: AdminSeriesService;
  let mockPrisma: any;
  let mockAudit: any;

  beforeEach(() => {
    mockPrisma = {
      audioSeries: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      audioItem: {
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb) => {
        if (typeof cb === 'function') {
          return cb(mockPrisma);
        }
        return Promise.all(cb);
      }),
    };
    mockAudit = { log: jest.fn() };
    service = new AdminSeriesService(mockPrisma, mockAudit);
  });

  it('prevents deletion if series has associated audio items', async () => {
    mockPrisma.audioSeries.findUnique.mockResolvedValue({
      id: 'series_1',
      title: 'Complete Murattal',
      slug: 'complete-murattal',
      _count: { items: 114 },
    });

    await expect(service.delete('series_1')).rejects.toThrow(BadRequestException);
    expect(mockPrisma.audioSeries.delete).not.toHaveBeenCalled();
  });

  it('deletes empty series and logs audit', async () => {
    mockPrisma.audioSeries.findUnique.mockResolvedValue({
      id: 'series_empty',
      title: 'Empty Series',
      slug: 'empty-series',
      _count: { items: 0 },
    });
    mockPrisma.audioSeries.delete.mockResolvedValue({ id: 'series_empty' });

    const result = await service.delete('series_empty', 'admin_1');
    expect(result.deleted).toBe(true);
    expect(mockPrisma.audioSeries.delete).toHaveBeenCalledWith({ where: { id: 'series_empty' } });
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DELETE_SERIES' }),
    );
  });

  it('reorders episodes using two-phase updates inside transaction', async () => {
    mockPrisma.audioSeries.findUnique.mockResolvedValue({
      id: 'series_1',
      title: 'Murattal',
    });

    const episodesToReorder = [
      { id: 'ep_1', seasonNumber: 1, episodeNumber: 2 },
      { id: 'ep_2', seasonNumber: 1, episodeNumber: 1 },
    ];

    const result = await service.reorderEpisodes('series_1', episodesToReorder, 'admin_1');

    expect(result).toEqual({ reordered: 2 });
    expect(mockPrisma.$transaction).toHaveBeenCalled();

    // Verify Phase 1 updates: temporary values >= 1000000
    expect(mockPrisma.audioItem.update).toHaveBeenCalledWith({
      where: { id: 'ep_1' },
      data: { episodeNumber: 1000000 },
    });
    expect(mockPrisma.audioItem.update).toHaveBeenCalledWith({
      where: { id: 'ep_2' },
      data: { episodeNumber: 1000001 },
    });

    // Verify Phase 2 updates: target values
    expect(mockPrisma.audioItem.update).toHaveBeenCalledWith({
      where: { id: 'ep_1' },
      data: { seasonNumber: 1, episodeNumber: 2 },
    });
    expect(mockPrisma.audioItem.update).toHaveBeenCalledWith({
      where: { id: 'ep_2' },
      data: { seasonNumber: 1, episodeNumber: 1 },
    });

    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'REORDER_EPISODES',
        entityId: 'series_1',
      }),
    );
  });

  it('throws NotFoundException when reordering episodes for non-existent series', async () => {
    mockPrisma.audioSeries.findUnique.mockResolvedValue(null);

    await expect(
      service.reorderEpisodes('non_existent', [{ id: 'ep_1', seasonNumber: 1, episodeNumber: 1 }]),
    ).rejects.toThrow(NotFoundException);
  });
});
