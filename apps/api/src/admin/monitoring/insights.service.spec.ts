import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { donationLink, InsightsService } from './insights.service';

describe('Listener insights', () => {
  const create = jest.fn();
  const updateMany = jest.fn();
  const db = { listenerFeedback: { create, updateMany }, listenerEvent: { create } };
  const service = new InsightsService(db as unknown as PrismaService);
  const context = { device: 'phone', page: 'home' };
  beforeEach(() => jest.clearAllMocks());

  it.each(['http://example.org', 'javascript:alert(1)', 'https://name:password@example.org', '/donate', null])(
    'rejects invalid donation link %s', url => expect(() => donationLink(url)).toThrow(BadRequestException),
  );
  it('can enable and disable the payment link', () => {
    expect(donationLink('https://example.org/give')).toBe('https://example.org/give');
    expect(donationLink('')).toBe('');
  });
  it('only stores allowlisted event fields', async () => {
    await service.record({ ...context, event: 'script_error', detail: 'TypeError@123-abc.js:1:30', url: '/private', user: 45 });
    expect(create).toHaveBeenCalledWith({ data: { ...context, event: 'script_error', detail: 'TypeError@123-abc.js:1:30' } });
  });
  it.each([{ page: '/?claim=secret' }, { detail: 'private message' }, { event: 'secret' }, { device: 'raw user agent' }])(
    'refuses unstructured telemetry %j', async fields => {
      await expect(service.record({ ...context, event: 'script_error', ...fields })).rejects.toThrow(BadRequestException);
      expect(create).not.toHaveBeenCalled();
    },
  );
  it.each(['   ', 'x'.repeat(1501), 99])('rejects invalid feedback', async message => {
    await expect(service.submit({ ...context, kind: 'Bug', message })).rejects.toThrow(BadRequestException);
  });
  it('accepts multilingual feedback without user or status fields', async () => {
    await service.submit({ ...context, kind: 'Idea', message: '  فكرة  ', resolved: true, account: 20 });
    expect(create).toHaveBeenCalledWith({ data: { ...context, kind: 'Idea', message: 'فكرة' } });
  });
  it('requires a real report and boolean resolution state', async () => {
    await expect(service.resolve('missing', 'false')).rejects.toThrow(BadRequestException);
    updateMany.mockResolvedValueOnce({count: 0});
    await expect(service.resolve('missing', true)).rejects.toThrow(NotFoundException);
  });
  it('rejects unbounded time filters', async () => {
    await expect(service.summary(365, 0, 'all')).rejects.toThrow(BadRequestException);
  });
});
